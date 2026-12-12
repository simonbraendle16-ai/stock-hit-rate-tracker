'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { removePendingPriceAlerts } from '@/app/actions/alerts'
import { Button } from '@/components/ui/button'

export function PriceAlertCleanup() {
  const [pending, setPending] = useState(false)

  async function remove() {
    setPending(true)
    try {
      const { removed } = await removePendingPriceAlerts()
      toast.success(removed ? 'Offene Kursalarme entfernt: ' + removed : 'Alle Kursalarme sind bereits abgeschaltet.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Kursalarme konnten nicht entfernt werden.')
    } finally {
      setPending(false)
    }
  }

  return (
    <details className="panel rounded-xl p-5">
      <summary className="cursor-pointer font-semibold">Alte Kursalarme</summary>
      <p className="note my-3">Entfernt offene Kursalarme aus deinem Konto. Bereits ausgelöste Alarme bleiben als Verlauf erhalten.</p>
      <Button type="button" variant="outline" onClick={remove} disabled={pending}>
        {pending ? 'Wird entfernt …' : 'Offene Kursalarme entfernen'}
      </Button>
    </details>
  )
}
