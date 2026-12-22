import { useCallback, useEffect, useState } from 'react'
import type { TogetherAPI } from './together.ts'
import { activeClocks, type DailyState } from './daily.ts'

type Snapshot = { api: TogetherAPI; data: DailyState; received: number }

export function useDaily(api: TogetherAPI | undefined, day: string) {
  const [snapshot, set] = useState<Snapshot>()
  const [, tick] = useState(0)
  const accept = useCallback(
    (data: DailyState) => {
      const received = Date.now()
      if (api)
        set((prev) => (prev?.api === api && prev.data.server > data.server ? prev : { api, data, received }))
    },
    [api],
  )
  const refresh = useCallback(() => {
    if (api && !document.hidden)
      void api
        .daily()
        .then(accept)
        .catch(() => {})
  }, [api, accept])
  useEffect(() => {
    if (!api) {
      set(undefined)
      return
    }
    const stop = api.watchFocus(refresh)
    const poll = window.setInterval(refresh, 25000)
    const wake = () => {
      tick((t) => t + 1)
      refresh()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      stop()
      clearInterval(poll)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [api, refresh])
  useEffect(() => refresh(), [refresh, day])

  // Only the server's clock and elapsed time matter, even if devices disagree.
  const current = snapshot?.api === api ? snapshot : undefined
  const { active, next } = current
    ? activeClocks(current.data, Date.now() - current.received)
    : { active: [], next: Infinity }
  useEffect(() => {
    if (!Number.isFinite(next)) return
    const id = window.setTimeout(() => tick((t) => t + 1), next + 20)
    return () => clearTimeout(id)
  }, [next])
  return { data: current?.data, active, refresh, accept }
}
