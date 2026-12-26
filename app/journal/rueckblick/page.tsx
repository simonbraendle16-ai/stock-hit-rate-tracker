import { displayEntry } from '@/lib/journal-text'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { pool } from '@/lib/db'
import { projectBPool } from '@/lib/market-data/database'
import { day, monthKey, shift, validSelection, type Entry } from '@/lib/reflection'
import { Reflection, type Note } from './reflection'
import { saveMood } from './actions'

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await headers()
  if (process.env.JOURNAL_REFLECTION !== '1') notFound()
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  const params = await searchParams
  const today = day()
  const month = monthKey(params.month, today)
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 160) : ''
  const page = typeof params.page === 'string' && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1
  const scope = [session.user.id, month + '-01', shift(month, 1) + '-01']
  const [history, notes, overview, topics] = await Promise.allSettled([
    Promise.resolve().then(() => projectBPool().query<Entry>(
      `SELECT to_char(local_day,'YYYY-MM-DD') AS date, states, revision FROM journal_mood_day
       WHERE user_id=$1 AND local_day >= $2::date AND local_day < $3::date ORDER BY local_day DESC`, scope)),
    pool.query<Note>(
      `SELECT id, to_char("occurredAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin','DD.MM.YYYY') AS date,
       situation, intention, action, thoughts, reflection FROM journal_entry
       WHERE "userId"=$1 AND "tradeId" IS NULL AND kind='user_note'
       AND "occurredAt" >= ($2::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       AND "occurredAt" < ($3::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       AND strpos(lower(concat_ws(' ', situation,intention,action,thoughts,reflection)),lower($4::text)) > 0
       ORDER BY "occurredAt" DESC, id DESC LIMIT 25 OFFSET $5`, [...scope,q,(page-1)*24]),
    pool.query<{month:string, count:number, thoughts:string[] | null}>(
      `SELECT to_char("occurredAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin','YYYY-MM') AS month,
        count(*)::int AS count,
        (array_agg(reflection ORDER BY "occurredAt" DESC,id DESC)
          FILTER (WHERE nullif(trim(reflection),'') IS NOT NULL))[1:12] AS thoughts
       FROM journal_entry WHERE "userId"=$1 AND "tradeId" IS NULL AND kind='user_note'
       AND "occurredAt" >= ($2::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       AND "occurredAt" < ($3::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       GROUP BY 1`,[session.user.id,month.slice(0,4)+'-01-01',String(Number(month.slice(0,4))+1)+'-01-01']),
    pool.query<{label:string, count:number}>(
      `SELECT lower(tag[1]) AS label, count(DISTINCT id)::int AS count
       FROM journal_entry CROSS JOIN LATERAL
         regexp_matches(concat_ws(' ',situation,thoughts,reflection),'(?:^|[[:space:]])#([[:alnum:]_]{2,40})','g') AS tag
       WHERE "userId"=$1 AND "tradeId" IS NULL AND kind='user_note'
       AND "occurredAt" >= ($2::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       AND "occurredAt" < ($3::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       GROUP BY 1 HAVING count(DISTINCT id)>1 ORDER BY 2 DESC,1 LIMIT 8`,scope),
  ])
  const rows = history.status === 'fulfilled' && history.value.rows.every(r => validSelection(r.states))
    ? history.value.rows : null
  return <Reflection key={JSON.stringify([session.user.id, today, month, page, q, rows])}
    today={today} month={month} page={page} q={q} rows={rows} save={saveMood}
    topics={topics.status === 'fulfilled' ? topics.value.rows : null}
    overview={overview.status === 'fulfilled' ? overview.value.rows : null}
    notes={notes.status === 'fulfilled' ? notes.value.rows.map(displayEntry) : null} />
}
