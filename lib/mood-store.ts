import { projectBPool } from '@/lib/market-data/database'
import { moods } from '@/lib/reflection'

// Only explicit selection changes reach this statement. Both stores change or neither does.
export async function writeSelection(user: string, date: string, revision: number, states: string[], answers?: number[]) {
  const values = states.map(key => moods.findIndex(([id]) => id === key))
  const result = await projectBPool().query(
    `WITH changed AS (
       INSERT INTO journal_mood_day AS history(user_id, local_day, states)
       SELECT $1, $2::date, $3::text[]
       WHERE $2::date = (clock_timestamp() AT TIME ZONE 'Europe/Berlin')::date
         AND ($4::int = 0 OR EXISTS (
           SELECT 1 FROM journal_mood_day WHERE user_id=$1 AND local_day=$2::date AND revision=$4))
       ON CONFLICT (user_id, local_day) DO UPDATE SET states=excluded.states, revision=history.revision+1
       WHERE history.revision=$4 AND history.local_day=(clock_timestamp() AT TIME ZONE 'Europe/Berlin')::date
       RETURNING user_id, local_day
     )
     INSERT INTO daily_sheet_check_in AS daily(user_id, check_in_day, states, answers)
     SELECT user_id, local_day, $5::smallint[], coalesce($6::smallint[], '{}') FROM changed
     ON CONFLICT (user_id) DO UPDATE SET check_in_day=excluded.check_in_day, states=excluded.states,
       answers=coalesce($6::smallint[],CASE WHEN daily.check_in_day=excluded.check_in_day
         THEN daily.answers ELSE '{}' END)`,
    [user, date, states, revision, values, answers])
  return result.rowCount === 1
}
