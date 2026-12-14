import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { listTrades } from '@/app/actions/trades'
import { day } from '@/lib/reflection'

export async function GET(){
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user)return new Response(null,{status:401})
  const rows = await listTrades()
  return Response.json({rows:rows.map(t=>({
    id:t.id, symbol:t.ticker, date:day(t.createdAt), note:t.notes ?? '', why:t.strategy ?? ''
  }))},{headers:{'Cache-Control':'private, no-store'}})
}
