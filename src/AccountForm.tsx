import { useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { InstallSheet, useInstalled } from './Install.tsx'
import { Download, ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole } from 'lucide-react'
import { Brand, Seg } from './ui.tsx'
import type { Provider } from './provider.ts'
import { RecoveryForm } from './PasswordForm.tsx'
import { LoginProblem } from './account.ts'

export function AccountForm({ provider }: { provider: Provider }) {
  const [activate, setActivate] = useState(() => location.hash === '#activate')
  const [forgot, reset] = useState(() => location.hash === '#password')
  useEffect(() => {
    const visit = () => {
      if (location.hash === '#password') {
        reset(true)
        setActivate(false)
        inform('')
        show(false)
      } else reset(false)
    }
    window.addEventListener('hashchange', visit)
    return () => window.removeEventListener('hashchange', visit)
  }, [])
  const installed = useInstalled()
  const [install, showInstall] = useState(false)
  const [visible, show] = useState(false)
  const [pending, busy] = useState(false)
  const [warning, inform] = useState('')
  const [checked, check] = useState<'ready' | 'checking' | 'failed'>('checking')
  const [attempt, retry] = useState(0)
  const [email, remember] = useState('')
  useEffect(() => {
    let live = true
    if (activate && provider.checkInvitationService) {
      check('checking')
      provider.checkInvitationService().then(
        () => {
          if (live) check('ready')
        },
        () => {
          if (live) check('failed')
        },
      )
    }
    return () => {
      live = false
    }
  }, [activate, attempt, provider])
  function changeTab(status: boolean) {
    if (status === activate) return
    inform('')
    show(false)
    if (status) check('checking')
    setActivate(status)
    history.replaceState(null, '', location.pathname + (status ? '#activate' : ''))
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending || (activate && checked !== 'ready')) return
    const fields = new FormData(e.currentTarget)
    const password = String(fields.get('password') ?? '')
    const code = activate ? String(fields.get('invite') ?? '') : undefined
    if (activate && fields.get('again') !== password) {
      inform('Hai mật khẩu chưa khớp. Hãy nhập lại để xác nhận.')
      return
    }
    busy(true)
    inform('')
    try {
      await provider.login({ email: String(fields.get('email') ?? ''), password, code })
      if (activate) history.replaceState(null, '', location.pathname)
    } catch (err) {
      if (err instanceof LoginProblem && err.activated) changeTab(false)
      inform(err instanceof LoginProblem ? err.message : 'Chưa thể kết nối. Hãy thử lại sau.')
      busy(false)
    }
  }
  return (
    <main className="login duo-access">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: [0.2, 0.7, 0.2, 1] }}
      >
        <div className="accessHeader">
          <Brand />
          {!installed && !forgot && (
            <button
              className="installLink"
              type="button"
              disabled={pending}
              onClick={() => showInstall(true)}
            >
              <Download size={15} />
              Cài ứng dụng
            </button>
          )}
        </div>
        {forgot && provider.passwords ? (
          <RecoveryForm
            api={provider.passwords}
            email={email}
            remember={remember}
            back={() => {
              history.replaceState(null, '', location.pathname)
              reset(false)
              show(false)
              inform('')
              setActivate(false)
            }}
          />
        ) : (
          <>
            <div className="accountTitle">
              <h1>{activate ? 'Kích hoạt lịch' : 'Lịch của hai đứa'}</h1>
              <p>
                {activate
                  ? 'Dùng mã mời một lần để đặt mật khẩu riêng cho lịch.'
                  : 'Lần đầu mở lịch? Chọn Kích hoạt và dùng mã mời của bạn.'}
              </p>
            </div>
            <Seg
              id="account-tab"
              options={[
                ['login', 'Đăng nhập'],
                ['activate', 'Kích hoạt'],
              ]}
              value={activate ? 'activate' : 'login'}
              onChange={(v) => {
                if (!pending) changeTab(v === 'activate')
              }}
            />
            <motion.form
              key={activate ? 'activate' : 'login'}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              method="post"
              onSubmit={submit}
              aria-busy={pending}
            >
              <label>
                Gmail đã được mời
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
              {activate && (
                <label>
                  Mã mời
                  <input
                    name="invite"
                    placeholder="Dán mã trên thẻ của bạn"
                    autoComplete="off"
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="characters"
                    required
                    readOnly={pending}
                  />
                </label>
              )}
              <label>
                {activate ? 'Mật khẩu mới cho lịch' : 'Mật khẩu của lịch'}
                <span className="secretEntry">
                  <input
                    type={visible ? 'text' : 'password'}
                    name="password"
                    autoComplete={activate ? 'new-password' : 'current-password'}
                    placeholder={activate ? 'Ít nhất 10 ký tự' : 'Nhập mật khẩu'}
                    minLength={activate ? 10 : undefined}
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
              {activate && (
                <label>
                  Nhập lại mật khẩu
                  <input
                    name="again"
                    type={visible ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Xác nhận mật khẩu mới"
                    minLength={10}
                    required
                    readOnly={pending}
                  />
                </label>
              )}
              {warning && (
                <p className="accountWarning" role="alert">
                  {warning}
                </p>
              )}
              {activate && checked === 'failed' ? (
                <>
                  <p className="accountWarning" role="alert">
                    Chưa kết nối được dịch vụ kích hoạt.
                  </p>
                  <button
                    className="primary"
                    type="button"
                    onClick={() => {
                      check('checking')
                      retry((n) => n + 1)
                    }}
                  >
                    Kết nối lại
                  </button>
                </>
              ) : (
                <button
                  className="primary"
                  type="submit"
                  disabled={pending || (activate && checked !== 'ready')}
                >
                  {pending || (activate && checked === 'checking') ? (
                    <>
                      <LoaderCircle className="spin" size={18} />
                      {pending ? 'Đang mở lịch…' : 'Đang kết nối…'}
                    </>
                  ) : (
                    <>
                      {activate ? 'Kích hoạt và mở lịch' : 'Đăng nhập'}
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              )}
              {!activate && provider.passwords && (
                <button
                  className="pwLink"
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    inform('')
                    show(false)
                    reset(true)
                    history.replaceState(null, '', location.pathname + '#password')
                  }}
                >
                  Quên mật khẩu?
                </button>
              )}
            </motion.form>
            <small>
              <LockKeyhole size={14} />
              {activate
                ? 'Hãy dùng mật khẩu khác mật khẩu Gmail.'
                : 'Chỉ hai tài khoản được mời mới xem được lịch.'}
            </small>
          </>
        )}
      </motion.section>
      <AnimatePresence>{install && <InstallSheet close={() => showInstall(false)} />}</AnimatePresence>
    </main>
  )
}
