export type FocusAction = 'sync' | 'start' | 'pause' | 'resume' | 'stop' | 'dismiss'
export type Wallet = {
  rev: number
  stale: boolean
  mode: 'idle' | 'running' | 'paused' | 'done'
  minutes: number
  left: number
  today: number
  focus: number
  total: number
  working: boolean
  server: number
  next: number
}
export const hourMs = 3600000
export const productive = (kind: number) => kind === 0 || kind === 2
export function displayClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
}
export function spentText(ms: number) {
  const m = Math.floor(ms / 60000)
  if (m === 0 && ms > 0) return 'Dưới 1 phút'
  return m < 60 ? m + ' phút' : Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + (m % 60) + ' phút' : '')
}
// Local ticks interpolate one server snapshot. The ledger never accepts local times.
export function projectFocus(w: Wallet, elapsed: number) {
  const delta = Math.max(0, elapsed)
  const ticking = w.mode === 'running'
  const remaining = ticking ? Math.max(0, w.left - delta) : w.left
  const through = Math.min(delta, Math.max(0, w.next - w.server))
  const focused = ticking ? Math.min(through, w.left) : 0
  const counted = w.working ? through : focused
  const total = w.total + counted
  return {
    remaining,
    coins: Math.floor(total / hourMs),
    progress: total % hourMs,
    focus: w.focus + focused,
    today: w.today + counted,
  }
}
