import { afterEach, expect, it, vi } from 'vitest'
import { day } from './reflection'
import { saveMood } from '@/app/journal/rueckblick/actions'

const { query, session } = vi.hoisted(() => ({ query: vi.fn(), session: vi.fn() }))
vi.mock('@/lib/market-data/database', () => ({ projectBPool: () => ({query}) }))
vi.mock('@/lib/auth', () => ({ auth: { api: {getSession:session} } }))
vi.mock('next/headers', () => ({headers:async () => ({})}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})
it('blocks disabled, anonymous, stale and invalid writes', async () => {
  vi.stubEnv('JOURNAL_REFLECTION','0')
  expect(await saveMood(day(),0,['focused'])).toBe('invalid')
  vi.stubEnv('JOURNAL_REFLECTION','1')
  expect(await saveMood(day(),0,['focused'])).toBe('invalid')
  session.mockResolvedValue({user:{id:'a'}})
  expect(await saveMood('2000-01-01',0,['focused'])).toBe('invalid')
  expect(await saveMood(day(),0,[])).toBe('invalid')
  expect(await saveMood(day(),1,['unknown'])).toBe('invalid')
  expect(query).not.toHaveBeenCalled()
})
it('uses session ownership and handles a stale editor without retry', async () => {
  vi.stubEnv('JOURNAL_REFLECTION','1')
  session.mockResolvedValueOnce({user:{id:'a'}}).mockResolvedValue({user:{id:'b'}})
  query.mockResolvedValueOnce({rowCount:1}).mockResolvedValueOnce({rowCount:1}).mockResolvedValue({rowCount:0})
  expect(await saveMood(day(),0,['focused'])).toBe('ok')
  expect(query.mock.calls[0][1]).toEqual(['a',day(),['focused'],0,[6],undefined])
  expect(await saveMood(day(),2,[])).toBe('ok')
  expect(query.mock.calls[1][1]).toEqual(['b',day(),[],2,[],undefined])
  expect(await saveMood(day(),2,['low'])).toBe('conflict')
  expect(query).toHaveBeenCalledTimes(3)
})
