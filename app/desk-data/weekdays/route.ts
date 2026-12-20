import { headers } from 'next/headers'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { trade } from '@/lib/db/schema'
import { day, monthKey } from '@/lib/reflection'
import { loadScopeContext, tradeScopeWhere } from '@/lib/portfolio-context'
import { listEventsForTrades } from '@/app/actions/trades'
import type { TradeEventsByTrade } from '@/lib/trade-stats'
import { weekdays } from '@/lib/desk-weekdays'

export async function GET(request:Request) {
  const session = await auth.api.getSession({headers:await headers()})
  if (!session?.user) return new Response(null,{status:401})
  const id = session.user.id
  const month = monthKey(new URL(request.url).searchParams.get('month'),day())
  const {portfolios,active} = await loadScopeContext(id)
  const rows = await db.select().from(trade).where(and(
    tradeScopeWhere(id,portfolios.map(p=>p.id)),eq(trade.status,'abgeschlossen')))
  const events:TradeEventsByTrade = new Map()
  for (const e of await listEventsForTrades(rows.map(t=>t.id))) {
    const group = events.get(e.tradeId) ?? []
    group.push(e)
    events.set(e.tradeId,group)
  }
  const accounts = portfolios.map(p=>({
    id:p.id,name:p.name,currency:p.currency,
    ...weekdays(rows.filter(t=>t.portfolioId===p.id),events,p.currency??'',month)
  }))
  return Response.json({month,active:active?.id,accounts},{headers:{'Cache-Control':'private, no-store'}})
}
