'use server'

import { auth } from '@/lib/auth'
import { projectBPool } from '@/lib/market-data/database'
import { day, validSelection } from '@/lib/reflection'
import { headers } from 'next/headers'

export async function saveMood(date: string, revision: number, states: string[]) {
  if (process.env.JOURNAL_REFLECTION !== '1' || date !== day() ||
      !Number.isSafeInteger(revision) || revision < 0 || !validSelection(states) ||
      (!revision && !states.length)) return 'invalid'
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return 'invalid'
  // Distinguish initial creation from edits. A stale tab must never overwrite a later choice.
  const result = await projectBPool().query(revision === 0 ?
    `INSERT INTO journal_mood_day(user_id, local_day, states)
     SELECT $1, $2::date, $3::text[]
     WHERE $2::date = (clock_timestamp() AT TIME ZONE 'Europe/Berlin')::date
     ON CONFLICT DO NOTHING` :
    `UPDATE journal_mood_day SET states=$3::text[], revision=revision+1
     WHERE user_id=$1 AND local_day=$2::date AND revision=$4
       AND local_day=(clock_timestamp() AT TIME ZONE 'Europe/Berlin')::date`,
    [session.user.id, date, states, ...(revision ? [revision] : [])])
  return result.rowCount === 1 ? 'ok' : 'conflict'
}
