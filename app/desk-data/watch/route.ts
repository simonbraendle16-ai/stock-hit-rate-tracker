import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { getStocksWithStats } from '@/app/actions/stocks'
export async function GET() {
  const stocks = await getStocksWithStats()
  return Response.json(stocks.map(({id,name,ticker,market,watchlistSection})=>
    ({id,name,ticker,market,section:watchlistSection || market})),
    {headers:{'Cache-Control':'private, no-store'}})
}
