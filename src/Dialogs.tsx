import { daysOfMonth, monthTitle, type Period } from './period.ts'
import { useState, type ReactNode } from 'react'
import {
  CalendarHeart,
  CircleOff,
  MoonStar,
  Check,
  ChevronDown,
  Copy,
  LockKeyhole,
  KeyRound,
  LogOut,
  Plus,
  Repeat2,
  RotateCcw,
  Trash2,
  TriangleAlert,
  Bookmark,
  BellRing,
  Download,
  X,
} from 'lucide-react'
import {
  activityPhase,
  canChangeStatus,
  setCancelled,
  type Book,
  type Hit,
  type Lane,
  type Person,
  type State,
  type Entry,
  type Scope,
  type TimeSlot,
  people,
  lanes,
  pretty,
  weekdays,
  wd,
  short,
  validate,
  fmt,
  toMins,
  clockEnd,
  durationText,
  rangeText,
  edit,
  conflicts,
  free,
  copyLast,
  shift,
  vnNow,
} from './engine.ts'
import { type Viewer, blankOrSample, mode } from './provider.ts'
import { Dialog, icons, faces, Dot, Seg, Avatar } from './ui.tsx'
import { InstallSheet, useInstalled } from './Install.tsx'
import { productive } from './focus.ts'
import { ActivityField } from './ActivityField.tsx'
import { StatusLabel, CancelSheet } from './ActivityStatus.tsx'
import { ActivityReminder } from './ActivityReminder.tsx'
import type { AlertAPI } from './notifications.ts'
export type FormModel = { hit?: Hit; draft: Entry; lane: Lane; rev: number }
type Save = (l: Lane, book: Book, msg: string, action?: 'status') => Promise<boolean>
export type Pref = { title: string; start: number; end: number; kind: number }
const scopeNames = { one: 'Chỉ lần này', future: 'Từ lần này trở đi', all: 'Cả chuỗi' }
function ScopeRow({ value, change }: { value: Scope; change: (k: Scope) => void }) {
  return (
    <div className="choices">
      {(['one', 'future', 'all'] as const).map((k) => (
        <button key={k} type="button" onClick={() => change(k)} className={value === k ? 'picked' : ''}>
          {scopeNames[k]}
          {k === value && <Check size={17} />}
        </button>
      ))}
    </div>
  )
}
export function Editor({
  alerts,
  now,
  s,
  form,
  me,
  save,
  busy,
  close,
  templates,
  setTemplates,
  duplicate,
}: {
  s: State
  alerts?: AlertAPI
  now: ReturnType<typeof vnNow>
  form: FormModel
  me: Viewer
  save: Save
  busy: boolean
  close: () => void
  templates: Pref[]
  setTemplates: (p: Pref[]) => void
  duplicate: (e: Entry) => void
}) {
  const { hit } = form
  const [lane, setLane] = useState(form.lane)
  const [v, update] = useState(form.draft)
  const [scope, setScope] = useState<Scope>('one')
  const [confirmCancel, askCancel] = useState(false)
  const [remove, setRemove] = useState(false)
  const [warning, warn] = useState('')
  const [error, err] = useState('')
  const [repeat, toggle] = useState(!!v.days.length)
  const [pinned, pin] = useState(false)
  const [viewScope, showScope] = useState(false)
  const permitted = me === 'demo' || !hit || lane === 'both' || lane === me
  const recurring = !!hit?.e.days.length
  const patch = (props: Partial<Entry>) => {
    warn('')
    err('')
    update((x) => ({ ...x, ...props }))
  }
  const change = (k: Scope) => {
    setScope(k)
    warn('')
    err('')
    if (!hit) return
    const date =
      k === 'all'
        ? shift(hit.e.date, Math.round((Date.parse(form.draft.date) - Date.parse(hit.day)) / 86400000))
        : form.draft.date
    const diff = (new Date(form.draft.date).valueOf() - new Date(hit.day).valueOf()) / 86400000
    const days = k === 'one' ? [] : hit.e.days.map((d) => (d + (diff % 7) + 7) % 7).sort()
    patch({ date, days, until: k === 'one' ? '' : hit.e.until, skip: [] })
    toggle(!!days.length)
  }
  async function submit() {
    err('')
    if (!permitted || busy) return
    if (hit && s[lane].rev !== form.rev) {
      err('Lịch đã được sửa trên thiết bị khác. Đóng và mở lại buổi này.')
      return
    }
    const data: Entry = {
      ...v,
      title: v.title.trim(),
      note: v.note.trim(),
      days: repeat ? v.days : [],
      until: repeat ? v.until : '',
      skip: [],
    }
    if (!remove) {
      if (repeat && !data.days.length) return err('Chọn ít nhất một ngày lặp trong tuần.')
      const why = validate(data)
      if (why) return err(why)
    }
    const next = edit(s[lane].entries, hit, remove ? null : data, scope)
    if (!remove && !warning) {
      const conflict = conflicts(s, lane, next, [next[next.length - 1]])
      if (conflict) {
        warn(
          'Trùng với “' + conflict.title + '” ngày ' + pretty(conflict.day) + '. Bạn vẫn muốn lưu lịch này?',
        )
        return
      }
    }
    if (
      await save(
        lane,
        { ...s[lane], entries: next },
        remove ? 'Đã xóa lịch' : hit ? 'Đã cập nhật lịch' : 'Đã thêm lịch',
      )
    ) {
      if (!remove && pinned)
        setTemplates(
          [
            { title: data.title, start: data.start, end: data.end, kind: data.kind },
            ...templates.filter((x) => x.title !== data.title),
          ].slice(0, 12),
        )
    }
  }
  const phase = hit && activityPhase(hit, now)
  const mayChange = !!hit && canChangeStatus(hit, now.day)
  async function changeStatus(cancel: boolean) {
    if (!hit || busy || !permitted) return
    if (s[lane].rev !== form.rev) return err('Lịch đã thay đổi. Hãy mở lại buổi này.')
    const today = vnNow().day
    if (!canChangeStatus(hit, today)) return err('Buổi này đã qua ngày kết thúc.')
    const entries = setCancelled(s[lane].entries, hit, cancel, today)
    await save(lane, { ...s[lane], entries }, cancel ? 'Đã hủy buổi này' : 'Đã khôi phục buổi này', 'status')
  }
  const Activity = icons[v.kind] ?? icons[0]
  if (!permitted && hit)
    return (
      <Dialog
        title="Chi tiết lịch"
        close={close}
        foot={
          <button className="primary grow" onClick={() => duplicate(v)}>
            <Copy size={17} /> Sao chép vào lịch của mình
          </button>
        }
      >
        {phase && <StatusLabel phase={phase} />}
        <div className="row">
          <Avatar book={s[lane]} />
          {s[lane].name}
        </div>
        <h2 className="row">
          <Activity size={21} aria-hidden />
          {v.title}
        </h2>
        <p>
          {weekdays[wd(v.date)]}, {pretty(v.date)} · {rangeText(v)}
        </p>
        {recurring && <p>Lặp hằng tuần vào {hit.e.days.map((x) => short[x]).join(', ')}</p>}
        {v.note && <p className="longText">{v.note}</p>}
        <p className="muted row">
          <LockKeyhole size={15} />
          Chỉ chủ lịch có thể chỉnh sửa.
        </p>
      </Dialog>
    )
  if (remove)
    return (
      <Dialog
        title="Xóa lịch"
        locked={busy}
        close={() => setRemove(false)}
        foot={
          <>
            <button className="soft grow" onClick={() => setRemove(false)} disabled={busy}>
              Quay lại
            </button>
            <button className="danger grow" onClick={submit} disabled={busy}>
              <Trash2 size={16} /> Xóa lịch
            </button>
          </>
        }
      >
        <p>
          Xóa “{hit?.e.title}” ngày {pretty(hit!.day)} từ {rangeText(hit!.e)}?
        </p>
        {recurring && <ScopeRow value={scope} change={change} />}
        {error && <p className="error">{error}</p>}
      </Dialog>
    )
  if (hit && phase && (confirmCancel || phase === 'cancelled'))
    return (
      <CancelSheet
        hit={hit}
        name={s[lane].name}
        phase={phase}
        busy={busy}
        mayChange={mayChange}
        error={error}
        back={
          phase === 'cancelled'
            ? close
            : () => {
                askCancel(false)
                err('')
              }
        }
        remove={() => setRemove(true)}
        change={changeStatus}
      />
    )
  const overnight = v.end > 1440 && Number.isFinite(v.start)
  const mayRepeat = !recurring || scope !== 'one'
  const btn = busy ? 'Đang lưu…' : warning ? 'Vẫn lưu' : hit ? 'Lưu thay đổi' : 'Lưu lịch'
  return (
    <Dialog
      title={hit ? 'Chỉnh sửa lịch' : 'Thêm lịch'}
      close={close}
      locked={busy}
      foot={
        <>
          {hit && (
            <button
              disabled={busy}
              className="soft destructive"
              title="Xóa lịch"
              aria-label="Xóa lịch"
              onClick={() => {
                setRemove(true)
                warn('')
              }}
            >
              <Trash2 size={18} />
            </button>
          )}
          <button className="primary grow" disabled={busy} onClick={submit}>
            {btn}
          </button>
        </>
      }
    >
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {warning && (
        <div className="warn" role="alert">
          <TriangleAlert size={20} />
          {warning}
        </div>
      )}
      {hit && phase && (
        <div className="statusRow">
          <StatusLabel phase={phase} />
          {mayChange && (
            <button
              type="button"
              className="cancelOccurrence"
              disabled={busy}
              onClick={() => {
                err('')
                askCancel(true)
              }}
            >
              <CircleOff size={16} />
              Hủy buổi này
            </button>
          )}
        </div>
      )}
      {!hit ? (
        <label className="participants">
          <span>Người tham gia</span>
          <select
            value={lane}
            onChange={(ev) => {
              const next = ev.target.value as Lane
              if (next === 'both' || next === me || me === 'demo') {
                setLane(next)
                warn('')
              }
            }}
          >
            <option value="both">Cả hai</option>
            {me === 'demo' ? (
              <>
                <option value="a">{s.a.name}</option>
                <option value="b">{s.b.name}</option>
              </>
            ) : (
              <option value={me}>Chỉ mình</option>
            )}
          </select>
        </label>
      ) : (
        <div className="between">
          <span className="row">
            <Dot book={s[lane]} />
            {s[lane].name}
          </span>
          <button className="link" onClick={() => duplicate(v)}>
            <Copy size={16} />
            Nhân bản
          </button>
        </div>
      )}
      {!hit && templates.length > 0 && (
        <div className="quick">
          {templates.map((p) => (
            <span key={p.title}>
              <button onClick={() => patch(p)}>{p.title}</button>
              <button
                aria-label={'Xóa mẫu ' + p.title}
                onClick={() => setTemplates(templates.filter((t) => t !== p))}
              >
                <X size={15} />
              </button>
            </span>
          ))}
        </div>
      )}
      <ActivityField value={v} color={s[lane].color} patch={patch} />
      {mode === 'supabase' && productive(v.kind) && (
        <div className="earnHint">
          <span aria-hidden="true">✦</span>
          {lane === 'both' ? 'Mỗi người nhận' : 'Nhận'} 1 coin mỗi giờ {v.kind === 0 ? 'làm việc' : 'học tập'}
          .
        </div>
      )}
      {recurring && (
        <div className="group">
          <button className="line" onClick={() => showScope(!viewScope)}>
            <span>
              <Repeat2 size={16} /> Áp dụng
            </span>
            <b>
              {scopeNames[scope]}
              <ChevronDown size={16} />
            </b>
          </button>
          {viewScope && (
            <ScopeRow
              value={scope}
              change={(k) => {
                change(k)
                showScope(false)
              }}
            />
          )}
        </div>
      )}
      <div className="group">
        <label className="line">
          <span>{repeat ? 'Bắt đầu' : 'Ngày'}</span>
          <input
            aria-label="Ngày bắt đầu"
            type="date"
            min="1900-01-01"
            max="2099-12-31"
            value={v.date}
            onChange={(e) => patch({ date: e.target.value })}
          />
        </label>
        <div className="line">
          <span>Thời gian</span>
          <span className="timeEdit">
            <input
              type="time"
              aria-label="Giờ bắt đầu"
              value={Number.isFinite(v.start) ? fmt(v.start) : ''}
              onChange={(e) => {
                const st = toMins(e.target.value)
                patch({ start: st, end: clockEnd(st, v.end) })
              }}
            />
            –
            <input
              type="time"
              aria-label="Giờ kết thúc"
              value={Number.isFinite(v.end) ? fmt(v.end % 1440) : ''}
              onChange={(e) => {
                const m = toMins(e.target.value)
                patch({ end: clockEnd(v.start, m) })
              }}
            />
          </span>
        </div>
        {overnight && (
          <div className="nightSummary" role="status">
            <span className="nightBadge">
              <MoonStar size={18} />
            </span>
            <div>
              <strong>
                Đến {fmt(v.end - 1440)}{' '}
                {repeat ? 'hôm sau' : v.date ? 'ngày ' + pretty(shift(v.date, 1)) : 'hôm sau'}
              </strong>
              <small>
                {durationText(v.end - v.start)} ·{' '}
                {repeat ? 'Chọn các ngày bắt đầu bên dưới.' : 'Tự động nối qua nửa đêm.'}
              </small>
            </div>
          </div>
        )}
        {v.end === 1440 && <p className="hint">Kết thúc lúc nửa đêm.</p>}
      </div>
      {alerts && (
        <ActivityReminder
          api={alerts}
          shared={lane === 'both'}
          value={v.remindBefore}
          onChange={(remindBefore) => patch({ remindBefore })}
          disabled={busy}
        />
      )}
      {mayRepeat && (
        <div className="group">
          <button
            className="line"
            role="switch"
            aria-checked={repeat}
            onClick={() => {
              toggle(!repeat)
              patch({ days: v.days.length ? v.days : [v.date ? wd(v.date) : 0] })
            }}
          >
            <span>
              <Repeat2 size={17} /> Lặp hằng tuần
            </span>
            <i className={'switch ' + (repeat ? 'on' : '')} />
          </button>
          {repeat && (
            <>
              <div className="daysPick">
                {short.map((d, i) => (
                  <button
                    key={d}
                    className={v.days.includes(i) ? 'active' : ''}
                    aria-pressed={v.days.includes(i)}
                    onClick={() =>
                      patch({
                        days: v.days.includes(i) ? v.days.filter((n) => n !== i) : [...v.days, i].sort(),
                      })
                    }
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div className="quick">
                {[
                  [0, 1, 2, 3, 4],
                  [0, 2, 4],
                  [5, 6],
                  [0, 1, 2, 3, 4, 5, 6],
                ].map((p, i) => (
                  <button
                    key={i}
                    className={p.join() === v.days.join() ? 'picked' : ''}
                    onClick={() => patch({ days: p })}
                  >
                    {['T2 – T6', 'T2, T4, T6', 'Cuối tuần', 'Mỗi ngày'][i]}
                  </button>
                ))}
              </div>
              <div className="line">
                <span>{overnight ? 'Lần bắt đầu cuối' : 'Kết thúc'}</span>
                {v.until ? (
                  <span>
                    <input
                      aria-label="Ngày kết thúc"
                      type="date"
                      value={v.until}
                      min={v.date}
                      max="2099-12-31"
                      onChange={(e) => patch({ until: e.target.value })}
                    />
                    <button aria-label="Bỏ giới hạn" onClick={() => patch({ until: '' })}>
                      <X size={16} />
                    </button>
                  </span>
                ) : (
                  <button className="link" onClick={() => v.date && patch({ until: shift(v.date, 28) })}>
                    Không giới hạn <ChevronDown size={15} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      <textarea
        rows={2}
        maxLength={500}
        placeholder="Ghi chú (tùy chọn)"
        aria-label="Ghi chú"
        value={v.note}
        onChange={(e) => patch({ note: e.target.value })}
      />
      <label className="row small">
        <input type="checkbox" checked={pinned} onChange={(e) => pin(e.target.checked)} />
        <Bookmark size={16} /> Lưu làm mẫu trên máy này
      </label>
    </Dialog>
  )
}
export function Finder({
  initial,
  s,
  days,
  date,
  close,
  choose,
}: {
  s: State
  days: string[]
  date: string
  close: () => void
  initial: Period
  choose: (slot: TimeSlot) => void
}) {
  const [duration, set] = useState(60),
    [range, period] = useState<Period>(initial),
    [from, start] = useState(480),
    [to, end] = useState(1320)
  const now = vnNow()
  const span = range === 'month' ? daysOfMonth(date) : range === 'week' ? days : [date]
  const result = free(s, span, from, to, duration)
    .filter((t) => t.day >= now.day)
    .map((t) =>
      t.day === now.day ? { ...t, start: Math.max(t.start, Math.ceil(now.minutes / 15) * 15) } : t,
    )
    .filter((t) => t.end - t.start >= duration)
  return (
    <Dialog title="Tìm giờ rảnh" close={close}>
      <Seg
        id="findRange"
        value={range}
        onChange={period}
        options={[
          ['day', 'Ngày'],
          ['week', 'Tuần'],
          ['month', 'Tháng'],
        ]}
      />
      <p className="muted small">
        {range === 'month'
          ? monthTitle(date)
          : range === 'day'
            ? weekdays[wd(date)] + ', ' + pretty(date)
            : pretty(days[0]) + ' – ' + pretty(days[6])}
      </p>
      <div className="group">
        <div className="line">
          Khoảng giờ
          <span className="timeEdit">
            <input
              type="time"
              aria-label="Tìm từ"
              value={fmt(from)}
              onChange={(e) => start(toMins(e.target.value) || 0)}
            />
            –
            <input
              type="time"
              aria-label="Tìm đến"
              value={fmt(to % 1440)}
              onChange={(e) => end(toMins(e.target.value) || 1440)}
            />
          </span>
        </div>
        <div className="line">
          Ít nhất
          <span className="quick">
            {[30, 60, 120].map((n) => (
              <button key={n} className={duration === n ? 'picked' : ''} onClick={() => set(n)}>
                {n < 60 ? '30 phút' : n / 60 + ' giờ'}
              </button>
            ))}
          </span>
        </div>
      </div>
      <h3>{result.length ? result.length + ' khoảng trống chung' : 'Chưa có khung giờ phù hợp'}</h3>
      {!result.length && (
        <p className="muted">
          {from >= to
            ? 'Giờ kết thúc phải sau giờ bắt đầu.'
            : span.at(-1)! < now.day
              ? 'Khoảng thời gian này đã qua. Hãy chọn ngày khác.'
              : 'Thử giảm thời lượng hoặc mở rộng khung giờ tìm kiếm.'}
        </p>
      )}
      {result.map((t) => (
        <button
          key={t.day + t.start}
          className="freeResult"
          onClick={() => choose({ ...t, end: t.start + duration })}
        >
          <CalendarHeart size={21} />
          <span>
            <b>
              {weekdays[wd(t.day)]}, {pretty(t.day)}
            </b>
            <small>
              {fmt(t.start)} – {fmt(t.end)}
            </small>
          </span>
          <Plus size={20} />
        </button>
      ))}
    </Dialog>
  )
}
export function Settings({
  account,
  alerts,
  s,
  me,
  save,
  busy,
  close,
  logout,
  days,
}: {
  s: State
  me: Viewer
  save: Save
  busy: boolean
  close: () => void
  account?: (action: 'password' | 'backup') => void
  alerts?: () => void
  logout: () => void
  days: string[]
}) {
  const person = me === 'b' ? 'b' : 'a'
  const installed = useInstalled()
  const [sub, page] = useState('menu')
  const [profile, pickProfile] = useState<Person>(person)
  const [v, edit] = useState(s[person])
  const [copyLane, copy] = useState<Lane>(person)
  const [msg, message] = useState('')
  const demo = me === 'demo'
  const options = lanes.filter((l) => l === me || l === 'both' || demo)
  function item(i: ReactNode, text: string, action: () => void) {
    return (
      <button className="line" onClick={action}>
        <span>
          {i}
          {text}
        </span>
        <ChevronDown className="-rotate-90" size={17} />
      </button>
    )
  }
  if (sub === 'install') return <InstallSheet close={close} back={() => page('menu')} />
  if (sub === 'copy') {
    const more = copyLast(s[copyLane].entries, days[0])
    const clash = conflicts(s, copyLane, [...s[copyLane].entries, ...more], more)
    return (
      <Dialog
        title="Sao chép tuần trước"
        close={close}
        locked={busy}
        foot={
          <button
            disabled={!more.length || busy}
            className="primary grow"
            onClick={() =>
              save(
                copyLane,
                { ...s[copyLane], entries: [...s[copyLane].entries, ...more] },
                'Đã sao chép lịch',
              )
            }
          >
            Sao chép {more.length} buổi
          </button>
        }
      >
        <Seg id="copy" value={copyLane} onChange={copy} options={options.map((k) => [k, s[k].name])} />
        <p>
          Chép từ tuần {pretty(shift(days[0], -7))} vào tuần {pretty(days[0])}. Bỏ qua lịch đã có và những
          buổi đã bỏ riêng.
        </p>
        {clash && (
          <p className="warn">
            Có lịch trùng với “{clash.title}” ngày {pretty(clash.day)}.
          </p>
        )}
        {more.length ? (
          more.map((e) => (
            <div className="between" key={e.id}>
              <b>{e.title}</b>
              <span>
                {pretty(e.date)} · {fmt(e.start)}
              </span>
            </div>
          ))
        ) : (
          <p className="muted">Không còn buổi mới để sao chép.</p>
        )}
      </Dialog>
    )
  }
  if (sub === 'profile')
    return (
      <Dialog
        title="Hồ sơ"
        close={close}
        locked={busy}
        foot={
          <button
            disabled={busy || !v.name.trim()}
            className="primary grow"
            onClick={() => {
              if (v.color === s[profile === 'a' ? 'b' : 'a'].color) {
                message('Chọn màu khác với người kia để dễ phân biệt.')
                return
              }
              save(profile, { ...v, name: v.name.trim() }, 'Đã lưu hồ sơ')
            }}
          >
            Lưu hồ sơ
          </button>
        }
      >
        <div className="group">
          <label className="titleInput">
            <Avatar book={v} />
            <input
              aria-label="Tên hiển thị"
              value={v.name}
              maxLength={12}
              onChange={(e) => edit({ ...v, name: e.target.value })}
            />
          </label>
          <div className="icons">
            {faces.map((Face, i) => (
              <button
                key={i}
                className={'tone-' + v.color + (v.avatar === i ? ' selected' : '')}
                aria-label={'Ảnh đại diện ' + (i + 1)}
                onClick={() => edit({ ...v, avatar: i })}
              >
                <Face size={22} />
              </button>
            ))}
          </div>
        </div>
        <h3>Màu lịch cá nhân</h3>
        <div className="icons">
          {[0, 1, 3, 4, 5].map((i) => (
            <button
              key={i}
              className={'swatch tone-' + i}
              aria-label={'Màu ' + i}
              onClick={() => {
                message('')
                edit({ ...v, color: i })
              }}
            >
              {v.color === i && <Check size={18} />}
            </button>
          ))}
        </div>
        {msg && <p className="error">{msg}</p>}
      </Dialog>
    )
  if (sub === 'clear' || sub === 'reset')
    return (
      <Dialog
        title={sub === 'clear' ? 'Xóa toàn bộ lịch thử?' : 'Khôi phục lịch mẫu?'}
        close={close}
        foot={
          <>
            <button className="soft grow" onClick={close}>
              Hủy
            </button>
            <button className="danger grow" onClick={() => blankOrSample(sub === 'reset')}>
              Xác nhận
            </button>
          </>
        }
      >
        <p>Lịch thử và hồ sơ trên trình duyệt này sẽ được thay thế. Không thể hoàn tác.</p>
      </Dialog>
    )
  return (
    <Dialog title="Cài đặt" close={close}>
      <h3>Hồ sơ</h3>
      <div className="group">
        {people
          .filter((k) => demo || k === me)
          .map((k) => (
            <div key={k}>
              {item(<Avatar book={s[k]} />, s[k].name, () => {
                pickProfile(k)
                edit(s[k])
                page('profile')
              })}
            </div>
          ))}
        {account && item(<LockKeyhole size={18} />, 'Đổi mật khẩu', () => account('password'))}
        {account && item(<KeyRound size={18} />, 'Mã khôi phục', () => account('backup'))}
      </div>
      <div className="group">
        {!installed && item(<Download size={18} />, 'Cài Song song', () => page('install'))}
        {alerts && item(<BellRing size={18} />, 'Thông báo', alerts)}
        {item(<Copy size={18} />, 'Sao chép lịch tuần trước', () => page('copy'))}
        {demo && item(<RotateCcw size={18} />, 'Khôi phục lịch mẫu', () => page('reset'))}
        {demo && item(<Trash2 size={18} />, 'Xóa toàn bộ lịch thử', () => page('clear'))}
        {!demo && item(<LogOut size={18} />, 'Đăng xuất', logout)}
      </div>
      <p className="muted small">
        Múi giờ Việt Nam (GMT+7).{' '}
        {demo
          ? 'Bạn có thể chỉnh cả hai lịch trong bản thử. Dữ liệu chỉ được lưu trong trình duyệt này.'
          : 'Đã kết nối ' +
            (mode === 'firebase' ? 'Firebase' : 'Supabase') +
            '. Hai bạn có thể cùng sửa lịch chung.'}
      </p>
    </Dialog>
  )
}
