import {NextRequest} from 'next/server'
import {auth} from '@/lib/auth'
import {db} from '@/lib/db'
import {trade} from '@/lib/db/schema'
import {eq,sql} from 'drizzle-orm'
import {bundles} from '@/lib/journal-trade'
import {tradeNetPnl} from '@/lib/trade-stats'
import {importedExecution} from '@/lib/execution-import'
import {requireApiScope,apiResponseError} from '@/lib/assistant-api'
import {validPlan,reconstruct} from '@/lib/edge-model'
import {createHash} from 'node:crypto'

async function handle(req:NextRequest){
 const write=req.method==='POST'
 const api=req.nextUrl.pathname.startsWith('/api/')
 if(api)await requireApiScope(req,'trades:read')
 const owner=api?await requireApiScope(req,write?'journal:write':'journal:read'):process.env.JOURNAL_REFLECTION==='1'&&(await auth.api.getSession({headers:req.headers}))?.user.id
 const fail=(status=400)=>Response.json({error:'Eingaben oder Stand prüfen'},{status})
 if(!owner||(!api&&write&&req.headers.get('sec-fetch-site')!=='same-origin'))return fail(403)
 const input=write?await req.json():null
 const reply=(value:unknown)=>Response.json(value,{headers:{'Cache-Control':'private, no-store'}})
 if(input?.simulate){
 const s=input.simulate
 if(!validPlan(s)||typeof input.pending!=='boolean')return fail()
 return reply(await reconstruct(s,input.pending))
 }
 const rows=(await db.execute(sql`select key,revision,body from journal_edge where owner=${owner}`)).rows
 const saved=new Map(rows.map(r=>[String(r.key),r]))
 const ids=await db.select({id:trade.id}).from(trade).where(eq(trade.userId,owner))
 const records=await bundles(owner,ids.map(x=>x.id))
 type Entry={key:string;fingerprint?:string;unit?:string|null;actual?:number|null;symbol?:string;short?:boolean;start?:Date;[key:string]:unknown}
 const list:Entry[]=[]
 for(const {t,history,currency,depot} of records.values()){
 if(!t.openedAt||!['offen','abgeschlossen','aktiv','teilgeschlossen'].includes(t.status))continue
 const key='t'+t.id,prior=saved.get(key)
 const actual=t.status==='abgeschlossen'?tradeNetPnl(t,history):null
 const unit=importedExecution(t)?.currency??t.accountCurrency??currency
 const fingerprint=createHash('sha256').update(JSON.stringify([t.version,actual,unit,history])).digest('hex')
 const event=history.find(e=>e.type==='eroeffnet')
 let plan=null
 try{plan=JSON.parse(event?.payload||'{}').planningSnapshot??null}catch{}
 list.push({key,revision:prior?.revision??0,body:prior?.body,actual,unit,fingerprint,depot,symbol:t.ticker,strategy:t.strategy,start:t.openedAt,short:t.direction==='short',plan})
 }
 for(const r of rows)if(String(r.key).startsWith('s'))list.push({key:String(r.key),revision:r.revision,body:r.body})
 if(!write)return reply(list)
 if(!input||typeof input!=='object')return fail()
 const {key,revision,body:b}=input
 if(typeof key!=='string'||typeof b!=='object'||Array.isArray(b)||!Number.isSafeInteger(revision)||!b||JSON.stringify(b).length>12000)return fail()
 if(api&&(b.confirmed===true||(saved.get(key)?.body as {confirmed?:boolean}|undefined)?.confirmed))return fail(403)
 const skipped=/^s[0-9a-f-]{36}$/.test(key)
 const row=list.find(r=>r.key===key)
 if(!skipped&&(!/^t[1-9]\d*$/.test(key)||!row))return fail(404)
 if(![true,false,null].includes(b.edge)||!Array.isArray(b.errors)||!b.errors.every((i:number)=>Number.isInteger(i)&&i>=0&&i<=21)||typeof b.confirmed!=='boolean'||!['estimate','model','manual','none'].includes(b.method))return fail()
 if(skipped&&(typeof b.symbol!=='string'||typeof b.start!=='string'||typeof b.unit!=='string'||!/^[A-Z0-9.^=:/_-]{1,35}$/.test(b.symbol)||!Number.isFinite(Date.parse(b.start))||typeof b.short!=='boolean'||!/^[A-Z]{3}$/.test(b.unit)))return fail()
 if(!skipped&&row?.fingerprint!==b.fingerprint)return fail(409)
 if(!skipped&&b.edge===false){b.net=0;b.errors=b.errors.filter((i:number)=>i!==0);b.method='none'}
 for(const k of ['reason','status','depot','strategy','end'])if(b[k]!=null&&typeof b[k]!=='string')return fail()
 if(!skipped){b.symbol=row?.symbol;b.short=row?.short;b.start=row?.start?.toISOString()}
 if(b.errors.includes(0)&&b.errors.length>1||b.edge===true&&b.errors.includes(6)||new Set(b.errors).size!==b.errors.length)return fail()
 if(!skipped&&b.edge===true&&b.errors.includes(0)){b.net=row?.actual;b.method='none'}
 if(b.net!=null&&(!Number.isFinite(b.net)||Math.abs(b.net)>1e12))return fail()
 if(b.scenario!=null&&(typeof b.scenario!=='object'||Array.isArray(b.scenario)||b.scenario.targets!=null&&(!Array.isArray(b.scenario.targets)||b.scenario.targets.some((t:{price:number;sharePct:number})=>!t||!Number.isFinite(t.price)||!Number.isFinite(t.sharePct)))))return fail()
 if(b.follow!==undefined&&typeof b.follow!=='boolean')return fail()
 if(b.confirmed&&b.method==='none'&&(skipped||b.edge!==false&&!b.errors.includes(0)))return fail()
 if(b.follow||b.method==='model'&&b.confirmed){
 const s={...b.scenario,symbol:b.symbol,short:b.short,start:Date.parse(b.start)/1000,end:Date.parse(b.end)/1000}
 if(!validPlan(s)||b.follow&&b.confirmed||!skipped&&(b.edge===false||b.errors.includes(0)))return fail()
 if(b.confirmed){
 const result=await reconstruct(s,skipped)
 if(result.net==null||result.net!==b.net)return fail(409)
 b.proof=result
 }
 }
 if(!b.confirmed&&b.method==='model')delete b.proof
 if(b.net!=null)b.net=Math.round(b.net*100)/100
 if(b.confirmed&&(!Number.isFinite(b.net)||(!skipped&&(!Number.isFinite(row?.actual)||!row?.unit||b.edge===null||(b.edge===true&&!b.errors.length)))))return fail()
 const data=JSON.stringify({...b,confirmedAt:b.confirmed?new Date().toISOString():null})
 const result=revision===0?await db.execute(sql`insert into journal_edge(owner,key,trade_id,body) values(${owner},${key},${skipped?null:Number(key.slice(1))},${data}::jsonb) on conflict do nothing returning revision`):
 await db.execute(sql`update journal_edge set body=${data}::jsonb,revision=revision+1 where owner=${owner} and key=${key} and revision=${revision} returning revision`)
 return result.rows.length?reply(result.rows[0]):fail(409)
}
export async function GET(req:NextRequest){try{return await handle(req)}catch(e){return apiResponseError(e)}}
export const POST=GET
