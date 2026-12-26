import {db} from '@/lib/db'
import {sql} from 'drizzle-orm'
import {readStoredCandles} from '@/lib/market-data/candle-store'
import {replay,type Scenario} from '@/lib/edge-result'
type Plan=Scenario & {symbol:string}
export function validPlan(s:Plan){
 return (!s.targets||Array.isArray(s.targets)&&s.targets.length<=20)&&typeof s.symbol==='string'&&/^[A-Z0-9.^=:/_-]{1,35}$/.test(s.symbol)&&[s.entry,s.target,s.stop,s.qty,s.rate,s.fees,s.start,s.end].every(Number.isFinite)&&typeof s.short==='boolean'&&s.start>0&&s.end>s.start&&s.qty>0&&s.rate>0&&s.fees>=0
}
export async function reconstruct(plan:Plan,pending:boolean){
 if(!validPlan(plan))return {status:'Plan unvollständig',net:undefined}
 const s={...plan,end:Math.min(plan.end,Math.floor(Date.now()/1000))}
 let result
 for(const [interval,step] of [['1h',3600],['5min',300],['1min',60]] as const){
 const bars=await readStoredCandles(s.symbol,interval,{since:Math.floor(s.start/step)*step,before:s.end,limit:5000,ascending:true})
 const r=replay(s,bars,pending,step)
 if(r.net!=null)return {...r,interval}
 if(!result||bars.length)result=r
 }

 return {status:result?.status==='Nicht ausgelöst'&&s.end<plan.end?'Einstieg offen':result?.status||'Kursdaten offen',net:undefined}
}
export async function refreshEdge(){
 const due=await db.execute(sql`select owner,key,revision,body from journal_edge where body->>'follow'='true' and body->>'confirmed'='false' order by checked nulls first limit 4`)
 let updated=0
 for(const r of due.rows){
 const b=r.body as {scenario:Scenario;symbol:string;short:boolean;start:string;end:string}
 const plan={...b.scenario,symbol:b.symbol,short:b.short,start:Date.parse(b.start)/1000,end:Date.parse(b.end)/1000}
 const result=await reconstruct(plan,String(r.key).startsWith('s'))
 const patch=result.net!=null?{status:result.status,proof:result,net:result.net,method:'model',follow:false}:{status:result.status,follow:plan.end>Date.now()/1000}
 const change=await db.execute(sql`update journal_edge set checked=now(),body=body || ${JSON.stringify(patch)}::jsonb,revision=revision+1 where owner=${r.owner} and key=${r.key} and revision=${r.revision} returning revision`)
 updated+=change.rows.length
 }
 return updated
}