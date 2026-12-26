// Compare complete Writer blocks within one entry only. Never merge entries.
const gap = '\n\n'
const text = (value?: string | null) => value?.replace(/\r\n?/g, '\n').trim() || ''

function combine(original: string, revision: string) {
  if (!original || revision === original) return revision
  if (!revision) return original
  // The writer may prepend or append an explanation to the original thought.
  if (revision.startsWith(original) || revision.endsWith(original)) return revision
  return original + gap + revision
}

export function writerThoughts(situation: string, thoughts: string | null, summary: string) {
  const moment = text(situation)
  const thought = text(thoughts)
  const edited = text(summary)
  const extra = edited === moment ? '' :
    edited.startsWith(moment + gap) ? edited.slice(moment.length + gap.length) : edited
  return combine(thought === moment ? '' : thought, extra) || null
}

type Entry = {situation:string; thoughts:string|null}

// Legacy Writer saved "thought + blank + situation + blank + revised thought".
// Preserve the stored row and distinct wording, including multi-paragraph text.
export function displayEntry<T extends Entry>(entry: T): T {
  const moment = text(entry.situation)
  const raw = text(entry.thoughts)
  if (!moment || !raw) return entry
  if (raw === moment) return {...entry, thoughts:null}
  const marker = gap + moment + gap
  const at = raw.indexOf(marker)
  if (at > 0) {
    const original = raw.slice(0,at)
    const revision = raw.slice(at + marker.length)
    return {...entry, thoughts:combine(original,revision) || null}
  }
  if (raw.startsWith(moment + gap)) {
    return {...entry, thoughts:raw.slice(moment.length + gap.length) || null}
  }
  return entry
}

export function journalText(entry: Entry & {intention:string|null; action:string|null; reflection:string|null}) {
  const {situation,intention,action,thoughts,reflection} = displayEntry(entry)
  return [...new Set([situation,intention,action,thoughts,reflection].filter(Boolean))].join(gap)
}
