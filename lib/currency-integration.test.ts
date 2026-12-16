import { GET as getResearch } from '../app/api/assistant/v1/fibonacci/route'
import { loadTradeCoverage } from './research-metrics-service'
import { summarizeTradeResearch } from './trade-research-coverage'
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { eq } from 'drizzle-orm'
import * as schema from './db/schema'
import { NextRequest } from 'next/server'
import { PRE_TRADE_QUESTIONS } from './pre-trade-questions'
import { hashToken } from './assistant-api'
import { PATCH as patchPlan, GET as getPlan } from '../app/api/assistant/v1/trades/[id]/route'
import { POST } from '../app/api/assistant/v1/trades/route'
import { PATCH as declareCurrency } from '../app/api/assistant/v1/portfolios/[id]/route'
import { assignPortfolioCurrency, updatePortfolioFxRates, moveTrade } from '../app/actions/portfolios'
import { changeCurrency, updateSettings } from '../app/actions/settings'
import { activateTrade, updateTradePlan, createTrade, type TradeInput } from '../app/actions/trades'
import { getTradePlanFx } from '../app/actions/portfolios'
import { manualPositionSize } from './trade-form-size'
import { revalidatePath } from 'next/cache'
import { loadScopeContext, schreibeScope } from './portfolio-context'

const state = vi.hoisted(() => ({ db: null as import('drizzle-orm/pglite').PgliteDatabase<typeof schema> | null }))
vi.mock('@/lib/db', () => ({ get db() { return state.db }, inDatabaseTransaction: async (callback: () => Promise<unknown>) => {
  const outer = state.db!
  return outer.transaction(async (tx) => { state.db = tx; try { return await callback() } finally { state.db = outer } })
} }))
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: async () => ({ user: { id: 'currency-test' } }) } } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
// This suite tests currency gates; Demo candle reconciliation is tested separately.
vi.mock('@/lib/manual-trade', () => ({ withManualTrade: async (_user: string, _id: number, callback: () => Promise<unknown>) => callback() }))

let pg: PGlite
let demo: number, real: number, foreign: number, original: number
let token: string
const answers = PRE_TRADE_QUESTIONS.map(q => ({ ...q, answer: 'ja', note: 'Isolierte Testantwort' }))
const context = { version: 1 as const, expectedMove: 'Uncertain corrective move lower', entryTrigger: 'At the confirmed zone',
  stopManagement: 'No trailing before the next confirmed swing', targetManagement: 'Full exit at target; no partials', riskConfirmed: true }
const body = () => ({ planContext: context, elliottInvalidation: 769, portfolioId: demo, ticker: 'META', market: 'aktien', tradeKind: 'langfristig',
  direction: 'short', entryPrice: 754.43, stopLoss: 769, takeProfit: 687.15,
  investedAmount: 1056.2, leverage: 5, quoteCurrency: 'USD', preTradeAnswers: answers,
  source: { kind: 'user_statement', capturedAt: new Date().toISOString(), confirmedByUser: true } })
const request = (raw: object, key: string, bearer = token) => new NextRequest('http://localhost/api/assistant/v1/trades', {
  method: 'POST', headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(raw),
})
const getTrade = async (id: number) => (await state.db!.select().from(schema.trade).where(eq(schema.trade.id, id)))[0]

