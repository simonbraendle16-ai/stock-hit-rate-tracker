import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { day } from '@/lib/reflection'
import { loadScopeContext, loadScopedCashflows, tradeScopeWhere } from '@/lib/portfolio-context'
import { db } from '@/lib/db'
import { trade } from '@/lib/db/schema'
import { getUnifiedHitRateTimeline, listEventsForTrades } from '@/app/actions/trades'
import { metricSamples } from '@/lib/research-metrics'
import { netCashflow } from '@/lib/trade-stats'
import { and, eq } from 'drizzle-orm'

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return new Response(null, { status: 401 })
  const id = session.user.id
  const scope = await loadScopeContext(id)
  const portfolios = scope.portfolios
  const timeline = await getUnifiedHitRateTimeline()
  const history = {
    timeline: timeline.map((p) => ({ ...p, berlinDay: day(new Date(p.date)) })),
    scope: scope.active?.name ?? 'Alle Echtgeld-Depots',
  }
  const year = Number(day().slice(0, 4))
  const rows = await db
    .select()
    .from(trade)
    .where(
      and(
        tradeScopeWhere(
          id,
          portfolios.map((p) => p.id),
        ),
        eq(trade.status, 'abgeschlossen'),
      ),
    )
  const events = await listEventsForTrades(rows.map((r) => r.id))
  const byTrade = new Map<number, typeof events>()
  for (const event of events) {
    const group = byTrade.get(event.tradeId) ?? []
    group.push(event)
    byTrade.set(event.tradeId, group)
  }
  const metrics = new Map(metricSamples(rows, byTrade).map((m) => [m.id, m]))
  const accounts = await Promise.all(
    portfolios.map(async (p) => {
      const flows = await loadScopedCashflows(id, [p.id])
      const changes = flows.map((f) => ({
        date: day(new Date(f.occurredAt)),
        flow: netCashflow([f]),
        result: null as number | null,
      }))
      const incomplete: string[] = []
      const outcomes: { id:number; ticker:string; date: string; outcome: string | null; crv: number | null; net: number | null }[] = []
      for (const t of rows.filter((t) => t.portfolioId === p.id)) {
        const sample = metrics.get(t.id)
        const result = t.accountCurrency && p.currency !== t.accountCurrency ? null : (sample?.net ?? null)
        if (t.closedAt)
          outcomes.push({
            id:t.id,ticker:t.ticker,
            date: day(t.closedAt),
            outcome: t.result,
            crv: sample?.plannedCRV ?? null,
            net: result,
          })
        if (!t.closedAt || result === null || !Number.isFinite(result)) {
          incomplete.push(t.closedAt ? day(t.closedAt) : '')
          continue
        }
        changes.push({ date: day(t.closedAt), flow: 0, result })
      }
      return {
        name: p.name + ' · ' + p.id,
        currency: p.currency,
        kind: p.kind,
        initial: p.startCapital,
        incomplete,
        changes,
        outcomes,
      }
    }),
  )
  return Response.json(
    { year, today: day(), accounts, history },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
