import test from 'node:test'
import assert from 'node:assert/strict'
import {
  week,
  shift,
  dayLabel,
  types,
  vnNow,
  wd,
  entry,
  edit,
  free,
  empty,
  happens,
  copyLast,
  overlap,
  hits,
  conflicts,
  example,
  validBook,
  validate,
} from '../src/engine.ts'
const start = '2026-12-21'
const d = (n) => shift(start, n)
const gym = entry(start, 1080, 1170, { title: 'Gym', days: [0, 2, 4] })
const wed = { day: d(2), lane: 'a', e: gym }
test('Tuần từ T2 đến CN qua năm mới', () => {
  assert.deepEqual(
    week('2027-01-01'),
    Array.from({ length: 7 }, (_, i) => d(i + 7)),
  )
  assert.equal(wd('2027-01-03'), 6)
})
test('Chủ nhật sang thứ hai, về hôm nay và nhãn qua giao thừa', () => {
  const sunday = '2026-12-20'
  const monday = shift(sunday, 1)
  assert.equal(monday, '2026-12-21')
  assert.equal(week(monday)[0], monday)
  assert.equal(dayLabel(monday, sunday), 'Ngày mai')
  assert.equal(dayLabel(sunday, monday), 'Hôm qua')
  assert.equal(dayLabel(shift(monday, -1), sunday), 'Hôm nay')
  assert.equal(dayLabel('2027-01-01', '2026-12-31'), 'Ngày mai')
  assert.equal(dayLabel('2027-01-01', '2026-12-30'), '01/01')
})
test('Biểu tượng giường giữ nguyên số thứ tự các hoạt động cũ và dùng được trong lịch lặp', () => {
  assert.deepEqual(types.slice(0, 9), [
    'Đi làm',
    'Tập gym',
    'Học tập',
    'Ăn uống',
    'Cà phê',
    'Hẹn hò',
    'Giải trí',
    'Di chuyển',
    'Việc riêng',
  ])
  assert.equal(types[9], 'Ngủ')
  const book = empty().a
  const sleep = entry(start, 0, 420, { kind: 9, title: 'Ngủ', days: [0, 2, 4] })
  book.entries.push(sleep)
  assert(validBook(book))
  assert(happens(sleep, d(7)))
  assert.equal(
    edit(
      book.entries,
      { day: d(2), lane: 'a', e: sleep },
      { ...sleep, date: d(2), days: [], title: 'Ngủ bù' },
      'one',
    ).at(-1).kind,
    9,
  )
  assert(!validBook({ ...book, entries: [{ ...sleep, kind: types.length }] }))
})
test('Giờ Việt Nam không phụ thuộc thiết bị', () => {
  assert.deepEqual(vnNow(Date.parse('2026-12-31T17:05:00Z')), { day: '2027-01-01', minutes: 5 })
})
test('Lịch lặp T2 T4 T6, giới hạn ngày kết thúc', () => {
  assert.deepEqual(
    week(start).filter((x) => happens(gym, x)),
    [start, d(2), d(4)],
  )
  assert.equal(happens({ ...gym, until: d(7) }, d(7)), true)
  assert.equal(happens({ ...gym, until: d(7) }, d(9)), false)
  assert.equal(happens(gym, d(-7)), false)
})
test('Dời thứ tư riêng lẻ sang thứ năm', () => {
  const v = edit([gym], wed, { ...gym, date: d(3) }, 'one')
  assert.equal(v.length, 2)
  assert(!v.some((e) => happens(e, d(2))))
  assert(v.some((e) => happens(e, d(3))))
  assert(v.some((e) => happens(e, d(9))))
  assert(!v.some((e) => happens(e, d(10))))
})
test('Chỉ xóa một lần, giữ ngoại lệ khi sửa chuỗi', () => {
  const [except] = edit([gym], wed, null, 'one')
  const [newGym] = edit([except], { ...wed, e: except, day: d(4) }, { ...except, title: 'Tập lưng' }, 'all')
  assert(!happens(newGym, d(2)))
  assert(happens(newGym, d(4)))
})
test('Tách ca mới, giữ lịch sử và ngoại lệ tương lai', () => {
  const e = { ...gym, skip: [d(0), d(7)] }
  const [before, after] = edit([e], { ...wed, e }, { ...e, date: d(2), start: 1040 }, 'future')
  assert.equal(before.until, d(1))
  assert.deepEqual(before.skip, [d(0)])
  assert.deepEqual(after.skip, [d(7)])
  assert(!happens(before, d(4)))
  assert(happens(after, d(4)))
})
test('Sửa từ buổi đầu dù ngày bắt đầu khác ngày trong tuần', () => {
  const e = { ...gym, date: d(-1) }
  const items = edit([e], { ...wed, e, day: start }, { ...e, date: start }, 'future')
  assert.equal(items.length, 1)
})
test('Xóa toàn bộ chuỗi', () => assert.deepEqual(edit([gym], wed, null, 'all'), []))
test('Giờ rảnh hợp nhất khoảng chứa nhau và không tính hai lần lịch chung', () => {
  const s = empty()
  s.a.entries = [gym, entry(start, 1100, 1120)]
  s.b.entries = [entry(start, 1110, 1200)]
  s.both.entries = [entry(start, 1200, 1230)]
  assert.deepEqual(free(s, [start], 1080, 1320, 90), [{ day: start, start: 1230, end: 1320 }])
  assert.deepEqual(free(s, [start], 1080, 1320, 120), [])
  assert.equal(hits(s, start, 'b').length, 2)
})
test('Sao chép lịch không thêm trùng hay khôi phục buổi đã bỏ', () => {
  const a = [{ ...gym, skip: [d(9)] }, entry(start, 60, 90, { title: 'Lẻ' })]
  const b = copyLast(a, d(7))
  assert.equal(b.length, 1)
  assert.equal(b[0].date, d(7))
  assert.equal(copyLast([...a, ...b], d(7)).length, 0)
})
test('Cảnh báo trùng lịch tôn trọng ngày lặp, ngoại lệ và hai lịch riêng', () => {
  assert(!overlap(gym, { ...gym, days: [1, 3] }))
  assert(!overlap(gym, entry(start, 1170, 1200)))
  assert.equal(overlap(gym, { ...gym, skip: [start, d(2)] }), d(4))
  const s = empty()
  s.b.entries = [gym]
  assert(!conflicts(s, 'a', [], [{ ...gym, id: 'other' }]))
  assert.equal(conflicts(s, 'both', [], [{ ...gym, id: 'other' }]).day, start)
})
test('Lịch mẫu có 2 giờ rảnh tối thứ tư', () => {
  const s = example(start)
  assert(Object.values(s).every(validBook))
  assert.deepEqual(free(s, [d(2)], 1080, 1320, 60), [{ day: d(2), start: 1200, end: 1320 }])
})
test('Từ chối giờ không hợp lệ và cho phép kết thúc đúng nửa đêm', () => {
  assert(validate({ ...gym, start: 1300 }))
  assert(validate({ ...gym, until: d(-1) }))
  assert.equal(validate({ ...gym, end: 1440 }), '')
})
