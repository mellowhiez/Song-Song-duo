export const weekdays = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật']
export const short = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
export const types = [
  'Đi làm',
  'Tập gym',
  'Học tập',
  'Ăn uống',
  'Cà phê',
  'Hẹn hò',
  'Giải trí',
  'Di chuyển',
  'Việc riêng',
  'Ngủ',
]
export type Person = 'a' | 'b'
export type Lane = Person | 'both'
export const reminderMinutes = [5, 10, 15, 30, 60] as const
export type Entry = {
  cancelled?: string[] // Original start dates, including overnight occurrences.
  remindBefore?: (typeof reminderMinutes)[number]
  id: string
  title: string
  note: string
  kind: number
  date: string
  start: number
  // Minutes from midnight on the start date. 23:00–07:00 stores 1380–1860.
  end: number
  days: number[]
  until: string
  skip: string[]
}
export type Book = { rev: number; entries: Entry[]; name: string; color: number; avatar: number }
export type State = Record<Lane, Book>
export type Hit = { e: Entry; day: string; lane: Lane }
// day always identifies the original occurrence, including on its second morning.
export type Segment = Hit & { start: number; end: number; morning: boolean }
export type Scope = 'one' | 'future' | 'all'
export type TimeSlot = { day: string; start: number; end: number }
export const lanes: Lane[] = ['a', 'b', 'both']
export const people: Person[] = ['a', 'b']
export const pad = (n: number) => String(n).padStart(2, '0')
export const fmt = (m: number) => pad(Math.floor(m / 60)) + ':' + pad(m % 60)
export const toMins = (v: string) => (v ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : NaN)
const newId = () => crypto.randomUUID()
const dateKey = (time: number) => new Date(time).toISOString().slice(0, 10)
export function vnNow(ts = Date.now()) {
  const t = ts + 7 * 3600000
  return { day: dateKey(t), minutes: Math.floor(t / 60000) % 1440 }
}
export const shift = (day: string, n: number) => dateKey(Date.parse(day + 'T00:00:00Z') + 86400000 * n)
export const wd = (day: string) => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7
export const monday = (day: string) => shift(day, -wd(day))
export const week = (day: string) => short.map((_, i) => shift(monday(day), i))
export const pretty = (d: string) => d.slice(-2) + '/' + d.slice(5, 7)
export function dayLabel(date: string, today: string) {
  if (date === today) return 'Hôm nay'
  if (date === shift(today, 1)) return 'Ngày mai'
  if (date === shift(today, -1)) return 'Hôm qua'
  return pretty(date)
}
export function rangeLabel(from: string, to: string) {
  const span = from.slice(0, 4) !== to.slice(0, 4)
  if (span) return pretty(from) + '/' + from.slice(0, 4) + ' – ' + pretty(to) + '/' + to.slice(0, 4)
  if (from.slice(5, 7) !== to.slice(5, 7)) return pretty(from) + ' – ' + pretty(to)
  return Number(from.slice(-2)) + ' – ' + Number(to.slice(-2)) + ' tháng ' + Number(to.slice(5, 7))
}
export const entry = (day: string, start = 480, end = 540, props: Partial<Entry> = {}): Entry => ({
  id: newId(),
  title: '',
  note: '',
  kind: 0,
  date: day,
  start,
  end,
  days: [],
  until: '',
  skip: [],
  ...props,
})
export function empty(): State {
  return {
    a: { rev: 0, entries: [], name: 'Anh', avatar: 0, color: 0 },
    b: { rev: 0, entries: [], name: 'Em', avatar: 0, color: 1 },
    both: { rev: 0, entries: [], name: 'Lịch chung', avatar: 0, color: 2 },
  }
}
export function example(day: string): State {
  const first = monday(day),
    s = empty()
  const add = (
    who: Lane,
    title: string,
    kind: number,
    a: number,
    b: number,
    days: number[],
    repeat = true,
  ) => {
    s[who].entries.push(
      entry(shift(first, repeat ? -14 : days[0]), a * 60, b * 60, { title, kind, days: repeat ? days : [] }),
    )
  }
  add('a', 'Đi làm', 0, 8, 12, [0, 1, 2, 3, 4])
  add('a', 'Làm việc', 0, 13.5, 17, [0, 1, 2, 3, 4])
  add('a', 'Tập gym', 1, 18, 19.5, [0, 2, 4])
  add('a', 'Dạy học', 2, 19, 21, [1], false)
  add('a', 'Bóng bàn', 1, 9, 11, [5])
  add('a', 'Soạn bài', 2, 14, 16, [6], false)
  add('b', 'Đi làm', 0, 9, 12.5, [0, 2, 4])
  add('b', 'Họp nhóm', 0, 9.5, 11.5, [1, 3])
  add('b', 'Làm việc', 0, 14, 17.5, [0, 1, 3, 4])
  add('b', 'Học tập', 2, 14, 16, [2])
  add('b', 'Yoga', 1, 18, 19.5, [1])
  add('b', 'Tiếng Nhật', 2, 18.5, 20, [0, 2])
  add('b', 'Cà phê', 4, 10, 11.5, [5], false)
  add('b', 'Đi chợ', 8, 8, 9.5, [6], false)
  add('b', 'Đọc sách', 2, 16, 17.5, [6], false)
  add('both', 'Ăn tối', 3, 19, 21, [3], false)
  add('both', 'Xem phim', 6, 19.5, 22, [5], false)
  add('both', 'Ăn trưa', 5, 11, 13, [6], false)
  add('both', 'Đi dạo', 5, 18, 19.5, [6], false)
  return s
}
function happens(e: Entry, d: string) {
  return !e.days.length
    ? e.date === d
    : d >= e.date && (!e.until || d <= e.until) && e.days.includes(wd(d)) && !e.skip.includes(d)
}
export type ActivityPhase = 'upcoming' | 'active' | 'done' | 'cancelled'
export const isCancelled = ({ e, day }: Hit) => !!e.cancelled?.includes(day)
export function activityPhase(hit: Hit, now: ReturnType<typeof vnNow>): ActivityPhase {
  if (isCancelled(hit)) return 'cancelled'
  const { e, day } = hit
  const elapsed = ((Date.parse(now.day) - Date.parse(day)) / 86400000) * 1440 + now.minutes
  return elapsed < e.start ? 'upcoming' : elapsed < e.end ? 'active' : 'done'
}
export function canChangeStatus({ e, day }: Hit, today: string) {
  return today <= (e.end > 1440 ? shift(day, 1) : day)
}
export function setCancelled(list: Entry[], hit: Hit, cancel: boolean, today: string): Entry[] {
  if (!canChangeStatus(hit, today)) throw Error('Buổi này đã qua ngày kết thúc.')
  const { day } = hit
  const current = list.find((e) => e.id === hit.e.id)
  if (!current || !happens(current, day)) throw Error('Lịch đã thay đổi. Hãy mở lại buổi này.')
  const dates = new Set(current.cancelled)
  if (cancel) dates.add(day)
  else dates.delete(day)
  return list.map((e) =>
    e === current ? { ...e, cancelled: dates.size ? [...dates].sort() : undefined } : e,
  )
}
// A clock time earlier than the start belongs to the next morning.
// Midnight keeps its original representation, including a full day 00:00–00:00.
export function clockEnd(start: number, end: number) {
  const clock = end % 1440
  return clock === 0 ? 1440 : clock < start ? 1440 + clock : clock
}
export function durationText(minutes: number) {
  const hours = Math.floor(minutes / 60),
    rest = minutes % 60
  return [hours ? hours + ' giờ' : '', rest ? rest + ' phút' : ''].filter(Boolean).join(' ')
}
export const endText = (end: number) => fmt(end % 1440) + (end > 1440 ? ' hôm sau' : '')
export const rangeText = (e: Pick<Entry, 'start' | 'end'>) => fmt(e.start) + ' – ' + endText(e.end)
export function visiblePart(slot: TimeSlot, day: string) {
  if (day === slot.day) return { start: slot.start, end: Math.min(slot.end, 1440), morning: false }
  if (slot.end > 1440 && day === shift(slot.day, 1)) return { start: 0, end: slot.end - 1440, morning: true }
}
export function hits(s: State, d: string): Segment[] {
  const result: Segment[] = []
  const previous = shift(d, -1)
  for (const lane of lanes) {
    for (const e of s[lane].entries) {
      if (e.end > 1440 && happens(e, previous))
        result.push({ e, day: previous, lane, start: 0, end: e.end - 1440, morning: true })
      if (happens(e, d))
        result.push({ e, day: d, lane, start: e.start, end: Math.min(e.end, 1440), morning: false })
    }
  }
  return result.sort((a, b) => a.start - b.start || b.end - a.end)
}
export function free(s: State, dates: string[], from = 480, to = 1320, duration = 60): TimeSlot[] {
  const result: TimeSlot[] = []
  for (const day of dates) {
    let pos = from
    for (const hit of hits(s, day)) {
      if (isCancelled(hit)) continue
      const { start, end } = hit
      if (start >= to) break
      if (start - pos >= duration) result.push({ day, start: pos, end: start })
      pos = Math.max(pos, end)
    }
    if (to - pos >= duration) result.push({ day, start: pos, end: to })
  }
  return result
}

