import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { DeskDialog } from '@/components/desk-dialog'
import { JournalWorkspace } from '@/components/journal-workspace'
import { listInsights, listJournalEntries, listOwnTradesForJournal } from '@/app/actions/journal'

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ tradeId?: string, entries?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  const params = await searchParams
  const tradeId = params.tradeId && /^[1-9]\d*$/.test(params.tradeId) ? Number(params.tradeId) : undefined
  const journal = <iframe title="Mein Journal" src="/journal-design/index.html" className="fixed inset-0 h-dvh w-full border-0 bg-black" />
  if (!tradeId && params.entries !== '1') return journal
  const [entries, insights, trades] = await Promise.all([
    listJournalEntries(),
    listInsights(),
    listOwnTradesForJournal(),
  ])

  return <>{journal}<DeskDialog title="Journaleinträge" back="/journal">
        <JournalWorkspace
          initialTradeId={tradeId ?? null}
          trades={trades.map((t) => ({ id: t.id, ticker: t.ticker, status: t.status }))}
          entries={entries.map((e) => ({ ...e, occurredAt: e.occurredAt.toISOString(), createdAt: e.createdAt.toISOString(), updatedAt: e.updatedAt.toISOString() }))}
          insights={insights.map((i) => ({ ...i, createdAt: i.createdAt.toISOString(), updatedAt: i.updatedAt.toISOString() }))}
        />
  </DeskDialog></>
}
