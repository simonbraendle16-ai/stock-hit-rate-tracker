import './desk-plan.css'
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { CockpitHeader } from '@/components/cockpit-header'
import { TradeForm } from '@/components/trade-form'
import { getSettings } from '@/app/actions/settings'
import { getScopeContext } from '@/app/actions/portfolios'
import { toPortfolioOptions } from '@/lib/portfolio-scope'

export default async function NewTradePage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')

  const [settings, kontext] = await Promise.all([getSettings(), getScopeContext()])

  return (
    <div className="trade-plan desk-entry min-h-svh">
      <CockpitHeader userLabel={session.user.name || session.user.email} />
      <main id="cockpit-content" tabIndex={-1} className="mx-auto max-w-3xl px-3 py-4 sm:px-6 sm:py-5 [&>form]:space-y-3 [&>form>section]:rounded-2xl [&>form>section]:border-border [&>form>section]:bg-card [&>form>section]:p-3 sm:[&>form>section]:p-4 [&>form>section]:shadow-none [&>form>section>.space-y-4]:space-y-3">
        <div className="mb-4 border-l-2 border-primary pl-3">
          <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Trade planen
          </h2>
        </div>
        {/* Startkapital und Gebühren stehen am Depot (Etappe 12) und wechseln
            deshalb mit der Auswahl im Formular — sie kommen nicht mehr aus den
            kontoweiten Einstellungen. Vorbelegt ist das aktive Depot; ist in der
            Kopfzeile das Aggregat gewählt, muss man sich entscheiden. */}
        <TradeForm
          maxRiskPct={settings.maxRiskPct}
          currency={settings.currency}
          portfolios={toPortfolioOptions(kontext.portfolios, settings.currency)}
          defaultPortfolioId={kontext.active?.id ?? null}
        />
      </main>
    </div>
  )
}
