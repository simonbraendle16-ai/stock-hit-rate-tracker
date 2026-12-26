import {expect,test} from 'vitest'
import {impact,replay} from './edge-result'
test('separates losses, missed gains and benefits',()=>{
 expect(impact(-100,150)).toEqual({loss:100,missed:150,benefit:0,delta:250})
 expect(impact(80,0).benefit).toBe(80)
 expect(impact(-80,0).loss).toBe(80)
 expect(impact(-40,-40).delta).toBe(0)
})
const s={entry:10,target:12,stop:9,qty:10,fees:1,rate:1,start:60,end:120,short:false}
const bar={time:60,open:11,low:10,high:12}
test('rejects ambiguous order and gaps',()=>{
 expect(replay(s,[bar],true).net).toBeUndefined()
 expect(replay(s,[{...bar,low:9}],false).net).toBeUndefined()
 expect(replay(s,[{...bar,time:120}],false).net).toBeUndefined()
 expect(replay(s,[bar],false).net).toBe(19)
 expect(replay({...s,short:true,target:9,stop:12},[{...bar,low:9,high:11}],false).net).toBe(9)
})
test('split target, remaining position stopped, fee counted once',()=>{
 const plan={...s,end:180,targets:[{price:12,sharePct:50},{price:14,sharePct:50}]}
 const bars=[bar,{time:120,open:11,low:9,high:11}]
 expect(replay(plan,bars,false).net).toBe(4)
 expect(replay({...plan,targets:[plan.targets[0]]},bars,false).net).toBeUndefined()
 expect(replay(plan,bars.slice(0,1),false).net).toBeUndefined()
})