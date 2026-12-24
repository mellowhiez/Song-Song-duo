import { useEffect, useLayoutEffect, useState, useRef, type FormEvent } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import {
  Headphones,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Heart,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  MessageCircleHeart,
  ShieldCheck,
  X,
} from 'lucide-react'
import { fmt, pretty, vnNow, type State } from './engine.ts'
import { Avatar, Dialog } from './ui.tsx'
import { other, pageSize, type Letter, type Overview, type TogetherAPI } from './together.ts'
import { newPairCode, openVault, seal, unseal, type Vault, type Envelope } from './chatCrypto.ts'

function FocusNotice({ name }: { name: string }) {
  return (
    <div className="focusNotice" role="status">
      <Headphones size={16} />
      {name} đang Deep Focus
    </div>
  )
}
type Props = {
  cash: boolean
  journal: boolean
  peerFocused: boolean
  api: TogetherAPI
  s: State
  info: Overview
  close: () => void
  vault: Vault | null
  unlock: (value: Vault, remember: boolean) => Promise<void>
  lock: () => Promise<void>
  notice: string
  offline: boolean
  pulse: number
  refresh: () => Promise<Overview>
  onSeen: (seq: number) => void
}

export function Chat(props: Props) {
  if (props.vault) return <Conversation {...props} vault={props.vault} />
  return <Pairing {...props} />
}
function Pairing({
  cash,
  journal,
  peerFocused,
  info,
  api,
  s,
  close,
  refresh,
  unlock,
  offline,
  notice,
}: Props) {
  const [code, setCode] = useState(''),
    [input, setInput] = useState('')
  const [remember, rememberOnDevice] = useState(true)
  const [saved, confirmBackup] = useState(false),
    [copied, copiedCode] = useState(false)
  const [pending, busy] = useState(false),
    [problem, report] = useState('')
  const start = !info.room
  const supported = !!window.crypto?.subtle && !!window.crypto?.randomUUID
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      copiedCode(true)
      report('')
    } catch {
      report('Nhấn giữ mã ở trên rồi chọn Sao chép.')
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pending || offline) return
    if (start && !code) {
      setCode(newPairCode())
      return
    }
    if (start && !saved) return
    report('')
    busy(true)
    try {
      const value = await openVault(start ? code : input).catch(() => null)
      if (!value || (!start && value.fingerprint !== info.room)) {
        report('Mã ghép đôi chưa đúng. Hãy dán đầy đủ mã bắt đầu bằng ss1.')
        return
      }
      if (start) {
        await api.begin(info.me, value.fingerprint)
        const next = await refresh()
        if (next.room !== value.fingerprint) {
          report('Người kia đã tạo mã trước. Hãy dùng mã của người ấy.')
          return
        }
      }
      await unlock(value, remember)
    } catch {
      report('Chưa mở được cuộc trò chuyện. Hãy giữ mã và thử lại khi có mạng.')
    } finally {
      busy(false)
    }
  }
  const peer = s[other(info.me)].name
  return (
    <Dialog
      className="pairSheet pairGate"
      title={cash ? 'Chi tiêu' : journal ? 'Nhật ký hằng ngày' : 'Tin nhắn'}
      close={close}
      locked={pending}
    >
      {peerFocused && <FocusNotice name={peer} />}
      <form className="pairForm" autoComplete="off" onSubmit={submit}>
        <div className="pairEmblem">
          <Avatar book={s.a} />
          <span>
            <LockKeyhole size={20} />
          </span>
          <Avatar book={s.b} />
        </div>
        <h3>
          {!supported
            ? 'Cần trình duyệt hỗ trợ mã hóa'
            : start
              ? code
                ? 'Lưu mã ghép đôi'
                : 'Góc riêng của hai đứa'
              : 'Mở khóa trên máy này'}
        </h3>
        {cash && (
          <p>
            Dùng mã ghép đôi của chat để mở sổ chi tiêu. Sổ mặc định chỉ mình bạn xem được. Bạn có thể cho{' '}
            {peer} xem khi muốn.
          </p>
        )}
        {journal && (
          <p>
            Hai bạn đọc được nhật ký của nhau bằng cùng mã ghép đôi với chat. Chỉ người viết có thể sửa hoặc
            xóa bài.
          </p>
        )}
        {!supported ? (
          <p>Hãy mở trang HTTPS bằng Safari hoặc Chrome mới để dùng chat.</p>
        ) : (
          <>
            {start && !code ? (
              <p>
                Tin nhắn, nhật ký và sổ chi tiêu được mã hóa đầu cuối ngay trên thiết bị. Chỉ một người cần
                tạo mã chung, sau đó gửi riêng mã cho người kia.
              </p>
            ) : start ? (
              <>
                <p>
                  Lưu mã trong trình quản lý mật khẩu. Xác nhận bên dưới rồi gửi riêng mã cho {peer} qua kênh
                  an toàn.
                </p>
                <div className="codeBlock">
                  <code>{code}</code>
                  <button type="button" className="soft" onClick={copy}>
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? 'Đã sao chép' : 'Sao chép mã'}
                  </button>
                </div>
                <p className="keyCaution">
                  Nếu mất mã và không còn thiết bị mở khóa, hai bạn sẽ không đọc lại được tin nhắn, nhật ký và
                  sổ chi tiêu đã mã hóa.
                </p>
                <label>
                  <input type="checkbox" checked={saved} onChange={(e) => confirmBackup(e.target.checked)} />
                  Tôi đã lưu mã ghép đôi.
                </label>
              </>
            ) : (
              <>
                <p>
                  {info.creator === info.me
                    ? 'Dán mã chung bạn đã lưu khi tạo cuộc trò chuyện.'
                    : 'Nhận mã ghép đôi từ ' + peer + ' rồi dán mã vào đây.'}{' '}
                  Dùng cùng một mã cho chat, nhật ký và sổ chi tiêu.
                </p>
                <input
                  className="pairSecret"
                  type="password"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-label="Mã ghép đôi"
                  placeholder="Dán mã bắt đầu bằng ss1."
                  required
                  maxLength={120}
                />
              </>
            )}
            {(!start || code) && (
              <label>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => rememberOnDevice(e.target.checked)}
                />
                Nhớ khóa trên máy này đến khi đăng xuất.
              </label>
            )}
            {(offline || problem || notice) && (
              <p className="pairError" role="alert">
                {offline ? 'Chưa có kết nối. Hãy thử lại khi có mạng.' : problem || notice}
              </p>
            )}
            <button
              className="primary"
              type="submit"
              disabled={offline || pending || (start && !!code && !saved)}
            >
              {pending ? <LoaderCircle size={18} className="spin" /> : <KeyRound size={18} />}
              {start && !code
                ? 'Tạo mã ghép đôi'
                : start
                  ? cash
                    ? 'Mở sổ chi tiêu'
                    : journal
                      ? 'Mở nhật ký'
                      : 'Bắt đầu trò chuyện'
                  : 'Mở khóa'}
            </button>
            <small>
              <ShieldCheck size={14} />
              Máy chủ không lưu mã ghép đôi.
            </small>
          </>
        )}
      </form>
    </Dialog>
  )
}

