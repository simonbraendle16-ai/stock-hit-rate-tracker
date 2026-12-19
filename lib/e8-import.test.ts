import {test, expect} from 'vitest'
import {normalizeExecutionImport} from './execution-import'
const e={broker:'e8_terminal',accountFingerprint:'a'.repeat(64),positionId:'a',closingUid:'b',units:1,volumeLots:null,openTime:'2026-01-01T00:00:00Z',closeTime:'2026-01-02T00:00:00Z',openPrice:1,closePrice:2,currency:'USD',gross:null,net:null,reportedPnl:1,commission:null,swap:null,closeReason:null,observedStop:null,observedTarget:null}
const b={execution:e,ticker:'HL_PERP_BTC',market:'krypto',portfolioId:15,direction:'long',capturedAt:'2026-01-03T00:00:00Z'}
test('E8 reports are separate from net, units are not lots',()=>{
 expect(normalizeExecutionImport(b).execution.net).toBeNull()
 for(const patch of [{net:1},{volumeLots:1},{units:0},{closeTime:null},{commission:0}])expect(()=>normalizeExecutionImport({...b,execution:{...e,...patch}})).toThrow()
 expect(()=>normalizeExecutionImport({...b,portfolioId:16})).toThrow()
})
