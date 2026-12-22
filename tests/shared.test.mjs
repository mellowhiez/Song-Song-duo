import test from 'node:test'
import assert from 'node:assert/strict'
import { empty, entry, hits } from '../src/engine.ts'
import { timeColumns } from '../src/layout.ts'
import { projectFocus, sourceTotals } from '../src/focus.ts'

test('Everyone shares a single timeline, including the second half of an overnight event', () => {
  const s = empty(),
    date = '2026-12-22'
  s.a.entries.push(entry('2026-12-21', 1380, 1860))
  s.b.entries.push(entry(date, 420, 510))
  s.both.entries.push(entry(date, 600, 690))
  const items = hits(s, date)
  assert.deepEqual(
    items.map((h) => h.lane),
    ['a', 'b', 'both'],
  )
  assert.deepEqual(timeColumns(items), Array(3).fill({ left: '0%', width: '100%' }))
})
test('Overlapping activities reuse free columns and leave later appointments full width', () => {
  const intervals = [
    [0, 60],
    [10, 40],
    [15, 30],
    [40, 65],
    [65, 80],
  ].map(([start, end]) => ({ start, end }))
  const slots = timeColumns(intervals)
  const num = (s) => Number.parseFloat(s)
  assert.equal(num(slots[3].width), 200 / 3)
  assert.equal(num(slots[4].width), 100)
  for (let i = 0; i < intervals.length; i++) {
    assert.ok(num(slots[i].left) + num(slots[i].width) <= 100.0001)
    for (let j = i + 1; j < intervals.length; j++) {
      if (intervals[i].end <= intervals[j].start) continue
      let [l, r] = [slots[i], slots[j]].sort((a, b) => num(a.left) - num(b.left))
      assert.ok(num(l.left) + num(l.width) <= num(r.left) + 1e-6)
    }
  }
})
test('A running timer only contributes extra minutes outside a productive appointment', () => {
  const m = 60000
  const w = {
    working: true,
    onJob: true,
    mode: 'running',
    left: 60 * m,
    total: 115 * m,
    jobTotal: 90 * m,
    studyTotal: 25 * m,
    focusTotal: 0,
    server: 0,
    next: 10 * m,
  }
  const job = sourceTotals(w, 5 * m)
  assert.deepEqual(job, { job: 95 * m, study: 25 * m, focus: 0, previous: 0, combined: 1 })
  for (const state of [
    w,
    { ...w, onJob: false },
    { ...w, working: false },
    { ...w, mode: 'paused', working: false },
  ]) {
    const result = sourceTotals(state, 7 * m)
    const balance = projectFocus(state, 7 * m)
    assert.equal(
      result.job + result.study + result.focus + result.previous,
      balance.coins * 60 * m + balance.progress,
    )
  }
  assert.equal(sourceTotals(w, 45 * m).job, 100 * m)
  assert.equal(sourceTotals({ ...w, working: false }, 7 * m).focus, 7 * m)
  assert.equal(sourceTotals({ ...w, onJob: false }, 7 * m).study, 32 * m)
  assert.equal(sourceTotals({ ...w, total: 135 * m }, 0).previous, 20 * m)
})
