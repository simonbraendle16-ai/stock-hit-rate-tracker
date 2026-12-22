import { auth } from './auth'
import { pool } from './db'

export async function gift(headers: Headers) {
  if (process.env.DESK_CHRISTMAS === '0' || !headers.has('cookie')) return null
  const session = await auth.api.getSession({ headers })
  if (!session) return null
  const id = session.user.id
  const { rows } = await pool.query('SELECT "christmasStep" AS step FROM "user" WHERE id=$1 AND "christmasStep"<6',[id])
  return rows.length ? {id, step:rows[0].step as number} : null
}
