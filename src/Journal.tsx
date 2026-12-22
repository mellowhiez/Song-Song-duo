import { useEffect, useRef, useState } from 'react'
import {
  BookHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  LoaderCircle,
  LockKeyhole,
  PawPrint,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { pretty, week, wd, shift, weekdays, short, type Person } from './engine.ts'
import { Dialog } from './ui.tsx'
import type { TogetherAPI } from './together.ts'
import { journalLength, journalReward, type DailyState, type DayEntry } from './daily.ts'

const prompts = [
  'Tuần này, bạn muốn dành thời gian cho điều gì?',
  'Điều gì khiến bạn mỉm cười hôm nay?',
  'Hôm nay bạn học được điều gì mới?',
  'Có khoảnh khắc nào bạn muốn giữ lại?',
  'Điều gì hôm nay khiến bạn thấy tự hào?',
  'Hôm nay bạn đã dành thời gian cho mình thế nào?',
  'Bạn muốn nhắn gì cho mình của tuần sau?',
]

type Props = {
  api: TogetherAPI
  me: Person
  today: string
  accept: (summary: DailyState) => void
  close: () => void
}

export function Journal({ api, me, today, accept, close }: Props) {
  const [request, select] = useState<{ day: string | null }>({ day: null })
  const [doc, setDoc] = useState<DayEntry>()
  const [draft, write] = useState('')
  const [loading, load] = useState(true)
  const [deleting, removeLock] = useState(false)
  const [saving, save] = useState(false)
  const [error, warn] = useState('')
  const [conflict, flag] = useState(false)
  const [privacy, explain] = useState(false)
  const [composing, compose] = useState(false)
  const busy = useRef(false)
  const latest = useRef('')
  function replace(text: string) {
    latest.current = text
    write(text)
  }
  useEffect(() => {
    let current = true
    load(true)
    warn('')
    flag(false)
    setDoc(undefined)
    replace('')
    api
      .journal(me, request.day)
      .then((entry) => {
        if (!current) return
        accept(entry.summary)
        setDoc(entry)
        replace(entry.body)
      })
      .catch(() => {
        if (current) warn('Chưa mở được nhật ký. Kiểm tra kết nối rồi thử lại nhé.')
      })
      .finally(() => {
        if (current) load(false)
      })
    return () => {
      current = false
    }
  }, [api, me, request, accept])

  const dirty = !!doc && draft !== doc.body
  const editable = doc?.day === today
  const count = journalLength(draft)
  const coins = journalReward(count)
  const blank = dirty && !count
  const canSave = editable && dirty && count > 0
  const locked = loading || saving
  const conflictText = conflict && dirty ? 'Bài này vừa được sửa trên thiết bị khác. Chọn bản muốn giữ.' : ''
  const issue =
    dirty && !editable
      ? 'Đã sang ngày mới. Bạn có thể sao chép bản nháp này trước khi rời trang.'
      : conflictText || error

  async function persist(body: string) {
    if (!doc || busy.current || !editable) return false
    busy.current = true
    save(true)
    removeLock(body === '')
    warn('')
    try {
      const result = await api.journal(me, doc.day, body, doc.rev)
      accept(result.summary)
      setDoc(result)
      flag(result.conflict)
      // A response may arrive after more typing. Never replace the newer draft.
      if (!result.conflict && body === '') replace('')
      return !result.conflict && latest.current === result.body
    } catch {
      warn('Chưa lưu được. Bản nháp vẫn ở đây, hãy thử lại khi có mạng.')
      return false
    } finally {
      busy.current = false
      save(false)
      removeLock(false)
    }
  }

  useEffect(() => {
    if (!canSave || issue || saving || composing) return
    const flush = () => void persist(draft)
    const onHide = () => {
      if (document.hidden) flush()
    }
    const id = window.setTimeout(flush, 950)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [canSave, issue, saving, composing, draft, doc])
  useEffect(() => {
    if (!dirty && !saving) return
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty, saving])
  function discard() {
    replace(doc?.body ?? '')
    warn('')
    flag(false)
  }
  async function leave(destination?: string | null) {
    if (busy.current) return
    if (dirty) {
      if (!canSave || issue) {
        if (!window.confirm('Bỏ phần chưa lưu và giữ nguyên bài đã lưu?')) return
      } else if (!(await persist(draft))) return
    }
    if (destination === undefined) close()
    else select({ day: destination })
  }
  function remove() {
    if (window.confirm('Xóa bài hôm nay và trừ ' + doc?.reward + ' coin nhật ký khỏi ví?')) void persist('')
  }
  const days = week(doc?.day ?? today)
  const title = doc
    ? (editable ? 'Hôm nay' : weekdays[wd(doc.day)]) + ' · ' + pretty(doc.day) + '/' + doc.day.slice(0, 4)
    : ''
  const state = saving
    ? 'Đang lưu…'
    : issue
      ? 'Chưa lưu'
      : dirty
        ? 'Bản nháp'
        : doc?.reward
          ? 'Đã lưu'
          : editable
            ? 'Tự động lưu'
            : 'Chỉ đọc'
  const retry = () => select({ ...request })

  return (
    <Dialog
      title="Nhật ký hằng ngày"
      className="pairSheet logSheet"
      locked={saving}
      close={() => void leave()}
      foot={
        doc && (
          <>
            <div className="logStatus" role="status">
              {saving ? (
                <LoaderCircle size={16} className="spin" />
              ) : !dirty && doc.reward ? (
                <CloudCheck size={17} />
              ) : (
                <BookHeart size={17} />
              )}
              {state}
            </div>
            {dirty && (issue || blank) && (
              <button className="logReset" disabled={saving} onClick={discard}>
                {conflict ? 'Dùng bản đã lưu' : 'Hoàn tác'}
              </button>
            )}
            {editable && dirty ? (
              <button
                className="primary"
                disabled={!canSave || saving || composing}
                onClick={() => void persist(draft)}
              >
                {conflict ? 'Giữ bản này' : error ? 'Thử lại' : 'Lưu ngay'}
              </button>
            ) : (
              <button className="primary" disabled={locked} onClick={() => void leave()}>
                <Check size={17} />
                Xong
              </button>
            )}
          </>
        )
      }
    >
      {loading ? (
        <div className="logLoading">
          <LoaderCircle size={21} className="spin" />
          Đang mở nhật ký…
        </div>
      ) : !doc ? (
        <div className="logLoading">
          <p role="alert">{error}</p>
          <button className="soft" onClick={retry}>
            <RotateCcw size={17} />
            Thử lại
          </button>
        </div>
      ) : (
        <>
          <div className="logDates">
            <div className="logNav">
              <button
                aria-label="Tuần trước"
                disabled={locked || days[0] <= '1900-01-01'}
                onClick={() => void leave(shift(doc.day, -7))}
              >
                <ChevronLeft size={18} />
              </button>
              <strong>{title}</strong>
              {!editable && (
                <button className="logToday" disabled={locked} onClick={() => void leave(null)}>
                  Hôm nay
                </button>
              )}
              <button
                aria-label="Tuần sau"
                disabled={locked || days[6] >= today}
                onClick={() => {
                  const d = shift(doc.day, 7)
                  void leave(d > today ? null : d)
                }}
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="logWeek">
              {days.map((d, i) => (
                <button
                  key={d}
                  aria-label={weekdays[i] + ' ' + pretty(d) + (doc.marked.includes(d) ? ', đã viết' : '')}
                  aria-pressed={d === doc.day}
                  aria-current={d === today ? 'date' : undefined}
                  disabled={locked || d > today}
                  onClick={() => {
                    if (d !== doc.day) void leave(d)
                  }}
                >
                  {short[i]}
                  <strong>{Number(d.slice(-2))}</strong>
                  {doc.marked.includes(d) ? <Check size={12} strokeWidth={3} /> : <i />}
                </button>
              ))}
            </div>
          </div>
          <div className="logPaper" key={doc.day}>
            <div className="logByline">
              <button className="logPrivacy" aria-expanded={privacy} onClick={() => explain(!privacy)}>
                <LockKeyhole size={14} />
                Nhật ký riêng của bạn
                <ChevronRight size={13} />
              </button>
              {editable && doc.reward > 0 && (
                <button
                  title="Xóa bài hôm nay"
                  aria-label="Xóa bài hôm nay"
                  disabled={locked || conflict}
                  onClick={remove}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
            {privacy && (
              <p className="logExplanation">
                Người kia không xem được nhật ký của bạn trong ứng dụng. Nhật ký được lưu trên máy chủ để tính
                coin và chưa mã hóa đầu cuối. Quản trị viên cơ sở dữ liệu có thể đọc nội dung.
              </p>
            )}
            <textarea
              aria-label="Nội dung nhật ký"
              placeholder={editable ? prompts[wd(doc.day)] : 'Bạn chưa viết nhật ký vào ngày này.'}
              readOnly={!editable || deleting}
              maxLength={12000}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              value={draft}
              onCompositionStart={() => compose(true)}
              onCompositionEnd={() => compose(false)}
              onChange={(e) => {
                replace(e.target.value)
                if (e.target.value === doc.body) flag(false)
                warn('')
              }}
            />
            <div className="logCount">
              {draft.length >= 11500 && <span>{12000 - draft.length} ký tự còn lại</span>}
              {count.toLocaleString('vi-VN')} ký tự tính thưởng
            </div>
          </div>
          {issue && (
            <div className="logIssue" role="alert">
              {issue}
              {conflict && (
                <details>
                  <summary>Xem bản đã lưu</summary>
                  <p>{doc.body || 'Bài đã được xóa.'}</p>
                </details>
              )}
            </div>
          )}
          {blank && !issue && (
            <p className="logIssue">
              Hãy viết vài chữ để lưu.{doc.reward ? ' Dùng nút thùng rác nếu bạn muốn xóa bài.' : ''}
            </p>
          )}
          <div className="logPrize">
            <span className="goldPaw" aria-hidden="true" key={coins}>
              <PawPrint size={16} fill="currentColor" strokeWidth={1} />
            </span>
            <div>
              <strong>
                {dirty ? 'Dự kiến' : coins ? 'Đã nhận' : 'Thưởng nhật ký'} · {coins} coin
              </strong>
              <small>
                {!editable
                  ? 'Nhật ký ngày trước chỉ có thể xem lại.'
                  : coins === 5
                    ? 'Đã đạt mức tối đa hôm nay!'
                    : count
                      ? 'Thêm ' + (200 - (count % 200)) + ' ký tự để nhận coin tiếp theo.'
                      : 'Viết dòng đầu tiên để nhận 1 coin.'}
              </small>
            </div>
            <div className="logSteps" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((n) => (
                <i key={n}>
                  <b
                    style={{
                      transform:
                        'scaleX(' + (n <= coins ? 1 : n === coins + 1 ? (count % 200) / 200 : 0) + ')',
                    }}
                  />
                </i>
              ))}
            </div>
          </div>
          <p className="logHint">
            Mỗi ngày một bài. Cứ thêm 200 ký tự được 1 coin, tối đa 5 coin/ngày. Không tính khoảng trắng. Sửa
            bài sẽ tính lại thưởng.
          </p>
        </>
      )}
    </Dialog>
  )
}
