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

describe('Wellen-Detailseite', () => {
  const html = readFileSync('public/desk/4-content.html', 'utf8')
  const layout = new Function(
    html.slice(html.indexOf('function levelLayout('), html.indexOf('const fmt =')) + ';return levelLayout',
  )()
  it('keeps overlapping ranges separate and reuses space for adjacent ranges', () => {
    const ranges = [[50,61.8],[61.8,78.6],[50,78.6],[55,88.7]].map(bounds => ({bounds}))
    const {lanes,laneOf} = layout([50,55,61.8,78.6,88.7], ranges)
    expect(lanes).toHaveLength(3)
    expect(laneOf.get(ranges[0])).toBe(laneOf.get(ranges[1]))
    expect(laneOf.get(ranges[2])).not.toBe(laneOf.get(ranges[1]))
  })
  it('keeps close levels readable and centers a single level', () => {
    const result = layout([50,50.001,100], [])
    expect(result.height).toBeLessThan(600)
    expect(result.expanded).toBe(true)
    expect(layout([50], []).y(50)).toBe(50)
  })
  it('uses the parent theme and live wave model without preview controls', () => {
    expect(html).toContain('parent.activeTheme()')
    expect(html).toContain('parent.sessionData.waves')
    expect(html).not.toContain('themes')
    expect(html).not.toContain('Beispieldaten')
  })
  it('counts missing subdivisions in the denominator of their own structure', () => {
    const code = html.slice(html.indexOf('const structureGroups ='), html.indexOf('let variants ='))
    const render = new Function('data','d','pct','esc', "let html='';"+code+';return html')
    const rows = ['Dreiteilig','Fünfteilig','Ohne Angabe'].map(Unterteilung=>({Wellenstruktur:'ABC',Unterteilung}))
    const out = render([...rows,{Wellenstruktur:'Impuls',Unterteilung:'Fünfteilig'}],4,
      (n:number,d:number)=>Math.round(n*100/d)+' %',(s:string)=>s)
    expect(out).toContain('1 von 3 · 33 %')
    expect(out).toContain('ABC 1 von 3 (33 %)')
    expect(out).toContain('1 von 1 · 100 %')
  })
})
