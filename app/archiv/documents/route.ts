import { journalText } from '@/lib/journal-text'
import { bundles } from '@/lib/journal-trade'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { pool } from '@/lib/db'

type RecordRow = {
  id:string, kind:number, date:string, recorded:string, symbol:string|null, title:string,
  subtitle:string, body:string|null, journal:Parameters<typeof journalText>[0]|null, related:string|null
}

export function GET(req?:Request){ return documents(undefined,!!req && new URL(req.url).searchParams.has('results')) }

export async function POST(request:Request){
  const q:unknown = await request.json().catch(()=>null)
  if(typeof q !== 'string' || !q.trim() || q.length > 120) return new Response(null,{status:400})
  return documents(q.trim())
}

async function documents(query?:string, results=false){
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user)return new Response(null,{status:401})
  try{
    // Only personal documents. No market data or external image requests.
    const source=`
      SELECT 'j'||j.id AS id,1 AS kind,
        to_char(j."occurredAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD') AS date,
        to_char(j."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD') AS recorded,
        t.ticker AS symbol,left(j.situation,100) AS title,
        CASE WHEN j.kind='user_note' THEN 'Persönliche Notiz' ELSE 'Assistenzinterpretation' END AS subtitle,
        ${query ? 'concat_ws(chr(10)||chr(10),j.situation,j.intention,j.action,j.thoughts,j.reflection)' : 'NULL::text'} AS body,
        't'||t.id AS related, json_build_object('situation',j.situation,'intention',j.intention,'action',j.action,'thoughts',j.thoughts,'reflection',j.reflection) AS journal
      FROM journal_entry j LEFT JOIN trade t ON t.id=j."tradeId" AND t."userId"=$1
      WHERE j."userId"=$1
      UNION ALL
      SELECT 'w'||w.id,0,w."observedOn",
        to_char(w."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD'),
        s.ticker,concat_ws(' · ',s.ticker,'Welle '||w.wave),s.name,w.note,'t'||w."tradeId",NULL
      FROM fibonacci_observation w JOIN stock s ON s.id=w."stockId" AND s."userId"=$1
      WHERE w."userId"=$1 AND w.status='abgeschlossen'
      UNION ALL
      SELECT 't'||t.id,2,to_char(t."closedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD'),
        to_char(t."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD'),
        t.ticker,t.ticker,concat_ws(' · ',p.name,'#'||t.id,coalesce(s.name,'Dokumentation'),t.status),
        coalesce(nullif(trim(t.notes),''),nullif(trim(t.strategy),''),CASE WHEN t.status='abgeschlossen' THEN 'Abgeschlossener Trade ohne Notiz' ELSE 'Archivierter Trade ohne Notiz' END),NULL,NULL
      FROM trade t LEFT JOIN portfolio p ON p.id=t."portfolioId" AND p."userId"=$1 LEFT JOIN stock s ON s.id=t."stockId" AND s."userId"=$1
      WHERE t."userId"=$1 AND (t.status='abgeschlossen' OR EXISTS (
        SELECT 1 FROM desk_trade_archive a WHERE a.owner_id=$1 AND a.trade_id=t.id
      ))
    `
    if(query){
      const {rows}=await pool.query(`
        SELECT id,kind,title,coalesce(nullif(date,''),recorded) AS day
        FROM (${source}) docs
        WHERE strpos(lower(concat_ws(' ',symbol,title,subtitle,body,date,recorded)),lower($2))>0
        ORDER BY day DESC,id LIMIT 31
      `,[session.user.id,query])
      return Response.json(rows,{headers:{'Cache-Control':'private, no-store'}})
    }
    const {rows}=await pool.query<RecordRow>(source,[session.user.id])
    const tradeKey=(row:RecordRow)=>Number((row.kind===2?row.id:row.related)?.slice(1))
    const records=results?await bundles(session.user.id,[...new Set(rows.map(tradeKey).filter(Number.isSafeInteger))]):undefined
    const links=new Map<string,string[]>()
    for(const row of rows)links.set(row.id,[])
    for(const row of rows){
      if(row.related && links.has(row.related)){
        links.get(row.id)!.push(row.related)
        links.get(row.related)!.push(row.id)
      }
    }
    const docs=rows.map(row=>{
      const fallback=!/^\d{4}-\d{2}-\d{2}$/.test(row.date)
      const date=fallback?row.recorded:row.date
      return {id:row.id,kind:row.kind,title:row.title,subtitle:[row.subtitle,records?.get(tradeKey(row))?.result].filter(Boolean).join(' · '),symbol:row.symbol||'',
        text:row.journal?journalText(row.journal):row.kind===2 && row.body && records?.has(tradeKey(row))?'Ursprüngliche Dokumentation\n'+row.body:row.body||'',date,dateLabel:(fallback?'Erfasst am ':'')+date.split('-').reverse().join('.'),
        links:links.get(row.id)}
    }).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))
    return Response.json(docs,{headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return new Response(null,{status:503})
  }
}
