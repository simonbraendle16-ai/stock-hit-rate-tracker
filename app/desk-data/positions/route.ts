import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { day } from '@/lib/reflection'
import { db, pool } from '@/lib/db'
import { portfolio, trade, tradeEvent, tradeTarget, stock } from '@/lib/db/schema'
import { eq, desc, and, sql, inArray, asc } from 'drizzle-orm'
import { tradeScopeWhere } from '@/lib/portfolio-context'
import { importedExecution } from '@/lib/execution-import'
import { settlePosition } from '@/lib/trade-events'
import { frozenFxRate } from '@/lib/money-currency'
import { saveTradePlan, type TradeInput } from '@/app/actions/trades'

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
type Overlay={trade_id:number,revision:number,snapshot:{at:string,price:number,pnl:number,stop:number|null,target:number|null}|null,
  manual:{stop:number|null,target:number|null,partial:number|null,note:string,strategy:string}|null}

export async function GET(){
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user)return new Response(null,{status:401})
  const owner=session.user.id
  const accounts=await db.select({id:portfolio.id,name:portfolio.name,kind:portfolio.kind})
    .from(portfolio).where(eq(portfolio.userId,owner))
  const list=await db.select({t:trade,name:stock.name}).from(trade)
    .leftJoin(stock,and(eq(stock.id,trade.stockId),eq(stock.userId,owner)))
    .where(and(tradeScopeWhere(owner,accounts.map(a=>a.id)),inArray(trade.status,['aktiv','geplant']),
      sql`NOT EXISTS (SELECT 1 FROM desk_trade_archive a WHERE a.trade_id = ${trade.id} AND a.owner_id = ${owner})`))
    .orderBy(desc(trade.createdAt))
  if(!list.length)return json({accounts,rows:[]})
  const ids=list.map(({t})=>t.id)
  const [events,targets,views]=await Promise.all([
    db.select().from(tradeEvent).where(and(eq(tradeEvent.userId,owner),inArray(tradeEvent.tradeId,ids))).orderBy(asc(tradeEvent.at),asc(tradeEvent.id)),
    db.select().from(tradeTarget).where(and(eq(tradeTarget.userId,owner),inArray(tradeTarget.tradeId,ids))).orderBy(asc(tradeTarget.sortOrder)),
    pool.query<Overlay>('SELECT * FROM desk_position_view WHERE owner_id=$1 AND trade_id=ANY($2::int[])',[owner,ids])
  ])
  const rows=list.map(({t,name})=>{
    const history=events.filter(e=>e.tradeId===t.id)
    const steps=targets.filter(g=>g.tradeId===t.id)
    const e=importedExecution(t), pos=settlePosition(t,history)
    const view=views.rows.find(v=>v.trade_id===t.id)
    const manual=e?view?.manual:null, snap=e?view?.snapshot:null
    const active=t.status==='aktiv'
    const qty=e?e.units??null:active&&history.length?pos.openQty:t.positionSize
    const entry=e?.openPrice??(active&&history.length?pos.avgEntry:t.entryPrice)
    const risk=pos.plannedRiskMoney>0?pos.plannedRiskMoney:null
    const symbol=t.ticker.replace(/^HL_(HIP3_XYZ|PERP)_/,'')
    return {id:t.id,portfolioId:t.portfolioId,status:t.status,version:t.version,revision:view?.revision??0,
      symbol,name:name??(symbol==='BTC'?'Bitcoin':symbol==='NVDA'?'Nvidia':''),ticker:t.ticker,
      market:t.market,stockId:t.stockId,side:t.direction==='short'?'Short':'Long',imported:!!e,
      date:day(active?t.openedAt??t.createdAt:t.createdAt),entry,qty,risk,
      lockedSize:t.investedAmount!=null||t.contracts!=null,
      currency:e?.currency??t.accountCurrency??'',quote:e?.currency??t.quoteCurrency??'',fx:e?1:frozenFxRate(t),
      price:snap?.price??null,pnl:snap?.pnl??null,asOf:snap?.at??null,
      stop:manual?.stop??t.stopLoss??snap?.stop??null,target:manual?.target??t.takeProfit??snap?.target??null,
      manualStop:manual?.stop??null,manualTarget:manual?.target??null,
      inferred:!!((snap?.stop&&!manual?.stop&&!t.stopLoss)||(snap?.target&&!manual?.target&&!t.takeProfit)),partial:manual?.partial??null,
      strategy:manual?.strategy??t.strategy??'',note:manual?.note??(e?'':t.notes??''),
      steps:steps.map(s=>({price:s.price,pct:s.sharePct,done:s.executedAt})),
      events:history.map(h=>({type:h.type,at:h.at,price:h.price,qty:h.quantity})),
      rawEntry:t.entryPrice,rawQty:t.positionSize}
  })
  return json({accounts,rows})
}

export async function PATCH(req:Request){
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user)return json({},401)
  const owner=session.user.id
  if(req.headers.get('sec-fetch-site')!=='same-origin'||req.headers.get('content-type')!=='application/json')return json({},403)
  const b=await req.json().catch(()=>null)
  if(!b||!Number.isSafeInteger(b.id)||!Number.isSafeInteger(b.version)||
    typeof b.note!=='string'||b.note.length>8000||typeof b.strategy!=='string'||b.strategy.length>2000||
    [b.stop,b.target,b.partial,b.entry,b.qty].some(n=>n!==null&&(!Number.isFinite(n)||n<=0)))return json({},400)
  const [t]=await db.select().from(trade).where(and(eq(trade.id,b.id),eq(trade.userId,owner)))
  if(!t||t.version!==b.version||!['aktiv','geplant'].includes(t.status))return json({},409)
  if(importedExecution(t)){
    if(t.status!=='aktiv'||!Number.isSafeInteger(b.revision))return json({},409)
    const {stop,target,partial,note,strategy}=b
    const manual=b.reset?null:JSON.stringify({stop,target,partial,note,strategy})
    const r=await pool.query(`INSERT INTO desk_position_view(trade_id,owner_id,manual,revision)
      SELECT id,"userId",$3::jsonb,1 FROM trade WHERE id=$1 AND "userId"=$2 AND version=$5 AND status='aktiv'
      AND ($4::int=0 OR EXISTS(SELECT 1 FROM desk_position_view WHERE trade_id=$1 AND owner_id=$2 AND revision=$4))
      ON CONFLICT(trade_id) DO UPDATE SET manual=excluded.manual,revision=desk_position_view.revision+1
      WHERE desk_position_view.owner_id=$2 AND desk_position_view.revision=$4 RETURNING revision`,
      [t.id,owner,manual,b.revision,t.version])
    return json({},r.rowCount?200:409)
  }
  const patch:Partial<TradeInput>={}
  if(b.note!==(t.notes??''))patch.notes=b.note
  if(b.strategy!==(t.strategy??''))patch.strategy=b.strategy
  if(t.status==='geplant'){
    if(b.entry&&b.entry!==t.entryPrice)patch.entryPrice=b.entry
    if(b.qty&&b.qty!==t.positionSize&&t.investedAmount==null&&t.contracts==null)patch.positionSize=b.qty
    if(b.stop&&b.stop!==t.stopLoss)patch.stopLoss=b.stop
    if(b.target&&b.target!==t.takeProfit)patch.takeProfit=b.target
  }
  if(!Object.keys(patch).length)return json({})
  const saved=await saveTradePlan(t.id,patch,false,undefined,t.version)
  return saved.ok?json({}):json({message:saved.message},422)
}
