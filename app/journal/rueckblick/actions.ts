'use server'

import { auth } from '@/lib/auth'
import { writeSelection } from '@/lib/mood-store'
import { day, validSelection } from '@/lib/reflection'
import { headers } from 'next/headers'

export async function saveMood(date: string, revision: number, states: string[]) {
  if (process.env.JOURNAL_REFLECTION !== '1' || date !== day() ||
      !Number.isSafeInteger(revision) || revision < 0 || !validSelection(states) ||
      (!revision && !states.length)) return 'invalid'
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return 'invalid'
  return await writeSelection(session.user.id, date, revision, states) ? 'ok' : 'conflict'
}
