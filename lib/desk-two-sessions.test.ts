import {it,expect,vi} from 'vitest'
import {AsyncLocalStorage} from 'node:async_hooks'
import {randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync,realpathSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {createServer} from 'node:net'
import {getMigrations} from 'better-auth/db/migration'

const context=new AsyncLocalStorage<Headers>()
vi.mock('next/headers',()=>({headers:async()=>context.getStore()}))

it.skipIf(!process.env.DESK_PG_BIN)('isolates two signed-in owners across Desk views and daily writes',async()=>{
 const root=realpathSync(tmpdir()),dir=mkdtempSync(join(root,'desk-isolation-'))
 const cluster=join(dir,'pg'),pw=join(dir,'pass'),secret=randomBytes(32).toString('hex')
 const server=createServer()
 await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok))
 const port=(server.address() as {port:number}).port
 await new Promise<void>(ok=>server.close(()=>ok()))
 const run=(name:string,...args:string[])=>execFileSync(join(process.env.DESK_PG_BIN!,name+'.exe'),args,{windowsHide:true,stdio:'ignore',timeout:45000})
 let started=false
 try{
  writeFileSync(pw,secret,{mode:0o600})
  run('initdb','-D',cluster,'-U','tester','--pwfile',pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C')
  run('pg_ctl','-D',cluster,'-l',join(dir,'log'),'-o','-h 127.0.0.1 -p '+port,'-w','start')
  started=true
  const url='postgresql://tester:'+secret+'@127.0.0.1:'+port+'/'
  for(const [key,value] of Object.entries({DATABASE_URL:url+'postgres',MARKET_DATABASE_URL:url+'secondary',MARKET_DATA_LOCATION:'B',MARKET_DATA_ROUTING_VERSION:'1',BETTER_AUTH_SECRET:randomBytes(32).toString('hex'),BETTER_AUTH_URL:'http://localhost:3000',JOURNAL_REFLECTION:'1'}))vi.stubEnv(key,value)
  const {pool}=await import('./db')
  const {projectBPool,closeMarketDatabase}=await import('./market-data/database')
  try{
   const {auth}=await import('./auth')
   await (await getMigrations(auth.options)).runMigrations()
   await pool.query('CREATE DATABASE secondary')
   await pool.query(`
    CREATE TABLE journal_entry(id uuid default gen_random_uuid(),"userId" text,"tradeId" int,"occurredAt" timestamp default now(),kind text default 'user_note',situation text,intention text,action text,thoughts text,reflection text,"ruleRef" text,"sourceRefs" jsonb,version int default 1,"createdAt" timestamp default now(),"updatedAt" timestamp default now());
    CREATE TABLE desk_trade_archive(owner_id text,trade_id int);`)
   const schema=await import('./db/schema')
   const {getTableConfig}=await import('drizzle-orm/pg-core')
   for(const table of [schema.stock,schema.trade,schema.fibonacciObservation,schema.portfolio,schema.userSettings,schema.cashflow,schema.assessment,schema.tradeEvent,schema.tradeTarget]){
    const config=getTableConfig(table)
    await pool.query('CREATE TABLE "'+config.name+'" ('+config.columns.map(c=>'"'+c.name+'" '+c.getSQLType().replace('serial','integer')).join(',')+')')
   }
   await pool.query('ALTER TABLE user_settings ADD UNIQUE ("userId")')
   await projectBPool().query('CREATE TABLE daily_sheet_check_in(user_id text,check_in_day date,answers smallint[],states smallint[],unique(user_id)); CREATE TABLE journal_mood_day(user_id text,local_day date,revision int default 1,states text[],unique(user_id,local_day))')
   const journal=await import('../app/journal/personal/route')
   const archive=await import('../app/archiv/documents/route')
   const daily=await import('../app/api/daily-sheet/route')
   const {NextRequest}=await import('next/server')
   const users=await Promise.all(['alpha','bravo'].map(async name=>{
    const account={email:name+'@example.invalid',password:randomBytes(24).toString('hex')}
    const {user}=await auth.api.signUpEmail({body:{...account,name}})
    const response=await auth.api.signInEmail({body:account,asResponse:true})
    const headers=new Headers({cookie:response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')})
    expect((await auth.api.getSession({headers}))?.user.id).toBe(user.id)
    return {name,headers,id:user.id}
   }))
   const activity=await import('../app/desk-activity/route')
   const activityRequest=new Request('http://localhost:3000/desk-activity')
   const watch=await import('../app/desk-data/watch/route')
   const trades=await import('../app/desk-data/trades/route')
   const summary=await import('../app/desk-data/summary/route')
   const waves=await import('../app/desk-data/waves/route')
   const waveRequest=new Request('http://localhost:3000/desk-data/waves?year=2026')
   const endpoint='http://localhost:3000/api/daily-sheet'
   await Promise.all(users.map(({name,headers,id},i)=>context.run(headers,async()=>{
    await pool.query('INSERT INTO stock(id,"userId",name,ticker,market) VALUES ($1,$2,$3,$3,$3)',[i+1,id,name])
    await pool.query(`INSERT INTO portfolio(id,"userId",name,kind,currency,"startCapital") VALUES ($1,$2,$3,'echtgeld','EUR',1000)`,[i+1,id,name])
    await pool.query('INSERT INTO user_settings("userId",currency) VALUES ($1,$2)',[id,'EUR'])
    await pool.query(`INSERT INTO fibonacci_observation(id,"userId","stockId","observedOn","measurementKind") VALUES (gen_random_uuid(),$1,$2,$3,'retracement')`,[id,i+1,i?'2026-02-01':'2026-01-01'])
    const result=await journal.POST(new Request('http://localhost:3000/journal/personal',{method:'POST',headers:{'content-type':'application/json','sec-fetch-site':'same-origin'},body:JSON.stringify({summary:name,lesson:i?"Merksatz":"",theme:name,feeling:name,type:i?"Erkenntnis":"",userId:users[1-i].id})}))
    expect(result.status).toBe(201)
    const {date}=await (await daily.GET(new NextRequest(endpoint,{headers}))).json()
    const update=()=>daily.PATCH(new NextRequest(endpoint,{method:'PATCH',headers:{cookie:headers.get('cookie')!,'content-type':'application/json'},body:JSON.stringify({date,answers:[i,i,i],states:[i],revision:0,userId:users[1-i].id})}))
    expect((await update()).status).toBe(200)
    expect((await update()).status).toBe(409)
    await pool.query(`INSERT INTO trade(id,"userId","portfolioId",ticker,"createdAt",status) VALUES ($1,$2,$1,$3,now(),'planned')`,[i+1,id,name])
   })))
   await Promise.all([...users,...users].map(({name,headers})=>context.run(headers,async()=>{
    const [entry]=await (await journal.GET()).json()
    expect(entry.summary).toContain(name)
    expect(entry.lesson).toBe(name==='alpha'?'':'Merksatz')
    const sheet=await (await daily.GET(new NextRequest(endpoint,{headers}))).json()
    expect(sheet.states).toEqual([name==='alpha'?0:1])
    expect(sheet.revision).toBe(1)
    const stats=await (await activity.GET(activityRequest)).json()
    expect(stats.counts.flat().reduce((a:number,b:number)=>a+b,0)).toBe(2)
    const counts=await (await waves.GET(waveRequest)).json()
    expect(counts.months.slice(0,2)).toEqual(name==='alpha'?[1,0]:[0,1])
    for(const response of [await watch.GET(),await trades.GET(),await summary.GET(),await journal.GET(),await archive.GET()]){
     expect(response.status).toBe(200)
     expect(response.headers.get('cache-control')).toContain('no-store')
     const body=await response.text()
     expect(body).toContain(name)
     expect(body).not.toContain(users.find(u=>u.name!==name)!.name)
    }
   })))
   await context.run(new Headers(),async()=>{
    for(const response of [await watch.GET(),await trades.GET(),await summary.GET(),await waves.GET(waveRequest),await activity.GET(activityRequest)])expect(response.status).toBe(401)
    expect((await journal.GET()).status).toBe(401)
    expect((await archive.GET()).status).toBe(401)
    expect((await daily.GET(new NextRequest(endpoint))).status).toBe(401)
   })
  }finally{await closeMarketDatabase();await pool.end()}
 }finally{
  vi.unstubAllEnvs()
  if(started)run('pg_ctl','-D',cluster,'-m','fast','-w','stop')
  if(dirname(realpathSync(dir))===root)rmSync(dir,{recursive:true,maxRetries:4,retryDelay:500})
 }
},120000)
