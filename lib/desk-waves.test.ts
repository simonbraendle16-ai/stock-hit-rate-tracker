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
      hits: [100, 161.8],
    })
    expect(r).not.toHaveProperty('evidence')
  })
  it('does not turn zones or missed levels into point reversals', () => {
    const r = deskWave({
      ...row,
      section: null,
      evidence: { reversalZone: [50, 61.8], reversalLocation: 'between_levels', missedLevels: [78.6] },
    })
    expect(r).toMatchObject({ Gruppe: 'Aktien', hits: [], misses: [78.6], turn: null, between: [50, 61.8] })
  })
  it.each(['laufend', 'ungueltig', 'unklar'])('keeps %s in counts without confirmed results', (status) => {
    expect(deskWave({ ...row, status, evidence: { keyFibLevel: 100 } })).toMatchObject({
      eligible: false,
      hits: [],
      turn: null,
    })
  })
  it('excludes uncertain measurements', () => {
    expect(
      deskWave({ ...row, evidence: { measurementConfidence: 'unklar', reachedLevels: [50] } }).hits,
    ).toEqual([])
  })
})
