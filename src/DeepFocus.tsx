import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { createPortal } from 'react-dom'
import {
  BriefcaseBusiness,
  BookHeart,
  BookOpen,
  ChevronRight,
  History,
  Coins,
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
  Music2,
  BellRing,
  BellOff,
  Coffee,
  TimerReset,
} from 'lucide-react'
import { Dialog, DialogPresence } from './ui.tsx'
import { PixelMochi } from './PixelMochi.tsx'
import { useFocusSound } from './focusSound.ts'
import type { TogetherAPI } from './together.ts'
import {
  restTime,
  breakMs,
  sourceTotals,
  displayClock,
  spentText,
  hourMs,
  projectFocus,
  type FocusAction,
  type Wallet,
} from './focus.ts'
import type { DailyState } from './daily.ts'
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
      w.mode === 'running' || restTime(w, Date.now() - received) > 0 ? 500 : visible ? 1000 : 10000,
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
    received: snapshot?.received ?? 0,
    rest: snapshot ? restTime(snapshot.wallet, now - snapshot.received) : 0,
    current,
    earned: snapshot && sourceTotals(snapshot.wallet, now - snapshot.received),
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
  counterTarget,
  showCoins,
  walletOpen,
  daily,
  onFocusChange,
}: {
  daily?: DailyState
  onFocusChange: () => void
  api: TogetherAPI
  visible: boolean
  open: () => void
  close: () => void
  version: string
  counterTarget: HTMLDivElement | null
  showCoins: () => void
  walletOpen: boolean
}) {
  const {
    wallet: w,
    received,
    rest,
    current: timed,
    earned,
    error,
    busy,
    act,
  } = useWallet(api, visible || walletOpen, version)
  const balance = (timed?.coins ?? 0) + (daily?.total ?? 0)
  const current = timed && { ...timed, coins: Math.max(0, balance) }
  useEffect(() => {
    if (w?.rev !== undefined) onFocusChange()
  }, [w?.rev, onFocusChange])
  const sound = useFocusSound(api.scope, w, received, visible)
  const [pomo, selectPomo] = useState(false)
  const resting = rest > 0
  const pomodoro = w?.mode === 'idle' ? pomo : !!w?.pomodoro
  const unlock = () => {
    if (sound.music || sound.bell) sound.unlock()
  }
  const start = (isPomo: boolean) => {
    unlock()
    selectPomo(isPomo)
    if (isPomo) void act('pomodoro', 25)
    else void act('start', minutes)
  }
  const [custom, edit] = useState(false)
  const [choice, choose] = useState('60')
  const [confirm, ask] = useState(false)
  const minutes = pomodoro ? 25 : Number(choice)
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= 180
  const running = w?.mode === 'running',
    paused = w?.mode === 'paused',
    done = w?.mode === 'done'
  const active = running || paused
  const left = current?.remaining ?? 0
  const wait = busy || (running && left === 0)
  const duration = (active || done ? w!.minutes : valid ? minutes : 0) * 60000
  const clock = displayClock(resting ? rest : active || done ? left : duration)
  const progress = resting ? 1 - rest / breakMs : done ? 1 : active ? 1 - left / duration : 0
  const coins = current?.coins
  const track = current?.progress ?? 0
  const counter = (
    <button
      className="coinCounter"
      type="button"
      aria-label={coins === undefined ? 'Ví coin' : 'Ví coin · ' + coins + ' coin'}
      title="Xem coin đã tích lũy"
      onClick={showCoins}
    >
      <Coin />
      <span className="coinNumber" aria-live="polite" aria-atomic="true">
        <b key={coins}>{coins?.toLocaleString('vi-VN') ?? '–'}</b> coin
      </span>
      <ChevronRight size={15} aria-hidden />
    </button>
  )
  useEffect(() => {
    ask(false)
  }, [visible, w?.rev])
  return (
    <>
      {counterTarget ? createPortal(counter, counterTarget) : counter}
      <button
        type="button"
        className={'focusLink' + (active ? ' live' : '') + (done ? ' complete' : '')}
        onClick={() => {
          if (active || resting) unlock()
          open()
        }}
        aria-label="Deep Focus"
        title="Deep Focus"
      >
        {resting ? (
          <Coffee size={18} />
        ) : done ? (
          <Check size={18} />
        ) : paused ? (
          <Pause size={16} />
        ) : (
          <Timer size={18} />
        )}
        <strong>
          {active || resting ? (
            clock
          ) : done ? (
            'Xong!'
          ) : (
            <>
              <span className="deepWord">Deep </span>Focus
            </>
          )}
        </strong>
      </button>
      <DialogPresence open={walletOpen || visible}>
        {walletOpen && (
          <Dialog title="Ví coin của bạn" className="pairSheet walletSheet" close={close}>
            {current && earned ? (
              <>
                <section className="coinSummary">
                  <div className="walletAmount">
                    <Coin />
                    <b>{current.coins.toLocaleString('vi-VN')}</b> coin
                  </div>
                  <div className="nextCoin">
                    <span>Coin từ thời gian</span>
                    <b>{Math.floor(track / 60000)}/60 phút</b>
                  </div>
                  <div
                    className="coinTrack"
                    role="progressbar"
                    aria-label="Tiến độ tích coin"
                    aria-valuenow={Math.floor(track / 60000)}
                    aria-valuemax={60}
                  >
                    <i style={{ transform: 'scaleX(' + track / hourMs + ')' }} />
                  </div>
                </section>
                <section className="earningList">
                  <h3>Coin đã tích lũy</h3>
                  {[
                    { name: 'Đi làm', ms: earned.job, Icon: BriefcaseBusiness },
                    { name: 'Học tập', ms: earned.study, Icon: BookOpen },
                    { name: 'Deep Focus', ms: earned.focus, Icon: Timer },
                    ...(earned.previous
                      ? [{ name: 'Trước khi phân loại', ms: earned.previous, Icon: History }]
                      : []),
                  ].map(({ name, ms, Icon }) => (
                    <div className="earningRow" key={name}>
                      <span className="sourceIcon">
                        <Icon size={18} />
                      </span>
                      <div>
                        <strong>{name}</strong>
                        <small>{spentText(ms)}</small>
                      </div>
                      <b>{Math.floor(ms / hourMs).toLocaleString('vi-VN')} coin</b>
                    </div>
                  ))}
                  {earned.combined > 0 && (
                    <div className="earningRow">
                      <span className="sourceIcon">
                        <Coins size={18} />
                      </span>
                      <div>
                        <strong>Gộp phút lẻ</strong>
                        <small>Từ các hoạt động trên</small>
                      </div>
                      <b>{earned.combined} coin</b>
                    </div>
                  )}
                  <div className="earningRow">
                    <span className="sourceIcon">
                      <BookHeart size={18} />
                    </span>
                    <div>
                      <strong>Nhật ký</strong>
                      <small>{daily ? daily.entries + ' ngày đã viết' : 'Đang chờ đồng bộ'}</small>
                    </div>
                    <b>{daily?.earned?.toLocaleString('vi-VN') ?? '–'} coin</b>
                  </div>
                  {daily && daily.makeups > 0 && (
                    <div className="earningRow makeupSpent">
                      <span className="sourceIcon">
                        <History size={18} />
                      </span>
                      <div>
                        <strong>Viết bù nhật ký</strong>
                        <small>
                          {daily.makeups} lần · Lần tới {daily.nextCost} coin
                        </small>
                      </div>
                      <b>−{daily.spent.toLocaleString('vi-VN')} coin</b>
                    </div>
                  )}
                </section>
                <div className="walletExplain">
                  {balance < 0 && (
                    <p>
                      Coin đã dùng vượt số kiếm được sau khi điều chỉnh. {Math.abs(balance)} coin tiếp theo sẽ
                      bù phần chênh lệch.
                    </p>
                  )}
                  <p>
                    Nhật ký đúng ngày được tối đa 5 coin. Viết bù tốn 5 coin lần đầu, sau đó tăng 5 coin mỗi
                    lần và không nhận thưởng.
                  </p>
                  <p>Cứ đủ 60 phút được 1 coin. Phút lẻ cộng dồn qua các ngày.</p>
                  <p>
                    Thời gian trùng chỉ tính một lần, ưu tiên Đi làm, rồi Học tập, sau cùng là Deep Focus.
                  </p>
                </div>
              </>
            ) : (
              !error && (
                <div className="focusWaiting">
                  <LoaderCircle className="spin" size={20} />
                  Đang đồng bộ…
                </div>
              )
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
                        onClick={() => {
                          if (paused) unlock()
                          void act(running ? 'pause' : 'resume')
                        }}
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
                  ) : done && pomodoro ? (
                    <>
                      <button type="button" className="soft" disabled={busy} onClick={() => act('dismiss')}>
                        Xong
                      </button>
                      <button type="button" className="primary" disabled={busy} onClick={() => start(true)}>
                        <Play size={15} fill="currentColor" />
                        Vòng tiếp theo
                      </button>
                    </>
                  ) : done ? (
                    <button className="primary" disabled={busy} onClick={() => act('dismiss')}>
                      <Check size={18} />
                      Xong
                    </button>
                  ) : (
                    <button className="primary" disabled={!valid || busy} onClick={() => start(pomodoro)}>
                      {busy ? (
                        <LoaderCircle size={18} className="spin" />
                      ) : (
                        <Play size={16} fill="currentColor" />
                      )}
                      Bắt đầu{pomodoro ? ' · Pomodoro 25/5' : valid ? ' · ' + minutes + ' phút' : ''}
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
                <div className={'focusHero ' + (resting ? 'rest' : w.mode)}>
                  <PixelMochi pose={resting ? 'rest' : w.mode} music={sound.playing} />
                  <div className="timerFace">
                    <div className="timerState" role="status">
                      {resting
                        ? 'Nghỉ một chút cùng Mochi'
                        : done && pomodoro
                          ? 'Hết giờ nghỉ · Sẵn sàng vòng mới!'
                          : done
                            ? 'Hoàn thành ' + w.minutes + ' phút!'
                            : paused
                              ? 'Đã tạm dừng'
                              : running
                                ? pomodoro
                                  ? 'Pomodoro · Đang tập trung'
                                  : 'Đang tập trung'
                                : pomodoro
                                  ? 'Pomodoro · Tập trung'
                                  : 'Sẵn sàng cùng Mochi'}
                    </div>
                    <div className="clockDigits" role="timer" aria-label={clock}>
                      {clock}
                    </div>
                    <div aria-hidden="true" className="timeTrack">
                      <i style={{ transform: 'scaleX(' + progress + ')' }} />
                    </div>
                  </div>
                  {done && !resting && (
                    <div className="coinRain" aria-hidden="true">
                      {Array.from({ length: 12 }, (_, i) => (
                        <i key={i} style={{ left: i * 8 + 5 + '%', animationDelay: (i % 4) * 0.12 + 's' }} />
                      ))}
                    </div>
                  )}
                </div>
                {w.mode === 'idle' && (
                  <div className="focusLengths">
                    <div className="timerModes" role="group" aria-label="Chế độ hẹn giờ">
                      <button aria-pressed={!pomodoro} onClick={() => selectPomo(false)}>
                        <Timer size={16} />
                        Phiên đơn
                      </button>
                      <button aria-pressed={pomodoro} onClick={() => selectPomo(true)}>
                        <TimerReset size={16} />
                        Pomodoro 25/5
                      </button>
                    </div>
                    {pomodoro ? (
                      <div className="roundInfo">
                        <b>25 phút tập trung</b>
                        <span>→</span>
                        <Coffee size={16} />5 phút nghỉ
                      </div>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                )}
                <div className="studioAudio">
                  <button
                    className="studioMusic"
                    aria-pressed={sound.music}
                    aria-label="Nhạc lo-fi"
                    onClick={sound.toggleMusic}
                  >
                    <Music2 size={17} />
                    Lo-fi
                  </button>
                  <input
                    type="range"
                    min="1"
                    max="100"
                    value={sound.volume}
                    disabled={!sound.music}
                    aria-label="Âm lượng lo-fi"
                    aria-valuetext={sound.volume + '%'}
                    onChange={(e) => sound.volumeTo(Number(e.target.value))}
                  />
                  <button
                    className="studioBell"
                    aria-label="Chuông báo"
                    aria-pressed={sound.bell}
                    onClick={sound.toggleBell}
                  >
                    {sound.bell ? <BellRing size={16} /> : <BellOff size={16} />}Chuông
                  </button>
                </div>
                {(sound.error || sound.blocked) && (
                  <button className="unlockSound" onClick={() => sound.unlock()}>
                    Chạm để bật lại âm thanh
                  </button>
                )}
                {done && pomodoro && (
                  <p className="focusMessage">
                    {resting
                      ? 'Đã tập trung 25 phút. Nghỉ 5 phút rồi bắt đầu vòng mới khi bạn sẵn sàng.'
                      : 'Đã hoàn thành 25 phút tập trung và 5 phút nghỉ.'}
                  </p>
                )}
                {active && (
                  <p className="focusMessage">
                    {confirm
                      ? 'Kết thúc sớm? Thời gian đã tập trung vẫn được cộng.'
                      : paused
                        ? 'Đồng hồ đã dừng. Bấm Tiếp tục khi bạn sẵn sàng.'
                        : pomodoro
                          ? 'Sau 25 phút, đồng hồ tự chuyển sang 5 phút nghỉ.'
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
                  <p>
                    Mỗi 60 phút hữu ích được 1 coin. Phút lẻ cộng dồn sang ngày sau. Mỗi người có ví riêng.
                  </p>
                  <p>
                    Chỉ hai loại lịch Đi làm và Học tập được tính theo thời gian đã qua, kể cả lịch chung. Các
                    loại khác không có coin. Sửa lịch hôm nay sẽ cập nhật số dư.
                  </p>
                  <p>
                    Deep Focus tính cả phiên ngắn, trừ lúc tạm dừng. Thời gian trùng lịch hữu ích chỉ cộng một
                    lần. Giờ nghỉ Pomodoro không tính vào Deep Focus. Lịch và đồng hồ dùng giờ Việt Nam.
                  </p>
                  <p>Để nghe chuông khi hết giờ, hãy giữ trang mở và bật âm thanh trên thiết bị.</p>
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
      </DialogPresence>
    </>
  )
}
