import { AddStockDialog } from '@/components/add-stock-dialog'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function DeskPage({searchParams}:{searchParams:Promise<{add?:string}>}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  return <><iframe title="Watchlist" src="/desk/2.html" className="fixed inset-0 h-dvh w-full border-0 bg-black" />{(await searchParams).add==='1' && <AddStockDialog desk />}</>
}
