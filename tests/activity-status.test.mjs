import test from 'node:test'
import assert from 'node:assert/strict'
import {
  activityPhase,
  canChangeStatus,
  copyLast,
  edit,
  empty,
  entry,
  free,
  hits,
  isCancelled,
  overlap,
  setCancelled,
  shift,
  validBook,
} from '../src/engine.ts'

const day = '2026-12-24'
const tomorrow = shift(day, 1)
const next = shift(day, 7)
const hit = (e, date = day) => ({ e, day: date, lane: 'both' })
const work = entry(day, 780, 1020, { title: 'Đi làm', days: [3], remindBefore: 15 })
const when = (minutes, date = day) => ({ minutes, day: date })

test('Check appears at the end, cancellation wins and remains visible without blocking free time', () => {
  const h = hit(work)
  assert.equal(activityPhase(h, when(779)), 'upcoming')
  assert.equal(activityPhase(h, when(780)), 'active')
  assert.equal(activityPhase(h, when(1019)), 'active')
  assert.equal(activityPhase(h, when(1020)), 'done')
  const s = empty()
  const list = setCancelled([work], h, true, day)
  s.both.entries = setCancelled(list, h, true, day)
  assert.deepEqual(s.both.entries[0].cancelled, [day])
  assert.equal(validBook(s.both), true)
  assert.equal(activityPhase(hits(s, day)[0], when(1021)), 'cancelled')
  assert.deepEqual(free(s, [day, next], 780, 1020, 60), [{ day, start: 780, end: 1020 }])
  assert.equal(isCancelled(hits(s, next)[0]), false)
  assert.equal(hits(s, next)[0].e.remindBefore, 15)
  assert.equal(overlap(list[0], entry(day, 815, 875)), undefined)
  assert.equal(overlap(list[0], entry(next, 815, 875)), next)
  assert.equal(overlap(list[0], work), next)
  assert.equal(isCancelled(h), false)
  s.both.entries = setCancelled(list, h, false, day)
  assert.equal(activityPhase(hits(s, day)[0], when(1021)), 'done')
  assert.deepEqual(free(s, [day], 780, 1020, 60), [])
  assert.throws(() => setCancelled([], h, true, day))
  assert.throws(() => setCancelled([work], h, true, tomorrow))
})

test('Cancelling either half of a shift frees both dates and never marks the first half complete at midnight', () => {
  const s = empty()
  const night = entry(day, 1380, 1860, { title: 'Ca đêm', days: [3] })
  s.both.entries = [night]
  const h = hits(s, tomorrow)[0]
  assert.equal(h.morning, true)
  assert.equal(activityPhase(hits(s, day)[0], when(1, tomorrow)), 'active')
  assert.equal(activityPhase(h, when(420, tomorrow)), 'done')
  assert.equal(canChangeStatus(h, tomorrow), true)
  s.both.entries = setCancelled([night], h, true, tomorrow)
  assert.equal(isCancelled(hits(s, tomorrow)[0]), true)
  assert.equal(isCancelled(hits(s, day)[0]), true)
  assert.equal(isCancelled(hits(s, shift(next, 1))[0]), false)
  assert.equal(free(s, [day, tomorrow], 0, 1440, 1440).length, 2)
  assert.equal(overlap(s.both.entries[0], entry(tomorrow, 300, 360)), undefined)
  assert.equal(overlap(s.both.entries[0], entry(shift(next, 1), 300, 360)), shift(next, 1))
  assert.equal(canChangeStatus(h, shift(day, 2)), false)
})
test('A cancelled one-off is not cloned or counted as a conflict', () => {
  const e = entry(day, 780, 1020, { title: 'Dự án' })
  const list = setCancelled([e], hit(e), true, day)
  assert.equal(overlap(list[0], work), undefined)
  assert.deepEqual(copyLast(list, next), [])
  assert.equal(canChangeStatus(hit(e), shift(day, -1)), true)
})
test('Editing the series keeps per-date cancellations separate from deleted dates', () => {
  const e = { ...work, cancelled: [day, shift(next, 7)] }
  const split = edit([e], hit(e, next), { ...e, date: next }, 'future')
  assert.deepEqual(split[0].cancelled, [day])
  assert.deepEqual(split[1].cancelled, [shift(next, 7)])
  const single = edit([e], hit(e, next), { ...e, date: next }, 'one')
  assert.equal(single[1].cancelled, undefined)
  assert.deepEqual(single[0].skip, [next])
  assert.deepEqual(single[0].cancelled, e.cancelled)
  const moved = edit([e], hit(e), { ...e, date: tomorrow, days: [4] }, 'all')
  assert.deepEqual(moved[0].cancelled, [tomorrow, shift(next, 8)])
})
