import { expect,test,vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { analyze,entryDay,outcome } from '@/app/gefuehlszustaende/analysis'
import View from '@/app/gefuehlszustaende/view'
import type { TradeRow } from './trade-stats'
vi.mock('next/navigation',()=>({useRouter:()=>({})}))

const date='2026-12-02'
const entries=[{date,states:['focused','pressure'],revision:1},
  {date:'2026-12-01',states:[],revision:2},{date:'2026-11-30',states:['focused'],revision:1}]
const trades=[{date,net:2000,ticker:'ABC'},{date,net:null,ticker:'XYZ'},
  {date:'2026-12-01',net:100,ticker:'OLD'},{date:'2026-11-30',net:-3000,ticker:'TEST'}]
test('one day and one total across multiple feelings, excluding missing results and cleared days',()=>{
  const r=analyze(entries,trades,'2026-12','2026-12')
  expect(r.days).toHaveLength(1)
  expect(r.groups.map(g=>g.net)).toEqual([2000,2000])
  expect(r.total).toBe(2000)
  expect(r.excluded).toBe(2)
  expect(analyze(entries,trades,'2026-11','2027-01').total).toBe(-1000)
})
test('Berlin entry date, fees, currency and closure',()=>{
  const t={openedAt:new Date('2026-12-01T23:30Z'),closedAt:new Date('2026-12-06'),status:'abgeschlossen',
    tradedWithMoney:true,accountCurrency:'USD',quoteCurrency:'USD',quoteToAccountRate:1,
    positionSize:2,entryPrice:10,actualExitPrice:13,result:'gewinn',feeEntry:1,feeExit:0.5} as TradeRow
  expect(entryDay(t)).toBe(date)
  expect(outcome(t,new Map(),'USD')).toBe(450)
  expect(outcome(t,new Map(),'EUR')).toBeNull()
  expect(outcome({...t,feeExit:null},new Map(),'USD')).toBeNull()
  expect(outcome({...t,closedAt:null},new Map(),'USD')).toBeNull()
  const imported={...t,externalSource:{kind:'broker_execution_import',execution:{
    currency:'USD',openTime:'2026-11-01T12:00Z',closeTime:'2026-12-03T00:00Z',net:-3.2}}} as unknown as TradeRow
  expect(entryDay(imported)).toBe('2026-11-01')
  expect(outcome(imported,new Map(),'USD')).toBe(-320)
})
test('both Desk entry points, return paths and no fabricated empty results',()=>{
  for(const [index,from,back] of [[1,'daily','daily-sheet'],[6,'tracking','tracking']] as const){
    expect(readFileSync('public/desk/'+index+'-content.html','utf8')).toContain('/gefuehlszustaende?from='+from)
    const props={entries,results:{trades,undated:0},from,year:2026,today:date,depot:2,portfolios:[{id:2,name:'Test',currency:'USD'}]}
    const html=renderToStaticMarkup(createElement(View,props))
    expect(html).toContain('href="/'+back+'"')
    expect(html).toContain('+20,00 USD')
    expect(html).toContain('Dezember, 1 Tag')
    expect(renderToStaticMarkup(createElement(View,{...props,entries:[]}))).not.toContain('id="total"')
  }
})
