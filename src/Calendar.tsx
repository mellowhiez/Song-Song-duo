import { useRef, useState, useLayoutEffect, useEffect, type PointerEvent as PE } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Heart, Plus, Repeat2 } from 'lucide-react'
import {
  type Hit,
  type TimeSlot,
  type State,
  type Lane,
  type Segment,
  moveOccurrence,
  visiblePart,
  endText,
  rangeText,
  fmt,
  weekdays,
  wd,
  hits,
  people,
  free,
  pretty,
} from './engine.ts'
import { icons, Dot, type Css } from './ui.tsx'
type Props = {
  data: State
  date: string
  days: string[]
  mobile: boolean
  view: Lane
  now: { day: string; minutes: number }
  reveal?: { day: string; minute: number }
  direction: number
  can: (l: Lane) => boolean
  open: (hit: Hit, moved?: TimeSlot) => void
  create: (slot: TimeSlot, lane?: Lane) => void
  select: (day: string) => void
  onSwipe: (d: number) => void
}
type Drag = {
  day: string
  start: number
  end: number
  item?: Segment
  lane: Lane
  mode: 'new' | 'move' | 'resize'
  x: number
  y: number
  origin: number
  active: boolean
  touch: boolean
}
function box(e: Pick<TimeSlot, 'start' | 'end'>) {
  return {
    top: 'calc(var(--hour) * ' + e.start / 60 + ' + 2px)',
    height: 'calc(var(--hour) * ' + (e.end - e.start) / 60 + ' - 4px)',
  }
}
const cap = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const groups = (all: Segment[], cur: Segment) =>
  all.filter(
    (h) =>
      h.start < cur.end &&
      cur.start < h.end &&
      (h.lane === cur.lane || h.lane === 'both' || cur.lane === 'both'),
  )
