import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { afterEach, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ database: null as ReturnType<typeof drizzle> | null, userId: 'owner' }))
vi.mock('@/lib/db', () => ({ get db() { return state.database } }))
vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: async () => ({ user: { id: state.userId } }) } },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/alert-run', () => ({ runAlertCheck: vi.fn() }))
vi.mock('@/lib/plan-alert-service', () => ({ createPlanAlertsForUser: vi.fn() }))
vi.mock('@/lib/market-data/quote', () => ({ getCachedQuote: vi.fn() }))
vi.mock('@/lib/market-data/lookup', () => ({ createSymbolResolver: vi.fn() }))

import { removePendingPriceAlerts } from '@/app/actions/alerts'

afterEach(() => vi.unstubAllEnvs())

it('removes only pending alarms in the signed-in account and can be repeated', async () => {
  vi.stubEnv('TRACKER_PRICE_ALERTS', undefined)
  const pg = new PGlite()
  state.database = drizzle(pg)
  try {
    await pg.exec(`
      CREATE TABLE trade (id int PRIMARY KEY, "userId" text, "alertsEnabled" boolean);
      CREATE TABLE price_alert (id int PRIMARY KEY, "userId" text, "triggeredAt" timestamptz);
      INSERT INTO trade VALUES (1, 'owner', true), (2, 'other', true);
      INSERT INTO price_alert VALUES (1, 'owner', null), (2, 'owner', now()), (3, 'other', null);
    `)
    await expect(removePendingPriceAlerts()).resolves.toEqual({ removed: 1 })
    await expect(removePendingPriceAlerts()).resolves.toEqual({ removed: 0 })
    expect((await pg.query('SELECT id FROM price_alert ORDER BY id')).rows).toEqual([{ id: 2 }, { id: 3 }])
    expect((await pg.query('SELECT id, "alertsEnabled" FROM trade ORDER BY id')).rows).toEqual([
      { id: 1, alertsEnabled: false },
      { id: 2, alertsEnabled: true },
    ])
  } finally {
    await pg.close()
    state.database = null
  }
})
