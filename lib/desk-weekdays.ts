import { entryDay, outcome } from '@/app/gefuehlszustaende/analysis'
import type { TradeRow, TradeEventsByTrade } from '@/lib/trade-stats'

function empty() {
  return { days: Array.from({length:5},()=>({count:0,cents:0})), weekend:0, incomplete:0 }
}

export function weekdays(rows:TradeRow[], events:TradeEventsByTrade, currency:string, month:string) {
  const all = empty(), selected = empty()
  let undated = 0
  for (const trade of rows) {
    if (trade.status !== 'abgeschlossen') continue
    const date = entryDay(trade)
    if (!date) { undated++; continue }
    // entryDay has already converted the instant to the Berlin calendar date.
    const index = (new Date(date+'T00:00:00Z').getUTCDay()+6)%7
    const net = index<5 ? outcome(trade,events,currency) : null
    for (const group of date.startsWith(month+'-') ? [all,selected] : [all]) {
      if (index>=5) group.weekend++
      else if (net===null) group.incomplete++
      else {
        group.days[index].count++
        group.days[index].cents+=net
      }
    }
  }
  return {all,selected,undated}
}
