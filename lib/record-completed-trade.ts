import { checkTimes } from './closing-result'
import { withTradeLock } from './trade-lock'
import { actualTime, withEventContext } from './trade-history'
import { closeTradeForUser } from './trade-position-service'

export async function recordCompletedTradeForUser(userId: string, id: number, version: number, start: string,
  data: Parameters<typeof closeTradeForUser>[2]) {
  const opened = actualTime(start), closed = actualTime(data.at)
  checkTimes(opened, closed)
  return withTradeLock(userId, id, async (row, depot) => {
    if (row.version !== version || row.status !== 'geplant' || row.accountCurrency !== depot.currency) {
      throw new Error('Trade oder Depot hat sich geändert. Bitte neu laden.')
    }
    await withEventContext(closed, {kind: 'user_statement', capturedAt: new Date().toISOString(), confirmedByUser: true},
      undefined, () => closeTradeForUser(userId, id, data, opened))
  })
}
