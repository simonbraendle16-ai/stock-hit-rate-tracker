import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { expect,test,vi } from 'vitest'
import { GET, POST } from '@/app/archiv/documents/route'
import { NextRequest } from 'next/server'
import { GET as archived, PATCH } from '@/app/api/assistant/v1/trades/archive/route'
vi.mock('@/lib/assistant-api',()=>({
  requireApiScope:async()=>user, readJsonObject:async(req:Request)=>req.json(),
  ApiError:class extends Error {constructor(public status:number){super()}},
  apiResponseError:(e:{status:number})=>{if(!e.status)throw e;return new Response(null,{status:e.status})}
}))
const db = new PGlite()
let user:string|null=null
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:async()=>user?{user:{id:user}}:null}}}))
vi.mock('next/headers',()=>({headers:async()=>({})}))
vi.mock('@/lib/db',()=>({pool:{query:(q:string,p:unknown[])=>db.query(q,p)}}))
test('private document archive separates owners, links and fallback dates',async()=>{
  try{
    expect((await GET()).status).toBe(401)
    const search=(q:string)=>POST(new Request('https://test.invalid/',{method:'POST',body:JSON.stringify(q)}))
    expect((await search('X')).status).toBe(401)
    user='a'
    expect((await GET()).status).toBe(503)
    await db.exec(`
      CREATE TABLE stock(id int,"userId" text,name text,ticker text);
      CREATE TABLE trade(id int PRIMARY KEY,"userId" text,"stockId" int,ticker text,notes text,"closedAt" timestamp,"createdAt" timestamp);
      CREATE TABLE fibonacci_observation(id int,"userId" text,"stockId" int,"tradeId" int,"observedOn" text,
        "createdAt" timestamp,note text,wave text,status text);
      CREATE TABLE journal_entry(id int,"userId" text,"tradeId" int,"occurredAt" timestamp,"createdAt" timestamp,
        situation text,kind text,intention text,action text,thoughts text,reflection text);
      INSERT INTO stock VALUES(1,'a','Company','X'),(2,'b','private','X');
      INSERT INTO trade VALUES(1,'a',1,'X','old','2026-03-01','2026-02-01'),
        (2,'b',2,'X','private','2026-01-01','2026-01-01'),(3,'a',1,'X','hidden',null,'2026-01-01');
      ALTER TABLE trade ADD COLUMN status text, ADD COLUMN strategy text;
      UPDATE trade SET status=CASE WHEN "closedAt" IS NULL THEN 'aktiv' ELSE 'abgeschlossen' END;
      INSERT INTO trade VALUES(4,'a',1,'Y',NULL,'2026-03-01','2026-02-01','abgeschlossen',NULL);
      CREATE TABLE portfolio(id int,"userId" text,name text);
      INSERT INTO portfolio VALUES(15,'a','E8 Markets N.2'),(16,'b','private');
      ALTER TABLE trade ADD COLUMN "portfolioId" int;
      UPDATE trade SET "portfolioId"=CASE WHEN id=1 THEN 15 ELSE 16 END;
      INSERT INTO fibonacci_observation VALUES(1,'a',1,1,'','2026-03-01','note','B','abgeschlossen');
      INSERT INTO journal_entry SELECT i,'a',1,'2026-03-01','2026-03-01','Entry','user_note',null,null,null,null FROM generate_series(1,125) i;
      INSERT INTO journal_entry VALUES(126,'b',2,'2026-03-01','2026-03-01','private','user_note',null,null,null,null);
    `)
    await db.exec(readFileSync('drizzle/0062_desk_trade_archive.sql','utf8'))
    expect(await (await search('E8 Markets N.2')).json()).toEqual([expect.objectContaining({id:'t1'})])
    expect(await (await search('private')).json()).toEqual([])
    expect(await (await search('old')).json()).toEqual([expect.objectContaining({id:'t1'})])
    expect(await (await search('Entry')).json()).toHaveLength(31)
    user='b'
    expect(await (await search('old')).json()).toEqual([])
    expect(await (await search('X')).json()).toEqual([expect.objectContaining({id:'j126'}),expect.objectContaining({id:'t2'})])
    user='a'
    await db.exec("UPDATE journal_entry SET thoughts='Gedanke'||chr(10)||chr(10)||'Entry'||chr(10)||chr(10)||'Gedanke' WHERE id=1")
    const response=await GET()
    expect(response.headers.get('cache-control')).toContain('no-store')
    const docs=await response.json()
    expect(docs).toHaveLength(128)
    expect(docs.find((d:{id:string})=>d.id==='j1').text).toBe('Entry\n\nGedanke')
    expect(docs.find((d:{id:string})=>d.id==='t4').text).toBe('Abgeschlossener Trade ohne Notiz')
    expect(JSON.stringify(docs)).not.toMatch(/private|hidden/)
    expect(docs.find((d:{id:string})=>d.id==='t1').links).toHaveLength(126)
    expect(docs.find((d:{id:string})=>d.id==='w1').dateLabel).toBe('Erfasst am 01.03.2026')
    await db.exec('ALTER TABLE trade ADD COLUMN version integer DEFAULT 1')
    const request=(items:{id:number,version:number}[])=>new NextRequest('https://test.invalid/',{method:'PATCH',body:JSON.stringify({items})})
    const first={id:1,version:1}, active={id:3,version:1}
    expect((await PATCH(request([first,first]))).status).toBe(400)
    expect((await PATCH(request([first,{id:2,version:1}]))).status).toBe(409)
    expect((await PATCH(request([first,{id:3,version:2}]))).status).toBe(409)
    expect(await (await archived(request([]))).json()).toEqual({ids:[]})
    expect(await (await PATCH(request([first,active]))).json()).toEqual({matched:2,added:2})
    expect(await (await PATCH(request([first,active]))).json()).toEqual({matched:2,added:0})
    expect(await (await archived(request([]))).json()).toEqual({ids:[1,3]})
    expect((await db.query('SELECT status,version FROM trade WHERE id=3')).rows).toEqual([{status:'aktiv',version:1}])
    const docsAfter=await (await GET()).json()
    expect(docsAfter).toHaveLength(129)
    expect(docsAfter.find((d:{id:string})=>d.id==='t3')).toMatchObject({text:'hidden',dateLabel:'Erfasst am 01.01.2026'})
    expect(JSON.stringify(docsAfter)).not.toContain('private')
    user='empty'
    expect(await (await GET()).json()).toEqual([])
  }finally{await db.close()}
},30000)
