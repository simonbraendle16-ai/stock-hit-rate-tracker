import { TradeAnalysis } from '@/components/trade-analysis'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  getDisciplineStats,
  getEquityStats,
  getPortfolioComparison,
  getMonteCarloStats,
  getMoodStats,
  getSetupStats,
  getTimeStats,
  getZoneStats,
  listTrades,
} from '@/app/actions/trades'
import type { TradeRow } from '@/lib/trade-stats'
import { CockpitHeader } from '@/components/cockpit-header'
import { DisciplineBar, CockpitStats } from '@/components/discipline-overview'
import {
  PortfolioHitRateChart,
  PortfolioProfitChart,
} from '@/components/portfolio-comparison-charts'
import { PaperBadge, PaperNotice } from '@/components/paper-badge'
import { PortfolioSwitcher } from '@/components/portfolio-switcher'
import { getScopeContext } from '@/app/actions/portfolios'
import { EquityChart } from '@/components/equity-chart'
import { ExportTradesButton } from '@/components/export-trades-button'
import { MoodStatsPanel } from '@/components/mood-stats'
import { MonteCarloPanel } from '@/components/monte-carlo-panel'
import { SetupComparisonPanel } from '@/components/setup-comparison-panel'
import { TimeHeatmapPanel } from '@/components/time-heatmap-panel'
import { BotTwinPanel } from '@/components/bot-twin-panel'
import { ExcursionPanel } from '@/components/excursion-panel'
import { InstrumentCardGrid } from '@/components/instrument-card-grid'
import { PrognosisGapRow } from '@/components/prognosis-gap-row'
import { SectionLabel } from '@/components/section-label'
import { getBotTwinStats } from '@/app/actions/bot-twin'
import { getInstrumentCards } from '@/app/actions/instruments'
import { formatMoney } from '@/lib/format'
import { getFibonacciData } from '@/app/actions/fibonacci'
import { FibonacciPanel } from '@/components/fibonacci-panel'
import { TrackingNav, TrackingSection, trackingView, type TrackingView } from '@/components/tracking-sections'

function monthKey(t: TradeRow): string {
  const d = t.closedAt ? new Date(t.closedAt) : new Date(t.createdAt)
  return d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' })
}

