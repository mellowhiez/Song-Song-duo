import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import {
  BookHeart,
  PenLine,
  Coins,
  RefreshCw,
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
import { pretty, week, wd, shift, weekdays, short, type Person, type State } from './engine.ts'
import type { Vault } from './chatCrypto.ts'
import { Dialog } from './ui.tsx'
import type { TogetherAPI } from './together.ts'
import { journalLength, journalReward, type DailyState, type DayEntry } from './daily.ts'

type Selection = { author: Person; day: string | null }

// Both panels occupy the same viewport. The outgoing one is only visual.
function JournalPanel({ direction, children }: { direction: number; children: ReactNode }) {
  const present = useIsPresent()
  const reduced = useReducedMotion()
  if (reduced) return <div className="logSlide">{children}</div>
  return (
    <motion.div
      className="logSlide"
      inert={!present}
      initial={{ x: direction * 100 + '%' }}
      animate={{ x: '0%' }}
      exit="out"
      variants={{ out: (next: number) => ({ x: -next * 100 + '%' }) }}
      transition={{ duration: 0.32, ease: [0.32, 0, 0.18, 1] }}
    >
      {children}
    </motion.div>
  )
}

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
  s: State
  vault: Vault
  notice: string
  me: Person
  today: string
  accept: (summary: DailyState) => void
  close: () => void
}

