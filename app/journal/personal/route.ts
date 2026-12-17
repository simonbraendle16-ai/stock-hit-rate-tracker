import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { journalEntry } from '@/lib/db/schema'
import { desc, eq, sql } from 'drizzle-orm'
import { normalizeJournalInput } from '@/lib/journal'
import { day } from '@/lib/reflection'

async function owner() {
  if (process.env.JOURNAL_REFLECTION !== '1') return null
  return (await auth.api.getSession({headers:await headers()}))?.user.id
}

export async function GET() {
  const id = await owner()
  if (!id) return new Response(null,{status:401})
  const rows = await db.select({time:journalEntry.occurredAt, lesson:journalEntry.reflection,
    kind:journalEntry.kind, tradeId:journalEntry.tradeId, situation:journalEntry.situation, intention:journalEntry.intention, action:journalEntry.action, thoughts:journalEntry.thoughts,
    // Only the three display tags belong in this projection.
    refs:sql<string[]>`jsonb_path_query_array(${journalEntry.sourceRefs},
      '$[*] ? (@ starts with "journal:theme:" || @ starts with "journal:feeling:" || @ starts with "journal:type:")')`
  }).from(journalEntry)
    .where(eq(journalEntry.userId,id))
    .orderBy(desc(journalEntry.occurredAt))
  return Response.json(rows.map(({time,lesson,refs,kind,tradeId,situation,intention,action,thoughts}) => {
    const [year,month] = day(time).split('-').map(Number)
    const field = (name:string) => (refs??[]).find(s=>s.startsWith('journal:'+name+':'))?.split(':')[2]
    const type = kind==='assistant_interpretation'?'Assistenzinterpretation':field('type') || 'Persönliche Notiz'
    const text = [...new Set([situation,intention,action,thoughts,lesson].filter(Boolean))].join('\n\n')
    return {year,month:month-1,lesson:text,tradeId,theme:field('theme'),feeling:field('feeling'),type:tradeId?type+' · #'+tradeId:type}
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
    const sourceRefs = ['theme','feeling','type'].map(k => {
      if(typeof data[k] !== 'string' || data[k].length>100) throw Error()
      return 'journal:'+k+':'+data[k]
    })
    input=normalizeJournalInput({situation:data.moment || data.summary,thoughts:data.thought,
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