// Moving either visible part shifts the full occurrence, keeping its duration.
export function moveOccurrence(hit: Segment, targetDay: string, delta: number): TimeSlot {
  const offset = hit.e.start + delta
  const start = ((offset % 1440) + 1440) % 1440
  const day = shift(targetDay, Math.floor(offset / 1440) - (hit.morning ? 1 : 0))
  return { day, start, end: start + (hit.e.end - hit.e.start) }
}
export function edit(
  list: Entry[],
  hit: Hit | undefined,
  draft: Entry | null,
  scope: Scope = 'one',
): Entry[] {
  if (!hit) return draft ? [...list, draft] : list
  const { e, day } = hit
  if (!list.some((v) => v.id === e.id)) throw Error('Lịch đã thay đổi. Hãy mở lại buổi này.')
  const rest = list.filter((v) => v.id !== e.id)
  if (!e.days.length || scope === 'all') {
    if (!draft) return rest
    const diff = Date.parse(draft.date) - Date.parse(e.date)
    return [
      ...rest,
      {
        ...draft,
        id: e.id,
        cancelled: draft.days.length ? e.cancelled?.map((d) => dateKey(Date.parse(d) + diff)) : undefined,
        skip: draft.days.length ? e.skip.map((d) => dateKey(Date.parse(d) + diff)) : [],
      },
    ]
  }
  if (scope === 'one') {
    const result = [...rest, { ...e, skip: [...e.skip, day] }]
    return draft
      ? [...result, { ...draft, id: newId(), days: [], until: '', skip: [], cancelled: undefined }]
      : result
  }
  const result = weekdays.some((_, i) => shift(e.date, i) < day && e.days.includes(wd(shift(e.date, i))))
    ? [
        ...rest,
        {
          ...e,
          until: shift(day, -1),
          cancelled: e.cancelled?.filter((d) => d < day),
          skip: e.skip.filter((d) => d < day),
        },
      ]
    : rest
  return draft
    ? [
        ...result,
        {
          ...draft,
          id: newId(),
          cancelled: draft.days.length ? e.cancelled?.filter((d) => d >= day) : undefined,
          skip: draft.days.length ? e.skip.filter((d) => d >= day) : [],
        },
      ]
    : result
}
export function copyLast(items: Entry[], from: string) {
  const copy: Entry[] = []
  for (const day of week(from)) {
    const before = shift(day, -7)
    for (const e of items.filter((v) => happens(v, before) && !v.cancelled?.includes(before))) {
      if (
        happens(e, day) ||
        e.skip.includes(day) ||
        [...items, ...copy].some(
          (v) =>
            happens(v, day) &&
            !v.cancelled?.includes(day) &&
            v.start === e.start &&
            v.end === e.end &&
            v.title === e.title,
        )
      )
        continue
      copy.push({ ...e, cancelled: undefined, id: newId(), date: day, days: [], until: '', skip: [] })
    }
  }
  return copy
}
// Project recurrence bounds and exceptions onto the same day as each piece.
// The extra piece is used only for comparison, never persisted.
function comparisonParts(e: Entry): Entry[] {
  if (e.end <= 1440) return [e]
  return [
    { ...e, end: 1440 },
    {
      ...e,
      start: 0,
      end: e.end - 1440,
      date: shift(e.date, 1),
      days: e.days.map((d) => (d + 1) % 7),
      until: e.until ? shift(e.until, 1) : '',
      skip: e.skip.map((day) => shift(day, 1)),
    },
  ]
}
export function overlap(a: Entry, b: Entry): string | undefined {
  // Use the same exception dates for the two halves of overnight activities.
  if ((!a.days.length && a.cancelled?.includes(a.date)) || (!b.days.length && b.cancelled?.includes(b.date)))
    return
  if (a.cancelled?.length) a = { ...a, skip: [...a.skip, ...a.cancelled] }
  if (b.cancelled?.length) b = { ...b, skip: [...b.skip, ...b.cancelled] }
  if (a.end <= 1440 && b.end <= 1440) return sameDayOverlap(a, b)
  let first: string | undefined
  const pieces = comparisonParts(b)
  for (const x of comparisonParts(a))
    for (const y of pieces) {
      const conflict = sameDayOverlap(x, y)
      if (conflict && (!first || conflict < first)) first = conflict
    }
  return first
}
function sameDayOverlap(a: Entry, b: Entry): string | undefined {
  if (a.start >= b.end || a.end <= b.start) return
  if (!a.days.length) return happens(b, a.date) ? a.date : undefined
  if (!b.days.length) return happens(a, b.date) ? b.date : undefined
  if (!a.days.some((d) => b.days.includes(d))) return
  let d = a.date > b.date ? a.date : b.date
  const cap = 7 * (a.skip.length + b.skip.length + 1)
  for (let i = 0; i < cap; i++, d = shift(d, 1)) {
    if ((a.until && d > a.until) || (b.until && d > b.until)) return
    if (happens(a, d) && happens(b, d)) return d
  }
}
export function conflicts(s: State, lane: Lane, updated: Entry[], added: Entry[]) {
  const other = lanes
    .filter((x) => x !== lane && (x === 'both' || lane === 'both'))
    .flatMap((x) => s[x].entries)
  for (const e of added)
    for (const v of [...updated, ...other]) {
      if (e.id === v.id) continue
      const d = overlap(e, v)
      if (d) return { day: d, title: v.title }
    }
}
export function validate(e: Entry) {
  if (e.remindBefore !== undefined && !reminderMinutes.includes(e.remindBefore))
    return 'Chọn thời gian nhắc hợp lệ.'
  if (!e.title.trim()) return 'Bạn đặt tên cho lịch này nhé.'
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(e.date) ||
    !Number.isFinite(Date.parse(e.date)) ||
    e.date < '1900-01-01' ||
    e.date > '2099-12-31'
  )
    return 'Chọn ngày trong khoảng 1900 đến 2099.'
  if (
    !Number.isInteger(e.start) ||
    !Number.isInteger(e.end) ||
    e.start < 0 ||
    e.start >= 1440 ||
    e.end - e.start > 1440 ||
    e.end <= e.start
  )
    return 'Chọn hai giờ khác nhau cho một buổi tối đa 24 giờ.'
  if (
    e.days.length &&
    e.until &&
    (e.until < '1900-01-01' ||
      e.until > '2099-12-31' ||
      !weekdays.some((_, i) => happens({ ...e, skip: [] }, shift(e.date, i))))
  )
    return 'Không có buổi nào trong khoảng ngày đã chọn.'
  return ''
}
export function validBook(b: Book) {
  return (
    !!b &&
    Number.isInteger(b.rev) &&
    typeof b.name === 'string' &&
    !!b.name.trim() &&
    b.name.length <= 20 &&
    Number.isInteger(b.avatar) &&
    b.avatar >= 0 &&
    b.avatar < 6 &&
    Number.isInteger(b.color) &&
    b.color >= 0 &&
    b.color < 6 &&
    Array.isArray(b.entries) &&
    b.entries.length <= 2000 &&
    b.entries.every(
      (e: Entry) =>
        e &&
        typeof e.id === 'string' &&
        typeof e.title === 'string' &&
        e.title.length <= 80 &&
        typeof e.note === 'string' &&
        e.note.length <= 500 &&
        Number.isInteger(e.kind) &&
        !!types[e.kind] &&
        Array.isArray(e.days) &&
        e.days.every((x) => Number.isInteger(x) && x >= 0 && x < 7) &&
        typeof e.until === 'string' &&
        (e.cancelled === undefined ||
          (Array.isArray(e.cancelled) &&
            e.cancelled.every(
              (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)),
            ))) &&
        Array.isArray(e.skip) &&
        e.skip.every((d) => typeof d === 'string') &&
        typeof e.date === 'string' &&
        !validate({ ...e, skip: [] }),
    )
  )
}