beforeAll(async () => {
  pg = new PGlite() // local WASM PostgreSQL, no network and no DATABASE_URL
  const sql = execFileSync(process.execPath, ['node_modules/drizzle-kit/bin.cjs', 'export', '--dialect', 'postgresql', '--schema', './lib/db/schema.ts'], { encoding: 'utf8' })
  // Actual previous schema: remove only the five additive currency columns.
  const before = sql.replace(/^\s*"(?:currency|quoteCurrency|accountCurrency|quoteToAccountRate|fxRateAt)"[^\n]*\n/gm, line => line.includes('NOT NULL') || line.includes('DEFAULT') ? line : '')
  // portfolio.currency is nullable; user_settings.currency has a default and is preserved.
  await pg.exec(before)
  state.db = drizzle(pg, { schema })
  await state.db!.insert(schema.user).values([{ id: 'currency-test', name: 'Isolated', email: 'isolated@example.invalid' }, { id: 'other-test', name: 'Other', email: 'other@example.invalid' }])
  await pg.exec(`INSERT INTO portfolio ("userId", name, kind) VALUES ('currency-test','Demo','demo'), ('currency-test','Main','echtgeld'), ('other-test','Foreign','demo');
    INSERT INTO trade ("userId","portfolioId",ticker,"entryPrice","stopLoss","takeProfit",direction,"investedAmount","positionSize",notes,"preTradeAnswered")
    SELECT 'currency-test',id,'META',754.43,769,687.15,'short',1056.2,6.999986744959771,'Preserve original',true FROM portfolio WHERE name='Demo';`)
  const migration = readFileSync('drizzle/0044_money_currency.sql', 'utf8')
  await pg.exec(migration)
  await pg.exec(migration) // idempotent execution, actual SQL engine
  await pg.exec(readFileSync('drizzle/0040_assistant_trade_requests.sql', 'utf8'))
  // Exercise the additive context migration against an actual previous shape.
  await pg.exec('ALTER TABLE trade DROP COLUMN "planContext"')
  await pg.exec(readFileSync('drizzle/0046_plan_context.sql', 'utf8'))
  await pg.exec(readFileSync('drizzle/0046_plan_context.sql', 'utf8'))
  const depots = await state.db!.select().from(schema.portfolio)
  demo = depots.find(p => p.name === 'Demo')!.id
  real = depots.find(p => p.name === 'Main')!.id
  foreign = depots.find(p => p.name === 'Foreign')!.id
  original = (await state.db!.select().from(schema.trade))[0].id
  await assignPortfolioCurrency(demo, 'USD')
  await state.db!.update(schema.portfolio).set({ startCapital: 100000 }).where(eq(schema.portfolio.id, demo))
  await assignPortfolioCurrency(real, 'EUR')
  await state.db!.insert(schema.stock).values([{ userId: 'currency-test', ticker: 'META', name: 'Meta', market: 'aktien', resolvedCurrency: 'USD', resolutionStatus: 'ok' },
    { userId: 'currency-test', ticker: 'ES1!', name: 'ES', market: 'rohstoffe', resolvedCurrency: 'USD', resolutionStatus: 'ok' }])
  token = `sat_${'a'.repeat(43)}` // synthetic token exists only in this in-memory database
  await state.db!.insert(schema.assistantApiToken).values({ userId: 'currency-test', name: 'Isolated', tokenHash: hashToken(token), scopes: ['trades:write', 'trades:read'] })
}, 60000)
afterAll(async () => { await pg?.close() })

