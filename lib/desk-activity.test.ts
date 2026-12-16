import { PGlite } from '@electric-sql/pglite'
import { expect,test,vi } from 'vitest'
import { GET } from '@/app/desk-activity/route'
const db = new PGlite()
let user:string|null=null
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:async()=>user?{user:{id:user}}:null}}}))
vi.mock('next/headers',()=>({headers:async()=>({})}))
vi.mock('@/lib/db',()=>({pool:{query:(q:string,p:unknown[])=>db.query(q,p)}}))
vi.mock('@/lib/reflection',async importOriginal=>({
  ...await importOriginal<typeof import('@/lib/reflection')>(),day:()=> '2024-02-20'
}))
test('counts personal documents by Berlin creation day without disclosing contents',async()=>{
  const request = new Request('https://tracker.test/desk-activity')
  try{
    expect((await GET(request)).status).toBe(401)
    user='a'
    expect((await GET(request)).status).toBe(503)
    for(const table of ['trade','fibonacci_observation','journal_entry']){
      await db.exec(`CREATE TABLE "${table}" ("userId" text,"createdAt" timestamp);
        INSERT INTO "${table}" VALUES ('a','2024-01-31 22:59'),('a','2024-01-31 23:00'),
          ('b','2024-02-05'),('a','2024-02-29 22:59'),('a','2024-02-29 23:00');`)
    }
    await db.exec(`INSERT INTO journal_entry VALUES ('a','2024-02-06')`)
    // Each document counts once on its creation day, independent of linked IDs.
    await db.exec(`ALTER TABLE journal_entry ADD COLUMN refs jsonb, ADD COLUMN "occurredAt" timestamp;
      UPDATE journal_entry SET refs='[1,1,1]',"occurredAt"='2024-02-15' WHERE "createdAt"='2024-02-06';
      ALTER TABLE fibonacci_observation ADD COLUMN "observedOn" date;
      UPDATE fibonacci_observation SET "observedOn"='2024-02-15';`)
    const response=await GET(request)
    expect(response.headers.get('cache-control')).toContain('no-store')
    const result=await response.json()
    expect(result.counts).toHaveLength(29)
    expect(result.counts[0]).toEqual([1,1,1])
    expect(result.counts[4]).toEqual([0,0,0])
    expect(result.counts[5]).toEqual([0,0,1])
    expect(result.counts[14]).toEqual([0,0,0])
    expect(result.counts[28]).toEqual([1,1,1])
    const previous=await (await GET(new Request(request.url+'?month=2024-01'))).json()
    expect(previous.month).toBe(1)
    expect(previous.counts[30]).toEqual([1,1,1])
    expect((await (await GET(new Request(request.url+'?month=wrong'))).json()).month).toBe(2)
    user='empty'
    expect((await (await GET(request)).json()).counts.flat().every((n:number)=>n===0)).toBe(true)
  }finally{await db.close()}
},30000)
