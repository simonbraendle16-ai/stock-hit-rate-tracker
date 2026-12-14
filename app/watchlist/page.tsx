import { DeskDialog } from '@/components/desk-dialog'
import { getStocksWithStats } from '@/app/actions/stocks'
import { getInstrumentCards } from '@/app/actions/instruments'
import { getSettings } from '@/app/actions/settings'
import { WatchlistGrid } from '@/components/watchlist/watchlist-grid'
import { AddStockDialog } from '@/components/add-stock-dialog'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function DeskPage({searchParams}:{searchParams:Promise<{add?:string, manage?:string}>}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  const desk = <iframe title="Watchlist" src="/desk/2.html" className="fixed inset-0 h-dvh w-full border-0 bg-black" />
  if ((await searchParams).manage==='1'){
    const [stocks,instruments,settings]=await Promise.all([getStocksWithStats(),getInstrumentCards(),getSettings()])
    return <>{desk}<DeskDialog title="Instrumente verwalten" back="/watchlist">
      <WatchlistGrid stocks={stocks} cards={instruments.cards} cardQuotes={instruments.quotes}
        entries={instruments.entries} currency={settings.currency} jetzt={new Date().toISOString()} />
    </DeskDialog></>
  }
  return <>{desk}{(await searchParams).add==='1' && <AddStockDialog desk />}</>
}
