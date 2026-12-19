'use client'

import e8Bindings from '@/lib/e8-bindings.json'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ChoiceButton, Field, FormSection, InlineNotice } from '@/components/form-frame'
import { PaperBadge } from '@/components/paper-badge'
import {
  Archive,
  ArchiveRestore,
  Banknote,
  Check,
  FlaskConical,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { currencySymbol } from '@/lib/format'
import { assignPortfolioCurrency, changePortfolioCurrency } from '@/app/actions/portfolios'
import {
  archivePortfolio,
  createPortfolio,
  deletePortfolio,
  renamePortfolio,
  unarchivePortfolio,
  updatePortfolioMoney,
  updatePortfolioFxRates,
  useAutomaticPortfolioFx as selectAutomaticPortfolioFx,
} from '@/app/actions/portfolios'
import {
  MAX_PORTFOLIO_NAME,
  normalizePortfolioKind,
  type PortfolioKind,
  type PortfolioRow,
} from '@/lib/portfolio-scope'
import { parseFxRates } from '@/lib/margin'
import { cn } from '@/lib/utils'

const inputCls = 'input-ocean h-11 font-mono'

/**
 * Depot-Verwaltung (Etappe 12) — der Ort, an dem Startkapital und Gebühren
 * jetzt leben.
 *
 * Sie standen bis hierher in den kontoweiten Einstellungen. Das ging nur so
 * lange, wie es genau ein Konto gab. Mit Depots gehören sie an das Depot: Zwei
 * Broker kosten verschieden, und ein Übungsdepot braucht ein eigenes
 * Papier-Startkapital, damit die Übung überhaupt eine Bilanz hat.
 *
 * Die Regeln (Namen, Löschen, Archivieren, Art-Änderung) stehen rein und getestet
 * in `lib/portfolio-scope.ts`; hier werden nur die Aktionen aufgerufen. Die
 * Fehlersätze kommen vom Server, damit Oberfläche und Serveraktion nie
 * unterschiedliche Auskunft geben.
 */
export function PortfolioManager({
  portfolios,
  usage,
  currency,
}: {
  portfolios: PortfolioRow[]
  /** Wie viele Trades in welchem Depot liegen — entscheidet über Löschen. */
  usage: { portfolioId: number; trades: number; open: number }[]
  currency: string
}) {
  const [anlegen, setAnlegen] = useState(false)
  const sym = currencySymbol(currency)

  const aktiv = portfolios.filter((p) => p.archivedAt == null)
  const archiviert = portfolios.filter((p) => p.archivedAt != null)
  const anzahl = (id: number) => usage.find((u) => u.portfolioId === id)?.trades ?? 0

  return (
    <FormSection
      icon={Wallet}
      title="Depots"
      hint="Jedes Depot hat eigenes Kapital und eigene Gebühren. Das Depot bestimmt, ob ein Trade mit echtem Geld läuft."
      delay="rise-in-2"
    >
      <div className="flex flex-col gap-3">
        {aktiv.map((p) => (
          <DepotZeile key={p.id} p={p} trades={anzahl(p.id)} sym={currencySymbol(p.currency ?? currency)} alle={portfolios} />
        ))}

        {archiviert.length > 0 && (
          <>
            <p className="eyebrow mt-2">Archiv</p>
            {archiviert.map((p) => (
              <DepotZeile key={p.id} p={p} trades={anzahl(p.id)} sym={currencySymbol(p.currency ?? currency)} alle={portfolios} />
            ))}
          </>
        )}

        {anlegen ? (
          <NeuesDepot sym={sym} onFertig={() => setAnlegen(false)} />
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => setAnlegen(true)}
            className="h-11 font-mono text-xs"
          >
            <Plus className="size-4" /> DEPOT ANLEGEN
          </Button>
        )}
      </div>

      <p className="note">
        Ein Depot mit Trades wird nie gelöscht, sondern archiviert — die Historie bleibt lesbar.
        Die Art (Echtgeld oder Demo) steht nach dem ersten Trade fest, weil eine Änderung die
        Bilanz rückwirkend umschreiben würde.
      </p>
    </FormSection>
  )
}