describe('isolated PostgreSQL currency integration', () => {
  it('creates a quick Demo trade from capital without the stale manual quantity and rejects conflicting API input', async () => {
    const before = await state.db!.select({ id: schema.trade.id }).from(schema.trade)
    const input = { ...body(), tradeKind: 'schnell', positionSize: 7 } as TradeInput
    const rejected = await createTrade(input)
    expect(rejected.ok).toBe(false)
    if (rejected.ok) throw new Error('expected size validation')
    expect(rejected.message).toContain('Positionsgröße und Kapitaleinsatz')
    expect(await state.db!.select({ id: schema.trade.id }).from(schema.trade)).toHaveLength(before.length)
    const result = await createTrade({ ...input, positionSize: manualPositionSize({
      investedAmount: '1056.2', contracts: '', positionSize: '7',
    }) })
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error(result.message)
    const saved = await getTrade(result.id)
    expect(saved.positionSize).toBeCloseTo(1056.2 * 5 / 754.43, 12)
    expect(saved.investedAmount).toBe(1056.2)
  })
  it('creates a quantity-only quick trade without inventing capital', async () => {
    const result = await createTrade({ ...body(), tradeKind: 'schnell', investedAmount: null, positionSize: 7 } as TradeInput)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error(result.message)
    const saved = await getTrade(result.id)
    expect(saved.positionSize).toBe(7)
    expect(saved.investedAmount).toBeNull()
  })
  it('stores a draft, retains the non-demo plan gate, and supplements it with a versioned API patch', async () => {
    const response = await POST(request({ ...body(), planContext: null }, '20000000-0000-4000-8000-000000000001'))
    expect(response.status).toBe(201)
    const draft = await response.json()
    expect(draft.preTradeAnswered).toBe(false)
    // The narrative gate is retained outside demo; fixture move creates no event.
    await state.db!.update(schema.trade).set({ portfolioId: real }).where(eq(schema.trade.id, draft.id))
    await expect(activateTrade(draft.id, { score: null, tags: [], note: 'Afraid but following plan' }, { createPlanAlerts: false })).rejects.toThrow('Plan noch unvollständig')
    await state.db!.update(schema.trade).set({ portfolioId: demo }).where(eq(schema.trade.id, draft.id))
    draft.version = (await getTrade(draft.id)).version
    const patch = (version: number, bearer = token, source = body().source) => patchPlan(new NextRequest('http://localhost/api/assistant/v1/trades/' + draft.id, {
      method: 'PATCH', headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json', 'x-expected-version': String(version) },
      body: JSON.stringify({ planContext: context, source }),
    }), { params: Promise.resolve({ id: String(draft.id) }) })
    expect((await patch(draft.version)).status).toBe(200)
    expect((await patch(draft.version)).status).toBe(409)
    const get = await getPlan(new NextRequest('http://localhost/api/assistant/v1/trades/' + draft.id, { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({ id: String(draft.id) }) })
    const reread = await get.json()
    expect(reread.preTradeAnswered).toBe(true)
    expect(reread.events).toHaveLength(1)
    expect(JSON.parse(reread.events[0].payload)).toMatchObject({ before: { planContext: null }, after: { planContext: context } })
    const sameSource = body().source
    const statuses = await Promise.all([patch(reread.version, token, sameSource), patch(reread.version, token, sameSource)])
    // Equivalent version/body requests now share a stable idempotency identity.
    expect(statuses.map(r => r.status).sort()).toEqual([200, 200])
    const final = await (await getPlan(new NextRequest('http://localhost', { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({ id: String(draft.id) }) })).json()
    expect(final.events).toHaveLength(reread.events.length + 1)
  })
  it('activates a calculable demo price plan without inventing missing confirmations', async () => {
    const response = await POST(request({ ...body(), planContext: null, elliottInvalidation: null }, '20000000-0000-4000-8000-000000000099'))
    expect(response.status).toBe(201)
    const draft = await response.json()
    await expect(activateTrade(draft.id, { score: null, tags: [], note: 'Isolated demo check' }, { createPlanAlerts: false })).resolves.toMatchObject({ alertsCreated: 0 })
    expect(await getTrade(draft.id)).toMatchObject({ status: 'aktiv', planContext: null, elliottInvalidation: null, preTradeAnswered: false })
  })
  it('activates after a recent loss without adding revenge and stores free feelings and original plan', async () => {
    await state.db!.insert(schema.trade).values({ userId: 'currency-test', portfolioId: demo, ticker: 'LOSS', entryPrice: 100, stopLoss: 90, takeProfit: 120,
      direction: 'long', status: 'abgeschlossen', result: 'verlust', closedAt: new Date(Date.now() - 5 * 60000),
      tradedWithMoney: false, actualExitPrice: 90, positionSize: 1, feeEntry: 0, feeExit: 0,
      accountCurrency: 'USD', quoteCurrency: 'USD', quoteToAccountRate: 1 })
    const response = await POST(request(body(), '20000000-0000-4000-8000-000000000002'))
    const saved = await response.json()
    await state.db!.insert(schema.tradeTarget).values({ tradeId: saved.id, userId: 'currency-test',
      sortOrder: 0, price: 687.15, sharePct: 100 })
    const result = await activateTrade(saved.id, { score: null, tags: [], note: 'Afraid but following plan' }, { createPlanAlerts: false })
    expect(result.revengeWarning).toBe(true)
    const active = await getTrade(saved.id)
    expect(active).toMatchObject({ status: 'aktiv', moodEntry: null, moodEntryTags: null, moodEntryNote: 'Afraid but following plan', ruleViolations: '[]' })
    await updateTradePlan(saved.id, { stopLoss: 765 }, false, { assessment: 'plan', reason: 'Confirmed swing trailing before partial sale' })
    expect((await getTrade(saved.id)).ruleViolations).toBe('[]')
    await updateTradePlan(saved.id, { stopLoss: 764 }, false, { assessment: 'unknown', reason: 'Plan condition unclear' })
    expect((await getTrade(saved.id)).ruleViolations).toBe('[]')
    await updateTradePlan(saved.id, { stopLoss: 770 }, false, { assessment: 'violation', reason: 'User confirms risk widening against plan' })
    expect((await getTrade(saved.id)).ruleViolations).toBe('["stop_moved"]')
    const events = await state.db!.select().from(schema.tradeEvent).where(eq(schema.tradeEvent.tradeId, saved.id)).orderBy(schema.tradeEvent.id)
    expect(JSON.parse(events[0].payload!).planningSnapshot.stopLoss).toBe(769)
    expect(JSON.parse(events[0].payload!).planningSnapshot.targets).toEqual([{ price: 687.15, sharePct: 100, note: null }])
    expect(events.filter(e => e.type === 'stop_verschoben').map(e => JSON.parse(e.payload!).violation)).toEqual([false, null, true])
  })
  it('declares account currencies through the API without changing an existing declaration', async () => {
    const call = (id: number, currency: string) => declareCurrency(new NextRequest('http://localhost/api/assistant/v1/portfolios/' + id, {
      method: 'PATCH', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ currency }),
    }), { params: Promise.resolve({ id: String(id) }) })
    expect((await call(demo, 'USD')).status).toBe(200)
    expect((await call(demo, 'EUR')).status).toBe(422)
    expect((await call(foreign, 'USD')).status).toBe(404)
    const [p] = await state.db!.select().from(schema.portfolio).where(eq(schema.portfolio.id, demo))
    expect(p.currency).toBe('USD')
    const [old] = await state.db!.select().from(schema.trade).where(eq(schema.trade.id, original))
    expect(old.accountCurrency).toBeNull()
  })
  it('keeps mixed-currency scope selectable without summing its capital', async () => {
    const [extra] = await state.db!.insert(schema.portfolio).values({ userId: 'currency-test', name: 'Second real', kind: 'echtgeld', currency: 'USD', startCapital: 1234 }).returning()
    await schreibeScope('currency-test', { type: 'alleEchtgeld' })
    const context = await loadScopeContext('currency-test')
    expect(context.moneyAvailable).toBe(false)
    expect(context.startCapital).toBeNaN()
    expect(context.portfolioIds).toContain(extra.id)
    expect(context.moneyIssue).toContain('einzelnes Depot')
  })
  it('applies the additive migration twice and preserves original history', async () => {
    const t = await getTrade(original)
    expect(t).toMatchObject({ notes: 'Preserve original', quoteCurrency: null, accountCurrency: null, quoteToAccountRate: null, investedAmount: 1056.2, preTradeAnswered: true })
    expect(t.positionSize).toBeCloseTo(6.999986744959771, 12)
  })
  it('creates via the real API route, reads back the snapshot and preserves preanswers', async () => {
    const raw = body(), key = '10000000-0000-4000-8000-000000000001'
    const response = await POST(request(raw, key))
    expect(response.status).toBe(201)
    const saved = await response.json()
    expect(await getTrade(saved.id)).toMatchObject({ portfolioId: demo, quoteCurrency: 'USD', accountCurrency: 'USD', quoteToAccountRate: 1, preTradeAnswered: true, tradedWithMoney: false })
    expect(saved.positionSize).toBeCloseTo(6.999986744959771, 12)
    expect(JSON.parse(saved.preTradeAnswers)).toEqual(answers)
    expect((await POST(request(raw, key))).status).toBe(200)
    expect((await POST(request({ ...raw, notes: 'different' }, key))).status).toBe(409)
    expect((await getTrade(original)).notes).toBe('Preserve original')
  })
  it('rejects foreign ownership, missing permissions and conflicting instrument currency', async () => {
    expect((await POST(request({ ...body(), portfolioId: foreign }, '10000000-0000-4000-8000-000000000002'))).status).toBe(422)
    expect((await POST(request({ ...body(), quoteCurrency: 'EUR' }, '10000000-0000-4000-8000-000000000003'))).status).toBe(422)
    const readOnly = `sat_${'b'.repeat(43)}`
    await state.db!.insert(schema.assistantApiToken).values({ userId: 'currency-test', name: 'Read only', tokenHash: hashToken(readOnly), scopes: ['trades:read'] })
    expect((await POST(request(body(), '10000000-0000-4000-8000-000000000004', readOnly))).status).toBe(403)
  })
  it('freezes FX snapshots across depot rate edits and repeated currency assignment', async () => {
    await expect(updatePortfolioFxRates(real, { USD: 0.9 })).rejects.toThrow('Referenzdatum')
    await updatePortfolioFxRates(real, { USD: 0.9 }, new Date().toISOString())
    const response = await POST(request({ ...body(), portfolioId: real, entryPrice: 100, stopLoss: 110, takeProfit: 80, investedAmount: 900, leverage: 1, feeEntry: 2, feeExit: 3 }, '10000000-0000-4000-8000-000000000005'))
    expect(response.status).toBe(201)
    const t = await response.json()
    expect(t.positionSize).toBe(10)
    await assignPortfolioCurrency(real, 'EUR')
    expect((await state.db!.select().from(schema.portfolio).where(eq(schema.portfolio.id, real)))[0].fxRates).toBe('{"USD":0.9}')
    await updatePortfolioFxRates(real, { USD: 0.8 }, new Date().toISOString())
    expect((await getTrade(t.id)).quoteToAccountRate).toBe(0.9)
    await expect(moveTrade(t.id, demo)).rejects.toThrow('verschiedenen Depotwährungen')
  })
  it('persists exactly the server-issued preview snapshot even after a depot rate changes', async () => {
    await updatePortfolioFxRates(real, { USD: 0.9 }, new Date().toISOString())
    const fx = await getTradePlanFx(real, 'USD')
    expect(fx.ok).toBe(true)
    if (!fx.ok) throw new Error(fx.error)
    await updatePortfolioFxRates(real, { USD: 0.8 }, new Date().toISOString())
    const input = { ...body(), portfolioId: real, entryPrice: 100, stopLoss: 110, takeProfit: 80,
      investedAmount: 900, leverage: 1, feeEntry: 0, feeExit: 0, tradeKind: 'schnell', fxSnapshotId: fx.snapshot.id } as TradeInput
    const saved = await createTrade(input)
    expect(saved.ok).toBe(true)
    if (!saved.ok) throw new Error(saved.message)
    expect(await getTrade(saved.id)).toMatchObject({ positionSize: 10, quoteToAccountRate: 0.9, fxSnapshotId: fx.snapshot.id })
    expect((await createTrade({ ...input, portfolioId: demo })).ok).toBe(false)
    expect((await getTradePlanFx(foreign, 'USD')).ok).toBe(false)
  })
  it('blocks global conversion and legacy size recalculation before writes', async () => {
    await expect(changeCurrency({ currency: 'USD', rate: 0.8, defaultRiskPct: 1, maxRiskPct: 2 })).rejects.toThrow('gesperrt')
    await expect(updateSettings({ currency: 'USD', defaultRiskPct: 1, maxRiskPct: 2 })).rejects.toThrow('umetikettieren')
    await expect(updateTradePlan(original, { investedAmount: 1200 })).rejects.toThrow('FX-Snapshot')
    expect((await getTrade(original)).investedAmount).toBe(1056.2)
  })
  it('saves legacy notes with unchanged editor size inputs without recalculating missing FX', async () => {
    const before = await getTrade(original)
    await updateTradePlan(original, { notes: 'Edited note', entryPrice: before.entryPrice,
      investedAmount: before.investedAmount, leverage: before.leverage ?? 1 })
    const after = await getTrade(original)
    expect(after.notes).toBe('Edited note')
    expect(after.positionSize).toBe(before.positionSize)
    expect(after.quoteToAccountRate).toBeNull()
    await expect(updateTradePlan(original, { entryPrice: before.entryPrice + 1 })).rejects.toThrow('FX-Snapshot')
  })
  it('does not report a saved note as failed when the following cache refresh fails', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(revalidatePath).mockImplementationOnce(() => { throw new Error('isolated cache failure') })
    try {
      await expect(updateTradePlan(original, { notes: 'Persisted before cache failure' })).resolves.toBeUndefined()
      expect((await getTrade(original)).notes).toBe('Persisted before cache failure')
      expect(log).toHaveBeenCalledWith('trade.plan.followup_failed', { tradeId: original })
    } finally { log.mockRestore() }
  })
  it('uses contract quantities and currency rather than invested amount times leverage', async () => {
    const response = await POST(request({ ...body(), ticker: 'ES1!', market: 'rohstoffe', portfolioId: demo, direction: 'long', entryPrice: 5000, stopLoss: 4990, takeProfit: 5020, contracts: 1, investedAmount: 1, leverage: 1 }, '10000000-0000-4000-8000-000000000006'))
    expect(response.status).toBe(201)
    const t = await response.json()
    expect(t.positionSize).toBe(50)
    expect(t.contractCurrency).toBe('USD')
    expect(t.investedAmount).toBe(t.contractInitialMargin)
  })
})


