import { expect, it } from 'vitest'
import { psychologyRef, readPsychology } from './journal-psychology'

it('preserves independent reactions and leaves legacy notes unclassified', () => {
  const p = { a: { 1: [14], 2: [3, 7] }, s: [0, 15] }
  expect(readPsychology([psychologyRef(p)])).toEqual(p)
  expect(readPsychology(['journal:theme:Geduld'])).toBeUndefined()
  expect(readPsychology(['journal:psych:v1:{'])).toBeUndefined()
  expect(readPsychology([psychologyRef({ a: { 4: [0] }, s: [] })])?.a).toEqual({ 4: [0] })
  expect(
    psychologyRef({
      a: Object.fromEntries([0, 1, 2, 3].map((i) => [i, Array.from({ length: 21 }, (_, j) => j + 1)])),
      s: [],
    }).length,
  ).toBeLessThan(500)
})
it('rejects contradictory or incomplete selections', () => {
  for (const a of [{}, { 1: [] }, { 1: [0, 2] }, { 1: [2, 2] }, { 2: [22] }, { 1: [0], 5: [1] }, { 6: [2] }])
    expect(() => psychologyRef({ a, s: [] })).toThrow()
  expect(() => psychologyRef({ a: { 1: [0] }, s: [16] })).toThrow()
})
