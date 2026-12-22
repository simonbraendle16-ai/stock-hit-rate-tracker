import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect,test,vi } from 'vitest'
import { GET as trades } from '@/app/desk-data/trades/route'
import { GET as journal } from '@/app/journal/personal/route'

let user:string|null=null
const pg = new PGlite()
const database = drizzle(pg)
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:async()=>user?{user:{id:user}}:null}}}))
vi.mock('next/headers',()=>({headers:async()=>({})}))
vi.mock('@/lib/db',()=>({get db(){return database}}))

test('desk history includes linked records and inactive selections but excludes other owners',async()=>{
  vi.stubEnv('JOURNAL_REFLECTION','1')
  try {
    expect((await trades()).status).toBe(401)
    expect((await journal()).status).toBe(401)
    await pg.exec(`
      CREATE TABLE portfolio(id int,"userId" text,name text,kind text);
      INSERT INTO portfolio VALUES (1,'a','Eins','demo'),(2,'a','Zwei','demo'),(3,'b','private','demo');
      CREATE TABLE trade(id int PRIMARY KEY,"userId" text,"portfolioId" int,ticker text,notes text,strategy text,status text,"createdAt" timestamp);
      INSERT INTO trade VALUES (1,'a',1,'X',NULL,NULL,'aktiv',now()),(2,'a',2,'X',NULL,NULL,'abgeschlossen',now()),
        (3,'b',3,'private',NULL,NULL,'aktiv',now()),(4,'b',1,'private',NULL,NULL,'aktiv',now());
      CREATE TABLE journal_entry("userId" text,"tradeId" int,"occurredAt" timestamp,kind text,situation text,
        intention text,action text,thoughts text,reflection text,"sourceRefs" jsonb);
      INSERT INTO journal_entry VALUES
        ('a',1,now(),'assistant_interpretation','Beleg',NULL,NULL,NULL,NULL,'[]'),
        ('a',2,now(),'user_note','Zweiter Beleg',NULL,NULL,NULL,NULL,'[]'),
        ('a',NULL,now(),'user_note','Text',NULL,NULL,NULL,'Test','["ignore:source","journal:theme:Archiv","journal:feeling:Ruhig","journal:type:Notiz","journal:theme:Zweitwert"]'),
        ('a',1,now(),'user_note','Kommentar',NULL,NULL,NULL,'Merksatz','["journal:type:Erkenntnis"]'),
        ('b',NULL,now(),'user_note','private',NULL,NULL,NULL,NULL,'[]');
    `)
    await pg.exec(readFileSync('drizzle/0062_desk_trade_archive.sql','utf8'))
    user='a'
    const result=await (await trades()).json()
    expect(result.accounts).toHaveLength(2)
    expect(result.rows).toHaveLength(2)
    const entries=await (await journal()).json()
    expect(entries).toHaveLength(4)
    expect(entries).toContainEqual(expect.objectContaining({tradeId:2,lesson:'',summary:'Zweiter Beleg'}))
    expect(entries).toContainEqual(expect.objectContaining({tradeId:null,theme:'Archiv',feeling:'Ruhig',type:'Notiz',lesson:'',summary:'Text\n\nTest'}))
    expect(entries).toContainEqual(expect.objectContaining({tradeId:1,lesson:'',summary:'Beleg'}))
    expect(entries).toContainEqual(expect.objectContaining({tradeId:1,category:'Erkenntnis',lesson:'Merksatz',summary:'Kommentar\n\nMerksatz'}))
    expect(JSON.stringify({entries,result})).not.toContain('private')
    await pg.exec("INSERT INTO desk_trade_archive(trade_id,owner_id) VALUES (1,'a')")
    expect((await (await trades()).json()).rows).toHaveLength(1)
    expect(await (await journal()).json()).toHaveLength(4)
    user='b'
    expect((await (await trades()).json()).rows).toHaveLength(1)
    expect(await (await journal()).json()).toHaveLength(1)
    user='empty'
    expect((await (await trades()).json()).rows).toEqual([])
    expect(await (await journal()).json()).toEqual([])
  } finally {vi.unstubAllEnvs();await pg.close()}
},60000)
