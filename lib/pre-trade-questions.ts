export const finalQuestions = [
  { key: 'feeling', question: 'Wie fühle ich mich dabei?', text: true },
  { key: 'beingWrong', question: 'Wie gehe ich damit um, wenn ich falschliege?', text: true },
  { key: 'control', question: 'Was kann ich selbst beeinflussen und was liegt außerhalb meiner Kontrolle?', text: true },
  { key: 'unexpected', question: 'Wie gehe ich damit um, wenn etwas Unerwartetes passiert?', text: true },
  { key: 'anything', question: 'Glaubst du fest daran, dass am Markt wirklich ALLES passieren kann?', text: false },
  { key: 'acceptance', question: 'Akzeptierst du das Risiko sowie den Fakt, dass du falsch lagst, vollständig?', text: false },
] as const

export function finalAnswers(values: Record<string, string>): PreTradeAnswer[] {
  return finalQuestions.map(({ key, question, text }) => {
    const value = values[key]?.trim()
    if (text && value && value.length <= 4000) return { key, question, answer: 'text', note: value }
    if (!text && (value === 'ja' || value === 'nein')) return { key, question, answer: value, note: '' }
    throw new Error('Bitte beantworte alle finalen Fragen.')
  })
}

// Die Douglas-Fragen, die vor jedem Trade bewusst zu beantworten sind.
// Gemeinsame Quelle für den Dialog (Client) und das Gate in createTrade (Server),
// damit die Anzahl nie auseinanderläuft.
export const PRE_TRADE_QUESTIONS = [
  { key: 'perception', question: 'Hast du alle Informationen korrekt wahrgenommen?' },
  { key: 'wave', question: 'Ist deine Wellenzählung eindeutig?' },
  { key: 'indicators', question: 'Hast du bei der Aktie die Indikatorenlage geprüft und verglichen?' },
  { key: 'entry', question: 'Ist dein Einstieg klar definiert?' },
  { key: 'stop', question: 'Steht dein Stop-Loss fest?' },
  { key: 'target', question: 'Ist Ziel / Invalidation festgelegt?' },
  { key: 'risk', question: 'Ist dir dein Risiko bewusst?' },
  { key: 'emotions', question: 'Sind deine Emotionen ausgenommen?' },
  { key: 'responsibility', question: 'Wirst du die Verantwortung übernehmen, egal was passiert?' },
] as const

export type PreTradeAnswer = {
  key: string
  question: string
  answer: 'ja' | 'nein' | 'text'
  note: string
}

/** Preserve actual answers; never infer consent from a boolean or duplicate keys. */
export function validatePreTradeAnswers(raw: unknown): PreTradeAnswer[] {
  if (raw == null) return []
  if (!Array.isArray(raw) || raw.length > PRE_TRADE_QUESTIONS.length) throw new Error('Vorabantworten sind ungültig.')
  if (raw.some(a => finalQuestions.some(q => q.key === a?.key))) {
    const values: Record<string, string> = {}
    if (raw.length !== finalQuestions.length) throw new Error('Unvollständige Reflexion.')
    finalQuestions.forEach(({ key, question, text }, index) => {
      const a = raw[index]
      if (a?.key !== key || a.question !== question || typeof a.note !== 'string' ||
          Object.keys(a).length !== 4 || (text ? a.answer !== 'text' : a.note !== '')) {
        throw new Error('Ungültige Reflexion.')
      }
      values[key] = text ? a.note : a.answer
      if (typeof values[key] !== 'string') throw new Error('Ungültige Antwort.')
    })
    return finalAnswers(values)
  }
  const keys = new Set<string>()
  return raw.map(value => {
    if (!value || typeof value !== 'object') throw new Error('Vorabantworten sind ungültig.')
    const a = value as Record<string, unknown>
    const question = PRE_TRADE_QUESTIONS.find(q => q.key === a.key)
    if (!question || keys.has(question.key) || !['ja', 'nein'].includes(String(a.answer)) ||
        (a.question != null && a.question !== question.question) ||
        (a.note != null && (typeof a.note !== 'string' || a.note.length > 4000)) ||
        Object.keys(a).some(k => !['key', 'question', 'answer', 'note'].includes(k))) throw new Error('Vorabantworten sind ungültig oder doppelt.')
    keys.add(question.key)
    return { key: question.key, question: question.question, answer: a.answer as 'ja' | 'nein', note: (a.note as string | undefined) ?? '' }
  })
}
