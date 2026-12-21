import type { FibEvidence } from './fibonacci'
import { STRUCTURES, structureCode, DURATION_CLASSES, RESEARCH_LEVELS } from './fibonacci-catalogue'
import { waveVariant } from './fibonacci-wave-variants'
import { waveDurationFromDays } from './fibonacci-wave-duration'

type Source = {
  observedOn: string
  ticker: string
  market: string
  section: string | null
  wave: string
  timeframe: string
  degree: string
  structure: string | null
  status: string
  measurementKind: string
  evidence: FibEvidence
}

// Only expose fields used by the charts. No free-form notes, IDs or provenance.
export function deskWave(row: Source) {
  const e = row.evidence ?? {}
  const unknown = 'Ohne Angabe'
  const code = e.structureCode ?? structureCode(row.structure)
  const eligible = row.status === 'abgeschlossen' && e.measurementConfidence !== 'unklar'
  const zone = e.reversalZone
  const turn = eligible && e.reversalLocation === 'at_level' && zone && zone[0] === zone[1] ? zone[0] : null
  const between =
    eligible && e.reversalLocation === 'between_levels' && zone && zone[0] < zone[1] ? zone : null
  const hits = eligible
    ? [
        ...new Set(
          [...(e.reachedLevels ?? []), e.keyFibLevel, turn].filter((v): v is number => typeof v === 'number'),
        ),
      ]
    : []
  const misses = eligible
    ? [
        ...new Set([
          ...(e.missedLevels ?? []),
          ...RESEARCH_LEVELS.filter(
            (l) =>
              e.targetContact === 'not_reached' &&
              e.targetZone &&
              l >= e.targetZone[0] &&
              l <= e.targetZone[1],
          ),
        ]),
      ]
    : []
  const duration = waveDurationFromDays(e.durationDays) ?? e.durations?.wave
  const bucket = DURATION_CLASSES.find(([id]) => id === duration?.bucket)
  const label = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 12 }) + ' %'
  return {
    Datum: row.observedOn,
    Gruppe: row.section || row.market || unknown,
    Symbol: row.ticker,
    Welle: row.wave,
    Variante: waveVariant(e.waveVariant)?.label ?? unknown,
    Wellenstruktur: STRUCTURES.find(([id]) => id === code)?.[1] ?? row.structure ?? unknown,
    Unterteilung:
      e.subdivision === 'three_part' ? 'Dreiteilig' : e.subdivision === 'five_part' ? 'Fünfteilig' : unknown,
    Messart: row.measurementKind === 'expansion' ? 'Expansion' : 'Retracement',
    Richtung: e.waveDirection === 'long' ? 'Aufwärts' : e.waveDirection === 'short' ? 'Abwärts' : unknown,
    Zeiteinheit: row.timeframe,
    Wellengrad: row.degree,
    Dauer: row.status === 'abgeschlossen' && bucket ? bucket[1] : unknown,
    Zeitbasis:
      duration?.timeBasis === 'calendar'
        ? 'Kalenderzeit'
        : duration?.timeBasis === 'trading'
          ? 'Handelszeit'
          : unknown,
    Umkehr: turn != null ? label(turn) : between ? between.map(label).join(' – ') : unknown,
    Status:
      (
        {
          laufend: 'Laufend',
          abgeschlossen: 'Abgeschlossen',
          ungueltig: 'Ungültig',
          unklar: 'Unklar',
        } as Record<string, string>
      )[row.status] ?? unknown,
    eligible,
    hits,
    misses,
    turn,
    between,
    approximate: e.reversalPrecision === 'approximate',
  }
}
