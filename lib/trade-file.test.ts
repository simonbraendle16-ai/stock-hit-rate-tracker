import { expect, test } from 'vitest'
import type { TradeRow, TradeEventRow } from './trade-events'
import { fileValues, linkedTo } from './trade-file'

test('trade and note evidence are scoped independently of ticker and entry date',()=>{
  const notes=new Set(['dec'])
  expect(linkedTo(5,notes,[{kind:'trade',id:'50'},{kind:'journal',id:'sept'}])).toBe(false)
  expect(linkedTo(5,notes,[{kind:'journal',id:'dec'}])).toBe(true)
  expect(linkedTo(5,notes,[{kind:'trade',id:'5'}])).toBe(true)
  expect(linkedTo(5,new Set(),[])).toBe(false)
})

test('partial sales count once, with net R on original risk',()=>{
  const t={status:'abgeschlossen',entryPrice:140,stopLoss:137,positionSize:20,direction:'long',
    openedAt:new Date('2026-12-14T14:45Z'),closedAt:new Date('2026-12-14T17:00Z'),
    tradedWithMoney:true,accountCurrency:'USD',quoteCurrency:'USD',quoteToAccountRate:1} as TradeRow
  const sales=[144,148].map((price,i)=>({price,type:i?'geschlossen':'teilverkauf',fee:1,quantity:10,at:new Date(i)} as TradeEventRow))
  const v=fileValues(t,sales)
  expect(v.exit).toBe(146)
  expect(v.net).toBe(118)
  expect(v.r).toBeCloseTo(1.96667)
  expect(v.duration).toBe('2 h 15 min')
  expect(fileValues({...t,status:'aktiv'},sales.slice(0,1)).net).toBeNull()
})

test('broker returns no R without original risk, zero and missing net stay distinct',()=>{
  for(const net of [null,0,-12]){
    const t={status:'abgeschlossen',externalSource:{kind:'broker_execution_import',execution:{
      closeTime:'2026-12-12',units:3,net,reportedPnl:99
    }}} as unknown as TradeRow
    expect(fileValues(t,[])).toMatchObject({net,r:null,size:3})
  }
})