function DepotZeile({
  p,
  trades,
  sym,
  alle,
}: {
  p: PortfolioRow
  trades: number
  sym: string
  alle: PortfolioRow[]
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [umbenennen, setUmbenennen] = useState(false)
  const [name, setName] = useState(p.name)
  const [startCapital, setStartCapital] = useState(String(p.startCapital))
  const [feeEntry, setFeeEntry] = useState(String(p.defaultFeeEntry))
  const [feeExit, setFeeExit] = useState(String(p.defaultFeeExit))
  const [conversionCapital, setConversionCapital] = useState('')
  const [conversionRate, setConversionRate] = useState('')
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof changePortfolioCurrency>> | null>(null)
  const [accountCurrency, setAccountCurrency] = useState(p.currency ?? '')

  const kind = normalizePortfolioKind(p.kind)
  const demo = kind === 'demo'
  const archiviert = p.archivedAt != null
  const e8Binding = demo && !archiviert
    ? e8Bindings.find((b) => b.portfolioId === p.id && b.portfolioName === p.name && b.currency === p.currency)
    : undefined
  const letztesEchtgeld =
    !demo &&
    !archiviert &&
    alle.filter((x) => normalizePortfolioKind(x.kind) === 'echtgeld' && x.archivedAt == null)
      .length === 1

  const lauf = async (fn: () => Promise<unknown>, erfolg: string) => {
    setBusy(true)
    try {
      await fn()
      toast.success(erfolg)
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  const geaendert =
    parseFloat(startCapital) !== p.startCapital ||
    parseFloat(feeEntry) !== p.defaultFeeEntry ||
    parseFloat(feeExit) !== p.defaultFeeExit

  return (
    <div
      className={cn(
        'panel-sunken flex flex-col gap-3 p-3',
        archiviert && 'opacity-70',
        demo && 'border-l-2 border-l-[color-mix(in_oklab,var(--warning)_55%,transparent)]',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {demo ? (
            <FlaskConical className="size-4 shrink-0 text-[var(--warning)]" aria-hidden />
          ) : (
            <Landmark className="size-4 shrink-0 text-positive" aria-hidden />
          )}
          {umbenennen ? (
            <div className="flex items-center gap-1">
              <Input
                value={name}
                maxLength={MAX_PORTFOLIO_NAME}
                onChange={(e) => setName(e.target.value)}
                className="input-ocean h-9 w-44 font-mono text-sm"
                autoFocus
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={busy}
                title="Namen speichern"
                onClick={() =>
                  lauf(async () => {
                    await renamePortfolio(p.id, name)
                    setUmbenennen(false)
                  }, 'Depot umbenannt.')
                }
              >
                <Check className="size-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                title="Abbrechen"
                onClick={() => {
                  setName(p.name)
                  setUmbenennen(false)
                }}
              >
                <X className="size-4" />
              </Button>
            </div>
          ) : (
            <>
              <span className="truncate font-medium">{p.name}</span>
              <button
                type="button"
                onClick={() => setUmbenennen(true)}
                className="text-muted-foreground transition-colors hover:text-foreground"
                title="Umbenennen"
              >
                <Pencil className="size-3.5" />
              </button>
              {demo && <PaperBadge size="compact" />}
              {archiviert && <span className="eyebrow">archiviert</span>}
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <span className="font-mono text-[11px] text-muted-foreground">
            {trades} {trades === 1 ? 'Trade' : 'Trades'}
          </span>
          {archiviert ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={busy}
              title="Aus dem Archiv zurückholen"
              onClick={() => lauf(() => unarchivePortfolio(p.id), 'Depot zurückgeholt.')}
            >
              <ArchiveRestore className="size-4" />
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={busy || letztesEchtgeld}
              title={
                letztesEchtgeld
                  ? 'Das letzte aktive Echtgeld-Depot kann nicht archiviert werden.'
                  : 'Archivieren — fällt aus Umschalter und Aggregat, Historie bleibt.'
              }
              onClick={() => lauf(() => archivePortfolio(p.id), 'Depot archiviert.')}
            >
              <Archive className="size-4" />
            </Button>
          )}
          {trades === 0 && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={busy}
              title="Löschen (nur weil dieses Depot leer ist)"
              onClick={() => lauf(() => deletePortfolio(p.id), 'Depot gelöscht.')}
            >
              <Trash2 className="size-4 text-destructive" />
            </Button>
          )}
        </div>
      </div>
      {e8Binding && (
        <p className="text-xs text-muted-foreground">
          {e8Binding.product} · {e8Binding.platform} · Lokaler Lesezugriff
        </p>
      )}

      <Field label="Tatsächliche Depotwährung">
        <select value={accountCurrency} disabled={busy || archiviert} onChange={e => { setAccountCurrency(e.target.value); setPreview(null); setConversionRate(''); setConversionCapital('') }} className="input-ocean h-11 rounded-lg px-2.5 font-mono text-sm">
          <option value="" disabled={!!p.currency}>Noch nicht bestätigt</option>
          {['EUR', 'USD', 'CHF', 'GBP'].map(code => <option key={code} value={code}>{code}</option>)}
        </select>
        {p.currency && accountCurrency && accountCurrency !== p.currency && (
          <div className="space-y-3 rounded-lg border p-3">
            <label className="block">Kurs für 1 {p.currency} in {accountCurrency}
              <Input type="number" step="any" min="0" value={conversionRate} disabled={busy}
                onChange={e => { setConversionRate(e.target.value); setPreview(null) }} />
            </label>
            <label className="block">Neues Startkapital in {accountCurrency}
              <Input type="number" step="any" min="0" value={conversionCapital} disabled={busy}
                onChange={e => { setConversionCapital(e.target.value); setPreview(null) }} />
            </label>
            <p className="note">Der Kurs gilt für Gebühren und Einsätze. Bei Trades mit Kursen in {accountCurrency} gilt der gespeicherte Wechselkurs des Trades. Stückzahlen und Einstiegspreise bleiben gleich. Die bisherigen Depot-Wechselkurse werden zurückgesetzt.</p>
            {preview?.error && <p role="alert">{preview.error}</p>}
            {preview?.stamp && <div aria-live="polite" className="space-y-1">
              <p>Startkapital {preview.oldCapital} {p.currency} → {preview.capital} {accountCurrency}</p>
              <p>Neue Standardgebühren für Einstieg und Ausstieg {(preview.entry * Number(conversionRate)).toFixed(2)} / {(preview.exit * Number(conversionRate)).toFixed(2)} {accountCurrency}</p>
              <p>{preview.items.length} Trades betroffen</p>
              {preview.items.map(t => <p key={t.id}>#{t.id} · {t.before == null ? 'Kein Einsatz hinterlegt' : t.before.toFixed(2) + ' ' + p.currency + ' → ' + t.after?.toFixed(2) + ' ' + accountCurrency} · Faktor {t.factor.toFixed(6)}</p>)}
            </div>}
            <Button type="button" disabled={busy || !(Number(conversionRate)>0 && Number(conversionCapital)>0)}
              onClick={async () => {
                setBusy(true)
                try {
                  const data = await changePortfolioCurrency(p.id, p.currency!, accountCurrency, Number(conversionRate), Number(conversionCapital), preview?.stamp ?? null)
                  if (data.changed) { window.location.reload(); return }
                  setPreview(data)
                } catch { setPreview(null); toast.error('Währungswechsel nicht bestätigt. Bitte Depot neu laden.') }
                finally { setBusy(false) }
              }}>{preview?.stamp ? 'Verbindlich auf ' + accountCurrency + ' umstellen' : 'Umrechnung prüfen'}</Button>
          </div>
        )}
        {!p.currency && <>
          <p className="note">Ordnet bestehende Zahlen ihrer tatsächlichen Währung zu. Keine Umrechnung; erst nach Abgleich mit dem Broker bestätigen.</p>
          <Button type="button" disabled={busy || !accountCurrency} onClick={() => lauf(() => assignPortfolioCurrency(p.id, accountCurrency), 'Depotwährung bestätigt.')} variant="outline">Depotwährung bestätigen</Button>
        </>}
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={demo ? `Papier-Startkapital (${sym})` : `Startkapital (${sym})`}>
          <Input
            type="number"
            step="any"
            min="0"
            value={startCapital}
            onChange={(e) => setStartCapital(e.target.value)}
            className={inputCls}
          />
        </Field>
        {/* Im Übungsdepot sind Gebühren immer 0 — Papier kostet nichts. Das ist
            keine Vorbelegung, sondern die Regel, also gibt es kein Feld dafür. */}
        {demo ? (
          <div className="sm:col-span-2 flex items-end">
            <p className="note">
              Auf Papier fallen keine Gebühren an. Setze das Papier-Startkapital am besten
              gleich hoch wie dein echtes — nur dann sind die Prozentzahlen vergleichbar.
            </p>
          </div>
        ) : (
          <>
            <Field label={`Gebühr Kauf (${sym})`}>
              <Input
                type="number"
                step="any"
                min="0"
                value={feeEntry}
                onChange={(e) => setFeeEntry(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label={`Gebühr Verkauf (${sym})`}>
              <Input
                type="number"
                step="any"
                min="0"
                value={feeExit}
                onChange={(e) => setFeeExit(e.target.value)}
                className={inputCls}
              />
            </Field>
          </>
        )}
      </div>

      <FxKurse depot={p} sym={sym} busy={busy} lauf={lauf} />

      {geaendert && (
        <Button
          type="button"
          disabled={busy}
          className="h-10 self-start font-mono text-xs font-bold tracking-wider"
          onClick={() =>
            lauf(
              () =>
                updatePortfolioMoney({
                  id: p.id,
                  startCapital: parseFloat(startCapital),
                  defaultFeeEntry: parseFloat(feeEntry),
                  defaultFeeExit: parseFloat(feeExit),
                }),
              'Depot gespeichert.',
            )
          }
        >
          {busy ? 'WIRD GESPEICHERT…' : 'DEPOT SPEICHERN'}
        </Button>
      )}
    </div>
  )
}

function NeuesDepot({ sym, onFertig }: { sym: string; onFertig: () => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<PortfolioKind>('echtgeld')
  const [startCapital, setStartCapital] = useState('10000')
  const [feeEntry, setFeeEntry] = useState('9')
  const [feeExit, setFeeExit] = useState('9')

  const anlegen = async () => {
    setBusy(true)
    try {
      await createPortfolio({
        name,
        kind,
        startCapital: parseFloat(startCapital),
        defaultFeeEntry: parseFloat(feeEntry),
        defaultFeeExit: parseFloat(feeExit),
      })
      toast.success('Depot angelegt.')
      onFertig()
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Anlegen fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel-sunken flex flex-col gap-3 p-3">
      <p className="eyebrow">Neues Depot</p>

      <Field label="Name *">
        <Input
          value={name}
          maxLength={MAX_PORTFOLIO_NAME}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Comdirect, Trade Republic, Übung Scalping"
          className={inputCls}
          autoFocus
        />
      </Field>

      <Field
        label="Art *"
        as="div"
        hint="Nach dem ersten Trade nicht mehr änderbar — eine Änderung würde die Bilanz rückwirkend umschreiben."
      >
        <div className="grid grid-cols-2 gap-2">
          <ChoiceButton
            active={kind === 'echtgeld'}
            tone="positive"
            icon={Banknote}
            onClick={() => setKind('echtgeld')}
          >
            ECHTES GELD
          </ChoiceButton>
          <ChoiceButton
            active={kind === 'demo'}
            tone="warning"
            icon={FlaskConical}
            onClick={() => setKind('demo')}
          >
            ÜBUNG · PAPIER
          </ChoiceButton>
        </div>
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={kind === 'demo' ? `Papier-Startkapital (${sym})` : `Startkapital (${sym})`}>
          <Input
            type="number"
            step="any"
            min="0"
            value={startCapital}
            onChange={(e) => setStartCapital(e.target.value)}
            className={inputCls}
          />
        </Field>
        {kind === 'echtgeld' && (
          <>
            <Field label={`Gebühr Kauf (${sym})`}>
              <Input
                type="number"
                step="any"
                min="0"
                value={feeEntry}
                onChange={(e) => setFeeEntry(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label={`Gebühr Verkauf (${sym})`}>
              <Input
                type="number"
                step="any"
                min="0"
                value={feeExit}
                onChange={(e) => setFeeExit(e.target.value)}
                className={inputCls}
              />
            </Field>
          </>
        )}
      </div>

      {kind === 'demo' && (
        <InlineNotice tone="warning" icon={FlaskConical}>
          Übungsdepot: Alle Beträge sind Papiergeld, Gebühren fallen keine an, und nichts daraus
          zählt in eine Echtgeld-Kennzahl oder wird mit Freunden geteilt.
        </InlineNotice>
      )}

      <div className="flex gap-2">
        <Button
          type="button"
          disabled={busy || !name.trim()}
          onClick={anlegen}
          className="h-10 font-mono text-xs font-bold tracking-wider"
        >
          {busy ? 'WIRD ANGELEGT…' : 'ANLEGEN'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onFertig}
          className="h-10 font-mono text-xs"
        >
          ABBRECHEN
        </Button>
      </div>
    </div>
  )
}

/**
 * Umrechnungskurse eines Depots (Plan Demo-Handel, Teil 3).
 *
 * Warum das überhaupt hier steht: Die App rechnet Währungen NIRGENDS um, und
 * das bleibt so. Genau eine Prüfung braucht sie trotzdem — ein ES-Einschuss
 * notiert in USD, das Konto in EUR. Ohne hinterlegten Kurs wird nicht geprüft,
 * und die App sagt das, statt 27.000 USD gegen 27.000 EUR zu halten und dabei
 * um knapp zehn Prozent danebenzuliegen.
 *
 * Die Richtung ist bewusst ausgeschrieben („1 USD = … EUR"): „EUR/USD 1,09"
 * lässt sich in beide Richtungen lesen, und ein umgedrehter Kurs verschiebt
 * jede Deckungszahl um 18 Prozent.
 *
 * Der Zeitstempel steht daneben, weil er die Aussage begrenzt. Ein halbes Jahr
 * alter Wechselkurs ist kein Kurs, sondern eine Erinnerung.
 */
function FxKurse({
  depot,
  sym,
  busy,
  lauf,
}: {
  depot: PortfolioRow
  sym: string
  busy: boolean
  lauf: (fn: () => Promise<unknown>, erfolg: string) => Promise<void>
}) {
  const bestand = parseFxRates(depot.fxRates)
  const [zeilen, setZeilen] = useState<{ code: string; kurs: string }[]>(() => {
    const eintraege = Object.entries(bestand).map(([code, kurs]) => ({
      code,
      kurs: String(kurs),
    }))
    return eintraege.length > 0 ? eintraege : [{ code: '', kurs: '' }]
  })
  const [offen, setOffen] = useState(false)

  const [referenceDate, setReferenceDate] = useState(depot.fxRatesAt ? new Date(depot.fxRatesAt).toISOString().slice(0, 10) : '')

  const setZeile = (i: number, patch: Partial<{ code: string; kurs: string }>) =>
    setZeilen((p) => p.map((z, k) => (k === i ? { ...z, ...patch } : z)))

  const speichern = () => {
    const rates: Record<string, number> = {}
    for (const z of zeilen) {
      const code = z.code.trim().toUpperCase()
      const kurs = parseFloat(z.kurs)
      // Unsinniges fällt weg statt gespeichert zu werden — ein Kurs von 0
      // machte jeden Einschuss kostenlos. Der Server prüft das noch einmal.
      if (!code || !Number.isFinite(kurs) || kurs <= 0) continue
      rates[code] = kurs
    }
    return lauf(() => updatePortfolioFxRates(depot.id, rates, referenceDate ? `${referenceDate}T00:00:00.000Z` : undefined), 'Manuelle Umrechnungskurse mit Referenzdatum gespeichert.')
  }

  const codes = Object.keys(bestand)

  return (
    <div className="border-t border-border pt-3">
      <button
        type="button"
        onClick={() => setOffen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="eyebrow">Umrechnungskurse für die Deckungsprüfung</span>
        <span className="note">
          {codes.length === 0
            ? 'keine hinterlegt'
            : `${codes.join(', ')} · Stand ${
                depot.fxRatesAt
                  ? new Date(depot.fxRatesAt).toLocaleDateString('de-DE')
                  : 'unbekannt'
              }`}
        </span>
      </button>

      {offen && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="note">
            Für neue Trade-Pläne: {depot.fxMode === 'manual' ? 'manueller Ersatz' : 'automatische EZB-Referenzkurse'}.
            Referenzkurse sind Planwerte, keine Brokerabrechnung. Historische Trades behalten ihren eingefrorenen Kurs.
          </p>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void lauf(() => selectAutomaticPortfolioFx(depot.id), 'Automatische EZB-Referenzkurse ausgewählt.')}>
            Automatische Referenzkurse verwenden
          </Button>
          <Field label="Referenzdatum des manuellen Ersatzkurses (UTC)">
            <Input type="date" value={referenceDate} onChange={e => setReferenceDate(e.target.value)} className={inputCls} />
          </Field>

          {zeilen.map((z, i) => (
            <div key={i} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
              <Field label="Währung">
                <Input
                  value={z.code}
                  onChange={(e) => setZeile(i, { code: e.target.value.toUpperCase() })}
                  placeholder="USD"
                  maxLength={5}
                  className={inputCls}
                />
              </Field>
              <Field label={`1 ${z.code.trim().toUpperCase() || 'USD'} = … ${sym}`}>
                <Input
                  type="number"
                  step="any"
                  min="0"
                  value={z.kurs}
                  onChange={(e) => setZeile(i, { kurs: e.target.value })}
                  placeholder="0.92"
                  className={inputCls}
                />
              </Field>
              <Button
                type="button"
                variant="ghost"
                className="h-10 self-end font-mono text-xs"
                onClick={() => setZeilen((p) => p.filter((_, k) => k !== i))}
              >
                Entfernen
              </Button>
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 font-mono text-xs"
              onClick={() => setZeilen((p) => [...p, { code: '', kurs: '' }])}
            >
              Währung hinzufügen
            </Button>
            <Button
              type="button"
              disabled={busy}
              className="h-10 font-mono text-xs font-bold tracking-wider"
              onClick={() => void speichern()}
            >
              {busy ? 'WIRD GESPEICHERT…' : 'MANUELLEN ERSATZ VERWENDEN'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
