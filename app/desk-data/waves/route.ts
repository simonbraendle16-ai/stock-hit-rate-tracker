import {waveScope} from '@/lib/wave-sharing'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { fibonacciObservation as observation, stock } from '@/lib/db/schema'
import { and, eq, sql } from 'drizzle-orm'
import { deskWave } from '@/lib/desk-waves'
import { DURATION_CLASSES, RESEARCH_WAVES } from '@/lib/fibonacci-catalogue'
import { day } from '@/lib/reflection'

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return new Response(null, { status: 401 })
  const owner = session.user.id

  const observations = await db
    .select({
      ticker: stock.ticker,
      market: stock.market,
      section: sql<string|null>`case when exists(select 1 from desk_wave_pair where host_id=${owner} or guest_id=${owner}) then null else ${stock.watchlistSection} end`,
      wave: observation.wave,
      degree: observation.degree,
      timeframe: observation.timeframe,
      evidence: observation.evidence,
      status: observation.status,
      structure: observation.structure,
      id: observation.id,
      observedOn: observation.observedOn,
      measurementKind: observation.measurementKind,
      parentId: sql<string | null>`${observation.evidence} ->> 'parentId'`,
    })
    .from(observation)
    .innerJoin(stock, and(eq(stock.id, observation.stockId), eq(stock.userId, observation.userId)))
    .where(waveScope(owner))
    .orderBy(sql`${observation.observedOn} desc`)
  const current = day().slice(0, 4)
  const years = [
    ...new Set([
      current,
      ...observations.map((o) => o.observedOn.slice(0, 4)).filter((y) => /^\d{4}$/.test(y)),
    ]),
  ]
    .sort()
    .reverse()
  const requested = new URL(request.url).searchParams.get('year')
  const year =
    requested && years.includes(requested)
      ? requested
      : (years.find((y) => observations.some((o) => o.observedOn.startsWith(y + '-'))) ?? current)
  const months = Array<number>(12).fill(0)
  const matrices = months.map(() => Array.from({ length: 3 }, () => [0, 0, 0]))
  const parents = new Set(observations.map((o) => o.parentId).filter(Boolean))
  for (const o of observations) {
    if (!o.observedOn.startsWith(year + '-')) continue
    const month = Number(o.observedOn.slice(5, 7)) - 1
    if (!matrices[month]) continue
    const kind = o.measurementKind === 'retracement' ? 0 : o.measurementKind === 'expansion' ? 1 : 2
    const level = o.parentId ? 1 : parents.has(o.id) ? 0 : 2
    months[month]++
    matrices[month][kind][level]++
  }
  return Response.json(
    {
      year,
      years,
      months,
      matrices,
      rows: observations.map(deskWave),
      waves: RESEARCH_WAVES,
      durations: DURATION_CLASSES.map((c) => c[1]),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
