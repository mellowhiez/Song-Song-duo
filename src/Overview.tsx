import { useMemo, useRef, useState, useLayoutEffect, type CSSProperties } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { CalendarDays, ChevronRight, Repeat2, ArrowRight, Plus } from 'lucide-react'
import {
  type State,
  activityPhase,
  isCancelled,
  type Segment,
  type Hit,
  fmt,
  pretty,
  weekdays,
  short,
  week,
  wd,
  hits,
  lanes,
  rangeText,
} from './engine.ts'
import { StatusMark, phaseLabel } from './ActivityStatus.tsx'
import { monthGrid, monthPreview } from './period.ts'
import { timeColumns } from './layout.ts'
import { icons, Dot } from './ui.tsx'

type Props = {
  data: State
  period: 'week' | 'month'
  mobile: boolean
  date: string
  now: { day: string; minutes: number }
  direction: number
  select: (day: string) => void
  step: (delta: number) => void
  detail: () => void
  open: (h: Hit) => void
  add: () => void
}
const occurrenceKey = (h: Segment) => h.lane + ':' + h.e.id + ':' + h.day
function compactTime(h: Segment) {
  return h.morning ? '→ ' + fmt(h.end) : fmt(h.start)
}
function agendaTime(h: Segment) {
  if (h.morning) return 'Từ ' + fmt(h.e.start) + ' hôm trước đến ' + fmt(h.end)
  return rangeText(h.e)
}
function DayEntries({
  items,
  now,
  data,
  date,
  detail,
  open,
  add,
}: Pick<Props, 'data' | 'now' | 'date' | 'detail' | 'open' | 'add'> & { items: Segment[] }) {
  const reduce = useReducedMotion()
  return (
    <section className="ovAgenda" aria-label={'Lịch ngày ' + pretty(date)}>
      <div className="ovAgendaTop">
        <h2>
          {weekdays[wd(date)]}, {pretty(date)}
        </h2>
        <button className="ovDetail" onClick={detail}>
          Xem ngày <ArrowRight size={15} />
        </button>
      </div>
      <motion.div
        key={date}
        className="ovList"
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.21 }}
      >
        {!items.length && (
          <div className="ovEmpty">
            <CalendarDays size={22} />
            <span>Chưa có lịch trong ngày</span>
            <button onClick={add}>
              <Plus size={15} />
              Thêm lịch {pretty(date)}
            </button>
          </div>
        )}
        {items.map((h) => {
          const Icon = icons[h.e.kind] || CalendarDays
          const owner = data[h.lane]
          const phase = activityPhase(h, now)
          return (
            <button
              key={occurrenceKey(h)}
              className={'ovEntry tone-' + owner.color + (phase === 'cancelled' ? ' cancelled' : '')}
              onClick={() => open(h)}
            >
              <span className="ovIcon">
                <Icon size={20} />
              </span>
              <span className="ovLine">
                <span className="ovName">
                  <StatusMark phase={phase} />
                  <strong>{h.e.title}</strong>
                  <span className="sr-only">{phaseLabel[phase]}</span>
                  {h.e.days.length > 0 && <Repeat2 size={13} aria-label="Lặp hằng tuần" />}
                </span>
                <span className="ovTime">{agendaTime(h)}</span>
              </span>
              <span className="ovWho" title={owner.name}>
                {h.lane === 'both' ? 'Cả hai' : owner.name}
              </span>
              <ChevronRight size={15} />
            </button>
          )
        })}
      </motion.div>
    </section>
  )
}
function WeekBars({ items, data }: { items: Segment[]; data: State }) {
  const layout = timeColumns(items)
  return (
    <span className="ovRail" aria-hidden="true">
      {items.map((h, index) => (
        <i
          key={occurrenceKey(h)}
          className={'tone-' + data[h.lane].color + (isCancelled(h) ? ' cancelled' : '')}
          style={{
            ...layout[index],
            top: (100 * h.start) / 1440 + '%',
            height: (100 * (h.end - h.start)) / 1440 + '%',
          }}
        />
      ))}
    </span>
  )
}
export function Overview({
  data,
  date,
  period,
  mobile,
  now,
  direction,
  select,
  step,
  detail,
  open,
  add,
}: Props) {
  const reduce = useReducedMotion()
  const today = now.day
  const weekly = period === 'week'
  const stamp = weekly ? week(date)[0] : date.slice(0, 7)
  const cells = useMemo(() => {
    const span = weekly ? week(stamp) : monthGrid(stamp + '-01')
    return span.map((day) => ({ day, items: hits(data, day) }))
  }, [data, stamp, weekly])
  const selected = cells.find((c) => c.day === date)!
  const grid = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState(2)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const swipeAt = useRef(0)
  useLayoutEffect(() => {
    if (mobile || !grid.current) return
    const cell = grid.current.querySelector('.ovDate')!
    const obs = new ResizeObserver(([e]) => {
      setLines(Math.max(1, Math.min(5, Math.floor((e.contentRect.height - 26) / 21))))
    })
    obs.observe(cell)
    return () => obs.disconnect()
  }, [mobile, stamp])
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [stamp, period])
  return (
    <div ref={scroll} className={'ovRoot ' + (weekly ? 'ovWeek' : 'ovMonth')}>
      <div className="ovPanel">
        <motion.div
          key={period + stamp}
          className="ovGrid"
          ref={grid}
          style={{ '--weekRows': cells.length / 7 } as CSSProperties}
          initial={reduce ? false : { opacity: 0.5, x: direction * 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 0.75, 0.2, 1] }}
          onTouchStart={(e) => {
            const t = e.touches[0]
            touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null
            swipeAt.current = 0
          }}
          onTouchCancel={() => {
            touch.current = null
          }}
          onTouchEnd={(e) => {
            const start = touch.current
            touch.current = null
            if (!start) return
            const t = e.changedTouches[0],
              dx = t.clientX - start.x,
              dy = t.clientY - start.y
            if (Math.abs(dx) > 52 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
              swipeAt.current = Date.now()
              step(dx < 0 ? 1 : -1)
            }
          }}
          onClickCapture={(e) => {
            if (e.detail && Date.now() - swipeAt.current < 350) {
              e.stopPropagation()
              e.preventDefault()
            }
          }}
        >
          {weekly ? (
            <div className="ovAxis" aria-hidden="true">
              {[0, 6, 12, 18, 24].map((h) => (
                <span key={h} style={{ top: (h * 100) / 24 + '%' }}>
                  {String(h).padStart(2, '0')}
                </span>
              ))}
            </div>
          ) : (
            short.map((d, i) => (
              <span className="ovWd" key={d}>
                {mobile ? d : weekdays[i]}
              </span>
            ))
          )}
          {cells.map(({ day, items }) => {
            const active = day === date
            const isToday = day === today
            const outside = !weekly && day.slice(0, 7) !== stamp
            const { shown, extra } = mobile ? { shown: [], extra: [] } : monthPreview(items, lines)
            return (
              <button
                key={day}
                type="button"
                data-date={day}
                className={'ovDate' + (outside ? ' ovFaint' : '') + (wd(day) > 4 ? ' ovEnd' : '')}
                aria-current={isToday ? 'date' : undefined}
                aria-pressed={active}
                aria-label={
                  weekdays[wd(day)] +
                  ' ' +
                  pretty(day) +
                  '/' +
                  day.slice(0, 4) +
                  ', ' +
                  items.length +
                  ' hoạt động'
                }
                onClick={() => select(day)}
              >
                {weekly && <span className="ovShort">{short[wd(day)]}</span>}
                <span className="ovNumber">{Number(day.slice(-2))}</span>
                {weekly ? (
                  <WeekBars items={items} data={data} />
                ) : mobile ? (
                  <span className="ovDots" aria-hidden="true">
                    {lanes
                      .filter((l) => items.some((h) => h.lane === l))
                      .map((l) => (
                        <Dot key={l} book={data[l]} />
                      ))}
                  </span>
                ) : (
                  <span className="ovChips" aria-hidden="true">
                    {shown.map((h) => (
                      <span
                        className={'ovChip tone-' + data[h.lane].color + (isCancelled(h) ? ' cancelled' : '')}
                        key={occurrenceKey(h)}
                      >
                        <span>{compactTime(h)}</span>
                        <StatusMark phase={activityPhase(h, now)} />
                        <b>{h.e.title}</b>
                      </span>
                    ))}
                    {extra.length > 0 && (
                      <span className="ovMore">
                        +{extra.length} lịch
                        {lanes
                          .filter((l) => extra.some((h) => h.lane === l))
                          .map((l) => (
                            <Dot key={l} book={data[l]} />
                          ))}
                      </span>
                    )}
                  </span>
                )}
              </button>
            )
          })}
        </motion.div>
        {mobile && (
          <div className="ovLegend">
            {lanes.map((l) => (
              <span key={l}>
                <Dot book={data[l]} />
                {l === 'both' ? 'Cả hai' : data[l].name}
              </span>
            ))}
          </div>
        )}
      </div>
      <DayEntries
        now={now}
        items={selected.items}
        data={data}
        date={date}
        detail={detail}
        open={open}
        add={add}
      />
    </div>
  )
}
