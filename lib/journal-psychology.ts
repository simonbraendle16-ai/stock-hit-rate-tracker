// Versioned indices match public/journal-design/psychology.js. Append only.
export const psychologyPrefix = 'journal:psych:v1:'
type Psychology = { a: Record<string, number[]>; s: number[] }

function ids(value: unknown, limit: number): number[] {
  if (
    !Array.isArray(value) ||
    value.length > limit ||
    new Set(value).size !== value.length ||
    value.some((n) => !Number.isInteger(n) || n < 0 || n >= limit)
  )
    throw Error('Invalid journal selection')
  return value
}

export function psychologyRef(input: unknown) {
  const { a, s } = input as Psychology
  if (!a || typeof a !== 'object' || Array.isArray(a)) throw Error('Invalid associations')
  const keys = Object.keys(a)
  if (!keys.length || keys.some((k) => !/^[0-5]$/.test(k) || (+k >= 4 && keys.length > 1)))
    throw Error('Invalid fear')
  for (const k of keys) {
    const reactions = ids(a[k], 22)
    if (!reactions.length || (reactions.includes(0) && reactions.length > 1)) throw Error('Invalid reaction')
  }
  return psychologyPrefix + JSON.stringify({ a, s: ids(s, 16) })
}

export function readPsychology(refs: string[]): Psychology | undefined {
  const ref = refs.find((r) => r.startsWith(psychologyPrefix))
  if (!ref) return
  try {
    const data = JSON.parse(ref.slice(psychologyPrefix.length))
    psychologyRef(data)
    return { a: data.a, s: data.s }
  } catch {
    return undefined
  }
}
