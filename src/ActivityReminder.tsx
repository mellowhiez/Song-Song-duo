import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { BellRing, Check, Smartphone } from 'lucide-react'
import { reminderMinutes, type Entry } from './engine.ts'
import { alertSupport, defaultAlerts, type AlertAPI, type DeviceState } from './notifications.ts'

function DeviceAlerts({ api }: { api: AlertAPI }) {
  const support = alertSupport()
  const [device, setDevice] = useState<DeviceState>()
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  useEffect(() => {
    if (support !== 'ok') return
    let live = true
    api.prepare().then(
      (state) => {
        if (live) setDevice(state)
      },
      () => {
        if (live) warn('Chưa kiểm tra được thiết bị. Hãy mở Cài đặt → Thông báo.')
      },
    )
    return () => {
      live = false
    }
  }, [api])
  async function enable() {
    if (!device || busy) return
    wait(true)
    warn('')
    try {
      const choice = device.active ? device.choice : { ...defaultAlerts, chat: false, reminder: false }
      setDevice(await api.save({ ...choice, events: true }, device.key))
    } catch {
      warn('Chưa bật được trên máy này. Kiểm tra quyền thông báo rồi thử lại.')
    } finally {
      wait(false)
    }
  }
  const ready = device?.active && device.choice.events
  const blocked = device?.permission === 'denied'
  return (
    <div className="remindDevice" role="status">
      {ready ? <Check size={15} /> : <Smartphone size={15} />}
      <span>
        {support === 'install'
          ? 'Mở Song song từ Màn hình chính để bật thông báo trên iPhone.'
          : support === 'unsupported'
            ? 'Hãy bật nhận thông báo trên thiết bị hỗ trợ Web Push.'
            : blocked
              ? 'Cấp quyền thông báo cho Song song trên máy này.'
              : error ||
                (!device
                  ? 'Đang kiểm tra thiết bị…'
                  : ready
                    ? 'Máy này đã bật nhắc hoạt động.'
                    : 'Máy này chưa bật nhắc hoạt động.')}
      </span>
      {device && !ready && !blocked && (
        <button type="button" className="link" disabled={busy} onClick={enable}>
          {busy ? 'Đang bật…' : 'Bật trên máy này'}
        </button>
      )}
    </div>
  )
}
export function ActivityReminder({
  api,
  shared,
  value,
  onChange,
  disabled,
}: {
  api: AlertAPI
  shared: boolean
  value: Entry['remindBefore']
  onChange: (value: Entry['remindBefore']) => void
  disabled: boolean
}) {
  const [last, remember] = useState(value ?? 10)
  const reduced = useReducedMotion()
  const enabled = value !== undefined
  return (
    <div className="group activityReminder">
      <button
        type="button"
        className="line"
        role="switch"
        aria-checked={enabled}
        aria-label="Nhắc trước hoạt động"
        disabled={disabled}
        onClick={() => onChange(enabled ? undefined : last)}
      >
        <span>
          <BellRing size={17} />
          Nhắc trước hoạt động
        </span>
        <i className={'switch ' + (enabled ? 'on' : '')} />
      </button>
      <AnimatePresence initial={false}>
        {enabled && (
          <motion.div
            className="timeDrop"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.21, ease: [0.2, 0.75, 0.3, 1] }}
          >
            <div className="remindBody">
              <p>{shared ? 'Nhắc cả hai' : 'Chỉ nhắc bạn'} trước giờ bắt đầu</p>
              <div className="remindTimes" role="group" aria-label="Thời gian nhắc trước">
                {reminderMinutes.map((m) => (
                  <button
                    type="button"
                    key={m}
                    disabled={disabled}
                    aria-pressed={value === m}
                    onClick={() => {
                      remember(m)
                      onChange(m)
                    }}
                  >
                    {m === 60 ? '1 giờ' : m + ' phút'}
                  </button>
                ))}
              </div>
              <DeviceAlerts api={api} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
