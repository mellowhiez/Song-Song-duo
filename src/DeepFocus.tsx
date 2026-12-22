import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import {
  Timer,
  Play,
  Pause,
  Check,
  Square,
  LoaderCircle,
  RotateCcw,
  ChevronDown,
  Pencil,
  PawPrint,
} from 'lucide-react'
import { Dialog } from './ui.tsx'
import { Mochi } from './Mochi.tsx'
import type { TogetherAPI } from './together.ts'
import { displayClock, spentText, hourMs, projectFocus, type FocusAction, type Wallet } from './focus.ts'
import './focus.css'

function Coin() {
  return (
    <span className="goldPaw" aria-hidden="true">
      <PawPrint size={14} fill="currentColor" strokeWidth={1} />
    </span>
  )
}

type Snapshot = { wallet: Wallet; received: number }
function useWallet(api: TogetherAPI, visible: boolean, version: string) {
  const [snapshot, put] = useState<Snapshot>()
  const [now, tick] = useState(Date.now)
  const [error, fail] = useState('')
  const [busy, mark] = useState(false)
  const serial = useRef(0),
    changing = useRef(false)
  const request = useCallback(
    async (action: FocusAction = 'sync', minutes: number | null = null, rev: number | null = null) => {
      if (changing.current) return
      const writing = action !== 'sync'
      if (writing) {
        changing.current = true
        mark(true)
      }
      const seq = ++serial.current
      try {
        const wallet = await api.focus(action, minutes, rev)
        if (serial.current !== seq) return
        const received = Date.now()
        put({ wallet, received })
        tick(received)
        fail(wallet.stale ? 'Phiên vừa thay đổi trên thiết bị khác. Đã cập nhật lại.' : '')
      } catch {
        if (serial.current === seq)
          fail(
            writing
              ? 'Chưa xác nhận được thao tác. Hãy đồng bộ lại để kiểm tra.'
              : 'Chưa đồng bộ được. Kiểm tra mạng rồi thử lại.',
          )
      } finally {
        if (writing) {
          changing.current = false
          mark(false)
        }
      }
    },
    [api],
  )
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) {
        tick(Date.now())
        void request()
      }
    }
    refresh()
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    const poll = window.setInterval(refresh, visible ? 20000 : 60000)
    return () => {
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(poll)
    }
  }, [request, visible, version])
  useEffect(() => {
    if (!snapshot) return
    const { wallet: w, received } = snapshot
    const timeout = Math.min(w.next - w.server, w.mode === 'running' ? w.left : Infinity)
    const refresh = window.setTimeout(
      () => {
        if (!document.hidden) void request()
      },
      Math.max(250, received + timeout - Date.now() + 80),
    )
    const interval = window.setInterval(
      () => {
        if (!document.hidden) tick(Date.now())
      },
      w.mode === 'running' ? 500 : visible ? 1000 : 10000,
    )
    return () => {
      clearTimeout(refresh)
      clearInterval(interval)
    }
  }, [snapshot, request, visible])
  const wallet = snapshot?.wallet
  const current = snapshot && projectFocus(snapshot.wallet, now - snapshot.received)
  return {
    wallet,
    current,
    error,
    busy,
    act: (action: FocusAction, minutes: number | null = null) =>
      request(action, minutes, wallet?.rev ?? null),
  }
}
const presets = [25, 50, 60, 90]
export function DeepFocus({
  api,
  visible,
  open,
  close,
  version,
}: {
  api: TogetherAPI
  visible: boolean
  open: () => void
  close: () => void
  version: string
}) {
  const { wallet: w, current, error, busy, act } = useWallet(api, visible, version)
  const [custom, edit] = useState(false)
  const [choice, choose] = useState('60')
  const [confirm, ask] = useState(false)
  const minutes = Number(choice)
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= 180
  const running = w?.mode === 'running',
    paused = w?.mode === 'paused',
    done = w?.mode === 'done'
  const active = running || paused
  const left = current?.remaining ?? 0
  const wait = busy || (running && left === 0)
  const duration = (active || done ? w!.minutes : valid ? minutes : 0) * 60000
  const clock = displayClock(active || done ? left : duration)
  const progress = done ? 1 : active ? 1 - left / duration : 0
  const coins = current?.coins
  const track = current?.progress ?? 0
  useEffect(() => {
    ask(false)
  }, [visible, w?.rev])
  return (
    <>
      <button
        type="button"
        className={'focusLink' + (active ? ' live' : '') + (done ? ' complete' : '')}
        onClick={open}
        aria-label="Deep Focus"
        title="Deep Focus và ví coin"
      >
        {done ? <Check size={18} /> : paused ? <Pause size={16} /> : <Timer size={18} />}
        <strong>
          {active ? (
            clock
          ) : done ? (
            'Xong!'
          ) : (
            <>
              <span className="deepWord">Deep </span>Focus
            </>
          )}
        </strong>
        {!active && (
          <span className="miniWallet">
            <Coin />
            <b key={coins}>{coins ?? '–'}</b>
          </span>
        )}
      </button>
      {visible && (
        <Dialog
          title="Deep Focus"
          className="pairSheet focusSheet"
          locked={busy}
          close={close}
          foot={
            w && (
              <div className="focusActions">
                {confirm && active ? (
                  <>
                    <button type="button" className="soft" disabled={wait} onClick={() => ask(false)}>
                      Quay lại
                    </button>
                    <button type="button" className="primary" disabled={wait} onClick={() => act('stop')}>
                      <Check size={18} />
                      Kết thúc và lưu
                    </button>
                  </>
                ) : active ? (
                  <>
                    <button type="button" className="soft" disabled={wait} onClick={() => ask(true)}>
                      <Square size={15} />
                      Kết thúc
                    </button>
                    <button
                      type="button"
                      className="primary"
                      disabled={wait}
                      onClick={() => act(running ? 'pause' : 'resume')}
                    >
                      {wait ? (
                        <LoaderCircle size={18} className="spin" />
                      ) : running ? (
                        <Pause size={16} fill="currentColor" />
                      ) : (
                        <Play size={16} fill="currentColor" />
                      )}
                      {running ? 'Tạm dừng' : 'Tiếp tục'}
                    </button>
                  </>
                ) : done ? (
                  <button className="primary" disabled={busy} onClick={() => act('dismiss')}>
                    <Check size={18} />
                    Xong
                  </button>
                ) : (
                  <button className="primary" disabled={!valid || busy} onClick={() => act('start', minutes)}>
                    {busy ? (
                      <LoaderCircle size={18} className="spin" />
                    ) : (
                      <Play size={16} fill="currentColor" />
                    )}
                    Bắt đầu{valid ? ' · ' + minutes + ' phút' : ''}
                  </button>
                )}
              </div>
            )
          }
        >
          {!w && !error && (
            <div className="focusWaiting">
              <LoaderCircle className="spin" size={22} />
              Đang đồng bộ…
            </div>
          )}
          {w && current && (
            <>
              <div className={'focusHero ' + w.mode}>
                <div className="focusScene">
                  <Mochi days={0} happy={done} />
                </div>
                <div className="timerFace">
                  <div className="timerState" role="status">
                    {done
                      ? 'Hoàn thành ' + w.minutes + ' phút!'
                      : paused
                        ? 'Đã tạm dừng'
                        : running
                          ? 'Đang tập trung'
                          : 'Sẵn sàng cùng Mochi'}
                  </div>
                  <div className="clockDigits" role="timer" aria-label={clock}>
                    {clock}
                  </div>
                  <div aria-hidden="true" className="timeTrack">
                    <i style={{ transform: 'scaleX(' + progress + ')' }} />
                  </div>
                </div>
                {done && (
                  <div className="coinRain" aria-hidden="true">
                    {Array.from({ length: 12 }, (_, i) => (
                      <i key={i} style={{ left: i * 8 + 5 + '%', animationDelay: (i % 4) * 0.12 + 's' }} />
                    ))}
                  </div>
                )}
              </div>
              {w.mode === 'idle' && (
                <div className="focusLengths">
                  <div role="group" aria-label="Thời lượng Deep Focus" className="durationPills">
                    {presets.map((n) => (
                      <button
                        type="button"
                        key={n}
                        aria-pressed={!custom && minutes === n}
                        onClick={() => {
                          choose(String(n))
                          edit(false)
                        }}
                      >
                        {n}′
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="Tự chọn số phút"
                      aria-pressed={custom}
                      onClick={() => edit(true)}
                    >
                      <Pencil size={17} />
                    </button>
                  </div>
                  {custom && (
                    <label className="customMins">
                      Số phút (1 – 180)
                      <input
                        type="number"
                        min="1"
                        max="180"
                        step="1"
                        inputMode="numeric"
                        value={choice}
                        autoFocus
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => choose(e.target.value)}
                      />
                    </label>
                  )}
                </div>
              )}
              {active && (
                <p className="focusMessage">
                  {confirm
                    ? 'Kết thúc sớm? Thời gian đã tập trung vẫn được cộng.'
                    : paused
                      ? 'Đồng hồ đã dừng. Bấm Tiếp tục khi bạn sẵn sàng.'
                      : 'Bạn có thể đóng cửa sổ này. Đồng hồ vẫn chạy đến hết phiên.'}
                </p>
              )}
              <div className="focusWallet">
                <div className="focusBalance">
                  <Coin />
                  <motion.strong key={current.coins} initial={{ scale: 0.92 }} animate={{ scale: 1 }}>
                    {current.coins} coin
                  </motion.strong>
                  <span>{Math.floor(track / 60000)}/60 phút</span>
                </div>
                <div
                  className="coinTrack"
                  aria-label="Tiến độ đến coin tiếp theo"
                  role="progressbar"
                  aria-valuenow={Math.floor(track / 60000)}
                  aria-valuemax={60}
                >
                  <i style={{ transform: 'scaleX(' + track / hourMs + ')' }} />
                </div>
                <div className="focusTotals">
                  <span>
                    Hữu ích hôm nay<b>{spentText(current.today)}</b>
                  </span>
                  <span>
                    Deep Focus hôm nay<b>{spentText(current.focus)}</b>
                  </span>
                </div>
              </div>
              <details className="focusRules">
                <summary>
                  Coin được tính thế nào?
                  <ChevronDown size={16} />
                </summary>
                <p>Mỗi 60 phút hữu ích được 1 coin. Phút lẻ cộng dồn sang ngày sau. Mỗi người có ví riêng.</p>
                <p>
                  Chỉ hai loại lịch Đi làm và Học tập được tính theo thời gian đã qua, kể cả lịch chung. Các
                  loại khác không có coin. Sửa lịch hôm nay sẽ cập nhật số dư.
                </p>
                <p>
                  Deep Focus tính cả phiên ngắn, trừ lúc tạm dừng. Thời gian trùng lịch hữu ích chỉ cộng một
                  lần. Lịch và đồng hồ dùng giờ Việt Nam.
                </p>
              </details>
            </>
          )}
          {error && (
            <div className="focusError" role="alert">
              {error}
              <button onClick={() => act('sync')} disabled={busy}>
                <RotateCcw size={15} />
                Đồng bộ lại
              </button>
            </div>
          )}
        </Dialog>
      )}
    </>
  )
}