export function Journal({ api, me, today, accept, close, s, vault, notice }: Props) {
  const [page, show] = useState<Selection>({ author: me, day: null })
  const [pending, request] = useState<Selection | null>(page)
  const { author } = page
  const mine = author === me
  const peer = me === 'a' ? 'b' : 'a'
  const loading = pending !== null
  const [doc, setDoc] = useState<DayEntry>()
  const [draft, write] = useState('')
  const [deleting, removeLock] = useState(false)
  const [saving, save] = useState(false)
  const [phase, setPhase] = useState<'offer' | 'draft' | 'confirm'>('offer')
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
  // Commit the selected tab, date and decrypted text together. In the meantime
  // the current page stays mounted, including its natural scroll position.
  useEffect(() => {
    if (!pending) return
    let live = true
    const resolve = (entry?: DayEntry, message = '') => {
      if (!live) return
      if (entry) accept(entry.summary)
      show(pending)
      setDoc(entry)
      replace(entry?.body ?? '')
      setPhase('offer')
      flag(false)
      warn(message)
      request(null)
    }
    api.journal(vault, pending.author, pending.day).then(
      (entry) => resolve(entry),
      (err) =>
        resolve(
          undefined,
          err?.message === 'journal-decrypt'
            ? 'Không thể xác thực bài viết. Hãy kiểm tra khóa chat hoặc thử lại.'
            : 'Chưa mở được nhật ký. Kiểm tra kết nối rồi thử lại nhé.',
        ),
    )
    return () => {
      live = false
    }
  }, [api, pending, accept, vault])

  // Update a read-only page without touching any draft in the author's editor.
  useEffect(() => {
    if (mine || !doc || loading) return
    let live = true
    const day = doc.day
    const update = () => {
      if (document.hidden) return
      void api
        .journal(vault, author, day)
        .then((next) => {
          if (!live) return
          accept(next.summary)
          if (next.rev > doc.rev) {
            setDoc(next)
            replace(next.body)
          }
          warn('')
        })
        .catch(() => {
          if (live) warn('Chưa cập nhật được nhật ký. Hãy mở lại khi có mạng.')
        })
    }
    const poll = window.setInterval(update, 15000)
    window.addEventListener('online', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      live = false
      clearInterval(poll)
      window.removeEventListener('online', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [api, mine, doc, author, vault, accept, loading])

  const dirty = !!doc && draft !== doc.body
  const editable = mine && doc?.day === today
  const quote = mine && doc && doc.day < today && !doc.body ? doc.quote : null
  const writingLate = !!quote && phase !== 'offer'
  const missing = quote ? Math.max(0, quote.cost - quote.available) : 0
  const count = journalLength(draft)
  const coins = journalReward(count)
  const blank = dirty && !count
  const canSave = !loading && editable && dirty && count > 0
  const locked = loading || saving
  const conflictText = conflict && dirty ? 'Bài này vừa được sửa trên thiết bị khác. Chọn bản muốn giữ.' : ''
  const issue =
    dirty && !editable && !writingLate && !conflictText
      ? 'Đã sang ngày mới. Bạn có thể sao chép bản nháp này trước khi rời trang.'
      : conflictText || error

  async function checkMakeup(purchase: boolean) {
    if (!doc || !quote || busy.current || !mine) return
    if (purchase && (phase !== 'confirm' || !count || missing || composing)) return
    busy.current = true
    save(true)
    warn('')
    try {
      const result = purchase
        ? await api.journal(vault, me, doc.day, draft, doc.rev, quote.cost)
        : await api.journal(vault, me, doc.day)
      accept(result.summary)
      setDoc(result)
      if (result.body) {
        setPhase('offer')
        if (!dirty || draft === result.body) {
          replace(result.body)
          flag(false)
        } else flag(true)
      } else {
        if (phase === 'confirm') setPhase('draft')
        if (result.blocked === 'price')
          warn('Giá vừa thay đổi trên thiết bị khác. Hãy xem lại giá mới trước khi xác nhận.')
        if (result.blocked === 'funds') warn('Số dư đã thay đổi. Bản nháp vẫn được giữ ở đây.')
      }
    } catch {
      if (phase === 'confirm') setPhase('draft')
      warn(
        'Chưa xác nhận được với máy chủ. Bấm cập nhật để kiểm tra. Thử lại cùng ngày sẽ không bị trừ hai lần.',
      )
    } finally {
      busy.current = false
      save(false)
    }
  }

  async function persist(body: string) {
    if (!doc || busy.current || !editable) return false
    busy.current = true
    save(true)
    removeLock(body === '')
    warn('')
    try {
      const result = await api.journal(vault, me, doc.day, body, doc.rev)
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
  async function leave(destination?: string | null, who: Person = author) {
    if (busy.current) return
    if (dirty) {
      if (!canSave || issue) {
        if (
          !window.confirm(
            writingLate ? 'Rời trang và bỏ bản nháp viết bù?' : 'Bỏ phần chưa lưu và giữ nguyên bài đã lưu?',
          )
        )
          return
      } else if (!(await persist(draft))) return
    }
    if (destination === undefined) close()
    else request({ author: who, day: destination })
  }
  function remove() {
    if (window.confirm('Xóa bài hôm nay và trừ ' + doc?.reward + ' coin nhật ký khỏi ví?')) void persist('')
  }
  const days = week(doc?.day ?? today)
  const title = doc
    ? (doc.day === today ? 'Hôm nay' : weekdays[wd(doc.day)]) +
      ' · ' +
      pretty(doc.day) +
      '/' +
      doc.day.slice(0, 4)
    : ''
  const state = !mine
    ? 'Chỉ đọc'
    : saving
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
  const direction = mine ? -1 : 1
  function switchAuthor(next: Person) {
    if (saving) return
    if (pending) {
      if (doc && next === author && pending.author !== author) request(null)
      return
    }
    if (next !== author) void leave(doc?.day ?? page.day, next)
  }

  return (
    <Dialog
      title="Nhật ký hằng ngày"
      className="pairSheet logSheet"
      locked={saving}
      close={() => void leave()}
      foot={
        doc &&
        (quote ? (
          <>
            {phase === 'offer' ? (
              <>
                <button className="soft" disabled={locked} onClick={() => void leave()}>
                  Đóng
                </button>
                <button
                  className="primary grow"
                  disabled={locked || !!missing}
                  onClick={() => {
                    warn('')
                    setPhase('draft')
                  }}
                >
                  <PenLine size={16} />
                  Viết bù · {quote.cost} coin
                </button>
              </>
            ) : phase === 'confirm' ? (
              <>
                <button className="soft" disabled={locked} onClick={() => setPhase('draft')}>
                  Quay lại
                </button>
                <button
                  className="primary grow"
                  disabled={locked || !!missing || !count}
                  onClick={() => void checkMakeup(true)}
                >
                  {saving ? <LoaderCircle className="spin" size={16} /> : <Coins size={17} />}Trừ {quote.cost}{' '}
                  coin và lưu
                </button>
              </>
            ) : (
              <>
                <span className="logStatus">{saving ? 'Đang kiểm tra…' : 'Bản nháp'}</span>
                <button
                  className="primary"
                  disabled={locked || composing || !count || !!missing}
                  onClick={() => {
                    warn('')
                    setPhase('confirm')
                  }}
                >
                  Xem lại · {quote.cost} coin
                  <ChevronRight size={16} />
                </button>
              </>
            )}
          </>
        ) : (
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
              <button className="logReset" disabled={locked} onClick={discard}>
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
        ))
      }
    >
      <div className="journalAuthors seg" role="group" aria-label="Người viết nhật ký" data-peer={!mine}>
        <i aria-hidden="true" />
        {([me, peer] as Person[]).map((who) => (
          <button
            key={who}
            type="button"
            aria-pressed={who === author}
            aria-busy={pending?.author === who}
            onClick={() => switchAuthor(who)}
          >
            <span>{who === me ? 'Bài của tôi' : 'Bài của ' + s[peer].name}</span>
            {pending?.author === who && doc && <LoaderCircle aria-hidden="true" className="spin" size={14} />}
          </button>
        ))}
      </div>
      {notice && <p className="logIssue">{notice}</p>}
      {loading && !doc ? (
        <div className="logLoading">
          <LoaderCircle size={21} className="spin" />
          Đang mở nhật ký…
        </div>
      ) : !doc ? (
        <div className="logLoading">
          <p role="alert">{error}</p>
          <button className="soft" onClick={() => request(page)}>
            <RotateCcw size={17} />
            Thử lại
          </button>
        </div>
      ) : (
        <>
          <div className="logDates" inert={loading}>
            <div className="logNav">
              <button
                aria-label="Tuần trước"
                disabled={saving || days[0] <= '1900-01-01'}
                onClick={() => void leave(shift(doc.day, -7))}
              >
                <ChevronLeft size={18} />
              </button>
              <strong>{title}</strong>
              {doc.day !== today && (
                <button className="logToday" disabled={saving} onClick={() => void leave(null)}>
                  Hôm nay
                </button>
              )}
              <button
                aria-label="Tuần sau"
                disabled={saving || days[6] >= today}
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
                  disabled={saving || d > today}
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
          <div className="logViewport">
            <AnimatePresence initial={false} custom={direction}>
              <JournalPanel key={author} direction={direction}>
                {quote && (
                  <section className={'makeupCard ' + phase} key={phase}>
                    <div className="makeupHead">
                      <span className="goldPaw">
                        <PawPrint size={17} fill="currentColor" strokeWidth={1} />
                      </span>
                      <div>
                        <strong>
                          {phase === 'offer'
                            ? 'Viết bù ngày ' + pretty(doc.day)
                            : phase === 'confirm'
                              ? 'Xác nhận viết bù ' + pretty(doc.day)
                              : 'Viết bù · ' + quote.cost + ' coin'}
                        </strong>
                        <small>
                          {phase === 'confirm'
                            ? 'Sau khi lưu, bài chỉ có thể đọc lại.'
                            : 'Lần thứ ' +
                              (doc.summary.makeups + 1) +
                              ' · Lần sau ' +
                              (quote.cost + 5) +
                              ' coin'}
                        </small>
                      </div>
                      {phase !== 'confirm' && (
                        <button
                          disabled={locked}
                          aria-label="Cập nhật số dư coin"
                          onClick={() => void checkMakeup(false)}
                        >
                          <RefreshCw className={locked ? 'spin' : ''} size={16} />
                        </button>
                      )}
                    </div>
                    <div className="makeupStats">
                      <div>
                        <small>Số dư</small>
                        <b>{quote.available} coin</b>
                      </div>
                      <div>
                        <small>Phí viết bù</small>
                        <b>−{quote.cost} coin</b>
                      </div>
                      <div>
                        <small>{missing ? 'Còn thiếu' : 'Sau khi lưu'}</small>
                        <b>{missing || quote.available - quote.cost} coin</b>
                      </div>
                    </div>
                    {missing > 0 && <p role="status">Bạn cần thêm {missing} coin để viết bù ngày này.</p>}
                  </section>
                )}
                {quote && phase === 'offer' ? (
                  <div className="makeupInfo">
                    <strong>Ngày này vẫn còn trống</strong>
                    <p>
                      Bạn có thể viết lại những điều mình nhớ. Cả hai sẽ đọc được bài sau khi bạn xác nhận
                      lưu.
                    </p>
                    <p>
                      Phí tăng 5 coin sau mỗi lần viết bù. Bài viết bù không nhận thưởng và không thay đổi
                      chuỗi điểm danh.
                    </p>
                  </div>
                ) : (
                  <div className="logPaper" key={author + doc.day}>
                    <div className="logByline">
                      <button
                        className="logPrivacy"
                        aria-expanded={privacy}
                        onClick={() => explain(!privacy)}
                      >
                        <LockKeyhole size={14} />
                        Mã hóa đầu cuối · Cả hai cùng đọc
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
                        Chat và nhật ký dùng chung mã ghép đôi. Thiết bị mã hóa bài trước khi lưu. Máy chủ
                        biết người viết, ngày viết và mức coin. Chỉ người viết được sửa và xóa bài hôm nay.
                      </p>
                    )}
                    <textarea
                      aria-label="Nội dung nhật ký"
                      placeholder={
                        writingLate
                          ? 'Bạn nhớ điều gì nhất về ngày hôm ấy?'
                          : editable
                            ? prompts[wd(doc.day)]
                            : (mine ? 'Bạn' : s[author].name) + ' chưa viết nhật ký vào ngày này.'
                      }
                      readOnly={
                        loading ||
                        (!editable && !writingLate) ||
                        deleting ||
                        (writingLate && (saving || phase === 'confirm'))
                      }
                      autoFocus={writingLate && phase === 'draft'}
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
                    {mine && (
                      <div className="logCount">
                        {draft.length >= 11500 && <span>{12000 - draft.length} ký tự còn lại</span>}
                        {count.toLocaleString('vi-VN')}{' '}
                        {writingLate || doc.late ? 'ký tự' : 'ký tự tính thưởng'}
                      </div>
                    )}
                  </div>
                )}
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
                {quote ? (
                  phase !== 'offer' && (
                    <p className="logHint">
                      {phase === 'confirm'
                        ? 'Bài sẽ được mã hóa và chia sẻ với ' +
                          s[peer].name +
                          '. Phí chỉ trừ khi lưu thành công.'
                        : 'Bài viết bù không tự lưu và không nhận thưởng. Bạn sẽ xác nhận trước khi trừ coin.'}
                    </p>
                  )
                ) : doc.late ? (
                  <div className="makeupReceipt" role="status">
                    <CloudCheck size={18} />
                    <span>
                      {mine ? 'Đã viết bù · −' + doc.cost + ' coin' : 'Bài viết bù của ' + s[author].name} ·
                      Chỉ đọc
                    </span>
                  </div>
                ) : mine ? (
                  <>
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
                                  'scaleX(' +
                                  (n <= coins ? 1 : n === coins + 1 ? (count % 200) / 200 : 0) +
                                  ')',
                              }}
                            />
                          </i>
                        ))}
                      </div>
                    </div>
                    <p className="logHint">
                      Mỗi ngày một bài. Cứ thêm 200 ký tự được 1 coin, tối đa 5 coin/ngày. Không tính khoảng
                      trắng. Sửa bài sẽ tính lại thưởng. Chọn ngày đã qua còn trống để viết bù
                      {doc.summary.nextCost ? ' với ' + doc.summary.nextCost + ' coin' : ''}.
                    </p>
                  </>
                ) : (
                  <p className="logHint">
                    Bài của {s[author].name} · Bạn chỉ có thể đọc. Coin được cộng cho người viết.
                  </p>
                )}
              </JournalPanel>
            </AnimatePresence>
          </div>
        </>
      )}
    </Dialog>
  )
}
