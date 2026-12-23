import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  BellRing,
  Check,
  ChevronLeft,
  Clock3,
  LoaderCircle,
  MessageCircle,
  PawPrint,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { Dialog } from './ui.tsx'
import { fmt, toMins } from './engine.ts'
import {
  alertSupport,
  defaultAlerts,
  type AlertAPI,
  type AlertChoice,
  type DeviceState,
} from './notifications.ts'

export function NotificationSettings({
  api,
  close,
  back,
}: {
  api: AlertAPI
  close: () => void
  back: () => void
}) {
  const support = alertSupport()
  const [device, setDevice] = useState<DeviceState>()
  const [choice, setChoice] = useState<AlertChoice>(defaultAlerts)
  const [status, setStatus] = useState<'loading' | 'failure' | 'ready'>('loading')
  const [action, setAction] = useState<'save' | 'test' | null>(null)
  const [note, setNote] = useState(''),
    [error, report] = useState('')
  const [attempt, retry] = useState(0)
  const [time, display] = useState(fmt(defaultAlerts.minute))
  const mounted = useRef(false)
  const on = choice.chat || choice.reminder || choice.events
  const ready = status === 'ready' && device
  const active = !!device?.active
  const denied = device?.permission === 'denied'
  const dirty =
    !!device &&
    (choice.chat !== device.choice.chat ||
      choice.reminder !== device.choice.reminder ||
      choice.events !== device.choice.events ||
      choice.minute !== device.choice.minute)
  const waiting = action !== null
  useEffect(() => {
    if (support !== 'ok') return
    mounted.current = true
    let current = true
    setStatus('loading')
    setNote('')
    report('')
    const timeout = setTimeout(() => {
      if (current) setStatus('failure')
    }, 14000)
    api
      .prepare()
      .then((result) => {
        if (!current) return
        setDevice(result)
        setChoice(result.choice)
        display(fmt(result.choice.minute))
        setStatus('ready')
      })
      .catch(() => {
        if (current) setStatus('failure')
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      current = false
      mounted.current = false
      clearTimeout(timeout)
    }
  }, [api, attempt, support])
  function edit(patch: Partial<AlertChoice>) {
    setChoice((prev) => ({ ...prev, ...patch }))
    report('')
    setNote('')
  }
  async function save() {
    if (!device || waiting) return
    setAction('save')
    report('')
    setNote('')
    try {
      const result = await api.save(choice, device.key)
      setDevice(result)
      setNote(
        !result.active
          ? 'Đã tắt thông báo trên máy này.'
          : active
            ? 'Đã lưu thay đổi.'
            : 'Đã bật thông báo. Bạn có thể gửi thử ngay.',
      )
    } catch (e) {
      const why = (e as Error).message
      if (why === 'blocked' || Notification.permission === 'denied') {
        setDevice({ ...device, permission: 'denied', active: false })
      } else if (why === 'permission') report('Bạn chưa cấp quyền. Bấm bật lại khi muốn nhận thông báo.')
      else report('Chưa lưu được. Kiểm tra kết nối và quyền thông báo rồi thử lại.')
    } finally {
      setAction(null)
    }
  }
  async function test() {
    if (waiting || !active || dirty) return
    setAction('test')
    report('')
    setNote('')
    try {
      let state = await api.trial('test')
      for (let i = 0; state === 'waiting' && i < 7; i++) {
        await new Promise((r) => setTimeout(r, 1200))
        if (!mounted.current) return
        state = await api.trial('read')
      }
      if (state === 'accepted') setNote('Đã gửi thử. Hãy kiểm tra Trung tâm thông báo trên máy.')
      else if (state === 'waiting') setNote('Yêu cầu đang được xử lý. Thông báo có thể đến trễ.')
      else report('Chưa gửi được. Hãy mở lại mục này và bật lại thông báo.')
    } catch {
      report('Chưa gửi được. Kiểm tra mạng và chờ 15 giây trước khi thử lại.')
    } finally {
      if (mounted.current) setAction(null)
    }
  }
  function toggle(name: 'chat' | 'reminder' | 'events', title: string, hint: string) {
    return (
      <button
        className="pushChoice"
        role="switch"
        aria-checked={choice[name]}
        aria-label={title}
        disabled={waiting}
        onClick={() => edit({ [name]: !choice[name] })}
      >
        <span className={'pushIcon ' + name}>
          {name === 'chat' ? (
            <MessageCircle size={20} />
          ) : name === 'events' ? (
            <BellRing size={20} />
          ) : (
            <PawPrint size={20} />
          )}
        </span>
        <span>
          <b>{title}</b>
          <small>{hint}</small>
        </span>
        <i className="pushSwitch">
          <motion.span
            initial={false}
            animate={{ x: choice[name] ? 19 : 0 }}
            transition={{ type: 'spring', stiffness: 475, damping: 30 }}
          />
        </i>
      </button>
    )
  }
  const retryButton = (
    <button className="soft" onClick={() => retry((n) => n + 1)}>
      <RefreshCw size={16} />
      Kiểm tra lại
    </button>
  )
  return (
    <Dialog
      className="pushPanel"
      title="Thông báo"
      close={close}
      locked={action === 'save'}
      foot={
        <div className="pushActions">
          {ready && !denied && (
            <button
              className="primary"
              disabled={waiting || (!on && !active) || (choice.reminder && !time) || (active && !dirty)}
              onClick={save}
            >
              {action === 'save' ? (
                <LoaderCircle size={18} className="spin" />
              ) : active && !dirty ? (
                <Check size={18} />
              ) : null}
              {action === 'save'
                ? 'Đang lưu…'
                : !active
                  ? 'Bật trên máy này'
                  : !on
                    ? 'Tắt thông báo trên máy này'
                    : dirty
                      ? 'Lưu thay đổi'
                      : 'Đã bật trên máy này'}
            </button>
          )}
          <button className="soft" onClick={back} disabled={action === 'save'}>
            <ChevronLeft size={16} />
            Cài đặt
          </button>
        </div>
      }
    >
      <div className="pushHero">
        <motion.span
          className="pushBell"
          key={active ? 'on' : 'off'}
          initial={{ scale: 0.86, rotate: -14 }}
          animate={{ scale: 1, rotate: [-14, 11, -7, 4, 0] }}
          transition={{ duration: 0.64 }}
        >
          <BellRing size={29} />
          {active && (
            <i>
              <Check size={12} />
            </i>
          )}
        </motion.span>
        <div>
          <b>
            {support === 'install'
              ? 'Thêm Song song vào iPhone'
              : support === 'unsupported'
                ? 'Cần trình duyệt hỗ trợ'
                : denied
                  ? 'Quyền thông báo đã tắt'
                  : active
                    ? 'Đang nhận trên máy này'
                    : 'Nhận cả khi đóng web'}
          </b>
          <p>
            {support === 'install'
              ? 'Hãy mở trang bằng Safari và làm theo ba bước dưới đây.'
              : support === 'unsupported'
                ? 'Dùng Safari trên iPhone từ iOS 16.4 hoặc Chrome trên Android.'
                : denied
                  ? 'Cho phép thông báo trong cài đặt của điện thoại hoặc trình duyệt rồi quay lại đây.'
                  : 'Cài đặt riêng cho từng thiết bị. Người kia tự chọn trên máy của mình.'}
          </p>
        </div>
      </div>
      {support === 'install' ? (
        <ol className="pushSteps">
          <li>
            Trong Safari, chạm <b>Chia sẻ</b> rồi chọn <b>Thêm vào Màn hình chính</b>.
          </li>
          <li>
            Bật <b>Mở dưới dạng ứng dụng web</b> nếu có, rồi chạm <b>Thêm</b>.
          </li>
          <li>
            Mở biểu tượng <b>Song song</b>, đăng nhập và vào lại <b>Cài đặt → Thông báo</b>.
          </li>
        </ol>
      ) : support === 'unsupported' ? (
        <p className="muted small">
          Hãy dùng cửa sổ thông thường và mở lại trang trên thiết bị có hỗ trợ Web Push.
        </p>
      ) : status === 'loading' ? (
        <p className="row muted small">
          <LoaderCircle size={16} className="spin" />
          Đang kiểm tra thiết bị…
        </p>
      ) : status === 'failure' ? (
        <>
          <p role="alert" className="pushError">
            Chưa kết nối được dịch vụ thông báo. Kiểm tra mạng rồi thử lại.
          </p>
          {retryButton}
        </>
      ) : denied ? (
        <>
          <p className="small muted">
            Trên iPhone, vào Cài đặt → Thông báo → Song song, rồi bật Cho phép thông báo. Trên Android, kiểm
            tra quyền của trang trong Chrome.
          </p>
          {retryButton}
        </>
      ) : (
        <>
          <div className="pushOptions">
            {toggle('chat', 'Tin nhắn mới', 'Chỉ báo có tin mới, ẩn nội dung chat.')}
            {toggle('events', 'Nhắc hoạt động', 'Chỉ nhắc những buổi đã bật nhắc trước. Ẩn tên và ghi chú.')}
            {toggle('reminder', 'Nhắc điểm danh', 'Chỉ nhắc khi bạn chưa điểm danh hôm nay.')}
            <AnimatePresence initial={false}>
              {choice.reminder && (
                <motion.div
                  className="timeDrop"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22 }}
                >
                  <label className="alertTime">
                    <Clock3 size={17} />
                    <span>
                      Giờ nhắc<small>Giờ Việt Nam · GMT+7</small>
                    </span>
                    <input
                      type="time"
                      aria-label="Giờ nhắc điểm danh"
                      step={60}
                      disabled={waiting}
                      required
                      value={time}
                      onChange={(e) => {
                        const value = e.target.value.slice(0, 5)
                        display(value)
                        if (value) edit({ minute: toMins(value) })
                      }}
                    />
                  </label>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {active ? (
            <button className="soft tryAlert" disabled={waiting || dirty} onClick={test}>
              {action === 'test' ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}
              {action === 'test' ? 'Đang gửi thử…' : 'Gửi thông báo thử'}
            </button>
          ) : (
            <p className="pushHint">
              <Smartphone size={16} />
              Chọn loại muốn nhận, bấm bật rồi chọn “Cho phép” khi máy hỏi.
            </p>
          )}
          {error || note ? (
            <p role={error ? 'alert' : 'status'} className={error ? 'pushError' : 'pushNote'}>
              {error || note}
            </p>
          ) : active && dirty ? (
            <p className="pushHint">Bấm lưu để áp dụng trên máy này.</p>
          ) : (
            <p className="pushHint">
              <ShieldCheck size={16} />
              Đăng xuất sẽ dừng thông báo trên máy này.
            </p>
          )}
        </>
      )}
    </Dialog>
  )
}
