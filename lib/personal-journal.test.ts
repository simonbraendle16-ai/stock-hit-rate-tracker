import {it,expect,vi} from 'vitest'
const memory=vi.hoisted(()=>({notes:[] as Record<string,unknown>[],owned:true}))
vi.mock('next/headers',()=>({headers:()=>({})}))
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:()=>({user:{id:'owner'}})}}}))
vi.mock('@/lib/db',()=>({db:{
  select:()=>({from:()=>({where:()=>({
    limit:()=>memory.owned?[{id:302}]:[],
    orderBy:()=>memory.notes.map(n=>({...n,time:new Date(),refs:[]}))
  })})}),
  insert:()=>({values:(row:Record<string,unknown>)=>memory.notes.unshift(row)})
}}))
import {POST,GET} from '@/app/journal/personal/route'
it('saves and reads linked and free entries, rejects missing trades',async()=>{
 vi.stubEnv('JOURNAL_REFLECTION','1')
 const post=(tradeId:number|null)=>POST(new Request('https://localhost/journal/personal',{
 method:'POST',headers:{'sec-fetch-site':'same-origin','content-type':'application/json'},
 body:JSON.stringify({tradeId,theme:'',feeling:'',type:'',moment:'Test',summary:'Test'})}))
 try{
 for(const id of [302,302,null]) expect((await post(id)).status).toBe(201)
 memory.owned=false
 expect((await post(303)).status).toBe(404)
 expect((await post(-1)).status).toBe(400)
 expect((await (await GET()).json()).map((n:{tradeId:number|null})=>n.tradeId)).toEqual([null,302,302])
 }finally{vi.unstubAllEnvs()}
})
