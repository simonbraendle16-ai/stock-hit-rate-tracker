import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { getTableConfig, PgDialect } from 'drizzle-orm/pg-core'
import { eq } from 'drizzle-orm'
import { stock, trade, candleSeries, candleCollectRun, quoteSnapshot } from '@/lib/db/schema'

const state = vi.hoisted(() => ({ db: null as import('drizzle-orm/pglite').PgliteDatabase | null, market: null as import('drizzle-orm/pglite').PgliteDatabase | null, fetch: vi.fn(), quotes: vi.fn() }))
vi.mock('@/lib/db', () => ({ get db() { return state.db } }))
vi.mock('./candle-store', () => ({ getStoredCandles: state.fetch }))
vi.mock('./sync', () => ({ runSymbolSync: state.quotes }))
import { runCandleCollect, COLLECTED_INTERVALS, claimCollectHour } from './candle-collect'
import { activeTradeInstruments } from './active-trade-demand'
import { readFileSync } from 'node:fs'
vi.mock('./database',()=>({get marketDb(){return state.market}}))

let pg: PGlite; let marketPg:PGlite
beforeAll(async () => {
  pg = new PGlite(); state.db = drizzle(pg);marketPg=new PGlite();state.market=drizzle(marketPg)
  await marketPg.exec(readFileSync(new URL('../../drizzle-market/0001_market.sql',import.meta.url),'utf8'))
  const dialect = new PgDialect()
  for (const table of [stock, trade, quoteSnapshot]) {
    const config = getTableConfig(table)
    const columns = config.columns.map(c => {
      const v = c.default
      const d = v === undefined ? '' : ' DEFAULT ' + (typeof v === 'string' ? "'" + v.replaceAll("'", "''") + "'" :
        typeof v === 'number' || typeof v === 'boolean' ? String(v) : dialect.sqlToQuery(v as import('drizzle-orm').SQL).sql)
      return `"${c.name}" ${c.getSQLType()}${c.primary ? ' PRIMARY KEY' : ''}${d}`
    })
    // composite key is created separately below
    await pg.exec(`CREATE TABLE "${config.name}" (${columns.join(',')})`)
  }
  await pg.exec('CREATE TABLE background_job_gate(job text PRIMARY KEY,"ranAt" timestamptz NOT NULL)')
})
afterAll(async () => { await pg.close();await marketPg.close() })
beforeEach(async () => {
  await pg.exec('TRUNCATE stock,trade,background_job_gate RESTART IDENTITY')
  await state.db!.insert(stock).values({ id: 1, userId: 'synthetic', ticker: 'TEST', name: 'Isolated', market: 'aktien',
    providerSymbol: 'TEST', provider: 'yahoo', resolutionStatus: 'ok' })
  await marketPg.exec('TRUNCATE candle_series,candle_collect_run RESTART IDENTITY')
  state.fetch.mockReset().mockResolvedValue([])
  state.quotes.mockReset().mockResolvedValue({ error: null, quotesFailed: 0 })
})
async function addTrade(id: number, status = 'aktiv', stockId = 1, userId = 'synthetic') {
  await state.db!.insert(trade).values({ portfolioId: 1, entryPrice: 1, direction: 'long', id, stockId, userId, ticker: 'TEST', status })
}
async function nextHour() { await pg.exec(`UPDATE background_job_gate SET "ranAt"=now()-interval '61 minutes'`) }

