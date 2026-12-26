import { displayEntry } from '@/lib/journal-text'
import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { journalEntry, trade, insight } from '@/lib/db/schema'

// Server-side only. The page supplies the owner from its authenticated session.
export async function journalDirectory(owner: string, tradeId?: number, note?: string) {
  const order = [desc(journalEntry.occurredAt), desc(journalEntry.createdAt), desc(journalEntry.id)]
  const scope = eq(journalEntry.userId, owner)
  const [entries, notes, trades, insights] = await Promise.all([
    db.select().from(journalEntry).where(and(scope,
      tradeId === undefined ? undefined : eq(journalEntry.tradeId, tradeId),
      note === undefined ? undefined : eq(journalEntry.id, note)
    )).orderBy(...order).limit(tradeId===undefined?100:2147483647),
    db.select({ id: journalEntry.id, tradeId: journalEntry.tradeId,
      situation: sql<string>`left(${journalEntry.situation}, 100)` })
      .from(journalEntry).where(scope).orderBy(...order),
    db.select({ id: trade.id, ticker: trade.ticker, status: trade.status })
      .from(trade).where(eq(trade.userId, owner)).orderBy(desc(trade.createdAt), desc(trade.id)),
    db.select().from(insight).where(eq(insight.userId, owner))
      .orderBy(desc(insight.updatedAt), desc(insight.id)).limit(tradeId===undefined?100:2147483647),
  ])
  return { entries:entries.map(displayEntry), notes, trades, insights }
}
