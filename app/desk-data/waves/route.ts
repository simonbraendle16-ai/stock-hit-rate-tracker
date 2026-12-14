import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { getFibonacciData } from '@/app/actions/fibonacci'
import { day } from '@/lib/reflection'

export async function GET(request: Request){
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user)return new Response(null,{status:401})
  const { observations } = await getFibonacciData()
  const current = day().slice(0,4)
  const years = [...new Set([current,...observations.map(o=>o.observedOn.slice(0,4)).filter(y=>/^\d{4}$/.test(y))])].sort().reverse()
  const requested = new URL(request.url).searchParams.get('year')
  const year = requested && years.includes(requested) ? requested : years.find(y=>observations.some(o=>o.observedOn.startsWith(y+'-'))) ?? current
  const months = Array<number>(12).fill(0)
  const matrices = months.map(()=>Array.from({length:3},()=>[0,0,0]))
  const parents = new Set(observations.map(o=>o.evidence?.parentId).filter(Boolean))
  for(const o of observations){
    if (!o.observedOn.startsWith(year+'-')) continue
    const month = Number(o.observedOn.slice(5,7))-1
    if(!matrices[month]) continue
    const kind = o.measurementKind==='retracement'?0:o.measurementKind==='expansion'?1:2
    const level = o.evidence?.parentId?1:parents.has(o.id)?0:2
    months[month]++
    matrices[month][kind][level]++
  }
  return Response.json({year,years,months,matrices},{headers:{'Cache-Control':'private, no-store'}})
}
