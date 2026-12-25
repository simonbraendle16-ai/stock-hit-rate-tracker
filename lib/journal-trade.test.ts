import { test, expect, vi } from 'vitest'
import { outcome } from './journal-trade'
import type { TradeRow } from './trade-stats'
vi.mock('@/lib/db',()=>({db:{}}))
test('journal uses settled account net including zero and never substitutes reported P&L',()=>{
  for (const net of [-6.02,0,null,10]) {
    const t={status:'abgeschlossen',externalSource:{kind:'broker_execution_import',execution:{
      closeTime:'2026-01-01',currency:'USD',reportedPnl:9,net
    }}} as unknown as TradeRow
    expect(outcome(t,[])).toBe(net===null?'Netto offen':net===0?'Netto 0,00 USD':net===10?'Netto +10,00 USD':'Netto -6,02 USD')
    expect(outcome({...t,status:'aktiv'},[])).toBe('aktiv')
  }
})
