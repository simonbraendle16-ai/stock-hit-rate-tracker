import { expect, it } from 'vitest'
import { day, monthKey, shift, summarize, validSelection } from './reflection'

it('uses Berlin calendar days in summer and winter', () => {
  expect(day(new Date('2026-03-29T22:00Z'))).toBe('2026-03-30')
  expect(day(new Date('2026-10-25T22:59Z'))).toBe('2026-10-25')
  expect(day(new Date('2026-12-31T23:00Z'))).toBe('2027-01-01')
})
it('navigates months without accepting invalid or future dates', () => {
  expect(shift('2026-01',-1)).toBe('2025-12')
  for (const bad of ['2026-13', '2027-01', null, ['2026-02']])
    expect(monthKey(bad, '2026-12-14')).toBe('2026-12')
})
it('distinguishes cleared from absent, unknown or duplicate values', () => {
  expect(validSelection([])).toBe(true)
  expect(validSelection(['focused','low'])).toBe(true)
  for (const bad of [null, undefined, [1], ['other'], ['low','low']]) expect(validSelection(bad)).toBe(false)
})
it('counts days once and keeps multi-selection', () => {
  const result = summarize([['focused','low'], [], ['focused']].map((states,i) =>
    ({ states, date: '2026-01-0'+(i+1), revision:1 })))
  expect(result).toEqual({days:2, counts:[1,0,0,0,0,0,2,0]})
})
