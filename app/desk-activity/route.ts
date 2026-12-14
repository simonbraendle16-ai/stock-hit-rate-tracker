import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { pool } from '@/lib/db'
import { day, shift, monthKey } from '@/lib/reflection'

export async function GET(request: Request) {
  const session = await auth.api.getSession({headers:await headers()})
  if (!session?.user) return new Response(null,{status:401})
  const key = monthKey(new URL(request.url).searchParams.get('month'), day())
  const [year,month] = key.split('-').map(Number)
  const labels = ['Trades erfasst','Welleneinträge','Journalnotizen']
  const counts = Array.from({length:new Date(Date.UTC(year,month,0)).getUTCDate()},()=>[0,0,0])
  try {
    // Only the three fixed table names below can appear in the query.
    const fragments=['trade','fibonacci_observation','journal_entry'].map((table,index)=>
      `SELECT ${index} AS category,
       extract(day FROM "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin')::int AS d,
       count(*)::int AS n FROM "${table}"
       WHERE "userId"=$1
       AND "createdAt" >= ($2::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       AND "createdAt" < ($3::date::timestamp AT TIME ZONE 'Europe/Berlin' AT TIME ZONE 'UTC')
       GROUP BY 2`)
    const {rows}=await pool.query<{category:number,d:number,n:number}>(fragments.join(' UNION ALL '),
      [session.user.id,key+'-01',shift(key,1)+'-01'])
    for(const row of rows) counts[row.d-1][row.category]=row.n
    return Response.json({year,month,labels,counts},{headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return new Response(null,{status:503})
  }
}
