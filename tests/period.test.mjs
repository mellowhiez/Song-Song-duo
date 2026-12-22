import test from 'node:test'
import assert from 'node:assert/strict'
import { monthGrid, stepPeriod, periodLabel, monthPreview, daysOfMonth } from '../src/period.ts'
import { wd, empty, entry, hits, shift } from '../src/engine.ts'

test('Day and week arrows keep distinct Sunday behavior across year boundaries', () => {
  assert.equal(stepPeriod('2026-12-27', 'day', 1), '2026-12-28')
  assert.equal(stepPeriod('2026-12-27', 'week', 1), '2027-01-03')
  assert.equal(stepPeriod('2027-01-03', 'week', -1), '2026-12-27')
  assert.equal(periodLabel('week', '2027-01-03', '2026-12-31'), 'Tuần này')
  assert.equal(periodLabel('month', '2027-01-03', '2026-12-31'), 'Về tháng này')
})
test('Short months clamp to the last day and preserve the preferred day on the next step', () => {
  assert.equal(stepPeriod('2027-01-31', 'month', 1), '2027-02-28')
  assert.equal(stepPeriod('2027-02-28', 'month', 1, 31), '2027-03-31')
  assert.equal(stepPeriod('2028-03-31', 'month', -1), '2028-02-29')
  assert.equal(stepPeriod('2026-12-31', 'month', 1), '2027-01-31')
  assert.equal(stepPeriod('2027-01-29', 'month', -1), '2026-12-29')
})
test('Calendar grids have only complete Monday to Sunday rows, even in leap years', () => {
  for (let year = 2020; year <= 2032; year++)
    for (let month = 0; month < 12; month++) {
      const start = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)
      const days = monthGrid(start)
      assert.ok([28, 35, 42].includes(days.length))
      assert.equal(wd(days[0]), 0)
      assert.equal(wd(days.at(-1)), 6)
      assert.equal(
        days.filter((d) => d.slice(0, 7) === start.slice(0, 7)).length,
        new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
      )
      days.forEach((d, i) => assert.equal(d, shift(days[0], i)))
    }
  assert.equal(monthGrid('2027-02-04').length, 28)
  assert.equal(monthGrid('2026-11-12').length, 42)
})
test('New month starts with the correct recurring overnight segment, shared events and lane filter', () => {
  const s = empty(),
    first = monthGrid('2027-02-15')[0]
  s.a.entries.push(entry('2027-01-01', 1380, 1860, { days: [6], title: 'Ngủ' }))
  s.both.entries.push(entry('2027-02-01', 1200, 1260, { title: 'Đi ăn' }))
  assert.equal(first, '2027-02-01')
  assert.deepEqual(
    hits(s, first).map((h) => [h.day, h.morning]),
    [
      ['2027-01-31', true],
      [first, false],
    ],
  )
  assert.deepEqual(
    hits(s, first, 'b').map((h) => h.lane),
    ['both'],
  )
  s.b.entries.push(entry(first, 600, 660, { title: 'Học' }))
  const preview = monthPreview(hits(s, first), 2)
  assert.deepEqual(
    preview.shown.map((h) => h.lane),
    ['both'],
  )
  assert.equal(preview.extra.length, 2)
  assert.deepEqual(
    hits(s, first).map((h) => h.lane),
    ['a', 'b', 'both'],
  )
})
test('Monthly availability excludes next and previous month spillover', () => {
  const ds = daysOfMonth('2028-02-12')
  assert.equal(ds.length, 29)
  assert.equal(ds[0], '2028-02-01')
  assert.equal(ds.at(-1), '2028-02-29')
})
