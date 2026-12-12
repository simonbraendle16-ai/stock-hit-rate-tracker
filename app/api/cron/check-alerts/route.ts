import { automaticTrackerJobsEnabled, priceAlertsEnabled } from '@/lib/tracker-maintenance'
import {maintenanceWindowOpen, MAINTENANCE_INTERVAL_MINUTES} from '@/lib/maintenance-window'
import {backgroundDue} from '@/lib/background-activity'
import { runAlertCheck } from '@/lib/alert-run'
import { NextRequest, NextResponse } from 'next/server'
import { alertCronAuthorized } from '@/lib/alert-cron-auth'

/**
 * Der Lauf, der aus einem Kurs-Alert eine Nachricht macht.
 *
 * WARUM NICHT IN `vercel.json`
 * Vercel-Hobby lässt genau EINEN Cron-Lauf pro Tag zu und lehnt sonst das ganze
 * Deployment ab (siehe CLAUDE.md — hat schon zwei Tage gekostet). Ein Alarm, der
 * einmal täglich prüft, ist keiner. Den Takt gibt deshalb ein externer Dienst
 * vor: cron-job.org alle fünf Minuten, mit eigenem ALERT_CRON_SECRET.
 * GitHub-Alarmworkflow bleibt deaktiviert; Demo-Verarbeitung bleibt separat.
 *
 * Von Hand anstoßen (PowerShell):
 * Das eigene Alarm-Geheimnis berechtigt ausschließlich diesen Endpunkt.
 */

// Prüft Kurse, schreibt in die Datenbank und verschickt Mail — darf unter keinen
// Umständen aus einem Cache beantwortet werden.
export const dynamic = 'force-dynamic'
export const maxDuration = 25

export async function GET(req: NextRequest) {
  const secret = process.env.ALERT_CRON_SECRET
  if (!secret) {
    return NextResponse.json(
      {
        error:
          'ALERT_CRON_SECRET ist nicht gesetzt. Ohne eigenes Alarm-Geheimnis läuft die Prüfung nicht — ' +
          'bitte in den Projekt-Einstellungen (und in .env.local) hinterlegen.',
      },
      { status: 500 },
    )
  }

  const header = req.headers.get('authorization')
  if (!alertCronAuthorized(header, secret)) {
    return NextResponse.json({ error: 'Nicht berechtigt.' }, { status: 401 })
  }

  try {
    const manual = req.headers.get('x-alert-check-origin') === 'manual'
    if (!priceAlertsEnabled() || (!manual && !automaticTrackerJobsEnabled())) {
      return NextResponse.json({ ok: true, ran: false, skipped: 'disabled' })
    }
  if(!(manual)&&!maintenanceWindowOpen()) return NextResponse.json({ok:true,ran:false,skipped:'reduced_schedule',intervalMinutes:MAINTENANCE_INTERVAL_MINUTES})
  if(!manual&&!await backgroundDue('alerts')) return NextResponse.json({ok:true,ran:false,skipped:'inactive_interval'})
    const report = await runAlertCheck({ trigger: 'cron', ...(manual ? { origin: 'manual' as const } : {}) })
    // 202 acknowledges accepted work needing another attempt (including a held
    // lease or individual data/mail problems). Repeated per-alarm failures must
    // not make the scheduler disable checks for every other account.
    // complete/ok stay false; only 200 confirms a healthy complete pass.
    return NextResponse.json({
    ok: report.complete,
    complete: report.complete,
    processed: report.processed,
    automatic: !manual,
    busy: report.busy,
    remaining: report.remaining,
    quotesMissing: report.quotesMissing,
    quotesPaused: report.quotesPaused,
    alertsOpen: report.alertsOpen,
    triggered: report.triggered,
    mailsSent: report.mailsSent,
    mailsFailed: report.mailsFailed,
    error: report.error,
  }, { status: report.complete ? 200 : report.processed || report.busy ? 202 : 503 })
  } catch {
    return NextResponse.json({ ok: false, error: 'Alarmprüfung konnte nicht gestartet oder abgeschlossen werden.' }, { status: 503 })
  }
}
