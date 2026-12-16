import { NextRequest } from 'next/server'
import { ApiError, apiResponseError, readJsonObject, requireApiScope } from '@/lib/assistant-api'
import { pool } from '@/lib/db'

export async function GET(req: NextRequest) {
  try {
    const owner = await requireApiScope(req, 'trades:read')
    const { rows } = await pool.query(
      'SELECT t.id FROM trade t JOIN desk_trade_archive a ON a.trade_id=t.id AND a.owner_id=t."userId" WHERE t."userId"=$1 ORDER BY t.id',
      [owner])
    return Response.json({ ids: rows.map(r => r.id) }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return apiResponseError(error) }
}

// Idempotent, all-or-none membership of an explicit snapshot. No lifecycle changes.
export async function PATCH(req: NextRequest) {
  try {
    const owner = await requireApiScope(req, 'trades:write')
    const body = await readJsonObject(req)
    const items = body.items
    if (Object.keys(body).length !== 1 || !Array.isArray(items) || !items.length || items.length > 100 ||
      items.some(t => !t || Object.keys(t).length !== 2 ||
        !Number.isSafeInteger(t.id) || t.id < 1 || t.id > 2147483647 ||
        !Number.isSafeInteger(t.version) || t.version < 1 || t.version > 2147483647) ||
      new Set(items.map(t => t.id)).size !== items.length) {
      throw new ApiError(400, 'Eindeutige IDs und Versionen erforderlich.')
    }
    const { rows } = await pool.query(`
      WITH selected AS (
        SELECT t.id FROM trade t
        JOIN jsonb_to_recordset($2::jsonb) AS input(id int, version int)
          ON t.id=input.id AND t.version=input.version
        WHERE t."userId"=$1 ORDER BY t.id FOR UPDATE OF t
      ), added AS (
        INSERT INTO desk_trade_archive(trade_id,owner_id)
        SELECT id,$1 FROM selected WHERE (SELECT count(*) FROM selected)=$3
        ON CONFLICT (trade_id) DO NOTHING RETURNING trade_id
      )
      SELECT (SELECT count(*)::int FROM selected) AS matched, count(*)::int AS added FROM added
    `, [owner, JSON.stringify(items), items.length])
    if (rows[0].matched !== items.length) throw new ApiError(409, 'Bestand geändert. Bitte neu laden.')
    return Response.json(rows[0])
  } catch (error) { return apiResponseError(error) }
}
