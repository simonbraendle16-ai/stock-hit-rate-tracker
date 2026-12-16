import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { expect, test, vi } from 'vitest'
import { GET, PATCH } from '@/app/api/daily-sheet/route'
import { saveMood } from '@/app/journal/rueckblick/actions'
import Page from '@/app/journal/rueckblick/page'
import { day } from './reflection'

const db = new PGlite()
let user = 'one'
vi.mock('@/lib/db',()=>({pool:{query:(sql:string,args:unknown[])=>db.query(sql,args)}}))
vi.mock('next/headers',()=>({headers:async()=>({})}))
vi.mock('@/lib/auth',()=>({auth:{api:{getSession:async()=>({user:{id:user}})}}}))
vi.mock('@/lib/market-data/database',()=>({projectBPool:()=>({
  async query(sql:string,params:unknown[]) {
    const r=await db.query(sql,params)
    return {...r,rowCount:r.affectedRows}
  }
})}))
const url='http://localhost/api/daily-sheet'
const read=async()=> (await GET(new NextRequest(url))).json()
const patch=(data:object)=> PATCH(new NextRequest(url,{method:'PATCH',
  headers:{'content-type':'application/json'},body:JSON.stringify({date:day(),...data})}))

test('explicit selection shares one daily revision across personal views',async()=>{
  vi.stubEnv('JOURNAL_REFLECTION','1')
  try {
    for(const name of ['0003_daily_sheet','0004_reflection'])
      await db.exec(readFileSync('drizzle-market/'+name+'.sql','utf8'))
    // Compare the SQL day boundary with the UI across both Berlin clock changes.
    for(const utc of ['2026-03-29T00:59:59Z','2026-03-29T01:00:00Z','2026-03-29T21:59:59Z','2026-03-29T22:00:00Z',
      '2026-10-25T00:59:59Z','2026-10-25T01:00:00Z','2026-10-25T22:59:59Z','2026-10-25T23:00:00Z']){
      const sqlDay=await db.query<{local_day:string}>(
        "SELECT to_char($1::timestamptz AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD') AS local_day",[utc])
      expect(sqlDay.rows[0].local_day).toBe(day(new Date(utc)))
    }
    await db.exec(`CREATE TABLE journal_entry(id int,"userId" text,"tradeId" int,kind text,
      "occurredAt" timestamp,situation text,thoughts text,intention text,action text,reflection text);
      INSERT INTO journal_entry SELECT i,'one',null,'user_note','2025-03-01 12:00'::timestamp+i*interval '1 minute',
        CASE WHEN i=1 THEN 'needle' ELSE 'note' END,null,null,null,'#Zeit #Zeit' FROM generate_series(1,125) i;
      INSERT INTO journal_entry VALUES (126,'two',null,'user_note','2025-03-01','needle',null,null,null,null);`)
    const view=await Page({searchParams:Promise.resolve({month:'2025-03',q:'needle'})})
    expect(view.props.notes).toHaveLength(1)
    expect(view.props.notes[0].id).toBe(1)
    expect(view.props.overview[0].count).toBe(125)
    expect(view.props.topics).toEqual([{label:'zeit',count:125}])
    expect((await patch({answers:[1,2,3]})).status).toBe(200)
    expect((await read()).revision).toBe(0)
    // Answers alone must not create a personal history entry.
    expect((await db.query('SELECT * FROM journal_mood_day')).rows).toEqual([])
    const selection = {states:[6,0],revision:0}
    expect((await patch(selection)).status).toBe(200)
    const snapshot = await read()
    expect(snapshot.revision).toBe(1)
    expect([...snapshot.states].sort()).toEqual([0,6])
    expect((await patch(selection)).status).toBe(409)
    expect(await read()).toEqual(snapshot)
    const history=await db.query<{states:string[]}>('SELECT * FROM journal_mood_day')
    expect(history.rows).toHaveLength(1)
    expect(history.rows[0].states).toHaveLength(2)
    expect(history.rows[0]).not.toHaveProperty('answers')
    expect(await saveMood(day(),0,['low'])).toBe('conflict')
    expect(await saveMood(day(),1,['hesitant'])).toBe('ok')
    expect(await read()).toEqual({date:day(),answers:[1,2,3],states:[5],revision:2})
    expect((await patch({states:[3],revision:1})).status).toBe(409)
    user='two'
    expect(await read()).toEqual({date:day(),answers:[],states:[],revision:0})
    expect(await saveMood(day(),0,['focused'])).toBe('ok')
    // Simulate the following Berlin calendar day for a user with an active selection.
    await db.exec(`UPDATE journal_mood_day SET local_day=(now() AT TIME ZONE 'Europe/Berlin')::date-1 WHERE user_id='two';
      UPDATE daily_sheet_check_in SET check_in_day=(now() AT TIME ZONE 'Europe/Berlin')::date-1 WHERE user_id='two'`)
    expect(await read()).toEqual({date:day(),answers:[],states:[],revision:0})
    const previous=await db.query("SELECT states FROM journal_mood_day WHERE user_id='two' AND local_day=(now() AT TIME ZONE 'Europe/Berlin')::date-1")
    expect(previous.rows).toEqual([{states:['focused']}])
    user='one'
    expect(await saveMood(day(),2,[])).toBe('ok')
    expect((await read()).states).toEqual([])
    await db.exec("UPDATE daily_sheet_check_in SET check_in_day='2001-01-01' WHERE user_id='one'; UPDATE journal_mood_day SET local_day='2001-01-01' WHERE user_id='one'")
    expect((await read()).revision).toBe(0)
    expect((await db.query('SELECT * FROM journal_mood_day')).rows).toHaveLength(2)
    await db.exec('ALTER TABLE daily_sheet_check_in ADD CONSTRAINT test_failure CHECK (user_id<>\'one\')')
    await expect(saveMood(day(),0,['focused'])).rejects.toThrow()
    expect((await read()).revision).toBe(0)
  } finally {vi.unstubAllEnvs();await db.close()}
},30000)
