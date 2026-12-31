import {expect, it} from 'vitest'
import {positionLevels} from './position-levels'
const plan={stop:null,target:null}
const manual={stop:10,target:30}
const direct={broker:'match_trader',observedStop:11,observedTarget:29}
it('uses first receipt until the first snapshot',()=>{
  expect(positionLevels(direct,null,null,plan)).toEqual({stop:11,target:29,inferred:false})
})
it.each(['match_trader','avatrade_mt5'])('%s updates and removals supersede the reserve',broker=>{
  const e={...direct,broker}
  expect(positionLevels(e,{stop:14,target:34},manual,plan)).toEqual({stop:14,target:34,inferred:false})
  expect(positionLevels(e,plan,manual,plan)).toEqual({...plan,inferred:false})
  expect(positionLevels(e,null,manual,plan)).toEqual({...manual,inferred:false})
})
it('uses an E8 reserve per field and labels inferred levels',()=>{
  const e={...direct,broker:'e8_terminal',observedStop:null,observedTarget:null}
  expect(positionLevels(e,{stop:15,target:null},manual,plan)).toEqual({stop:15,target:30,inferred:true})
  expect(positionLevels(e,{stop:null,target:31},manual,plan)).toEqual({stop:10,target:31,inferred:true})
  expect(positionLevels(e,plan,manual,plan)).toEqual({...manual,inferred:false})
})
it('leaves non-imported trades alone',()=>{
  expect(positionLevels(null,manual,manual,plan)).toEqual({...plan,inferred:false})
})
