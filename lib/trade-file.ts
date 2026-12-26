import type { EvidenceRef } from './journal'
import { importedExecution } from './execution-import'
import { settlePosition, type TradeEventRow, type TradeRow } from './trade-events'
import { tradeNetPnl } from './trade-stats'

export function linkedTo(id:number, noteIds:Set<string>, refs:EvidenceRef[]) {
  return refs.some(ref=>ref.kind==='trade' ? ref.id===String(id) : ref.kind==='journal' && noteIds.has(ref.id))
}

export function fileValues(t:TradeRow, events:TradeEventRow[]) {
  const execution=importedExecution(t)
  const position=settlePosition(t,events)
  const closed=t.status==='abgeschlossen'
  const net=closed ? tradeNetPnl(t,events) : null
  const risk=position.plannedRiskMoney
  const exits=events.filter(e=>e.type==='teilverkauf'||e.type==='geschlossen')
  const complete=exits.length>0 && exits.every(e=>e.price!=null && (e.quantity??0)>0)
  const weighted=complete ? exits.reduce((s,e)=>s+e.price!*e.quantity!,0)/exits.reduce((s,e)=>s+e.quantity!,0) : null
  const minutes=t.openedAt && t.closedAt ? Math.round((+t.closedAt- +t.openedAt)/60000) : null
  const duration=minutes==null || minutes<0 ? '—' : minutes===0 ? '< 1 min' :
    [minutes>=1440 && Math.floor(minutes/1440)+' T',minutes%1440>=60 && Math.floor(minutes%1440/60)+' h',minutes%60>0 && minutes%60+' min'].filter(Boolean).join(' ')
  return {
    execution, net, duration, risk,
    r:net!=null && Number.isFinite(net) && Number.isFinite(risk) && risk>0 ? net/risk : null,
    entry:execution?.openPrice ?? (position.totalEntered>0 ? position.avgEntry : t.entryPrice),
    exit:closed ? execution?.closePrice ?? weighted ?? t.actualExitPrice : null,
    average:!execution && complete && exits.length>1,
    size:execution ? execution.units??execution.volumeLots : position.totalEntered || t.positionSize,
  }
}
