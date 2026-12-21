import { useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react'
import { Dialog } from './ui.tsx'
import { LoginProblem } from './account.ts'
import type { PasswordAPI } from './passwords.ts'

type Access = { api: PasswordAPI; back: () => void; email?: string; remember?: (value: string) => void }
const message = (err: unknown) =>
  err instanceof LoginProblem ? err.message : 'Chưa kết nối được. Hãy thử lại.'
function NewPassword({
  api,
  back,
  email,
  remember,
  busy,
  pending,
}: Access & { busy: (b: boolean) => void; pending: boolean }) {
  const [visible, show] = useState(false)
  const [done, finish] = useState(false)
  const [warning, warn] = useState('')
  const forgot = !!remember
  const reduce = useReducedMotion()
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const fields = new FormData(e.currentTarget)
    const password = String(fields.get('password') ?? '')
    if (password !== fields.get('again')) return warn('Hai mật khẩu chưa khớp. Hãy nhập lại để xác nhận.')
    busy(true)
    warn('')
    try {
      if (forgot)
        await api.recover(String(fields.get('email') ?? ''), String(fields.get('recovery') ?? ''), password)
      else await api.update(password)
      finish(true)
    } catch (err) {
      warn(message(err))
    } finally {
      busy(false)
    }
  }
  if (done)
    return (
      <motion.div
        className="pwResult"
        role="status"
        initial={reduce ? false : { opacity: 0, y: 7 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <span className="pwSeal">
          <Check size={25} />
        </span>
        <h2>Đã {forgot ? 'đặt lại' : 'đổi'} mật khẩu</h2>
        <p>
          {forgot
            ? 'Đăng nhập lại bằng mật khẩu mới. Mã vừa dùng đã hết hiệu lực.'
            : 'Lần tới, hãy dùng mật khẩu mới. Mã khôi phục cũ đã hết hiệu lực.'}
        </p>
        <button type="button" className="primary" onClick={back}>
          {forgot ? 'Về đăng nhập' : 'Về cài đặt'}
        </button>
      </motion.div>
    )
  return (
    <motion.form
      className="pwForm"
      method="post"
      onSubmit={submit}
      aria-busy={pending}
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
    >
      {forgot ? (
        <>
          <div className="accountTitle">
            <h1>Quên mật khẩu?</h1>
            <p>Dùng mã khôi phục một lần để đặt lại mật khẩu của lịch.</p>
          </div>
          <details className="pwHelp">
            <summary>
              <KeyRound size={16} />
              Chưa có mã khôi phục?
              <ChevronRight size={16} />
            </summary>
            <p>
              <strong>Còn máy đang đăng nhập?</strong> Mở Cài đặt → Đổi mật khẩu trên máy đó. Bạn cũng có thể
              tạo mã trong Cài đặt → Mã khôi phục.
            </p>
            <p>
              <strong>Đã đăng xuất trên mọi máy?</strong> Nhờ chủ dự án cấp mã tạm thời trong Supabase. Mã này
              có hiệu lực 15 phút.
            </p>
            <p>Mã mời và mã ghép đôi chat không dùng để đặt lại mật khẩu.</p>
          </details>
          <label>
            Gmail của tài khoản
            <input
              type="email"
              name="email"
              value={email}
              onChange={(e) => remember(e.target.value)}
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Địa chỉ Gmail"
              required
              readOnly={pending}
            />
          </label>
          <label>
            Mã khôi phục
            <input
              name="recovery"
              type="password"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
              autoCorrect="off"
              placeholder="Dán mã khôi phục"
              required
              readOnly={pending}
            />
          </label>
        </>
      ) : (
        <div className="pwInfo">
          <ShieldCheck size={21} />
          <span>Bạn đang đăng nhập trên thiết bị này. Hãy đặt mật khẩu mới cho lịch của mình.</span>
        </div>
      )}
      <label>
        Mật khẩu mới
        <span className="secretEntry">
          <input
            name="password"
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={10}
            placeholder="Ít nhất 10 ký tự"
            required
            readOnly={pending}
          />
          <button
            type="button"
            aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={visible}
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </span>
      </label>
      <label>
        Nhập lại mật khẩu mới
        <input
          name="again"
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          minLength={10}
          placeholder="Xác nhận mật khẩu mới"
          required
          readOnly={pending}
        />
      </label>
      {!forgot && (
        <p className="pwNote">
          Sau khi đổi, hãy tạo mã khôi phục mới. Lịch và mã ghép đôi chat vẫn giữ nguyên.
        </p>
      )}
      {warning && (
        <p className="accountWarning" role="alert">
          {warning}
        </p>
      )}
      <button className="primary" disabled={pending} type="submit">
        {pending ? (
          <>
            <LoaderCircle size={18} className="spin" />
            Đang lưu…
          </>
        ) : forgot ? (
          'Đặt lại mật khẩu'
        ) : (
          'Lưu mật khẩu mới'
        )}
      </button>
      <button type="button" className="pwLink" disabled={pending} onClick={back}>
        <ArrowLeft size={16} />
        {forgot ? 'Về đăng nhập' : 'Về cài đặt'}
      </button>
    </motion.form>
  )
}
export function RecoveryForm(props: Access) {
  const [pending, busy] = useState(false)
  return <NewPassword {...props} pending={pending} busy={busy} />
}
function Backup({ api, back, busy, pending }: Access & { busy: (b: boolean) => void; pending: boolean }) {
  const [code, setCode] = useState('')
  const [feedback, tell] = useState('')
  const [warning, warn] = useState('')
  const [confirm, ask] = useState<'issue' | 'revoke' | null>(null)
  async function save() {
    if (!confirm || pending) return
    busy(true)
    warn('')
    tell('')
    setCode('')
    try {
      if (confirm === 'issue') setCode(await api.issue())
      else {
        await api.revoke()
        tell('Đã hủy mã khôi phục.')
      }
    } catch (err) {
      warn(message(err))
    } finally {
      busy(false)
      ask(null)
    }
  }
  return (
    <div className="pwForm">
      <div className="pwInfo">
        <KeyRound size={21} />
        <span>
          {code
            ? 'Lưu mã vào trình quản lý mật khẩu trước khi đóng. Mã chỉ hiện một lần.'
            : 'Dùng mã này cùng Gmail để đặt lại mật khẩu nếu bạn mất quyền truy cập trên tất cả thiết bị.'}
        </span>
      </div>
      {code ? (
        <>
          <code className="pwCode">{code}</code>
          <button
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code)
                tell('Đã sao chép mã.')
              } catch {
                tell('Nhấn giữ mã để sao chép thủ công.')
              }
            }}
          >
            <Copy size={17} />
            Sao chép mã
          </button>
          <p className="pwNote">
            Mã dùng một lần trong 90 ngày. Ai có mã và Gmail của bạn có thể đặt lại mật khẩu. Hãy giữ kín mã.
          </p>
        </>
      ) : confirm ? (
        <>
          <p className="pwNote">
            {confirm === 'issue'
              ? 'Tạo mã mới sẽ vô hiệu hóa mã cũ ngay lập tức.'
              : 'Mã đã lưu sẽ ngừng hoạt động ngay. Bạn có thể tạo mã mới bất cứ lúc nào.'}
          </p>
          <button className="primary" onClick={save} disabled={pending}>
            {pending ? 'Đang lưu…' : confirm === 'issue' ? 'Xác nhận tạo mã' : 'Xác nhận hủy mã'}
          </button>
          <button className="soft" disabled={pending} onClick={() => ask(null)}>
            Quay lại
          </button>
        </>
      ) : (
        <>
          <p className="pwNote">
            Mỗi tài khoản có một mã riêng. Mã dùng được một lần trong 90 ngày và hết hiệu lực khi đổi mật
            khẩu.
          </p>
          <button
            className="primary"
            onClick={() => {
              ask('issue')
              tell('')
              warn('')
            }}
          >
            Tạo mã khôi phục
          </button>
          <button
            className="soft"
            onClick={() => {
              ask('revoke')
              tell('')
              warn('')
            }}
          >
            Hủy mã đã cấp
          </button>
        </>
      )}
      {feedback && (
        <p className="pwNote" role="status">
          {feedback}
        </p>
      )}
      {warning && (
        <p className="accountWarning" role="alert">
          {warning}
        </p>
      )}
      {!confirm && (
        <button className="pwLink" onClick={back}>
          <ArrowLeft size={16} />
          Về cài đặt
        </button>
      )}
    </div>
  )
}
export function PasswordSheet({ api, backup, close, back }: Access & { backup: boolean; close: () => void }) {
  const [pending, busy] = useState(false)
  const Content = backup ? Backup : NewPassword
  return (
    <Dialog title={backup ? 'Mã khôi phục' : 'Đổi mật khẩu'} locked={pending} close={close}>
      <Content api={api} pending={pending} busy={busy} back={back} />
    </Dialog>
  )
}
