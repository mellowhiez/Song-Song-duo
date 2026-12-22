import type { Person } from './engine.ts'

export type DailyState = {
  today: string
  server: number
  clocks: Partial<Record<Person, number>>
  // Net journal credit after purchases. Can be negative when time coins were spent.
  total: number
  earned: number
  spent: number
  makeups: number
  nextCost: number
  entries: number
  reward: number
}

export type DayEntry = {
  today: string
  day: string
  body: string
  rev: number
  reward: number
  marked: string[]
  conflict: boolean
  quote: { cost: number; available: number } | null
  blocked: 'price' | 'funds' | null
  late: boolean
  cost: number | null
  summary: DailyState
}

// Compute length on-device. Only the reward tier accompanies the encrypted packet.
export function journalLength(body: string) {
  return Array.from(
    body
      .normalize('NFC')
      .replace(
        /[\u0009-\u000D\u0020\u0085\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F\u2060\u3000\uFEFF]/g,
        '',
      ),
  ).length
}
export function journalReward(count: number) {
  return count === 0 ? 0 : Math.min(5, 1 + Math.floor(count / 200))
}

export function activeClocks(data: DailyState, elapsed: number) {
  const now = data.server + Math.max(0, elapsed)
  const active = (['a', 'b'] as Person[]).filter((slot) => (data.clocks[slot] ?? 0) > now)
  const next = Math.min(...active.map((slot) => data.clocks[slot]! - now))
  return { active, next }
}
