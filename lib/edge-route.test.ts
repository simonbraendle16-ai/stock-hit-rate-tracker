import {it,expect,vi} from 'vitest'
import {NextRequest} from 'next/server'
const mock=vi.hoisted(()=>({user:'alice',version:1,writes:[] as string[],conflict:false}))
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:()=>({user:{id:mock.user}})}}}))
vi.mock('@/lib/assistant-api',()=>({apiResponseError:()=>new Response(null,{status:500}),requireApiScope:()=>'alice'}))
vi.mock('@/lib/db',()=>({db:{
 select:()=>({from:()=>({where:()=>[{id:1}]})}),
 execute:async(q:{queryChunks:unknown[]})=>{
 const parts=q.queryChunks
 const json=parts.find(x=>typeof x==='string'&&x.startsWith('{'))
 if(json){mock.writes.push(String(json));return {rows:mock.conflict?[]:[{revision:1}]}}
 return {rows:[]}
 }
}}))
vi.mock('@/lib/edge-model',()=>({validPlan:()=>true,reconstruct:()=>({net:30})}))
vi.mock('@/lib/journal-trade',()=>({bundles:(owner:string)=>new Map(owner==='alice'?[[1,{t:{id:1,status:'abgeschlossen',openedAt:new Date(100000),version:mock.version},currency:'USD',history:[]}]]:[])}))
vi.mock('@/lib/trade-stats',()=>({tradeNetPnl:()=>-50}))
vi.mock('@/lib/execution-import',()=>({importedExecution:()=>null}))
import {GET,POST} from '@/app/journal/edge/route'
const url='https://localhost/journal/edge'
const post=(body:unknown,key='t1',origin='same-origin')=>POST(new NextRequest(url,{method:'POST',headers:{'sec-fetch-site':origin},body:JSON.stringify({key,revision:0,body})}))
it('owner, stale inputs, zero benchmark, conflicting decisions, unconfirmed models and skipped setups',async()=>{
 vi.stubEnv('JOURNAL_REFLECTION','1')
 const [r]=await (await GET(new NextRequest(url))).json()
 const b={fingerprint:r.fingerprint,confirmed:true,edge:false,net:456,errors:[1,2],method:'manual'}
 expect((await POST(new NextRequest('https://localhost/api/assistant/v1/journal/edge',{method:'POST',body:JSON.stringify({key:'t1',revision:0,body:b})}))).status).toBe(403)
 expect((await post(b,'t1','cross-site')).status).toBe(403)
 expect((await post(b)).status).toBe(200)
 expect(JSON.parse(mock.writes[0])).toMatchObject({net:0,errors:[1,2]})
 expect((await post({...b,edge:true,errors:[0,1]})).status).toBe(400)
 expect((await post({...b,edge:true,method:'model'})).status).toBe(409)
 expect((await post({...b,errors:[]})).status).toBe(200)
 expect(JSON.parse(mock.writes[1])).toMatchObject({net:0,errors:[]})
 mock.conflict=true
 expect((await post(b)).status).toBe(409)
 mock.conflict=false
 mock.version++
 expect((await post(b)).status).toBe(409)
 mock.user='bob'
 expect((await post(b)).status).toBe(404)
 expect((await post({...b,edge:true,symbol:'AAA',short:false,unit:'EUR',start:'2026-01-01T10:00:00Z'},'s00000000-0000-0000-0000-000000000001')).status).toBe(200)
 vi.unstubAllEnvs()
})