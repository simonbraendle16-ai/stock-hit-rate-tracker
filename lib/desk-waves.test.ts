import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { deskWave } from './desk-waves'
const row = {
  observedOn: '2026-03-01',
  ticker: 'TEST',
  market: 'Aktien',
  section: 'Tech-Aktien',
  wave: 'B',
  degree: '1',
  timeframe: 'H1',
  structure: null,
  status: 'abgeschlossen',
  measurementKind: 'retracement',
}
describe('Desk Wellen', () => {
  it('keeps variants within their wave and only reports evidenced levels', () => {
    const r = deskWave({
      ...row,
      evidence: {
        waveVariant: 'b_overshooting',
        keyFibLevel: 100,
        reachedLevels: [100],
        reversalZone: [161.8, 161.8],
        reversalLocation: 'at_level',
        durationDays: 2,
      },
    })
    expect(r).toMatchObject({
      Gruppe: 'Tech-Aktien',
      Welle: 'B',
      Variante: 'B überschießend',
      Dauer: '1–3 Tage',
      turn: 161.8,

    })
    expect(r).not.toHaveProperty('evidence')
    expect(r).not.toHaveProperty('hits')
    expect(r).not.toHaveProperty('misses')
  })
  it('does not turn zones or missed levels into point reversals', () => {
    const r = deskWave({
      ...row,
      section: null,
      evidence: { reversalZone: [50, 61.8], reversalLocation: 'between_levels', missedLevels: [78.6] },
    })
    expect(r).toMatchObject({ Gruppe: 'Aktien', turn: null, between: [50, 61.8] })
  })
  it.each(['laufend', 'ungueltig', 'unklar'])('keeps %s in counts without confirmed results', (status) => {
    expect(deskWave({ ...row, status, evidence: { keyFibLevel: 100 } })).toMatchObject({
      eligible: false,

      turn: null,
    })
  })
  it('excludes uncertain measurements', () => {
    expect(
      deskWave({ ...row, evidence: { measurementConfidence: 'unklar', reachedLevels: [50] } }).turn,
    ).toBeNull()
  })
})

describe('Umkehrzone im Desk', () => {
  const html = readFileSync('public/desk/4-content.html','utf8')
  const code = html.slice(html.indexOf('function compactZone('),html.indexOf('let coverage ='))
  const compact = new Function(code + ';return compactZone')()
  const zones = [
    {bounds:[38.2,38.2],count:1}, {bounds:[50,50],count:1},
    {bounds:[61.8,61.8],count:4}, {bounds:[61.8,78.6],count:1},
    {bounds:[78.6,78.6],count:2}, {bounds:[88.7,88.7],count:1}
  ]
  it('selects the shortest complete interval and adapts to coverage',()=>{
    expect(compact(zones,80)).toMatchObject({low:61.8,high:88.7,count:8})
    expect(compact(zones,100)).toMatchObject({low:38.2,high:88.7,count:10})
    expect(compact(zones,40)).toMatchObject({low:61.8,high:61.8,count:4})
    expect(compact([],80)).toBeNull()
  })
  it('never counts a partially overlapping interval',()=>{
    expect(compact([{bounds:[50,78.6],count:2},{bounds:[61.8,61.8],count:1}],80))
      .toMatchObject({low:50,high:78.6,count:3})
  })
})
