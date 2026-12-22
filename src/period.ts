import { type Segment, monday, pad, shift, wd } from './engine.ts'
export type Period = 'day' | 'week' | 'month'

export function monthStart(day: string) {
  return day.slice(0, 7) + '-01'
}
export function monthEnd(day: string) {
  return shift(monthStart(shift(monthStart(day), 32)), -1)
}
// Monday-first grid with adjacent days included only to complete the two outer weeks.
export function monthGrid(day: string) {
  const start = monthStart(day)
  const first = monday(start)
  const length = Math.ceil((wd(start) + Number(monthEnd(day).slice(-2))) / 7) * 7
  return Array.from({ length }, (_, i) => shift(first, i))
}
export const daysOfMonth = (day: string) => monthGrid(day).filter((d) => d.slice(0, 7) === day.slice(0, 7))

// Keep shared plans visible even when recurring routines fill a small month cell.
// The day agenda always retains the full list in chronological order.
export function monthPreview(items: Segment[], lines: number) {
  if (items.length <= lines) return { shown: items, extra: [] }
  const picks = new Set<Segment>()
  const limit = lines - 1
  for (const lane of ['both', 'a', 'b']) {
    const item = items.find((h) => h.lane === lane && !h.morning)
    if (item && picks.size < limit) picks.add(item)
  }
  for (const item of items) {
    if (picks.size === limit) break
    picks.add(item)
  }
  return { shown: items.filter((h) => picks.has(h)), extra: items.filter((h) => !picks.has(h)) }
}
export function stepPeriod(day: string, period: Period, step: number, preferred = Number(day.slice(-2))) {
  if (period !== 'month') return shift(day, step * (period === 'week' ? 7 : 1))
  // Start from the first so the 31st never rolls over into the following month.
  const target = new Date(monthStart(day) + 'T00:00:00Z')
  target.setUTCMonth(target.getUTCMonth() + step)
  const start = target.toISOString().slice(0, 10)
  return start.slice(0, 8) + pad(Math.min(preferred, Number(monthEnd(start).slice(-2))))
}
export const monthTitle = (day: string) => 'Tháng ' + Number(day.slice(5, 7)) + '/' + day.slice(0, 4)
export function periodLabel(period: Period, day: string, today: string) {
  if (period === 'day') return ''
  if (period === 'week') return monday(day) === monday(today) ? 'Tuần này' : 'Về tuần này'
  return day.slice(0, 7) === today.slice(0, 7) ? 'Tháng này' : 'Về tháng này'
}