type Bubble = Letter & { body: string | null }
function merge(old: Bubble[], fresh: Bubble[]) {
  const list = new Map(old.map((i) => [i.id, i]))
  for (const item of fresh) list.set(item.id, item)
  return [...list.values()].sort((a, b) => a.seq - b.seq)
}
function Conversation({
  peerFocused,
  s,
  api,
  info,
  vault,
  close,
  lock,
  notice,
  offline,
  pulse,
  onSeen,
}: Props & { vault: Vault }) {
  const [items, setItems] = useState<Bubble[]>([]),
    [ready, loaded] = useState(false),
    [more, hasMore] = useState(false)
  const [draft, write] = useState(''),
    [sending, busy] = useState(false),
    [paging, loading] = useState(false)
  const [failed, retry] = useState(false),
    [error, warn] = useState(''),
    [security, showDetails] = useState(false)
  const [request, reload] = useState(0),
    [behind, newBelow] = useState(false)
  const list = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    bottom = useRef(true)
  const cursor = useRef<number | null>(null),
    prepend = useRef<{ top: number; height: number } | null>(null)
  const outbox = useRef<{ body: string; packet: Envelope } | null>(null)
  const reduced = useReducedMotion()
  const peer = s[other(info.me)]
  async function reveal(row: Letter): Promise<Bubble> {
    return { ...row, body: await unseal(vault, row).catch(() => null) }
  }
  useEffect(() => {
    let live = true
    const pull = async () => {
      try {
        while (live) {
          const start = cursor.current
          const rows = await api.messages(start ? { after: start } : {})
          const decoded = await Promise.all(rows.map(reveal))
          if (!live) return
          if (start === null || start === 0) hasMore(rows.length === pageSize)
          cursor.current = rows.at(-1)?.seq ?? start ?? 0
          if (rows.length) setItems((old) => merge(old, decoded))
          loaded(true)
          retry(false)
          if (!start || rows.length < pageSize) break
        }
      } catch {
        if (live) retry(true)
      }
    }
    void pull()
    return () => {
      live = false
    }
  }, [api, pulse, request, vault])
  async function older() {
    if (!items.length || paging) return
    loading(true)
    try {
      const rows = await api.messages({ before: items[0].seq })
      const decoded = await Promise.all(rows.map(reveal))
      const box = list.current
      if (box) prepend.current = { top: box.scrollTop, height: box.scrollHeight }
      hasMore(rows.length === pageSize)
      setItems((old) => merge(old, decoded))
      warn('')
    } catch {
      warn('Chưa tải được tin cũ. Hãy thử lại.')
    } finally {
      loading(false)
    }
  }
  function seen() {
    if (document.hidden) return
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i]
      if (item.sender !== info.me && item.body !== null) {
        onSeen(item.seq)
        break
      }
    }
    newBelow(false)
  }
  function latest() {
    const box = list.current
    if (box) {
      box.scrollTo({ top: box.scrollHeight, behavior: reduced ? 'instant' : 'smooth' })
      bottom.current = true
      seen()
    }
  }
  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    if (prepend.current) {
      box.scrollTop = prepend.current.top + box.scrollHeight - prepend.current.height
      prepend.current = null
    } else if (bottom.current) {
      box.scrollTop = box.scrollHeight
      seen()
    } else if (items.length) newBelow(true)
  }, [items, ready])
  useEffect(() => {
    const show = () => {
      if (!document.hidden && bottom.current) seen()
    }
    document.addEventListener('visibilitychange', show)
    return () => document.removeEventListener('visibilitychange', show)
  }, [items])
  useLayoutEffect(() => {
    const el = input.current
    if (el) {
      el.style.height = 'auto'
      el.style.height = Math.min(el.scrollHeight, 110) + 'px'
    }
  }, [draft])
  async function send() {
    const body = draft.trim()
    if (sending || !body || offline || !ready) return
    busy(true)
    warn('')
    try {
      const packet = outbox.current?.body === body ? outbox.current.packet : await seal(vault, info.me, body)
      outbox.current = { packet, body }
      const saved = await api.send(packet)
      const decoded = await reveal(saved)
      if (!decoded.body) throw Error('receipt')
      bottom.current = true
      setItems((old) => merge(old, [decoded]))
      outbox.current = null
      write('')
      reload((n) => n + 1)
      input.current?.focus({ preventScroll: true })
    } catch {
      warn('Chưa xác nhận được tin nhắn. Nội dung vẫn còn trong ô soạn, hãy bấm gửi lại.')
    } finally {
      busy(false)
    }
  }
  return (
    <Dialog
      className="pairSheet chatSheet"
      title={'Chat với ' + peer.name}
      close={close}
      locked={sending}
      foot={
        <form
          className="compose"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          {(error || offline || notice) && (
            <small className="pairError" role="alert">
              {offline ? 'Mất kết nối. Tin nhắn chưa gửi sẽ ở lại ô soạn.' : error || notice}
            </small>
          )}
          <div>
            <button
              type="button"
              className="heartBtn"
              aria-label="Thêm trái tim"
              disabled={sending || draft.length > 1998}
              onClick={() => {
                write((d) => d + '❤️')
                input.current?.focus()
              }}
            >
              <Heart size={20} />
            </button>
            <textarea
              rows={1}
              placeholder="Viết tin nhắn…"
              aria-label="Viết tin nhắn"
              autoComplete="off"
              spellCheck={false}
              autoCorrect="off"
              ref={input}
              maxLength={2000}
              value={draft}
              readOnly={sending}
              onChange={(e) => {
                write(e.target.value)
                warn('')
              }}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  matchMedia('(pointer:fine)').matches
                ) {
                  e.preventDefault()
                  void send()
                }
              }}
            />
            <button
              disabled={!ready || sending || offline || !draft.trim()}
              className="sendBtn"
              aria-label="Gửi tin nhắn"
              type="submit"
            >
              {sending ? <LoaderCircle className="spin" size={19} /> : <ArrowUp size={22} />}
            </button>
          </div>
          {draft.length >= 1800 && <small>{draft.length}/2000</small>}
        </form>
      }
    >
      {peerFocused && <FocusNotice name={peer.name} />}
      <div className="securityInfo">
        <button onClick={() => showDetails((v) => !v)} aria-expanded={security}>
          <LockKeyhole size={13} />
          Mã hóa đầu cuối{security ? <X size={14} /> : null}
        </button>
        {security && (
          <div>
            <p>
              Mã ghép đôi chỉ ở trên thiết bị của hai bạn. Máy chủ vẫn biết người gửi và thời gian. Khóa lại
              sẽ xóa khóa dùng cho chat, nhật ký và sổ chi tiêu trên máy này. Bạn cần mã ghép đôi để mở lại.
            </p>
            <button type="button" disabled={sending} onClick={() => void lock()}>
              Khóa lại và quên khóa
            </button>
          </div>
        )}
      </div>
      {failed && (
        <button className="pairError" onClick={() => reload((n) => n + 1)}>
          Chưa tải được tin nhắn · Thử lại
        </button>
      )}
      <div
        className="chatLog"
        ref={list}
        role="log"
        aria-live="polite"
        onScroll={(e) => {
          const box = e.currentTarget
          bottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 46
          if (bottom.current) seen()
        }}
      >
        {more && (
          <button className="older" disabled={paging} onClick={older}>
            {paging ? 'Đang tải…' : 'Xem tin cũ hơn'}
          </button>
        )}
        {!ready && !failed && <LoaderCircle className="spin" size={22} />}
        {ready && !items.length && (
          <div className="chatBlank">
            <div>
              <MessageCircleHeart size={31} />
            </div>
            <b>Nhắn {peer.name} câu đầu tiên nhé!</b>
            <span>Tin nhắn chỉ được mở bằng mã của hai bạn.</span>
          </div>
        )}
        {items.map((m, i) => {
          const mine = m.sender === info.me
          const time = vnNow(Date.parse(m.created_at))
          const stamp = i === 0 || vnNow(Date.parse(items[i - 1].created_at)).day !== time.day
          const tail =
            items[i + 1]?.sender !== m.sender ||
            Date.parse(items[i + 1].created_at) - Date.parse(m.created_at) > 120000 ||
            vnNow(Date.parse(items[i + 1].created_at)).day !== time.day
          return (
            <div key={m.id} className={mine ? 'outgoing' : 'incoming'}>
              {stamp && (
                <div className="chatDay">
                  {time.day === info.today ? 'Hôm nay' : pretty(time.day) + '/' + time.day.slice(0, 4)}
                </div>
              )}
              <motion.div
                className="bubble"
                initial={{ opacity: 0, y: 7, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.23 }}
                title={s[m.sender].name + ' · ' + fmt(time.minutes)}
              >
                <span className="sr-only">{s[m.sender].name} · </span>
                {m.body ?? <em>Không xác thực được tin nhắn này.</em>}
              </motion.div>
              {tail && <time dateTime={m.created_at}>{fmt(time.minutes)}</time>}
            </div>
          )
        })}
      </div>
      <AnimatePresence>
        {behind && (
          <motion.button
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="newBelow"
            onClick={latest}
          >
            Tin mới <ArrowDown size={15} />
          </motion.button>
        )}
      </AnimatePresence>
    </Dialog>
  )
}
