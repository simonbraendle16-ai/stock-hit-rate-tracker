import { expect, test } from 'vitest'
import { finalAnswers, validatePreTradeAnswers } from './pre-trade-questions'

const answers = finalAnswers({
  feeling: 'Ruhig', beingWrong: 'Auswerten', control: 'Mein Plan',
  unexpected: 'Pause', anything: 'ja', acceptance: 'nein',
})

test('preserves free text and explicit disagreement in the six-step flow', () => {
  expect(validatePreTradeAnswers(JSON.parse(JSON.stringify(answers)))).toEqual(answers)
  expect(answers.map(a => a.note || a.answer)).toEqual(['Ruhig', 'Auswerten', 'Mein Plan', 'Pause', 'ja', 'nein'])
})

test('rejects gaps, reordered answers and blank reflection text', () => {
  expect(() => validatePreTradeAnswers(answers.slice(1))).toThrow()
  expect(() => validatePreTradeAnswers([...answers].reverse())).toThrow()
  expect(() => validatePreTradeAnswers([{ ...answers[0], note: ' ' }, ...answers.slice(1)])).toThrow()
  expect(() => validatePreTradeAnswers([...answers.slice(0, 5), { ...answers[5], answer: 'text' }])).toThrow()
})
