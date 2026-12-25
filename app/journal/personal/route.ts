import { bundles } from '@/lib/journal-trade'
import { psychologyRef, readPsychology } from '@/lib/journal-psychology'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { journalEntry, portfolio, trade } from '@/lib/db/schema'
import { and, desc, eq, sql } from 'drizzle-orm'
import { normalizeJournalInput } from '@/lib/journal'
import { day } from '@/lib/reflection'

async function owner() {
  if (process.env.JOURNAL_REFLECTION !== '1') return null
  return (await auth.api.getSession({headers:await headers()}))?.user.id
}

export async function GET(req?: Request) {
  const id = await owner()
  if (!id) return new Response(null,{status:401})
  if (req && new URL(req.url).searchParams.get('trades') === '1') {
    const options = await db.select({id: trade.id,ticker:trade.ticker,depot:portfolio.name,status:trade.status,
      opened:trade.openedAt,closed:trade.closedAt,created:trade.createdAt}).from(trade)
      .leftJoin(portfolio,and(eq(portfolio.id,trade.portfolioId),eq(portfolio.userId,id)))
      .where(eq(trade.userId,id)).orderBy(desc(trade.id))
    const results = new URL(req.url).searchParams.has('results') ? await bundles(id,options.map(t=>t.id)) : undefined
    return Response.json(options.map(t=>({id:t.id,label:[
      '#'+t.id,t.depot,t.ticker,t.status,t.status==='abgeschlossen'?results?.get(t.id)?.result:undefined,...new Set([day(t.opened??t.created),...(t.closed?[day(t.closed)]:[])].map(d=>d.split('-').reverse().join('.')))
    ].filter(Boolean).join(' · ')})),{headers:{'Cache-Control':'private, no-store'}})
  }
  const rows = await db.select({time:journalEntry.occurredAt, lesson:journalEntry.reflection,
    kind:journalEntry.kind, tradeId:journalEntry.tradeId, situation:journalEntry.situation, intention:journalEntry.intention, action:journalEntry.action, thoughts:journalEntry.thoughts,
    // Only the journal display tags and versioned associations belong in this projection.
    refs:sql<string[]>`jsonb_path_query_array(${journalEntry.sourceRefs},
      '$[*] ? (@ starts with "journal:theme:" || @ starts with "journal:feeling:" || @ starts with "journal:type:" || @ starts with "journal:psych:v1:")')`
  }).from(journalEntry)
    .where(eq(journalEntry.userId,id))
    .orderBy(desc(journalEntry.occurredAt))
  const records = req && new URL(req.url).searchParams.has('results')
    ? await bundles(id,[...new Set(rows.flatMap(r=>r.tradeId?[r.tradeId]:[]))]) : undefined
  return Response.json(rows.map(({time,lesson,refs,kind,tradeId,situation,intention,action,thoughts}) => {
    const [year,month] = day(time).split('-').map(Number)
    const field = (name:string) => (refs??[]).find(s=>s.startsWith('journal:'+name+':'))?.split(':')[2]
    const type = kind==='assistant_interpretation'?'Assistenzinterpretation':field('type') || 'Persönliche Notiz'
    const text = [...new Set([situation,intention,action,thoughts,lesson].filter(Boolean))].join('\n\n')
    return {tradeLabel:tradeId?records?.get(tradeId)?.label:undefined,date:time,psychology:readPsychology(refs ?? []),day:Number(day(time).slice(-2)),year,month:month-1,summary:text,
      lesson:['Erkenntnis','Wichtiger Gedanke','Grundüberzeugung'].includes(type) ? lesson?.trim() || '' : '',
      category:type,tradeId,theme:field('theme'),feeling:field('feeling'),type:tradeId?type+' · #'+tradeId:type}
  }),{headers:{'Cache-Control':'private, no-store'}})
}

export async function POST(req: Request) {
  const id = await owner()
  if (!id) return new Response(null,{status:401})
  if (req.headers.get('sec-fetch-site') !== 'same-origin' ||
      req.headers.get('content-type') !== 'application/json') return new Response(null,{status:403})
  let input
  try {
    const data = await req.json()
    if(data.tradeId != null){
      if(!Number.isSafeInteger(data.tradeId)||data.tradeId<1||data.tradeId>2147483647) throw Error()
      const [owned]=await db.select({id:trade.id}).from(trade)
        .where(and(eq(trade.userId,id),eq(trade.id,data.tradeId))).limit(1)
      if(!owned) return new Response(null,{status:404})
    }
    const sourceRefs = ['theme','feeling','type'].map(k => {
      if(typeof data[k] !== 'string' || data[k].length>100) throw Error()
      return 'journal:'+k+':'+data[k]
    })
    if (data.psychology !== undefined) sourceRefs.push(psychologyRef(data.psychology))
    input=normalizeJournalInput({tradeId:data.tradeId,situation:data.moment || data.summary,thoughts:data.thought,
      reflection:data.lesson,sourceRefs})
    if(typeof data.summary !== 'string' || !data.summary.trim() || data.summary.length>4000) throw Error()
    if(data.moment && data.summary!==data.moment) {
      input.thoughts=[input.thoughts,data.summary].filter(Boolean).join('\n\n')
      if(input.thoughts.length>8000) throw Error()
    }
  } catch {return new Response(null,{status:400})}
  await db.insert(journalEntry).values({...input,userId:id})
  return new Response(null,{status:201})
}
