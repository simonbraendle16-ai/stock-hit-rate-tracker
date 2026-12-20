import { expect,test } from 'vitest'
import { weekdays } from './desk-weekdays'
import type { TradeRow } from './trade-stats'

function row(date:string,net:number):TradeRow {
  return {openedAt:new Date(date),closedAt:new Date('2027-01-08'),status:'abgeschlossen',
    tradedWithMoney:true,accountCurrency:'USD',quoteCurrency:'USD',quoteToAccountRate:1,
    positionSize:1,entryPrice:100,actualExitPrice:100+net,result:net<0?'verlust':'gewinn',feeEntry:0,feeExit:0} as TradeRow
}
test('Berlin opening day, not Friday close, counts break-even and separates months',()=>{
  const a=weekdays([row('2026-11-29T23:15Z',20),row('2026-12-06T23:30Z',10),
    row('2026-12-07',-5),row('2026-12-08',0),row('2026-12-09',-12)],new Map(),'USD','2026-12')
  expect(a.selected.days).toEqual([{count:2,cents:500},{count:1,cents:0},{count:1,cents:-1200},{count:0,cents:0},{count:0,cents:0}])
  expect(a.all.days[0]).toEqual({count:3,cents:2500})
})
test('exclude weekends, missing money or dates, and active trades',()=>{
  const t=row('2026-12-11',30)
  const a=weekdays([row('2026-12-12',20),{...t,openedAt:null},{...t,status:'aktiv'},
    {...t,feeEntry:null},{...t,accountCurrency:'EUR'},t],new Map(),'USD','2026-12')
  expect(a.undated).toBe(1)
  expect(a.selected.incomplete).toBe(2)
  expect(a.selected.weekend).toBe(1)
  expect(a.selected.days[4]).toEqual({count:1,cents:3000})
})
