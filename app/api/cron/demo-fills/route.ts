import { automaticTrackerJobsEnabled, manualTrackerJob } from '@/lib/tracker-maintenance'
import {backgroundDue} from '@/lib/background-activity'
import { NextRequest, NextResponse } from 'next/server'
import { runScheduledDemoFills } from '@/lib/demo-schedule'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET ist nicht gesetzt.' }, { status: 500 })
  if (req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Nicht berechtigt.' }, { status: 401 })
  }
  const force = req.nextUrl.searchParams.get('force') === '1'
  const manual = force || manualTrackerJob(req)
  if (!manual && !automaticTrackerJobsEnabled()) {
    return NextResponse.json({ ok: true, ran: false, skipped: 'disabled' })
  }
  if(!manual&&!await backgroundDue('demo-fills'))return NextResponse.json({ok:true,ran:false,skipped:'inactive_interval'})
  try {
    const report = await runScheduledDemoFills(force)
    const ok = !report.error && !report.unvollstaendig.length && !report.ohneKerzen.length && !report.ausstehend.length
    return NextResponse.json({ ok, ...report }, { status: report.error ? 503 : 200 })
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 503 })
  }
}
