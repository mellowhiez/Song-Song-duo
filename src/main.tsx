import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { motion, AnimatePresence, MotionConfig } from 'motion/react'
import {
  Wallet,
  BookHeart,
  Headphones,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sun,
  Moon,
  Settings2,
  CloudOff,
  RefreshCw,
  Undo2,
  LoaderCircle,
  LockKeyhole,
  Check,
  Info,
  X,
  CloudCheck,
  CalendarDays,
} from 'lucide-react'
import { getProvider, mode, stale, authFail, type Viewer, type Provider } from './provider.ts'
import {
  type Entry,
  type State,
  type Book,
  type Lane,
  type Hit,
  type TimeSlot,
  lanes,
  validBook,
  entry,
  week,
  weekdays,
  short,
  wd,
  fmt,
  pretty,
  shift,
  rangeLabel,
  dayLabel,
  rangeText,
  vnNow,
  hits,
  isCancelled,
} from './engine.ts'
import { Brand, Dialog, DialogPresence, Dot, Seg } from './ui.tsx'
import { Editor, Settings, Finder, type FormModel, type Pref } from './Dialogs.tsx'
import { Calendar } from './Calendar.tsx'
import { Overview } from './Overview.tsx'
import { type Period, monthTitle, stepPeriod, periodLabel } from './period.ts'
import { Together } from './Together.tsx'
import { DeepFocus } from './DeepFocus.tsx'
import { NotificationSettings } from './NotificationSettings.tsx'
import { notificationKind } from './notifications.ts'
import { Welcome } from './Welcome.tsx'
import { AccountForm } from './AccountForm.tsx'
import { WaitingForConfig, WaitingForEmail } from './connection.ts'
const emailPending = 'Đăng nhập bằng email đang tạm ngừng. Hãy thử lại sau.'
const waiting = 'Trang web đã sẵn sàng. Hai bạn có thể đăng nhập sau khi kết nối Supabase.'
import '@fontsource-variable/inter'
import './style.css'
import './day.css'
import './together.css'
import './notifications.css'
import { PasswordSheet } from './PasswordForm.tsx'
import './passwords.css'
import './overview.css'
import './shared.css'
import { other } from './together.ts'
import { useDaily } from './useDaily.ts'
import { Cash } from './Cash.tsx'
import './cash.css'
import './journal.css'
import './status.css'
const periodKey = 'ss:calendar-period:' + location.pathname
type View =
  | 'focus'
  | 'coins'
  | 'journal'
  | 'cash'
  | 'password'
  | 'backup'
  | 'notifications'
  | 'settings'
  | 'add'
  | 'free'
  | 'demo'
  | 'status'
  | 'dates'
  | null
