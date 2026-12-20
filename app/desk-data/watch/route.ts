import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { getStocksWithStats } from '@/app/actions/stocks'
import { pool } from '@/lib/db'
import { validLayout,sameInstruments,lockLayout,lockStocks,updateStocks,updateLayout } from '@/lib/watchlist-layout'

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})

export async function GET() {
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user) return new Response(null,{status:401})
  const result=await pool.query<{titles:string[],parents:Record<string,string>,revision:number}>(
    'SELECT titles,parents,revision FROM watchlist_layout WHERE "userId"=$1',[session.user.id]
  ).catch(error=>{if(error.code==='42P01') return null; throw error})
  const {titles,parents={},revision}=result?.rows[0]??{titles:[],revision:0}
  const stocks=await getStocksWithStats()
  // Keep the familiar order until the first manual edit. Append new stocks afterwards.
  if(revision) stocks.sort((a,b)=>(a.sortOrder||Infinity)-(b.sortOrder||Infinity))
  const items=stocks.map(({id,name,ticker,market,watchlistSection})=>
    ({id,name,ticker,market,section:watchlistSection||market}))
  return json({items,titles,parents,revision,editable:result!==null})
}

export async function PATCH(request:Request) {
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user) return new Response(null,{status:401})
  if(request.headers.get('sec-fetch-site')!=='same-origin' ||
    request.headers.get('content-type')?.split(';')[0]!=='application/json') return json({},403)
  const body: {revision:number,before:unknown,groups:unknown}|null=await request.json().catch(()=>null)
  if(!body || !Number.isSafeInteger(body.revision) || !validLayout(body.before) || !validLayout(body.groups))
    return json({},400)
  const owner=session.user.id
  const before=body.before, groups=body.groups, revision=body.revision
  const client=await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('INSERT INTO watchlist_layout ("userId") VALUES ($1) ON CONFLICT DO NOTHING',[owner])
    const locked=await client.query(lockLayout,[owner])
    const current=await client.query(lockStocks,[owner])
    const previous=locked.rows[0].parents
    const oldLinks=before.filter(g=>g.parent)
    if(oldLinks.length!==Object.keys(previous).length||oldLinks.some(g=>previous[g.title]!==g.parent)||
       locked.rows[0].revision!==revision || !sameInstruments(before,current.rows,true) ||
       !sameInstruments(groups,current.rows,false)){
      await client.query('ROLLBACK')
      return json({},409)
    }
    const ordered=groups.flatMap(g=>g.ids.map(id=>({id,title:g.title}))).map((s,i)=>({...s,pos:i+1}))
    const saved=await client.query(updateStocks,[owner,JSON.stringify(ordered)])
    const titles=groups.map(g=>g.title)
    const parents=Object.fromEntries(groups.filter(g=>g.parent).map(g=>[g.title,g.parent]))
    const result=await client.query(updateLayout,[owner,titles,JSON.stringify(parents)])
    if(!sameInstruments(groups,saved.rows,true) || saved.rows.some(s=>ordered[s.pos-1]?.id!==s.id) ||
      JSON.stringify(result.rows[0].titles)!==JSON.stringify(titles)) throw Error('Watchlist verification failed')
    await client.query('COMMIT')
    return json({revision:result.rows[0].revision})
  } catch {
    await client.query('ROLLBACK')
    return json({},503)
  } finally { client.release() }
}