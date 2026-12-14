import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { getStocksWithStats } from '@/app/actions/stocks'
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return new Response(null, { status: 401 })
  const stocks = await getStocksWithStats()
  return Response.json(stocks.map(({id,name,ticker,market,watchlistSection})=>
    ({id,name,ticker,market,section:watchlistSection || market})),
    {headers:{'Cache-Control':'private, no-store'}})
}
