import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, test, vi } from 'vitest'
import { journalDirectory } from './journal-directory'

const pg = new PGlite()
const database = drizzle(pg)
vi.mock('@/lib/db', () => ({ get db() { return database } }))

test('directory keeps old references selectable and scopes every lookup to the owner', async () => {
  try {
    await pg.exec(`
      CREATE TABLE trade (id int, "userId" text, ticker text, status text, "createdAt" timestamp);
      CREATE TABLE journal_entry (id uuid, "userId" text, "tradeId" int, "occurredAt" timestamp,
        kind text, situation text, intention text, action text, thoughts text, reflection text,
        "ruleRef" text, "sourceRefs" jsonb, version int, "createdAt" timestamp, "updatedAt" timestamp);
      CREATE TABLE insight (id uuid, "userId" text, statement text, area text, status text,
        "evidenceRefs" jsonb, "counterEvidenceRefs" jsonb, limits text, proposal text, version int,
        "createdAt" timestamp, "updatedAt" timestamp);
      INSERT INTO trade SELECT i,'a','ABC','old',timestamp '2025-01-01'+i*interval '1 day' FROM generate_series(1,205) i;
      INSERT INTO trade VALUES(206,'b','ABC','private',now());
      INSERT INTO journal_entry SELECT md5(i::text)::uuid,'a',i,timestamp '2025-01-01'+i*interval '1 day',
        'user_note','Note '||i||repeat('x',110) FROM generate_series(1,105) i;
      INSERT INTO journal_entry VALUES(md5('b')::uuid,'b',206,now(),'user_note','private');
      INSERT INTO insight VALUES(md5('b')::uuid,'b','private');
    `)
    await pg.exec("UPDATE journal_entry SET thoughts='Ruhe'||chr(10)||chr(10)||situation||chr(10)||chr(10)||'Ruhe' WHERE \"tradeId\"=1")
    expect((await journalDirectory('a',1)).entries[0].thoughts).toBe('Ruhe')
    const all = await journalDirectory('a')
    expect(all.entries).toHaveLength(100)
    expect(all.trades).toHaveLength(205)
    expect(all.trades.at(-1)?.id).toBe(1)
    expect(all.notes).toHaveLength(105)
    expect(all.notes.at(-1)?.situation.length).toBe(100)
    expect(all.insights).toEqual([])
    const oldest = all.notes.at(-1)!
    expect(all.entries.some(e => e.id === oldest.id)).toBe(false)
    expect((await journalDirectory('a',1)).entries.map(e=>e.id)).toEqual([oldest.id])
    expect((await journalDirectory('a',undefined,oldest.id)).entries[0].situation.length).toBeGreaterThan(100)
    expect((await journalDirectory('b',undefined,oldest.id)).entries).toEqual([])
    expect((await journalDirectory('a',206)).entries).toEqual([])
    expect((await journalDirectory('a',2,oldest.id)).entries).toEqual([])
    if (process.env.BENCH_JOURNAL === '1') {
      await pg.exec(`
        CREATE INDEX ON journal_entry ("userId","occurredAt");
        CREATE INDEX ON journal_entry ("userId","tradeId");
        INSERT INTO journal_entry SELECT md5(i::text)::uuid,'a',1,now(),
          'user_note','Text '||i||repeat('x',1000) FROM generate_series(106,5000) i;
        ANALYZE journal_entry;
      `)
      const times: number[] = []
      for (let trial = 0; trial <= 20; trial++) {
        const start = performance.now()
        const result = await journalDirectory('a')
        const elapsed = performance.now() - start
        expect(result.entries).toHaveLength(100)
        expect(result.notes).toHaveLength(5000)
        if (!trial) console.log('Initial ms / JSON bytes', elapsed, Buffer.byteLength(JSON.stringify(result)))
        else times.push(elapsed)
      }
      times.sort((a,b) => a-b)
      console.log('Directory median / p95 ms', (times[9]+times[10])/2, times[18])
    }
  } finally { await pg.close() }
}, 30000)
