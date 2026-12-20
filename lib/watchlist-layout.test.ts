import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { test,expect,vi } from 'vitest'
import { GET,PATCH } from '@/app/desk-data/watch/route'
import { validLayout } from './watchlist-layout'

const db=new PGlite()
const query=(text:string,args?:unknown[])=>db.query(text,args)
vi.mock('next/headers',()=>({headers:async()=>({})}))
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:async()=>({user:{id:'one'}})}}}))
vi.mock('@/lib/db',()=>({pool:{query:(q:string,args:unknown[])=>query(q,args),connect:async()=>({query,release(){}})}}))
vi.mock('@/app/actions/stocks',()=>({getStocksWithStats:async()=>
  (await query('SELECT * FROM stock WHERE "userId"=$1 ORDER BY id',['one'])).rows}))
const send=(revision:number,before:unknown,groups:unknown)=>PATCH(new Request('https://localhost/desk-data/watch',{
 method:'PATCH',headers:{'Content-Type':'application/json','sec-fetch-site':'same-origin'},
 body:JSON.stringify({revision,before,groups})}))

test('empty tabs, group and instrument order, cross-group moves and stale edits',async()=>{
 try {
  await db.exec(`CREATE TABLE "user"(id text PRIMARY KEY);
    INSERT INTO "user" VALUES ('one'),('two');
    CREATE TABLE stock(id integer PRIMARY KEY,"userId" text,market text,"watchlistSection" text,"sortOrder" integer DEFAULT 0);
    INSERT INTO stock VALUES (1,'one','Aktien','Tech',0),(2,'one','Aktien','Tech',0),(3,'two','Aktien',null,0);`)
  await db.exec(readFileSync('drizzle/0064_watchlist_layout.sql','utf8'))
  await db.exec(readFileSync('drizzle/0066_watchlist_parents.sql','utf8'))
  const tech={title:'Tech',ids:[1,2]}, favorites={title:'LIEBLINGSAKTIEN',ids:[]}
  const start=[tech,favorites]
  expect((await send(0,[tech],start)).status).toBe(200)
  expect((await (await GET()).json()).titles).toEqual(['Tech','LIEBLINGSAKTIEN'])
  const final=[{...favorites,ids:[2,1]},{...tech,ids:[]}]
  expect((await send(1,start,final)).status).toBe(200)
  const saved=await (await GET()).json()
  expect(saved.revision).toBe(2)
  expect(saved.titles).toEqual(['LIEBLINGSAKTIEN','Tech'])
  expect(saved.items.map((s:{id:number,section:string})=>[s.id,s.section])).toEqual([[2,favorites.title],[1,favorites.title]])
  expect((await send(1,start,start)).status).toBe(409)
  expect((await send(2,final,[{...tech,ids:[1,3]}])).status).toBe(409)
  expect((await send(2,final,[{...tech,ids:[1,1]}])).status).toBe(400)
  expect((await query('SELECT "sortOrder" FROM stock WHERE id=3')).rows).toEqual([{sortOrder:0}])
  expect((await (await GET()).json()).revision).toBe(2)
  const tree=[{...tech,ids:[]},{...favorites,ids:[2,1],parent:'Tech'}]
  expect((await send(2,final,tree)).status).toBe(200)
  expect((await (await GET()).json()).parents).toEqual({LIEBLINGSAKTIEN:'Tech'})
  expect((await send(3,final,final)).status).toBe(409)
  expect((await send(3,tree,[...tree,{title:'Nested',parent:favorites.title,ids:[]}])).status).toBe(400)
  expect((await send(3,tree,final)).status).toBe(200)
 } finally {await db.close()}
},20000)
test('reject blank names, duplicate groups and invalid ids',()=>{
 expect(validLayout([{title:' ',ids:[]}])).toBe(false)
 expect(validLayout([{title:'Tech',ids:[]},{title:'Tech',ids:[]}])).toBe(false)
 expect(validLayout([{title:'Tech',ids:[0]}])).toBe(false)
})