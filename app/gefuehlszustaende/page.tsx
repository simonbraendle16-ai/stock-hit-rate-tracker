import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { trade } from '@/lib/db/schema'
import { loadScopeContext, tradeScopeWhere } from '@/lib/portfolio-context'
import { projectBPool } from '@/lib/market-data/database'
import { listEventsForTrades } from '@/app/actions/trades'
import { day, validSelection, type Entry } from '@/lib/reflection'
import type { TradeEventsByTrade } from '@/lib/trade-stats'
import { entryDay, outcome } from './analysis'
import View from './view'

export const metadata = { title: 'Gefühlszustände · The Trading Desk' }

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const session = await auth.api.getSession({headers:await headers()})
  if (!session?.user) redirect('/sign-in')
  if (process.env.JOURNAL_REFLECTION !== '1') notFound()
  const id = session.user.id
  const params = await searchParams
  const today = day()
  const current = Number(today.slice(0,4))
  const year = typeof params.year === 'string' && /^\d{4}$/.test(params.year)
    ? Math.max(1901,Math.min(current,Number(params.year))) : current
  const first = (year-1)+'-08-01'
  const last = year === current ? today : year+'-12-31'
  const {portfolios,active} = await loadScopeContext(id)
  const depot = portfolios.find(p=>String(p.id)===params.depot) ?? active ?? portfolios[0]
  async function history() {
    const {rows} = await projectBPool().query<Entry>(
      "SELECT to_char(local_day,'YYYY-MM-DD') AS date, states, revision FROM journal_mood_day WHERE user_id=$1 AND local_day BETWEEN $2::date AND $3::date ORDER BY local_day DESC",
      [id,first,last])
    return rows.every(r=>validSelection(r.states)) ? rows : null
  }
  async function results() {
    if (!depot) return {trades:[],undated:0}
    const rows = await db.select().from(trade).where(and(tradeScopeWhere(id,[depot.id]),eq(trade.status,'abgeschlossen')))
    const dated = rows.map(t=>({t,date:entryDay(t)}))
    const relevant = dated.flatMap(({t,date})=>date && date>=first && date<=last ? [{t,date}] : [])
    const byTrade: TradeEventsByTrade = new Map()
    for (const e of await listEventsForTrades(relevant.map(({t})=>t.id))) {
      const bucket = byTrade.get(e.tradeId) ?? []
      bucket.push(e)
      byTrade.set(e.tradeId,bucket)
    }
    return {undated:dated.filter(r=>!r.date).length,trades:relevant.map(({t,date})=>({
      date,ticker:t.ticker,net:outcome(t,byTrade,depot.currency??'')
    })).sort((a,b)=>b.date.localeCompare(a.date))}
  }
  const [entries,resultsData] = await Promise.all([history().catch(()=>null),results().catch(()=>null)])
  return <View key={year} entries={entries} results={resultsData} today={today} year={year}
    portfolios={portfolios.map(({id,name,currency})=>({id,name,currency:currency??''}))} depot={depot?.id}
    from={params.from==='daily'?'daily':'tracking'} />
}
