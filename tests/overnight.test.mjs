import test from 'node:test'
import assert from 'node:assert/strict'
import {
  entry,
  empty,
  shift,
  hits,
  edit,
  copyLast,
  free,
  validBook,
  validate,
  overlap,
  conflicts,
  clockEnd,
  rangeText,
  durationText,
  moveOccurrence,
  visiblePart,
} from '../src/engine.ts'
const day = (n) => shift('2026-12-20', n)
const night = (props = {}) => entry(day(0), 1380, clockEnd(1380, 420), { kind: 9, title: 'Ngủ', ...props })
const state = (...items) => {
  const s = empty()
  s.a.entries = items
  return s
}
test('One 23–07 entry persists and the two visible parts map to Sunday', () => {
  const e = night(),
    s = JSON.parse(JSON.stringify(state(e)))
  assert(validBook(s.a))
  assert.equal(rangeText(e), '23:00 – 07:00 hôm sau')
  assert.equal(durationText(e.end - e.start), '8 giờ')
  assert.equal(durationText(clockEnd(1425, 370) - 1425), '6 giờ 25 phút')
  assert.deepEqual(hits(s, day(0)), [{ e, lane: 'a', day: day(0), start: 1380, end: 1440, morning: false }])
  assert.deepEqual(hits(s, day(1)), [{ e, lane: 'a', day: day(0), start: 0, end: 420, morning: true }])
  s.b.entries.push(entry(day(1), 360, 480, { title: 'Học' }))
  assert.deepEqual(
    hits(s, day(1)).map((h) => h.lane),
    ['a', 'b'],
  )
  assert.equal(hits(s, day(2)).length, 0)
})
test('Clock times can be entered in either order and midnight creates no phantom block', () => {
  assert.equal(clockEnd(480, 420), 1860)
  assert.equal(clockEnd(360, 1860), 420)
  assert.equal(clockEnd(1380, 420), 1860)
  assert.equal(clockEnd(1380, 0), 1440)
  assert.equal(hits(state(night({ end: 1440 })), day(1)).length, 0)
  assert.equal(validate(night({ start: 0, end: 1440 })), '')
  assert(validate(night({ start: 420, end: 420 })))
  assert(validate(night({ start: 1380, end: 420 })))
  assert(validate(night({ start: 1440, end: 1800 })))
  assert(validate(night({ start: 100, end: 1541 })))
})
test('Weekly selection means starting nights, including the morning after the final date', () => {
  const s = state(night({ days: [0, 1, 2, 3, 4], until: day(5) }))
  assert.equal(hits(s, day(1)).length, 1)
  assert.deepEqual(
    hits(s, day(2)).map((h) => h.day),
    [day(1), day(2)],
  )
  assert.deepEqual(
    hits(s, day(6)).map((h) => h.day),
    [day(5)],
  )
  assert.equal(hits(s, day(7)).length, 0)
  assert.equal(hits(s, day(8)).length, 0)
  const newYear = state(night({ date: '2026-12-31' }))
  assert.equal(hits(newYear, '2027-01-01')[0].end, 420)
})
test('Busy on both dates, no collision at a touching boundary, shared calendars included', () => {
  const e = night(),
    s = state(e)
  const early = entry(day(1), 359, 480, { title: 'Gym' })
  assert.equal(overlap(early, e), day(1))
  assert.equal(overlap(e, early), day(1))
  assert.equal(overlap(e, { ...early, start: 420 }), undefined)
  assert.equal(overlap(e, { ...early, date: day(0) }), undefined)
  assert.equal(overlap(e, night({ start: 1370 })), day(0))
  assert.deepEqual(free(s, [day(0), day(1)], 0, 1440, 15), [
    { day: day(0), start: 0, end: 1380 },
    { day: day(1), start: 420, end: 1440 },
  ])
  assert.equal(conflicts(s, 'both', [early], [early]).day, day(1))
  assert.equal(conflicts(s, 'b', [early], [early]), undefined)
  s.both.entries = [early]
  assert.deepEqual(free(s, [day(1)], 0, 510, 30), [{ day: day(1), start: 480, end: 510 }])
})
test('Overlap respects shifted days, skips, and until when two schedules repeat', () => {
  const a = night({ days: [6], skip: [day(0)] })
  const b = entry(day(1), 360, 480, { days: [0], skip: [day(8)] })
  assert.equal(overlap(a, b), day(15))
  assert.equal(overlap(b, a), day(15))
  assert.equal(overlap({ ...a, until: day(7) }, b), undefined)
  assert.equal(overlap({ ...a, until: day(14) }, b), day(15))
})
test('Edit or delete the morning updates exactly its originating night and respects scopes', () => {
  const e = night({ days: [6] })
  const morning = hits(state(e), day(8))[0]
  const updated = { ...e, date: day(7), end: 1920, days: [] }
  const once = state(...edit([e], morning, updated, 'one'))
  assert.equal(hits(once, day(8))[0].end, 480)
  assert.equal(hits(once, day(15))[0].end, 420)
  const removed = state(...edit([e], morning, null, 'one'))
  assert.equal(hits(removed, day(7)).length + hits(removed, day(8)).length, 0)
  assert.equal(hits(removed, day(1)).length, 1)
  const future = state(...edit([e], morning, { ...updated, days: [6] }, 'future'))
  assert.equal(hits(future, day(1))[0].end, 420)
  assert.equal(hits(future, day(15))[0].end, 480)
  const all = state(...edit([e], morning, { ...e, end: 1920 }, 'all'))
  assert.equal(hits(all, day(1))[0].end, 480)
  assert.equal(edit([e], morning, null, 'all').length, 0)
})
test('Copy and drag preserve duration and never duplicate the second morning', () => {
  const e = night()
  assert.equal(copyLast([e], day(1)).length, 1)
  assert.equal(copyLast([e], day(8)).length, 0)
  const morning = hits(state(e), day(1))[0]
  const evening = hits(state(e), day(0))[0]
  const moved = moveOccurrence(morning, day(2), 30)
  assert.deepEqual(moved, { day: day(1), start: 1410, end: 1890 })
  assert.deepEqual(moved, moveOccurrence(evening, day(1), 30))
  assert.deepEqual(visiblePart(moved, day(2)), { start: 0, end: 450, morning: true })
  assert.deepEqual(moveOccurrence(morning, day(1), 120), { day: day(1), start: 60, end: 540 })
})
