'use client'

import { useEffect, useState } from 'react'
import { checkAvailability } from './payment-service'
import { MIN_RENTAL_MS } from './rental'

export function useVehicleAvailability(start: string, end: string) {
  const [availability, setAvailability] =
    useState<Record<string, boolean> | null>(null)

  useEffect(() => {
    const pickupAt = new Date(start)
    const returnAt = new Date(end)

    if (
      !Number.isFinite(pickupAt.getTime()) ||
      !Number.isFinite(returnAt.getTime()) ||
      returnAt.getTime() - pickupAt.getTime() < MIN_RENTAL_MS
    ) {
      setAvailability(null)
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const result = await checkAvailability(
          pickupAt.toISOString(),
          returnAt.toISOString()
        )
        if (!controller.signal.aborted) {
          setAvailability(result.availability)
        }
      } catch {
        if (!controller.signal.aborted) setAvailability(null)
      }
    }, 300)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [start, end])

  return availability
}
