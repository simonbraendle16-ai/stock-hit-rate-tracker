import { db } from '@/lib/db'
import { fibonacciObservation as wave } from '@/lib/db/schema'
import { and, eq, desc } from 'drizzle-orm'
import { bundles } from '@/lib/journal-trade'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { DeskDialog } from '@/components/desk-dialog'
import { JournalWorkspace } from '@/components/journal-workspace'
import { journalDirectory } from '@/lib/journal-directory'

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ tradeId?: string, write?: string, entries?: string, note?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  const params = await searchParams
  const tradeId = params.tradeId && /^[1-9]\d*$/.test(params.tradeId) ? Number(params.tradeId) : undefined
  const write = params.write && /^[1-9]\d{0,9}$/.test(params.write) ? Number(params.write) : null
  const journal = <iframe title="Mein Journal" src={'/journal-design/index.html'+(write?'?write='+write:'')} className="fixed inset-0 h-dvh w-full border-0 bg-black" />
  if (!tradeId && params.entries !== '1') return journal
  if (tradeId !== undefined && (!Number.isSafeInteger(tradeId) || tradeId > 2147483647)) notFound()
  const note = params.note
  if (note !== undefined && (typeof note !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(note))) notFound()
  const { entries, insights, trades, notes } = await journalDirectory(session.user.id, tradeId, note)
  if (tradeId !== undefined && !trades.some(t => t.id === tradeId)) notFound()
  if (note && !entries.length) notFound()
  const record = tradeId ? (await bundles(session.user.id,[tradeId])).get(tradeId) : undefined
  const t = record?.t
  const waves = t ? await db.select({id:wave.id,name:wave.wave,date:wave.observedOn,timeframe:wave.timeframe,note:wave.note,status:wave.status})
    .from(wave).where(and(eq(wave.userId,session.user.id),eq(wave.tradeId,t.id))).orderBy(desc(wave.observedOn)) : []
  return <>{journal}<DeskDialog title={tradeId ? 'Trade-Akte #'+tradeId : 'Journaleinträge'} back="/journal">
        {record && t && <section className="panel mb-5 space-y-3 break-words p-4 text-sm">
          <h2 className="font-heading text-lg font-semibold">{record.label}</h2>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground">
            <span>{t.status}</span>
            <span>{t.openedAt?'Einstieg':'Plan'} · {t.entryPrice} {t.openedAt?.toLocaleDateString('de-DE',{timeZone:'Europe/Berlin'})}</span>
            {t.closedAt && <span>Ausstieg · {t.actualExitPrice ?? t.externalSource?.execution?.closePrice} {t.closedAt.toLocaleDateString('de-DE',{timeZone:'Europe/Berlin'})}</span>}
          </div>
          {!!waves.length && <details><summary>Wellen · {waves.length}</summary>{waves.map(w=><p key={w.id} className="mt-2">{[w.date,'Welle '+w.name,w.timeframe,w.status,w.note].filter(Boolean).join(' · ')}</p>)}</details>}
          {t.strategy && <p className="whitespace-pre-wrap">{t.strategy}</p>}
          {t.notes && <details><summary>Ursprüngliche Trade-Notiz</summary><p className="whitespace-pre-wrap">{t.notes}</p></details>}
          {!!record.history.length && <details><summary>Verlauf · {record.history.length}</summary>
            {record.history.map(e=><p key={e.id} className="mt-2">{[e.at.toLocaleString('de-DE',{timeZone:'Europe/Berlin'}),e.type.replaceAll('_',' '),e.quantity,e.price,e.note].filter(x=>x!=null).join(' · ')}</p>)}</details>}
          <div className="flex flex-wrap gap-4 text-primary">
            <a href={'/trades/'+t.id}>Trade und Belege ↗</a>
            <a href={'/journal?write='+t.id}>Journal schreiben ↗</a>
          </div>
        </section>}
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