type Notice = { msg: string; undo?: { lane: Lane; book: Book } }
function useMobile() {
  const [mobile, set] = useState(matchMedia('(max-width: 979px)').matches)
  useEffect(() => {
    const m = matchMedia('(max-width: 979px)')
    const change = () => set(m.matches)
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [])
  return mobile
}
function Login({
  provider,
  error,
  bad,
  ready,
}: {
  provider?: Provider
  error: string
  bad: (s: string) => void
  ready: boolean
}) {
  if (mode === 'supabase' && provider && ready && !error) return <AccountForm provider={provider} />
  return (
    <div className="login">
      <section>
        <Brand />
        <div className="loginVisual">
          <CalendarHeart size={46} />
        </div>
        <h1>
          {error === emailPending
            ? 'Chưa thể đăng nhập'
            : error === waiting
              ? 'Đang chờ kết nối'
              : error
                ? 'Chưa thể mở lịch'
                : 'Lịch tuần'}
        </h1>
        <p>{error || (ready ? 'Đăng nhập để xem lịch của bạn.' : 'Đang mở lịch…')}</p>
        {error ? (
          <button
            className="primary"
            onClick={() =>
              provider ? provider.logout().then(() => location.replace(location.pathname)) : location.reload()
            }
          >
            <RefreshCw size={17} />
            {error === emailPending ? 'Kiểm tra lại' : 'Thử lại'}
          </button>
        ) : mode === 'firebase' && ready && provider ? (
          <button className="primary" onClick={() => provider.login().catch(() => bad(authFail))}>
            <LockKeyhole size={17} />
            Đăng nhập bằng Google
          </button>
        ) : (
          <LoaderCircle className="spin" size={26} />
        )}
        {mode !== 'demo' && <small>Chỉ dành cho hai tài khoản đã được mời.</small>}
      </section>
    </div>
  )
}
function App() {
  const mobile = useMobile(),
    demo = mode === 'demo'
  const [clock, tick] = useState(() => vnNow()),
    [date, go] = useState(clock.day)
  const [dark, night] = useState(() => {
    try {
      return localStorage.getItem('ss:theme') === 'dark'
    } catch {
      return false
    }
  })
  const [me, identify] = useState<Viewer>('a'),
    [data, set] = useState<State | null>(null),
    [provider, store] = useState<Provider>()
  const [error, fail] = useState(''),
    [paused, pause] = useState(false),
    [online, network] = useState(navigator.onLine),
    [ready, ok] = useState(false)
  const daily = useDaily(data && !error && me !== 'demo' ? provider?.pair : undefined, clock.day)
  const [opening, setOpening] = useState(false)
  const [period, showPeriod] = useState<Period>(() => {
    try {
      const saved = localStorage.getItem(periodKey)
      if (saved === 'day' || saved === 'week' || saved === 'month') return saved
    } catch {}
    return mobile ? 'day' : 'week'
  })
  const preferred = useRef<number | undefined>(undefined)
  const [counterTarget, setCounterTarget] = useState<HTMLDivElement | null>(null),
    [modal, open] = useState<View>(null),
    [form, edit] = useState<FormModel>()
  const [note, notify] = useState<Notice>(),
    [alert, alertUser] = useState(''),
    [saving, pending] = useState(false)
  const [templates, templatesSet] = useState<Pref[]>([])
  const [direction, dir] = useState(1)
  const [reveal, showTime] = useState<{ day: string; minute: number }>()
  const [reset, resetScroll] = useState(0)
  const [rerender, force] = useState(0)
  const [target, route] = useState(() => notificationKind(location.hash))
  useEffect(() => {
    const visit = () => {
      const kind = notificationKind(location.hash)
      if (kind) route(kind)
    }
    const notification = (e: MessageEvent) => {
      if (e.data?.type !== 'song-song:notification') return
      if (e.data.kind === 'event' && typeof e.data.hash === 'string') {
        const event = notificationKind(e.data.hash)
        if (event && typeof event === 'object') route(event)
      } else if (['chat', 'pet', 'test'].includes(e.data.kind)) route(e.data.kind)
    }
    window.addEventListener('hashchange', visit)
    navigator.serviceWorker?.addEventListener('message', notification)
    return () => {
      window.removeEventListener('hashchange', visit)
      navigator.serviceWorker?.removeEventListener('message', notification)
    }
  }, [])
  function routed() {
    if (notificationKind(location.hash)) history.replaceState(null, '', location.pathname + location.search)
    route(null)
  }
  useEffect(() => {
    if (target && typeof target === 'object' && data && !modal && !opening) {
      preferred.current = undefined
      showPeriod('day')
      go(target.day)
      showTime(target)
      routed()
      return
    }
    if (
      target === 'test' &&
      data &&
      provider?.pair &&
      (!modal || modal === 'settings' || modal === 'notifications')
    ) {
      open('notifications')
      routed()
    }
  }, [data, modal, target, provider, opening])
  useEffect(() => {
    if (!data || !provider?.passwords || opening) return
    const visit = () => {
      if (location.hash === '#password' && (!modal || modal === 'settings')) {
        history.replaceState(null, '', location.pathname)
        open('password')
      }
    }
    visit()
    window.addEventListener('hashchange', visit)
    return () => window.removeEventListener('hashchange', visit)
  }, [data, provider, opening, modal])
  const dayRef = useRef(clock.day)
  const days = week(date),
    first = days[0]
  useEffect(() => {
    let live = true,
      stop: (() => void) | undefined
    getProvider()
      .then((p) => {
        if (!live) return
        store(p)
        stop = p.watch(
          (s, person) => {
            if (!live) return
            if (!s) {
              // A new authenticated session provides a pair before its books arrive.
              // Anonymous sessions and background updates must not play the intro.
              setOpening(!!p.pair)
              set(null)
              open(null)
              notify(undefined)
              edit(undefined)
              alertUser('')
            } else
              set((prev) => {
                if (!prev) return s
                const merge = { ...s }
                for (const lane of lanes) if (prev[lane].rev > s[lane].rev) merge[lane] = prev[lane]
                return merge
              })
            identify(person)
            ok(true)
            fail('')
          },
          (e) => {
            setOpening(false)
            set(null)
            open(null)
            edit(undefined)
            fail(e)
          },
          pause,
        )
      })
      .catch((e) => {
        if (live)
          fail(
            e instanceof WaitingForEmail
              ? emailPending
              : e instanceof WaitingForConfig
                ? waiting
                : 'Kiểm tra cấu hình đăng nhập và kết nối mạng.',
          )
      })
    const refresh = () => {
      const now = vnNow()
      network(navigator.onLine)
      if (dayRef.current !== now.day) {
        const last = dayRef.current
        dayRef.current = now.day
        go((d) => (d === last ? now.day : d))
      }
      tick(now)
    }
    const t = setInterval(refresh, 20000)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stop?.()
      live = false
      clearInterval(t)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#131a25' : '#f6f7fa')
    try {
      localStorage.setItem('ss:theme', dark ? 'dark' : 'light')
    } catch {}
  }, [dark])
  const storage = 'ss:templates:' + mode + ':' + location.pathname + ':' + me
  useEffect(() => {
    try {
      const items = JSON.parse(localStorage.getItem(storage) || '[]')
      templatesSet(Array.isArray(items) ? items : [])
    } catch {
      templatesSet([])
    }
  }, [storage])
  useEffect(() => {
    if (note) {
      const id = setTimeout(() => notify(undefined), 6500)
      return () => clearTimeout(id)
    }
  }, [note])
  useEffect(() => {
    if (alert) {
      const id = setTimeout(() => alertUser(''), 6000)
      return () => clearTimeout(id)
    }
  }, [alert])
  if (!error && opening)
    return <Welcome ready={!!data} finish={setOpening} quick={!!target || modal === 'notifications'} />
  if (!error && !ready && mode === 'supabase')
    return (
      <div className="openingCheck" role="status">
        <Brand />
        <span className="sr-only">Đang kiểm tra phiên đăng nhập</span>
      </div>
    )
  if (!data || !provider || error) return <Login provider={provider} ready={ready} error={error} bad={fail} />
  const s = data
  const can = (k: Lane) => demo || k === 'both' || k === me
  function focusDay(d: string) {
    preferred.current = undefined
    showTime(undefined)
    dir(d > date ? 1 : -1)
    go(d)
  }
  function add(slot?: TimeSlot, which?: Lane, template?: Entry) {
    const min = date === clock.day ? Math.min(1380, Math.ceil(clock.minutes / 15) * 15) : 480
    const { day, start, end } = slot ?? { day: date, start: min, end: min + 60 }
    const lane = which && can(which) ? which : 'both'
    const draft = entry(day, start, end, {
      kind: which === 'both' ? 5 : 0,
      ...(template ? { title: template.title, note: template.note, kind: template.kind } : {}),
    })
    edit({ draft, lane, rev: s[lane].rev })
    force((x) => x + 1)
    open('add')
  }
  function inspect(h: Hit, moved?: TimeSlot) {
    const e = h.e
    const draft = {
      ...e,
      date: moved?.day ?? h.day,
      start: moved?.start ?? e.start,
      end: moved?.end ?? e.end,
      days: [],
      until: '',
      skip: [],
    }
    edit({ hit: h, draft, lane: h.lane, rev: s[h.lane].rev })
    force((x) => x + 1)
    open('add')
  }
  const close = () => {
    if (!saving) {
      open(null)
      edit(undefined)
      alertUser('')
    }
  }
  async function save(l: Lane, book: Book, msg: string, action: 'save' | 'undo' | 'status' = 'save') {
    if (!can(l) || saving || !provider) return false
    const before = s[l]
    if (before.rev !== book.rev) {
      alertUser(stale)
      return false
    }
    if (!validBook(book) || new Blob([JSON.stringify(book)]).size > 820000) {
      alertUser('Lịch không hợp lệ hoặc quá lớn. Kiểm tra ngày và số lượng buổi.')
      return false
    }
    if (!demo && !navigator.onLine) {
      alertUser('Chưa lưu. Kết nối lại mạng rồi thử lại.')
      return false
    }
    pending(true)
    try {
      const saved = await provider.save(l, book)
      set((prev) => (prev && prev[l].rev <= saved.rev ? { ...prev, [l]: saved } : prev))
      if (action === 'save' && modal === 'add' && form && book.entries.length && msg !== 'Đã xóa lịch') {
        const latest = book.entries.at(-1)!
        const firstDate = latest.days.length
          ? (Array.from({ length: 7 }, (_, i) => shift(latest.date, i)).find((d) =>
              latest.days.includes(wd(d)),
            ) ?? latest.date)
          : latest.date
        if (!form.hit || !latest.days.length) {
          const keepMorning =
            form.hit && form.hit.day === latest.date && latest.end > 1440 && date === shift(latest.date, 1)
          const target = keepMorning ? date : firstDate
          focusDay(target)
          if (latest.end > 1440) showTime({ day: target, minute: keepMorning ? 0 : latest.start })
        }
      }
      open(null)
      edit(undefined)
      alertUser('')
      notify({ msg, undo: action === 'undo' ? undefined : { lane: l, book: { ...before, rev: saved.rev } } })
      return true
    } catch (e) {
      alertUser(
        (e as Error)?.message === stale
          ? stale
          : 'Chưa lưu được thay đổi. Kiểm tra mạng, quyền truy cập và dung lượng lưu trữ.',
      )
      return false
    } finally {
      pending(false)
    }
  }
  const agenda = hits(s, clock.day).filter((h) => !isCancelled(h) && h.end > clock.minutes)
  const inProgress = agenda.filter((h) => h.start <= clock.minutes)
  const focusing = daily.active.length === 2 ? 'Cả hai' : daily.active.length ? s[daily.active[0]].name : ''
  const statusRow = focusing ? (
    <button
      className="sharedStatus focusing"
      aria-label={focusing + ' đang Deep Focus · Lịch chung hôm nay'}
      onClick={() => open('status')}
    >
      <Headphones size={19} />
      <span role="status">
        <strong>{focusing}</strong>Đang Deep Focus
      </span>
      <ChevronRight size={15} />
    </button>
  ) : (
    <button className="sharedStatus" onClick={() => open('status')} aria-label="Lịch chung hôm nay">
      <CalendarHeart size={20} />
      <strong>Lịch chung</strong>
      <span>{inProgress.length ? 'Đang có lịch' : 'Cùng rảnh'}</span>
      <ChevronRight size={15} />
    </button>
  )
  const dayView = period === 'day'
  const monthly = period === 'month'
  const overview = monthly || (mobile && !dayView)
  const unit = dayView ? 'Ngày' : monthly ? 'Tháng' : 'Tuần'
  const previous = unit + ' trước',
    next = unit + ' sau'
  const todayAction = dayView
    ? date === clock.day
      ? 'Hôm nay'
      : 'Về hôm nay'
    : periodLabel(period, date, clock.day)
  const selectedToday = !todayAction.startsWith('Về ')
  const compactWeek =
    first.slice(0, 7) === days[6].slice(0, 7)
      ? Number(first.slice(-2)) + ' – ' + pretty(days[6])
      : pretty(first) + ' – ' + pretty(days[6])
  const title = dayView
    ? weekdays[wd(date)] + ', ' + pretty(date)
    : monthly
      ? monthTitle(date)
      : mobile
        ? compactWeek
        : rangeLabel(first, days[6])
  function changePeriod(nextPeriod: Period) {
    if (nextPeriod === period) return
    preferred.current = undefined
    showTime(undefined)
    showPeriod(nextPeriod)
    try {
      localStorage.setItem(periodKey, nextPeriod)
    } catch {}
  }
  function step(offset: number) {
    dir(offset)
    showTime(undefined)
    if (monthly) preferred.current ??= Number(date.slice(-2))
    const anchor = preferred.current
    go((current) => stepPeriod(current, period, offset, anchor))
  }
  const switcher = (
    <div className="periodSwitch" role="group" aria-label="Chế độ xem lịch">
      <Seg
        id="calendar-period"
        value={period}
        onChange={changePeriod}
        options={[
          ['day', 'Ngày'],
          ['week', 'Tuần'],
          ['month', 'Tháng'],
        ]}
      />
    </div>
  )
  const nav = (
    <div className="dateNav">
      <button aria-label={previous} title={previous} onClick={() => step(-1)}>
        <ChevronLeft size={19} />
      </button>
      <button
        className={'todayBtn' + (selectedToday ? '' : ' away')}
        aria-label={todayAction}
        title={todayAction}
        aria-describedby="selected-day"
        onClick={() => {
          focusDay(clock.day)
          showTime(undefined)
          resetScroll((n) => n + 1)
        }}
      >
        {!selectedToday && <Undo2 aria-hidden size={14} />}
        <span key={period + date}>
          {dayView ? dayLabel(date, clock.day) : monthly ? 'Tháng này' : 'Tuần này'}
        </span>
      </button>
      <button aria-label={next} title={next} onClick={() => step(1)}>
        <ChevronRight size={19} />
      </button>
    </div>
  )
  const { pair } = provider
  const paired = pair && me !== 'demo'
  const focusPanel = paired && (
    <DeepFocus
      key={pair.scope}
      api={pair}
      visible={modal === 'focus'}
      daily={daily.data}
      onFocusChange={daily.refresh}
      walletOpen={modal === 'coins'}
      counterTarget={mobile ? counterTarget : null}
      showCoins={() => open('coins')}
      open={() => open('focus')}
      close={close}
      version={me + ':' + s[me].rev + ':' + s.both.rev}
    />
  )
  const actions = (
    <div className={paired ? 'actions paired' : 'actions'}>
      <button
        className="soft findBtn"
        aria-label="Tìm giờ rảnh"
        title="Tìm giờ rảnh"
        onClick={() => open('free')}
      >
        <CalendarHeart size={19} />
        <span>{mobile && paired ? 'Giờ rảnh' : 'Tìm giờ rảnh'}</span>
      </button>
      {paired && (
        <>
          <button
            className="soft journalLink"
            aria-label="Nhật ký hằng ngày"
            title={daily.data?.reward ? 'Đã viết nhật ký hôm nay' : 'Nhật ký hằng ngày'}
            onClick={() => open('journal')}
          >
            <BookHeart size={19} />
            <span>Nhật ký</span>
            {daily.data &&
              (daily.data.reward ? (
                <i className="logDone">
                  <Check size={11} strokeWidth={3} />
                </i>
              ) : (
                <i className="newDot" />
              ))}
          </button>
          <button
            className="soft cashLink"
            aria-label="Chi tiêu"
            title="Chi tiêu"
            onClick={() => open('cash')}
          >
            <Wallet size={19} />
            <span>Chi tiêu</span>
          </button>
        </>
      )}
      {mobile && focusPanel}
      <button className="primary addBtn" onClick={() => add()} aria-label="Thêm lịch">
        <Plus size={20} />
        <span>Thêm lịch</span>
      </button>
    </div>
  )
  const connected = online && !paused
  const undo = note?.undo
  return (
    <div className="app">
      <header>
        <div className="wrap top">
          <Brand />
          {!mobile && statusRow}
          <div className={paired ? 'tools paired' : 'tools'}>
            {!mobile && focusPanel}
            {paired && (
              <Together
                key={pair.scope}
                s={s}
                api={pair}
                me={me}
                peerFocused={daily.active.includes(other(me))}
                journal={modal === 'journal'}
                accept={daily.accept}
                closeJournal={close}
                today={daily.data?.today ?? clock.day}
                day={clock.day}
                target={!modal && (target === 'chat' || target === 'pet') ? target : null}
                routed={routed}
              />
            )}
            {demo ? (
              <button className="demo" onClick={() => open('demo')}>
                <Info size={15} />
                Bản thử
              </button>
            ) : (
              <span title={connected ? 'Đã đồng bộ' : 'Đang kết nối lại'} className="connection">
                {connected ? <CloudCheck size={19} /> : <CloudOff size={19} />}
                <span>{connected ? 'Đã đồng bộ' : 'Đang kết nối'}</span>
              </span>
            )}
            <button
              className="round"
              aria-label={dark ? 'Giao diện sáng' : 'Giao diện tối'}
              onClick={() => night(!dark)}
            >
              {dark ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <button className="round" title="Cài đặt" aria-label="Cài đặt" onClick={() => open('settings')}>
              <Settings2 size={21} />
            </button>
          </div>
        </div>
      </header>
      <main className={'wrap period-' + period}>
        <div className="toolsRow">
          <div className="when">
            <button className="title" onClick={() => open('dates')} title="Chọn ngày">
              <h1>{title}</h1>
              {!mobile && !monthly && (dayView || first.slice(0, 4) === days[6].slice(0, 4)) && (
                <span>{date.slice(0, 4)}</span>
              )}
            </button>
            <span id="selected-day" className="sr-only" aria-live="polite" aria-atomic="true">
              {weekdays[wd(date)]}, {pretty(date)}/{date.slice(0, 4)}
            </span>
            {nav}
          </div>
          {!mobile && (
            <>
              {switcher}
              {actions}
            </>
          )}
        </div>
        {mobile && (
          <>
            {switcher}
            {dayView && (
              <div className="weekNav">
                {days.map((d, i) => (
                  <button
                    className={(d === date ? 'selected ' : '') + (d === clock.day ? 'today' : '')}
                    aria-label={weekdays[i] + ' ' + pretty(d)}
                    aria-current={d === clock.day ? 'date' : undefined}
                    aria-pressed={d === date}
                    key={d}
                    onClick={() => focusDay(d)}
                  >
                    {date === d && (
                      <motion.i
                        layoutId="today"
                        transition={{ type: 'spring', bounce: 0.1, duration: 0.3 }}
                      />
                    )}
                    <span>{short[i]}</span>
                    <b>{Number(d.slice(-2))}</b>
                  </button>
                ))}
              </div>
            )}
            <div className="sharedRow">
              {statusRow}
              <div className="coinSlot" ref={setCounterTarget} />
            </div>
          </>
        )}
        {!demo && !connected && (
          <div className="offline">Kết nối đang gián đoạn. Lịch có thể chưa được cập nhật.</div>
        )}
        {overview ? (
          <Overview
            data={s}
            date={date}
            period={monthly ? 'month' : 'week'}
            mobile={mobile}
            now={clock}
            select={focusDay}
            step={step}
            open={inspect}
            add={() => add()}
            detail={() => changePeriod('day')}
            direction={direction}
          />
        ) : (
          <Calendar
            key={period + reset}
            data={s}
            date={date}
            days={dayView ? [date] : days}
            mobile={mobile}
            now={clock}
            direction={direction}
            reveal={reveal}
            can={can}
            open={inspect}
            create={add}
            select={focusDay}
            onSwipe={step}
          />
        )}
        {mobile && actions}
        {!mobile && (
          <div className="barBottom">
            <div className="sharedLegend">
              {lanes.map((l) => (
                <span key={l}>
                  <Dot book={s[l]} />
                  {l === 'both' ? 'Cả hai' : s[l].name}
                </span>
              ))}
            </div>
            {!monthly && (
              <span className="emptyLegend">
                <i /> Cùng rảnh
              </span>
            )}
            <button onClick={() => open('dates')}>
              <CalendarDays size={15} />
              Chọn ngày
            </button>
          </div>
        )}
      </main>
      <DialogPresence open={modal !== null}>
        {modal === 'cash' && paired && <Cash api={pair} key={pair.scope} me={me} close={close} />}
        {modal === 'add' && form && (
          <Editor
            key={rerender}
            s={s}
            form={form}
            now={clock}
            alerts={pair?.alerts}
            me={me}
            busy={saving}
            save={save}
            close={close}
            templates={templates}
            setTemplates={(items) => {
              templatesSet(items)
              try {
                localStorage.setItem(storage, JSON.stringify(items))
              } catch {
                alertUser('Đã lưu lịch, chưa lưu được mẫu.')
              }
            }}
            duplicate={(e) =>
              add({ day: e.date, start: e.start, end: e.end }, can(form.lane) ? form.lane : undefined, e)
            }
          />
        )}
        {modal === 'notifications' && pair && (
          <NotificationSettings api={pair.alerts} close={close} back={() => open('settings')} />
        )}
        {(modal === 'password' || modal === 'backup') && provider.passwords && (
          <PasswordSheet
            api={provider.passwords}
            backup={modal === 'backup'}
            close={close}
            back={() => open('settings')}
          />
        )}
        {modal === 'settings' && (
          <Settings
            account={provider.passwords ? (page) => open(page) : undefined}
            alerts={pair ? () => open('notifications') : undefined}
            s={s}
            me={me}
            save={save}
            days={days}
            close={close}
            busy={saving}
            logout={() => {
              localStorage.removeItem(storage)
              void provider.logout()
            }}
          />
        )}
        {modal === 'free' && (
          <Finder
            initial={period}
            s={s}
            days={days}
            date={date}
            close={close}
            choose={(t) => {
              focusDay(t.day)
              add(t, 'both')
            }}
          />
        )}
        {modal === 'demo' && (
          <Dialog
            title="Bản dùng thử"
            close={close}
            foot={
              <button className="primary grow" onClick={close}>
                Tiếp tục
              </button>
            }
          >
            <p>
              Bạn đang xem dữ liệu mẫu. Hãy thử chỉnh cả hai lịch, tạo một cuộc hẹn chung hoặc tìm giờ rảnh.
            </p>
            <p>
              Lịch thử chỉ lưu trong trình duyệt này và chưa đồng bộ với người khác. Bạn có thể xóa hoặc khôi
              phục dữ liệu mẫu trong Cài đặt.
            </p>
          </Dialog>
        )}
        {modal === 'status' && (
          <Dialog
            title={'Hôm nay · ' + fmt(clock.minutes)}
            close={close}
            foot={
              <button
                className="primary grow"
                onClick={() => {
                  focusDay(clock.day)
                  open('free')
                }}
              >
                <CalendarHeart size={18} />
                Tìm giờ rảnh
              </button>
            }
          >
            <div className="currentList">
              {focusing && (
                <div className="focusNotice" role="status">
                  <Headphones size={17} />
                  {focusing} đang Deep Focus
                </div>
              )}
              {!focusing && !inProgress.length && <p className="currentFree">Hai bạn đang cùng rảnh.</p>}
              {agenda.length === 0 && <p className="muted small">Hôm nay không còn lịch nào.</p>}
              {agenda.map((h, i) => (
                <div key={h.lane + ':' + h.e.id + ':' + h.day}>
                  {i === 0 && inProgress.length > 0 && <h3>Đang diễn ra</h3>}
                  {i === inProgress.length && <h3>Tiếp theo</h3>}
                  <button className={'todayEntry tone-' + s[h.lane].color} onClick={() => inspect(h)}>
                    <span>
                      <b>{h.e.title}</b>
                      <small>{h.morning ? 'Đến ' + fmt(h.end) : rangeText(h.e)}</small>
                    </span>
                    <em>{h.lane === 'both' ? 'Cả hai' : s[h.lane].name}</em>
                    <ChevronRight size={15} />
                  </button>
                </div>
              ))}
            </div>
            <p className="muted small">Trạng thái dựa trên lịch đã nhập, theo giờ Việt Nam.</p>
          </Dialog>
        )}
        {modal === 'dates' && (
          <Dialog title="Chọn ngày" close={close}>
            <div className="group">
              <label className="line">
                Đến ngày
                <input
                  type="date"
                  value={date}
                  min="1900-01-01"
                  max="2099-12-31"
                  onChange={(e) => {
                    if (e.target.value && e.target.validity.valid) focusDay(e.target.value)
                  }}
                />
              </label>
            </div>
            <button className="primary" onClick={close}>
              Xem lịch
            </button>
          </Dialog>
        )}
      </DialogPresence>
      <AnimatePresence>
        {note && !modal && (
          <motion.div
            className="toast"
            role="status"
            initial={{ y: 22, opacity: 0, x: '-50%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
          >
            <Check size={17} />
            {note.msg}
            {undo && (
              <button onClick={() => save(undo.lane, undo.book, 'Đã hoàn tác', 'undo')}>
                <Undo2 size={15} />
                Hoàn tác
              </button>
            )}
            <button aria-label="Ẩn thông báo" onClick={() => notify(undefined)}>
              <X size={15} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {alert && !modal && (
        <div role="alert" className="toast errorToast">
          {alert}
        </div>
      )}
      <AnimatePresence>
        {alert && modal && <ModalError text={alert} clear={() => alertUser('')} />}
      </AnimatePresence>
    </div>
  )
}
function ModalError({ text, clear }: { text: string; clear: () => void }) {
  return (
    <Dialog
      title="Thông báo"
      close={clear}
      foot={
        <button className="soft grow" onClick={clear}>
          Đã hiểu
        </button>
      }
    >
      <p role="alert">{text}</p>
    </Dialog>
  )
}
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)
