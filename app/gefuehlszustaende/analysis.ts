import { day, moods, summarize, type Entry } from '@/lib/reflection'
import { importedExecution } from '@/lib/execution-import'
import { settlePosition } from '@/lib/trade-events'
import { receiptFromPayload } from '@/lib/settlement-receipt'
import { tradeNetPnl, type TradeRow, type TradeEventsByTrade } from '@/lib/trade-stats'

export type Result = { date: string, ticker: string, net: number | null }

export function entryDay(t: TradeRow) {
  const execution = importedExecution(t)
  const date = execution ? new Date(execution.openTime) : t.openedAt
  return date && Number.isFinite(date.getTime()) ? day(date) : null
}

export function outcome(t: TradeRow, events: TradeEventsByTrade, currency: string) {
  const execution = importedExecution(t)
  const history = events.get(t.id) ?? []
  if (!t.closedAt || t.status !== 'abgeschlossen' || !currency ||
      (execution?.currency ?? t.accountCurrency) !== currency) return null
  if (!execution && (!t.result || (!history.length && (t.feeEntry == null || t.feeExit == null)))) return null
  if (!execution && history.length) {
    const settlement = settlePosition(t,history)
    if (!settlement.isFullyClosed || !settlement.moneyComplete) return null
    if (t.tradedWithMoney) {
      const covered = history.some(e=>receiptFromPayload(e.payload)?.entryFeesTreatment==='included')
      const opening = history.find(e=>e.type==='eroeffnet')
      if (!covered && (opening ? opening.fee : t.feeEntry) == null) return null
      if (history.some(e=>e.fee == null && (
        (e.type==='nachkauf' && !covered) ||
        (['teilverkauf','geschlossen'].includes(e.type) && !receiptFromPayload(e.payload))
      ))) return null
    }
    return Number.isFinite(settlement.totalNet) ? Math.round(settlement.totalNet*100) : null
  }
  const net = tradeNetPnl(t, history)
  return net !== null && Number.isFinite(net) ? Math.round(net * 100) : null
}

export function analyze(entries: Entry[], trades: Result[], start: string, end: string) {
  const inside = (date: string) => date.slice(0,7) >= start && date.slice(0,7) <= end
  const days = entries.filter(e => inside(e.date) && e.states.length)
  const states = new Map(days.map(e => [e.date, e.states]))
  const candidates = trades.filter(t => inside(t.date))
  const matched = candidates.flatMap(t => {
    const selection = states.get(t.date)
    return selection && t.net !== null ? [{...t, net:t.net, selection}] : []
  })
  const sum = (rows: typeof matched) => rows.reduce((acc, t) => acc + t.net, 0)
  const groups = moods.flatMap(([id,label]) => {
    const rows = matched.filter(t => t.selection.includes(id))
    return rows.length ? [{label, count:rows.length, net:sum(rows),
      win:sum(rows.filter(t=>t.net>0)), loss:sum(rows.filter(t=>t.net<0))}] : []
  }).sort((a,b)=>b.net-a.net)
  const stats = summarize(days)
  const frequency = moods.map(([,label,color],i)=>({label,color,count:stats.counts[i]}))
    .sort((a,b)=>b.count-a.count)
  return {days,frequency,groups,matched,total:sum(matched),excluded:candidates.length-matched.length}
}
