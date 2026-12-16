import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { DeskDialog } from '@/components/desk-dialog'
import { JournalWorkspace } from '@/components/journal-workspace'
import { journalDirectory } from '@/lib/journal-directory'

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ tradeId?: string, entries?: string, note?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  const params = await searchParams
  const tradeId = params.tradeId && /^[1-9]\d*$/.test(params.tradeId) ? Number(params.tradeId) : undefined
  const journal = <iframe title="Mein Journal" src="/journal-design/index.html" className="fixed inset-0 h-dvh w-full border-0 bg-black" />
  if (!tradeId && params.entries !== '1') return journal
  if (tradeId !== undefined && (!Number.isSafeInteger(tradeId) || tradeId > 2147483647)) notFound()
  const note = params.note
  if (note !== undefined && (typeof note !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(note))) notFound()
  const { entries, insights, trades, notes } = await journalDirectory(session.user.id, tradeId, note)
  if (tradeId !== undefined && !trades.some(t => t.id === tradeId)) notFound()
  if (note && !entries.length) notFound()
  return <>{journal}<DeskDialog title="Journaleinträge" back="/journal">
        <JournalWorkspace
          initialTradeId={tradeId ?? null}
          trades={trades}
          notes={notes}
          selectedNote={note}
          entries={entries.map((e) => ({ ...e, occurredAt: e.occurredAt.toISOString(), createdAt: e.createdAt.toISOString(), updatedAt: e.updatedAt.toISOString() }))}
          insights={insights.map((i) => ({ ...i, createdAt: i.createdAt.toISOString(), updatedAt: i.updatedAt.toISOString() }))}
        />
  </DeskDialog></>
}
