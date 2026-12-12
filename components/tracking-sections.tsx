import Link from 'next/link'

const mainViews = [
  { id: 'ergebnis', label: 'Ergebnis und Planabweichungen' },
  { id: 'fibonacci', label: 'Wellenstatistik' },
  { id: 'setup', label: 'Setup-Vergleich' },
] as const

const moreViews = [
  { id: 'prozess', label: 'Bot-Vergleich und Kursabweichungen' },
  { id: 'stimmung', label: 'Stimmung' },
  { id: 'monte-carlo', label: 'Monte Carlo' },
  { id: 'muster', label: 'Zeitmuster' },
  { id: 'depots', label: 'Depot-Vergleich' },
  { id: 'zonen', label: 'Zonen-Trefferquote' },
  { id: 'instrumente', label: 'Instrumente' },
  { id: 'analyse', label: 'Analyse und Umsetzung' },
] as const

const views = [...mainViews, ...moreViews]
type View = (typeof views)[number]
export type TrackingView = View['id']

export function trackingView(value: string | string[] | undefined): TrackingView {
  return views.find(view => view.id === value)?.id ?? 'ergebnis'
}

function ViewLink({ view, current }: { view: View; current: TrackingView }) {
  return (
    <Link
      href={view.id === 'ergebnis' ? '/tracking' : '/tracking?ansicht=' + view.id}
      prefetch={false}
      aria-current={current === view.id ? 'page' : undefined}
      className="rounded-lg border border-border bg-background/40 px-3 py-1.5 text-sm transition-colors hover:border-primary/40 aria-[current=page]:border-primary aria-[current=page]:text-primary"
    >
      {view.label}
    </Link>
  )
}

export function TrackingNav({ current }: { current: TrackingView }) {
  return (
    <nav className="mt-4 space-y-3" aria-label="Auswertungen">
      <div className="flex flex-wrap gap-2">
        {mainViews.map(view => <ViewLink key={view.id} view={view} current={current} />)}
      </div>
      <details open={moreViews.some(view => view.id === current)}>
        <summary className="cursor-pointer text-sm text-muted-foreground">Weitere Auswertungen</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          {moreViews.map(view => <ViewLink key={view.id} view={view} current={current} />)}
        </div>
      </details>
    </nav>
  )
}

export function TrackingSection({ id, children }: { id: TrackingView; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-8 space-y-4 border-t border-border/60 pt-6">
      <h3 className="text-lg font-semibold">{views.find(view => view.id === id)?.label}</h3>
      {children}
    </section>
  )
}
