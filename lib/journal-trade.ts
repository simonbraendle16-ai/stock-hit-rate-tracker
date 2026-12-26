import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { trade, tradeEvent, portfolio } from '@/lib/db/schema'
import { tradeNetPnl, type TradeRow } from '@/lib/trade-stats'
import { importedExecution } from '@/lib/execution-import'
import type { TradeEventRow } from '@/lib/trade-events'

export function outcome(t: TradeRow, events: TradeEventRow[], fallback?: string|null) {
  if (t.status !== 'abgeschlossen') return t.status
  const e = importedExecution(t)
  const currency = e?.currency ?? t.accountCurrency ?? fallback
  const net = tradeNetPnl(t, events)
  if (net == null || !Number.isFinite(net) || !currency)
    return [t.result, 'Netto offen'].filter(Boolean).join(' · ')
  return 'Netto ' + net.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'}) + ' ' + currency
}

export async function bundles(user:string, ids:number[]) {
  if (!ids.length) return new Map<number,never>()
  const rows = await db.select({t:trade,depot:portfolio.name,currency:portfolio.currency}).from(trade)
    .leftJoin(portfolio,and(eq(trade.portfolioId,portfolio.id),eq(portfolio.userId,user)))
    .where(and(eq(trade.userId,user),inArray(trade.id,ids)))
  const eventIds = rows.filter(({t})=>ids.length===1 || !importedExecution(t)).map(({t})=>t.id)
  const events = eventIds.length ? await db.select().from(tradeEvent)
    .where(and(eq(tradeEvent.userId,user),inArray(tradeEvent.tradeId,eventIds)))
    .orderBy(asc(tradeEvent.at),asc(tradeEvent.id)) : []
  const groups = new Map<number,TradeEventRow[]>()
  for (const event of events) {
    if (!groups.has(event.tradeId)) groups.set(event.tradeId,[])
    groups.get(event.tradeId)!.push(event)
  }
  return new Map(rows.map(({t,depot,currency})=>{
    const history=groups.get(t.id)??[]
    const result=outcome(t,history,currency)
    return [t.id,{t,history,result,depot,currency,label:[t.ticker,depot,t.direction,result].filter(Boolean).join(' · ')}] as const
  }))
}
