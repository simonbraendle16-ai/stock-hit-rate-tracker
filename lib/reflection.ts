export const moods = [
  ['low', 'Niedergeschlagen', '#f59a9f'],
  ['panic', 'Panisch', '#ffac80'],
  ['frustrated', 'Frustriert', '#f4c383'],
  ['defensive', 'Rechtfertigend', '#dce38b'],
  ['pressure', 'Unter Leistungsdruck', '#f6a1ce'],
  ['hesitant', 'Zögerlich', '#9dc8ff'],
  ['focused', 'Fokussiert', '#9ce8bd'],
  ['euphoric', 'Euphorisch', '#d4b2ff'],
] as const

const berlin = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', dateStyle: 'short' })
export function day(now = new Date()) { return berlin.format(now) }

export function monthKey(value: unknown, today: string) {
  return typeof value === 'string' && /^(?:19|20)\d\d-(0[1-9]|1[0-2])$/.test(value)
    && value <= today.slice(0, 7) ? value : today.slice(0, 7)
}

export function shift(month: string, delta: number) {
  const date = new Date(month + '-01T00:00Z')
  date.setUTCMonth(date.getUTCMonth() + delta)
  return date.toISOString().slice(0, 7)
}

export function validSelection(values: unknown): values is string[] {
  return Array.isArray(values) && values.length <= moods.length &&
    new Set(values).size === values.length && values.every(v => moods.some(([key]) => key === v))
}

export type Entry = { date: string, states: string[], revision: number }
export function summarize(rows: Entry[]) {
  const days = rows.filter(row => row.states.length > 0).length
  return { days, counts: moods.map(([key]) => rows.filter(row => row.states.includes(key)).length) }
}