export default async function TrackingPage({ searchParams }: {
  searchParams: Promise<{ ansicht?: string | string[] }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  const view = trackingView((await searchParams).ansicht)
  const kontext = await getScopeContext()

  return (
    <div className="min-h-svh">
      <CockpitHeader userLabel={session.user.name || session.user.email} />
      <main id="cockpit-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Auswertung
              </h2>
              {/* Im Übungsdepot trägt der Seitenkopf das Abzeichen — jede Zahl
                  darunter ist Papiergeld, und das muss man auf den ersten Blick
                  sehen, nicht erst am einzelnen Panel. */}
              {kontext.isPaper && <PaperBadge />}
            </div>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {kontext.active
                ? `Depot „${kontext.active.name}" — dein statistischer Vorteil über viele Trades.`
                : 'Alle Echtgeld-Depots zusammen — dein statistischer Vorteil über viele Trades.'}
            </p>
            {kontext.isPaper && <PaperNotice className="mt-1 max-w-xl" />}
          </div>
          <ExportTradesButton />
        </div>
        <TrackingNav current={view} />
        <TrackingSection id={view}>
          <TrackingContent view={view} kontext={kontext} />
        </TrackingSection>
      </main>
    </div>
  )
}

type Scope = Awaited<ReturnType<typeof getScopeContext>>

async function TrackingContent({ view, kontext }: { view: TrackingView; kontext: Scope }) {
  switch (view) {
    case 'ergebnis': return <TrackingSummary currency={kontext.currency} />
    case 'setup': return <SetupComparisonPanel stats={await getSetupStats()} />
    case 'stimmung': return <MoodStatsPanel stats={await getMoodStats()} />
    case 'monte-carlo': return <MonteCarloPanel stats={await getMonteCarloStats()} />
    case 'muster': return <TimeHeatmapPanel stats={await getTimeStats()} />
    case 'prozess': {
      const stats = await getBotTwinStats()
      return <div className="space-y-4"><BotTwinPanel stats={stats} /><ExcursionPanel stats={stats.excursion} /></div>
    }
    case 'fibonacci': {
      const fibonacci = await getFibonacciData()
      return (
        <>
          <p className="mt-3 text-sm text-muted-foreground">
            Beobachtete Korrekturtiefen deiner Instrumente, unabhängig vom ausgewählten Depot.
            Filtere nach Welle, Markt und Zeitraum; nur abgeschlossene Messungen zählen in die Statistik.
          </p>
          <div className="mt-4">
            <FibonacciPanel {...fibonacci} />
          </div>
        </>
      )
    }
    case 'depots': {
      const depotVergleich = await getPortfolioComparison()
      return (
        <>
        <div className="mt-4">
          <SectionLabel>Depot-Vergleich</SectionLabel>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <PortfolioHitRateChart groups={depotVergleich} />
          <PortfolioProfitChart groups={depotVergleich} />
        </div>
        </>
      )
    }
    case 'instrumente': {
      const instruments = await getInstrumentCards()
      return (
        <>
          <PrognosisGapRow overall={instruments.overall} />
        <div className="mt-8">
          <SectionLabel>Je Instrument · Prognose und Umsetzung</SectionLabel>
          <InstrumentCardGrid
            cards={instruments.cards}
            quotes={instruments.quotes}
            currency={kontext.currency}
            emptyHint="Sobald Prognosen oder Trades zu einem Instrument vorliegen, steht es hier."
          />
        </div>
        </>
      )
    }
    case 'zonen': {
      const zoneStats = await getZoneStats()
      return (
        <>
        <div className="mt-4 panel sheen p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Zonen-Trefferquote
          </p>
          {zoneStats.total === 0 ? (
            <p className="mt-2 font-mono text-xs text-muted-foreground">
              Noch keine Daten — sobald Setups/Analysen anlaufen oder als „nicht angelaufen"
              markiert werden.
            </p>
          ) : (
            <>
              <div className="mt-1 flex items-end justify-between gap-3">
                <p
                  className={`font-heading text-4xl font-bold ${zoneStats.rate >= 50 ? 'text-positive' : 'text-warning'}`}
                >
                  {zoneStats.rate.toFixed(0)}%
                </p>
                <div className="flex gap-4 font-mono text-[11px]">
                  <span className="text-positive">{zoneStats.reached} angelaufen</span>
                  <span className="text-warning">{zoneStats.notReached} nicht angelaufen</span>
                </div>
              </div>
              <div className="bar-track mt-3 flex h-2 overflow-hidden">
                <div
                  className="h-full bg-positive"
                  style={{ width: `${zoneStats.rate}%` }}
                />
                <div
                  className="h-full bg-warning"
                  style={{ width: `${100 - zoneStats.rate}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                Wie oft deine geplanten Zonen tatsächlich angelaufen wurden — über Trades und
                Analysen. Niedrige Quote = Zonen zu eng/falsch gesetzt. Zählt nicht in
                Gewinn/Verlust oder Trefferquote.
              </p>
            </>
          )}
        </div>
        </>
      )
    }
    case 'analyse': {
      const [fibonacci, trades] = await Promise.all([getFibonacciData(), listTrades()])
      const tradeIds = new Set(trades.map(t => t.id))
      return (
        <>
          <div className="mt-4"><TradeAnalysis rows={fibonacci.tradeCoverage.filter(t => tradeIds.has(t.id))} samples={fibonacci.samples.filter(t => tradeIds.has(t.id))} scopeLabel={kontext.active ? `Depot ${kontext.active.name}` : "Alle Echtgeld-Depots"} /></div>
        </>
      )
    }
  }
}

async function TrackingSummary({ currency }: { currency: Scope["currency"] }) {
  const [stats, trades, equity] = await Promise.all([getDisciplineStats(), listTrades(), getEquityStats()])
  const completed = trades.filter((t) => t.status === 'abgeschlossen')

  // Ergebnis-Aufschlüsselung: 4 Buckets (Plan × Ergebnis)
  const buckets = {
    winPlan: completed.filter((t) => t.result === 'gewinn' && t.followedPlan).length,
    lossPlan: completed.filter((t) => t.result === 'verlust' && t.followedPlan).length,
    winDeviate: completed.filter((t) => t.result === 'gewinn' && t.followedPlan === false).length,
    lossDeviate: completed.filter((t) => t.result === 'verlust' && t.followedPlan === false).length,
  }
  const bucketDefs = [
    { label: 'Gewinn + Plan befolgt', value: buckets.winPlan, color: 'var(--positive)' },
    { label: 'Verlust + Plan befolgt', value: buckets.lossPlan, color: 'var(--primary)' },
    { label: 'Gewinn + abgewichen', value: buckets.winDeviate, color: 'var(--warning)' },
    { label: 'Verlust + abgewichen', value: buckets.lossDeviate, color: 'var(--destructive)' },
  ]
  const maxBucket = Math.max(1, ...bucketDefs.map((b) => b.value))

  // Monatsverlauf: Plan befolgt vs. abgewichen
  const byMonth = new Map<string, { followed: number; deviated: number }>()
  for (const t of completed) {
    const k = monthKey(t)
    const e = byMonth.get(k) ?? { followed: 0, deviated: 0 }
    if (t.followedPlan) e.followed++
    else if (t.followedPlan === false) e.deviated++
    byMonth.set(k, e)
  }
  const months = [...byMonth.entries()]
  const maxMonth = Math.max(1, ...months.map(([, v]) => v.followed + v.deviated))

  return (
    <>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <DisciplineBar stats={stats} />
          </div>
          <div className="panel sheen p-4 lg:col-span-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Erwartungswert
            </p>
            <p
              className={`mt-1 font-heading text-4xl font-bold ${stats.expectancy >= 0 ? 'text-positive' : 'text-destructive'}`}
            >
              {stats.expectancy >= 0 ? '+' : ''}
              {stats.expectancy.toFixed(2)}R
            </p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">
              Durchschnittliches R-Vielfaches je entschiedenem Trade. Positiv = dein Vorteil
              setzt sich langfristig durch.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <CockpitStats stats={stats} />
        </div>
        {/* Equity-Kurve + Risiko-Kennzahlen */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <EquityChart stats={equity} currency={currency} />
          </div>
          <div className="grid grid-cols-2 gap-4 lg:col-span-1 lg:grid-cols-1">
            <div className="panel sheen p-4">
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Max. Drawdown
              </p>
              <p className="mt-1 font-heading text-3xl font-bold text-destructive">
                {formatMoney(equity.maxDrawdown, currency, {
                  maximumFractionDigits: 0,
                })}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                −{equity.maxDrawdownPct.toFixed(1)} % vom Hoch (nur Echtgeld)
              </p>
            </div>
            <div className="panel sheen p-4">
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Verlust-Serie
              </p>
              <p
                className={`mt-1 font-heading text-3xl font-bold ${equity.currentLossStreak > 0 ? 'text-warning' : 'text-positive'}`}
              >
                ×{equity.currentLossStreak}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                aktuell · längste Serie: ×{equity.worstLossStreak}
              </p>
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Ergebnis-Aufschlüsselung */}
          <div className="panel sheen p-4">
            <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Ergebnis-Aufschlüsselung
            </p>
            <div className="space-y-3">
              {bucketDefs.map((b) => (
                <div key={b.label}>
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-muted-foreground">{b.label}</span>
                    <span className="text-foreground">{b.value}</span>
                  </div>
                  <div className="bar-track mt-1 h-2">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(b.value / maxBucket) * 100}%`, background: b.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Monatsverlauf */}
          <div className="panel sheen p-4">
            <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Monatsverlauf · Plan befolgt vs. abgewichen
            </p>
            {months.length === 0 ? (
              <p className="font-mono text-xs text-muted-foreground">
                Noch keine abgeschlossenen Trades.
              </p>
            ) : (
              <div className="flex h-40 items-end gap-3">
                {months.map(([k, v]) => {
                  const total = v.followed + v.deviated
                  return (
                    <div key={k} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className="flex w-full flex-col-reverse overflow-hidden rounded-md"
                        style={{ height: `${(total / maxMonth) * 100}%`, minHeight: 4 }}
                      >
                        <div
                          className="bg-positive"
                          style={{ height: `${total ? (v.followed / total) * 100 : 0}%` }}
                        />
                        <div
                          className="bg-destructive"
                          style={{ height: `${total ? (v.deviated / total) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9px] text-muted-foreground">{k}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
    </>
  )
}
