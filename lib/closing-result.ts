export function parseNet(value: string) {
  const clean = value.trim().replace(',', '.')
  if (!clean) return null
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean) ? Number(clean) : NaN
}

export function closingNet(payload: string | null, currency?: string | null): number | null {
  try {
    const data = JSON.parse(payload ?? 'null')
    return Number.isFinite(data?.tradeNet) && /^[A-Z]{3}$/.test(data?.netCurrency) &&
      (currency === undefined || currency === data.netCurrency) ? data.tradeNet : null
  } catch { return null }
}

export function checkTimes(start: Date, end: Date) {
  if (!(start.getTime() <= end.getTime() && end.getTime() <= Date.now())) {
    throw new Error('Der Einstieg muss vor oder beim Ausstieg liegen. Beide Zeiten müssen in der Vergangenheit liegen.')
  }
}
