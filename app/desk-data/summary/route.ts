import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { day } from '@/lib/reflection'
import { loadScopeContext, loadScopedCashflows, tradeScopeWhere } from '@/lib/portfolio-context'
import { db } from '@/lib/db'
import { trade } from '@/lib/db/schema'
import { listEventsForTrades } from '@/app/actions/trades'
import { tradeNetPnl, netCashflow } from '@/lib/trade-stats'
import { and, eq } from 'drizzle-orm'

export async function GET(){
  const session=await auth.api.getSession({headers:await headers()})
  if(!session)return new Response(null,{status:401})
  const id=session.user.id
  const scope=await loadScopeContext(id)
  const year=Number(day().slice(0,4))
  const rows=await db.select().from(trade).where(and(tradeScopeWhere(id,scope.portfolioIds),eq(trade.status,'abgeschlossen')))
  const events=await listEventsForTrades(rows.map(r=>r.id))
  const accounts=await Promise.all(scope.portfolios.filter(p=>scope.portfolioIds.includes(p.id)).map(async p=>{
    const flows=await loadScopedCashflows(id,[p.id])
    const changes=flows.map(f=>({date:day(new Date(f.occurredAt)),flow:netCashflow([f]),result:null as number|null}))
    let incomplete=false
    for(const t of rows.filter(t=>t.portfolioId===p.id)){
      const result=tradeNetPnl(t,events.filter(e=>e.tradeId===t.id))
      if(!t.closedAt || result===null || !Number.isFinite(result)){incomplete=true;continue}
      changes.push({date:day(t.closedAt),flow:0,result})
    }
    const initial=changes.filter(c=>c.date<String(year)).reduce((n,c)=>n+c.flow+(c.result??0),p.startCapital)
    return {name:p.name+' · '+p.id,initial,incomplete,changes:changes.filter(c=>c.date.startsWith(year+'-'))}
  }))
  return Response.json({year,accounts,currency:scope.currency,available:scope.moneyAvailable,paper:scope.isPaper},{headers:{'Cache-Control':'private, no-store'}})
}