describe('isolated active-trade maintenance on PostgreSQL', () => {
  it('finishes limited-provider intervals in three separately claimed phases without refetching ordinary series', async () => {
    await addTrade(1)
    await state.db!.insert(stock).values({ id: 2, userId: 'synthetic', ticker: 'XAUUSD', name: 'Synthetic gold', market: 'forex',
      providerSymbol: 'XAUUSD', provider: 'twelvedata', resolutionStatus: 'ok' })
    await addTrade(2, 'aktiv', 2)
    state.fetch.mockImplementation(async (symbol, market, interval) => {
      await state.market!.insert(candleSeries).values({ symbol, market, interval, candleCount: 1, fetchedAt: new Date() })
        .onConflictDoUpdate({ target: [candleSeries.symbol, candleSeries.interval], set: { fetchedAt: new Date() } })
      return []
    })
    expect(await runCandleCollect({})).toMatchObject({ seriesDeferred: 2, seriesFailed: 0 })
    // The pre-existing daily compatibility cron may have claimed main first.
    // The regular hourly workflow must still see its outstanding limited series.
    expect(await runCandleCollect({})).toMatchObject({ ran: false, seriesDeferred: 2 })
    expect(await runCandleCollect({ phase: 'limited-1' })).toMatchObject({ seriesFetched: 1, seriesDeferred: 1, seriesFailed: 0 })
    expect(await runCandleCollect({ phase: 'limited-1' })).toMatchObject({ ran: false, seriesDeferred: 1 })
    expect(await runCandleCollect({ phase: 'limited-2' })).toMatchObject({ seriesFetched: 1, seriesDeferred: 0, seriesFailed: 0 })
    expect(state.fetch.mock.calls.filter(c => c[3].provider === 'twelvedata')).toHaveLength(3)
    expect(new Set(state.fetch.mock.calls.filter(c => c[3].provider === 'twelvedata').map(c => c[2])).size).toBe(3)
    expect(state.fetch.mock.calls.filter(c => c[3].provider === 'yahoo')).toHaveLength(COLLECTED_INTERVALS.length)
    expect(state.quotes).toHaveBeenCalledTimes(3)
    const calls = state.fetch.mock.calls.length
    expect((await runCandleCollect({ phase: 'limited-1', force: true })).ran).toBe(false)
    expect((await runCandleCollect({ phase: 'limited-2' })).ran).toBe(false)
    expect(state.fetch).toHaveBeenCalledTimes(calls)
  })
  it('limited phases retain active-demand and error gates', async () => {
    expect((await runCandleCollect({ phase: 'limited-1' })).ran).toBe(false)
    await addTrade(1)
    await state.db!.update(stock).set({ provider: 'twelvedata', providerSymbol: 'XAUUSD' })
    state.fetch.mockRejectedValue(new Error('synthetic provider failure'))
    expect(await runCandleCollect({ phase: 'limited-1' })).toMatchObject({ seriesFailed: 1, seriesDeferred: 2 })
    await state.db!.update(trade).set({ status: 'abgeschlossen' })
    expect((await runCandleCollect({ phase: 'limited-2' })).ran).toBe(false)
    expect(state.quotes).toHaveBeenCalledTimes(1) // active gold snapshot may recover in a follow-up
  })
  it('fails closed on unavailable B metadata after an existing main claim and recovers without reopening that claim', async () => {
    await addTrade(1)
    await state.db!.update(stock).set({ provider: 'twelvedata', providerSymbol: 'XAUUSD' })
    expect(await claimCollectHour()).toBe(true)
    const market = state.market
    state.market = new Proxy(market!, { get(target,key){ if(key==='select') throw new Error('synthetic B metadata outage'); return Reflect.get(target,key) } })
    try {
      await expect(runCandleCollect({ force: true })).rejects.toThrow('synthetic B metadata outage')
      expect(state.fetch).not.toHaveBeenCalled()
    } finally { state.market = market }
    expect(await runCandleCollect({})).toMatchObject({ ran: false, seriesDeferred: 3 })
    expect(state.fetch).not.toHaveBeenCalled()
  })
  it.each(['none', 'geplant', 'abgeschlossen'])('no automatic calls for %s demand, independent of waves', async status => {
    if (status !== 'none') await addTrade(1, status)
    expect(await runCandleCollect({ force: true })).toMatchObject({ ran: false, seriesFetched: 0, candlesPruned: 0 })
    expect(state.fetch).not.toHaveBeenCalled(); expect(state.quotes).not.toHaveBeenCalled()
    expect((await pg.query('SELECT * FROM background_job_gate')).rows).toEqual([])
  })
  it('one active trade updates each shared series once and scopes quote snapshots', async () => {
    await addTrade(1)
    const report = await runCandleCollect({})
    expect(report).toMatchObject({ ran: true, seriesFetched: COLLECTED_INTERVALS.length, seriesFailed: 0, candlesPruned: 0 })
    expect(state.fetch).toHaveBeenCalledTimes(COLLECTED_INTERVALS.length)
    expect(state.quotes).toHaveBeenCalledExactlyOnceWith({ trigger: 'cron', onlyStockIds: [1], maxResolves: 0, automaticPlan: expect.anything() })
    for (const call of state.fetch.mock.calls) expect(call[3]).toMatchObject({ limit: 1, automatic: true, automaticRole: 'archive', requireFresh: true, provider: 'yahoo' })
  })
  it('multiple owners and trades sharing the symbol do not duplicate series', async () => {
    await addTrade(1); await addTrade(2)
    await state.db!.insert(stock).values({ id: 2, userId: 'other', ticker: 'TEST', name: 'Isolated', market: 'aktien', providerSymbol: 'TEST', provider: 'yahoo', resolutionStatus: 'ok' })
    await addTrade(3, 'aktiv', 2, 'other')
    expect((await runCandleCollect({})).seriesFetched).toBe(COLLECTED_INTERVALS.length)
    await state.db!.update(trade).set({ status: 'abgeschlossen' }).where(eq(trade.id, 1)); await nextHour()
    expect((await runCandleCollect({})).seriesFetched).toBe(COLLECTED_INTERVALS.length)
    await state.db!.update(trade).set({ status: 'abgeschlossen' }); await nextHour()
    const calls = state.fetch.mock.calls.length
    expect((await runCandleCollect({})).ran).toBe(false); expect(state.fetch).toHaveBeenCalledTimes(calls)
  })
  it('rechecks closure during a running job and retains historical series', async () => {
    await addTrade(1)
    await state.market!.insert(candleSeries).values({ symbol: 'HISTORY', interval: '1h', market: 'aktien', candleCount: 100, fetchedAt: new Date(0) })
    state.fetch.mockImplementationOnce(async () => { await state.db!.update(trade).set({ status: 'abgeschlossen' }); return [] })
    expect((await runCandleCollect({})).seriesFetched).toBe(1)
    expect(state.quotes).toHaveBeenCalledTimes(1) // started while the trade was still active
    expect((await state.market!.select().from(candleSeries))[0]).toMatchObject({ symbol: 'HISTORY', candleCount: 100 })
  })
  it('repeated, forced and parallel invocations share one persisted hourly claim', async () => {
    await addTrade(1)
    const reports = await Promise.all([runCandleCollect({}), runCandleCollect({ force: true }), runCandleCollect({})])
    expect(reports.filter(r => r.ran)).toHaveLength(1)
    expect(state.fetch).toHaveBeenCalledTimes(COLLECTED_INTERVALS.length)
    expect((await runCandleCollect({ force: true })).ran).toBe(false)
    await nextHour(); expect(await claimCollectHour()).toBe(true)
  })
  it('provider failure is counted, other series continue, and next hour recovers', async () => {
    await addTrade(1)
    state.fetch.mockRejectedValueOnce(new Error('isolated provider outage'))
    const report = await runCandleCollect({})
    expect(report.seriesFailed).toBe(1); expect(report.seriesFetched).toBe(COLLECTED_INTERVALS.length - 1)
    expect((await state.market!.select().from(candleCollectRun))[0]).toMatchObject({ seriesFailed: 1 })
    await nextHour(); expect((await runCandleCollect({})).seriesFailed).toBe(0)
  })
  it('honors per-series 60-minute freshness and does not conflate a recent daily run', async () => {
    await addTrade(1)
    await state.market!.insert(candleSeries).values({ symbol: 'TEST', interval: '1h', market: 'aktien', candleCount: 20, fetchedAt: new Date() })
    expect((await runCandleCollect({})).seriesFetched).toBe(COLLECTED_INTERVALS.length - 1)
    expect(state.fetch.mock.calls.some(c => c[2] === '1h')).toBe(false)
    await nextHour(); await state.market!.update(candleSeries).set({ fetchedAt: new Date(Date.now() - 3_600_001) })
    expect((await runCandleCollect({})).seriesFetched).toBe(COLLECTED_INTERVALS.length)
  })
  it('does not accept a mismatched owner as active demand', async () => {
    await addTrade(1, 'aktiv', 1, 'foreign')
    expect(await activeTradeInstruments()).toEqual([])
    expect((await runCandleCollect({})).ran).toBe(false)
  })
  it('reports quote failure and time budget exhaustion without pretending completion', async () => {
    await addTrade(1); state.quotes.mockResolvedValueOnce({ error: null, quotesFailed: 1 })
    expect((await runCandleCollect({})).error).toContain('Snapshots')
    await nextHour()
    expect((await runCandleCollect({ timeBudgetMs: 0 })).error).toContain('Zeitbudget')
  })
})