function place(all: Segment[], cur: Segment, view: Lane) {
  const same = groups(all, cur)
  const size = view === 'both' && cur.lane !== 'both' ? 50 : 100
  const offset = cur.lane === 'b' && size === 50 ? 50 : 0
  const overBoth = same.length > 1 && same.some((h) => h.lane === 'both')
  if (overBoth) {
    const index = cur.lane === 'both' ? 0 : cur.lane === 'a' ? 1 : 2
    const col = same.filter((h) => h.lane === cur.lane)
    return {
      left:
        (index === 0 ? 0 : index === 1 ? 50 : 75) +
        ((index === 0 ? 50 : 25) * col.indexOf(cur)) / col.length +
        '%',
      width: (index === 0 ? 50 : 25) / col.length + '%',
    }
  }
  return { left: offset + (size * same.indexOf(cur)) / same.length + '%', width: size / same.length + '%' }
}
export function Calendar({
  data,
  date,
  days,
  mobile,
  view,
  now,
  direction,
  reveal,
  can,
  open,
  create,
  select,
  onSwipe,
}: Props) {
  const ref = useRef<HTMLDivElement>(null),
    board = useRef<HTMLDivElement>(null),
    pointer = useRef<Drag | null>(null),
    timer = useRef<number>(0)
  const [drag, showDrag] = useState<Drag | null>(null)
  const [height, setHeight] = useState(760)
  const reduce = useReducedMotion()
  const cols = mobile ? [date] : days
  const head = mobile ? 39 : 82
  const hour = mobile ? 76 : Math.max(38, (height - head - 14) / 15)
  const key = cols[0] + ':' + mobile
  const dates = cols.map((d) => ({ day: d, all: hits(data, d, view) }))
  const evening = free(data, cols, 1080, 1320, 60)
    .filter((t) => t.day >= now.day)
    .map((t) =>
      t.day === now.day ? { ...t, start: Math.max(t.start, Math.ceil(now.minutes / 15) * 15) } : t,
    )
    .filter((t) => t.end - t.start >= 60)
  const gap = evening[0]
  useLayoutEffect(() => {
    const el = ref.current!
    const observer = new ResizeObserver(() => setHeight(el.clientHeight))
    setHeight(el.clientHeight)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = ref.current!
    const morning = dates.find((x) => x.day === date)?.all.find((h) => h.morning)
    const current = date === now.day
    const mobileTop = current ? cap(now.minutes / 60 - 1.5, 0, 21) : 7.35
    const normalTop = mobile ? mobileTop : 7.45
    const early = morning && (!current || now.minutes <= morning.end + 60)
    el.scrollTop = Math.max(0, early ? Math.min(normalTop, morning.end / 60 - 1.6) : normalTop) * hour
  }, [mobile, hour, mobile ? date : cols[0]])
  useLayoutEffect(() => {
    if (reveal?.day === date) ref.current!.scrollTop = Math.max(0, reveal.minute / 60 - 0.75) * hour
  }, [reveal])
  function minute(y: number) {
    return cap(Math.round(((y - board.current!.getBoundingClientRect().top) / hour) * 4) * 15, 0, 1440)
  }
  function begin(e: PE, day: string, item?: Segment, mode: Drag['mode'] = 'new') {
    if (!e.isPrimary || e.button !== 0 || !board.current || pointer.current) return
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    if (e.pointerType === 'mouse') e.preventDefault()
    el.setPointerCapture(e.pointerId)
    const touch = e.pointerType !== 'mouse'
    const origin = minute(e.clientY),
      start = Math.min(1380, origin),
      end = start + 60
    const side =
      (e.clientX - el.getBoundingClientRect().left) / el.getBoundingClientRect().width > 0.5 ? 'b' : 'a'
    const lane = item?.lane ?? (view === 'both' ? side : view)
    const p: Drag = {
      day: item?.day ?? day,
      start: item?.e.start ?? start,
      end: item?.e.end ?? end,
      lane,
      item,
      mode,
      x: e.clientX,
      y: e.clientY,
      active: false,
      touch,
      origin,
    }
    pointer.current = p
    if (touch && (!item || can(lane)))
      timer.current = window.setTimeout(() => {
        if (pointer.current === p) {
          p.active = true
          showDrag({ ...p })
        }
      }, 340)
  }
  function move(e: PE) {
    const p = pointer.current
    if (!p || !e.isPrimary || !board.current) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (!p.active && Math.hypot(dx, dy) < 6) return
    window.clearTimeout(timer.current)
    if (p.touch && !p.active) return
    if (p.item && !can(p.lane)) return
    p.active = true
    const minuteAt = minute(e.clientY)
    const rect = board.current.getBoundingClientRect()
    const newDay =
      cols[cap(Math.floor(((e.clientX - rect.left) / rect.width) * cols.length), 0, cols.length - 1)]
    if (p.mode === 'new') {
      p.start = Math.min(1425, minuteAt, p.origin)
      p.end = Math.max(p.start + 15, minuteAt, p.origin)
    } else if (p.mode === 'resize') {
      p.end = p.item?.morning
        ? cap(1440 + minuteAt, Math.max(1440, p.start + 15), p.start + 1439)
        : cap(minuteAt, p.start + 15, 1440)
    } else if (p.item) {
      Object.assign(p, moveOccurrence(p.item, newDay, Math.round((dy / hour) * 4) * 15))
    }
    showDrag({ ...p })
  }
  function clear() {
    pointer.current = null
    showDrag(null)
    window.clearTimeout(timer.current)
  }
  function finish(e: PE) {
    const p = pointer.current
    if (!p || !e.isPrimary) return
    clear()
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (!p.active && p.touch && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      onSwipe(dx < 0 ? 1 : -1)
      return
    }
    if (!p.active && Math.hypot(dx, dy) > 10) return
    if (p.item) open(p.item, p.active ? { day: p.day, start: p.start, end: p.end } : undefined)
    else create({ day: p.day, start: p.start, end: p.end }, can(p.lane) ? p.lane : undefined)
  }
  useEffect(() => {
    const el = ref.current!
    const freeze = (ev: TouchEvent) => {
      if (pointer.current?.active) ev.preventDefault()
    }
    el.addEventListener('touchmove', freeze, { passive: false })
    return () => {
      clear()
      el.removeEventListener('touchmove', freeze)
    }
  }, [])
  function ghost(day: string) {
    if (!drag) return null
    const segment = visiblePart(drag, day)
    if (!segment) return null
    return (
      <div
        className={'ghost tone-' + data[drag.lane].color}
        style={{
          ...box(segment),
          left: drag.lane === 'b' && view === 'both' ? '50%' : 0,
          width: drag.lane === 'both' || view !== 'both' ? '100%' : '50%',
        }}
      >
        {rangeText(drag)}
      </div>
    )
  }
  const hours = Array.from({ length: 24 }, (_, i) => i)
  return (
    <div className="tableBox" style={{ '--hour': hour + 'px', '--num': cols.length } as Css}>
      <div className="scroll" ref={ref}>
        <div className="headers">
          <span className="zone">{mobile ? 'Giờ' : 'GMT+7'}</span>
          {cols.map((d) => (
            <div
              className={'heading ' + (now.day === d ? 'today ' : '') + (d === date ? 'chosen' : '')}
              key={d}
            >
              {!mobile && (
                <button
                  className="weekday"
                  aria-current={now.day === d ? 'date' : undefined}
                  aria-label={
                    'Thêm lịch ' + weekdays[wd(d)] + ' ' + pretty(d) + (d === date ? ' · Đang chọn' : '')
                  }
                  title={'Thêm lịch ' + pretty(d)}
                  onClick={() => {
                    select(d)
                    create({ day: d, start: 480, end: 540 })
                  }}
                >
                  {weekdays[wd(d)]}
                  <b>{Number(d.slice(-2))}</b>
                </button>
              )}
              <div className="who">
                {people
                  .filter((k) => view === 'both' || k === view)
                  .map((k) => (
                    <span key={k}>
                      <Dot book={data[k]} />
                      <strong>{data[k].name}</strong>
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </div>
        <div className="calBody">
          <div className="axis">
            {hours.map((i) => (
              <span style={{ top: i * hour }} key={i}>
                {fmt(i * 60)}
              </span>
            ))}
          </div>
          <motion.div
            key={key}
            initial={{ opacity: 0.55, x: reduce ? 0 : direction * (mobile ? 36 : 65) }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.31, ease: [0.2, 0.72, 0.2, 1] }}
            ref={board}
            className="days"
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={clear}
            onContextMenu={(e) => e.preventDefault()}
          >
            {dates.map(({ day, all }) => (
              <div
                className={
                  'col ' +
                  (day === now.day ? 'today ' : '') +
                  (day === date ? 'chosen ' : '') +
                  (wd(day) >= 5 ? 'weekend ' : '') +
                  (view === 'both' ? 'split' : '')
                }
                key={day}
                onPointerDown={(e) => begin(e, day)}
              >
                {gap && gap.day === day && view === 'both' && (
                  <button
                    className="gapSlot"
                    style={box(gap)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => create(gap, 'both')}
                  >
                    <span>
                      <Plus size={15} /> Cùng rảnh
                    </span>
                    <small>
                      {fmt(gap.start)} – {fmt(gap.end)}
                    </small>
                  </button>
                )}
                {all.map((h) => {
                  const { e, lane } = h
                  const Icon = icons[e.kind] || Heart
                  const px = ((h.end - h.start) / 60) * hour
                  const overnight = e.end > 1440
                  const long = px >= 97,
                    shared = lane === 'both'
                  const inactive = drag?.item?.e.id === e.id && drag?.item?.day === h.day
                  return (
                    <div
                      className="eventWrap"
                      key={e.id + ':' + h.day}
                      style={{ ...box(h), ...place(all, h, view), opacity: inactive ? 0.35 : 1 }}
                    >
                      <button
                        className={
                          'event tone-' +
                          data[lane].color +
                          (shared ? ' shared' : '') +
                          (long ? ' tall' : '') +
                          (px < 52 ? ' tiny' : '')
                        }
                        title={data[lane].name + ' · ' + e.title + ' · ' + rangeText(e)}
                        onPointerDown={(ev) => begin(ev, day, h, 'move')}
                        onClick={(ev) => {
                          if (ev.detail === 0) open(h)
                        }}
                        aria-label={
                          data[lane].name +
                          ', ' +
                          e.title +
                          ', ' +
                          pretty(h.day) +
                          ', ' +
                          fmt(e.start) +
                          ' đến ' +
                          endText(e.end)
                        }
                      >
                        {long && (
                          <div className="eIcons">
                            <Icon size={18} />
                            {!!e.days.length && <Repeat2 size={13} />}
                          </div>
                        )}
                        <b>
                          {!long && (
                            <Icon
                              className="inlineActivity"
                              size={14}
                              fill={shared && Icon === Heart ? 'currentColor' : 'none'}
                              aria-hidden
                            />
                          )}
                          {e.title}
                          {overnight && !h.morning && px < 52 && <sup className="nightMark">+1</sup>}
                        </b>
                        {overnight && px >= 52 ? (
                          <span className="nightNote">
                            {h.morning ? (
                              <>
                                Đến {fmt(h.end)}
                                {long && <small>Từ {fmt(e.start)} hôm trước</small>}
                              </>
                            ) : (
                              <>
                                {fmt(e.start)} → {fmt(e.end - 1440)} <em>+1</em>
                              </>
                            )}
                          </span>
                        ) : (
                          !overnight &&
                          px >= 42 && (
                            <span className="eventTime">
                              {fmt(e.start)}
                              <i> – </i>
                              {fmt(e.end)}
                            </span>
                          )
                        )}
                        {h.morning && px > 235 && (
                          <span className="dawnFoot" aria-hidden="true">
                            <Icon size={15} />
                            <strong>{e.title}</strong>
                            <span>{fmt(h.end)}</span>
                          </span>
                        )}
                        {(!overnight || h.morning) && can(lane) && px > 26 && (
                          <span className="handle" onPointerDown={(ev) => begin(ev, day, h, 'resize')} />
                        )}
                      </button>
                    </div>
                  )
                })}
                {ghost(day)}
                {now.day === day && (
                  <div className="now" style={{ top: (now.minutes / 60) * hour }}>
                    <span>{fmt(now.minutes)}</span>
                  </div>
                )}
              </div>
            ))}
          </motion.div>
        </div>
        {dates.some(({ all }) => all.some((h) => h.end === 1440)) && (
          <div className="midnightEdge" aria-hidden="true">
            <span>24:00</span>
          </div>
        )}
      </div>
    </div>
  )
}
