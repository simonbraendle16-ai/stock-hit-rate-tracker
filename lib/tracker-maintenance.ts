// Automatic jobs and price alarms are opt-in for a deliberate rollback.
export function automaticTrackerJobsEnabled(): boolean {
  return process.env.TRACKER_AUTOMATIC_JOBS === '1'
}

export function priceAlertsEnabled(): boolean {
  return process.env.TRACKER_PRICE_ALERTS === '1'
}

export function manualTrackerJob(req: Request): boolean {
  return req.headers.get('x-tracker-run-origin') === 'manual'
}
