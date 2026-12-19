/** A broker execution is evidence of an outcome, not evidence of an original plan. */
export type ExecutionImport = {
  broker: 'match_trader' | 'e8_terminal'
  accountFingerprint: string
  positionId: string
  closingUid: string | null
  volumeLots: number | null
  units?: number
  fills?: {id:string, side:string, units:number, price:number, at:string, pnl:number|null}[]
  settlement?: {source:"e8_journal_day_context",tradeId:string,net:number,day:string}
  reportedPnl?: number | null
  openTime: string
  closeTime: string | null
  openPrice: number
  closePrice: number | null
  currency: 'USD'
  gross: number | null
  net: number | null
  commission: number | null
  swap: number | null
  closeReason: string | null
  observedStop: number | null
  observedTarget: number | null
}

export function importedExecution(t: { externalSource?: { kind: string; execution?: ExecutionImport } | null }): ExecutionImport | null {
  return t.externalSource?.kind === 'broker_execution_import' ? t.externalSource.execution ?? null : null
}

export function hasTradePlan<T extends {stopLoss:number|null;takeProfit:number|null}>(t:T):t is T & {stopLoss:number;takeProfit:number} {
  return t.stopLoss !== null && t.takeProfit !== null
}

export function normalizeExecutionImport(raw: Record<string, unknown>) {
  const keys = ['portfolioId','ticker','market','direction','execution','capturedAt']
  if (Object.keys(raw).some(k => !keys.includes(k))) throw new Error('Unbekanntes Importfeld.')
  if (!Number.isSafeInteger(raw.portfolioId) || Number(raw.portfolioId) <= 0) throw new Error('Depot fehlt.')
  if (typeof raw.ticker !== 'string' || !/^[A-Z0-9][A-Z0-9._-]{0,39}$/i.test(raw.ticker)) throw new Error('Ticker fehlt.')
  if (!['rohstoffe','krypto','sonstiges','forex'].includes(String(raw.market))) throw new Error('Markt ungültig.')
  if (!['long','short'].includes(String(raw.direction))) throw new Error('Richtung fehlt.')
  const e = raw.execution as ExecutionImport
  const fields = ['broker','accountFingerprint','positionId','closingUid','volumeLots','openTime','closeTime','openPrice','closePrice','currency','gross','net','commission','swap','closeReason','observedStop','observedTarget']
  const terminal = e?.broker === 'e8_terminal'
  if (terminal) fields.push('units','reportedPnl','fills','settlement')
  if (!e || typeof e !== 'object' || Array.isArray(e) || Object.keys(e).some(k => !fields.includes(k))) throw new Error('Ausführungsbeleg fehlt.')
  if ((!terminal && e.broker !== 'match_trader') || e.currency !== 'USD' || !/^[a-f0-9]{64}$/.test(e.accountFingerprint)) throw new Error('Quellkonto oder Währung ungültig.')
  const text = (v: unknown, nullable = false) => nullable && v === null || typeof v === 'string' && v.length > 0 && v.length <= 200
  const number = (v: unknown, positive = false) => typeof v === 'number' && Number.isFinite(v) && (!positive || v > 0)
  const date = (v: unknown) => typeof v === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v))
  if (!text(e.positionId) || !text(e.closingUid,true) || !text(e.closeReason,true) || (terminal ? e.volumeLots !== null || !number(e.units,true) : !number(e.volumeLots,true)) || !number(e.openPrice,true) || !date(e.openTime) || !date(raw.capturedAt)) throw new Error('Ausführung unvollständig.')
  if (Date.parse(e.openTime) > Date.parse(String(raw.capturedAt))) throw new Error('Eröffnung nach Beobachtung.')
  if (terminal) {
    const proof = e.settlement
    if (proof !== undefined || e.net !== null) {
      if (!proof || !e.closeTime || proof.source !== 'e8_journal_day_context' ||
          proof.tradeId !== e.closingUid || !number(e.net) || proof.net !== e.net ||
          typeof proof.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(proof.day) ||
          Object.keys(proof).length !== 4) throw new Error('Ung?ltiger E8-Tagesbeleg.')
    }
    if (raw.portfolioId !== 15 || e.commission !== null || e.swap !== null || e.gross !== null ||
        e.observedStop !== null || e.observedTarget !== null || e.closeReason !== null ||
        (e.closeTime === null ? e.closingUid !== null || e.closePrice !== null || e.reportedPnl !== null :
          !date(e.closeTime) || Date.parse(e.closeTime) < Date.parse(e.openTime) || Date.parse(e.closeTime) > Date.parse(String(raw.capturedAt)) ||
          !text(e.closingUid) || !number(e.closePrice,true) || !(e.reportedPnl === null || number(e.reportedPnl)))) throw new Error('E8-Ausführung unvollständig.')
  } else {
  if (![e.observedStop,e.observedTarget].every(v => v === null || number(v,true)) || !number(e.commission) || !number(e.swap) || e.commission! > 0) throw new Error('Kosten oder beobachtete Levels ungültig.')
  if (e.closeTime === null) {
    if (e.closingUid !== null || e.closePrice !== null || e.gross !== null || e.net !== null || e.closeReason !== null) throw new Error('Offene Position hat kein realisiertes Ergebnis.')
  } else {
    if (!date(e.closeTime) || Date.parse(e.closeTime) < Date.parse(e.openTime) || Date.parse(e.closeTime) > Date.parse(String(raw.capturedAt)) || !text(e.closingUid) || !number(e.closePrice,true) || !number(e.gross) || !number(e.net)) throw new Error('Abschlussbeleg unvollständig.')
    if (Math.abs(e.gross! + e.commission! + e.swap! - e.net!) > 0.011) throw new Error('Nettoergebnis widerspricht Kostenbeleg.')
  }
  }
  if (terminal && e.fills !== undefined) {
    if (!Array.isArray(e.fills) || e.fills.length < 3 || e.fills.length > 200 || !e.closeTime ||
        new Set(e.fills.map(f=>f.id)).size !== e.fills.length) throw new Error('Ungültige Ausführungsliste.')
    let qty=0, bought=0, sold=0, total=0, at=-Infinity, pnl=0
    const first=e.fills[0], last=e.fills[e.fills.length-1]
    if (first.id!==e.positionId || first.at!==e.openTime || last.id!==e.closingUid || last.at!==e.closeTime ||
        first.side!==(raw.direction==='long'?'BUY':'SELL')) throw new Error('Ausführungsgrenzen stimmen nicht.')
    for (const f of e.fills) {
      if (!text(f.id) || !date(f.at) || Date.parse(f.at)<=at || !number(f.units,true) || !number(f.price,true) ||
          !['BUY','SELL'].includes(f.side) || Object.keys(f).some(k=>!['id','side','units','price','at','pnl'].includes(k))) throw new Error('Ausführung unvollständig.')
      at=Date.parse(f.at)
      if (f.side===first.side) {
        if (f.pnl!==null && f.pnl!==0) throw new Error('Einstieg unklar.')
        total+=f.units; qty+=f.units; bought+=f.units*f.price
      } else {
        if (!number(f.pnl)) throw new Error('Ergebnis fehlt.')
        pnl+=f.pnl!; qty-=f.units; sold+=f.units*f.price
      }
      if (f!==last && qty<=1e-10) throw new Error('Mehrere Positionen.')
    }
    if (Math.abs(qty)>1e-10 || Math.abs(total-e.units!)>1e-10 || Math.abs(bought/total-e.openPrice)>1e-8 ||
        Math.abs(sold/total-e.closePrice!)>1e-8 || e.reportedPnl==null || Math.abs(pnl-e.reportedPnl)>1e-8)
      throw new Error('Summen der Ausführungen stimmen nicht.')
  }
  return { portfolioId: Number(raw.portfolioId), ticker: raw.ticker.toUpperCase(), market: String(raw.market), direction: String(raw.direction), execution: e, capturedAt: String(raw.capturedAt) }
}
