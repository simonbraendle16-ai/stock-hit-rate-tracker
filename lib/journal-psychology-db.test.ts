import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, test, vi } from 'vitest'
import { GET, POST } from '@/app/journal/personal/route'

const client = new PGlite()
let owner = 'test'
vi.mock('@/lib/db', () => ({
  get db() {
    return drizzle(client)
  },
}))
vi.mock('next/headers', () => ({ headers: async () => ({}) }))
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: async () => ({ user: { id: owner } }) } } }))

test('journal persists separate reactions and keeps legacy notes unclassified and private', async () => {
  vi.stubEnv('JOURNAL_REFLECTION', '1')
  try {
    await client.exec(`CREATE TABLE journal_entry(
      id uuid default gen_random_uuid(), "userId" text, "tradeId" integer, "occurredAt" timestamp,
      kind text, situation text, intention text, action text, thoughts text, reflection text,
      "ruleRef" text, "sourceRefs" jsonb, version int, "createdAt" timestamp, "updatedAt" timestamp)`)
    const url = 'http://localhost/journal/personal'
    const post = (psychology?: object) =>
      POST(
        new Request(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
          body: JSON.stringify({ theme: 'Geduld', feeling: 'Ruhig', type: '', summary: 'Probe', psychology }),
        }),
      )
    const read = async () => (await GET(new Request(url))).json()
    const psych = { a: { 1: [14], 2: [3, 7] }, s: [0, 5] }
    expect((await post()).status).toBe(201)
    expect((await post(psych)).status).toBe(201)
    expect((await post({ a: { 1: [0, 3] }, s: [] })).status).toBe(400)
    expect(await read()).toMatchObject([{ psychology: psych, day: expect.any(Number) }, { theme: 'Geduld' }])
    expect((await read())[1].psychology).toBeUndefined()
    owner = 'other'
    expect(await read()).toEqual([])
  } finally {
    vi.unstubAllEnvs()
    await client.close()
  }
}, 20000)