describe('permanent automatic trade analysis through real database and published API routes', () => {
  const research = async () => {
    const response = await getResearch(new NextRequest('http://localhost/api/assistant/v1/fibonacci?search=no-such-wave', { headers: {authorization:`Bearer ${token}`} }));
    expect(response.status).toBe(200);
    const result=await response.json();
    expect(result.tradeSummary).toEqual(summarizeTradeResearch(await loadTradeCoverage('currency-test')));
    return result;
  };
  it('includes a UI-created draft immediately, although no matching Fibonacci observation or settlement exists',async()=>{
    const before=await research();
    const saved=await createTrade({...body(),planContext:null,notes:'Synthetic UI draft for research',elliottWaveCount:'C',waveDegree:'Minor'} as TradeInput);
    expect(saved.ok).toBe(true); if(!saved.ok)throw new Error(saved.message);
    const after=await research();
    expect(after.items).toHaveLength(0);
    expect(after.tradeSummary.total).toBe(before.tradeSummary.total+1);
    expect(after.tradeResearchCoverage.wave.included).toContainEqual({id:saved.id,value:'C'});
    expect(after.tradeSummary.currentCRV.ids).toContain(saved.id);
    expect(after.tradeSummary.actualOutcome.n).toBe(before.tradeSummary.actualOutcome.n);
    expect(revalidatePath).toHaveBeenCalledWith('/analysis');
  });
  it('includes an API-created draft, reads a later metadata change, and counts an idempotent retry only once',async()=>{
    const before=await research(), key='30000000-0000-4000-8000-000000000001';
    const raw={...body(),planContext:null,notes:'Synthetic API draft for research'};
    const response=await POST(request(raw,key)); expect(response.status).toBe(201);
    const saved=await response.json();
    let after=await research();expect(after.tradeSummary.total).toBe(before.tradeSummary.total+1);
    const retry=await POST(request(raw,key));expect(retry.status).toBe(200);
    expect((await research()).tradeSummary).toEqual(after.tradeSummary);
    const patch=await patchPlan(new NextRequest('http://localhost/api/assistant/v1/trades/'+saved.id,{method:'PATCH',headers:{authorization:`Bearer ${token}`,'content-type':'application/json','x-expected-version':String(saved.version)},body:JSON.stringify({notes:'Confirmed corrected note'})}),{params:Promise.resolve({id:String(saved.id)})});
    expect(patch.status).toBe(200);
    after=await research();expect(after.tradeSummary.total).toBe(before.tradeSummary.total+1);
    expect(after.tradeResearchCoverage.notes.included).toContainEqual({id:saved.id,value:'Confirmed corrected note'});
    expect(after.tradeSummary.currentCRV.ids).toContain(saved.id);
    expect(after.tradeCoverage.every((r:{id:number})=>r.id!==-1)).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith('/analysis');
  });
});
