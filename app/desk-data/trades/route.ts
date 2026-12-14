import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { day } from '@/lib/reflection'
import { db } from '@/lib/db'
import { portfolio, trade } from '@/lib/db/schema'
import { eq, desc } from 'drizzle-orm'
import { tradeScopeWhere } from '@/lib/portfolio-context'

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return new Response(null, {status:401})
  const owner = session.user.id
  const accounts = await db.select({id:portfolio.id, name:portfolio.name, kind:portfolio.kind})
    .from(portfolio).where(eq(portfolio.userId,owner))
  const rows = await db.select({
    id:trade.id, portfolioId:trade.portfolioId, symbol:trade.ticker, time:trade.createdAt,
    note:trade.notes, why:trade.strategy, status:trade.status
  }).from(trade).where(tradeScopeWhere(owner,accounts.map(a=>a.id))).orderBy(desc(trade.createdAt))
  return Response.json({accounts, rows:rows.map(({time,note,why,...t})=>({
    ...t, date:day(time), note:note??'', why:why??''
  }))},{headers:{'Cache-Control':'private, no-store'}})
}
