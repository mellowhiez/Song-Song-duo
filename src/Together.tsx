import { useEffect, useState, useCallback, useRef } from 'react'
import { MessageCircle, LoaderCircle, RefreshCw, Check } from 'lucide-react'
import { motion } from 'motion/react'
import type { State, Person } from './engine.ts'
import { Dialog, DialogPresence } from './ui.tsx'
import type { Overview, TogetherAPI } from './together.ts'
import { deviceVault, type Vault } from './chatCrypto.ts'
import { CatBadge } from './Mochi.tsx'
import { Streak } from './Streak.tsx'
import { Chat } from './Chat.tsx'
import { Cash } from './Cash.tsx'
import { Journal } from './Journal.tsx'
import type { DailyState } from './daily.ts'

export function Together({
  s,
  me,
  api,
  day,
  target,
  peerFocused,
  journal,
  accept,
  cash,
  closePanel,
  today,
  routed,
}: {
  s: State
  me: Person
  api: TogetherAPI
  day: string
  peerFocused: boolean
  journal: boolean
  accept: (data: DailyState) => void
  today: string
  cash: boolean
  closePanel: () => void
  target: 'chat' | 'pet' | null
  routed: () => void
}) {
  const [info, setInfo] = useState<Overview>()
  const [show, open] = useState<'pet' | 'chat' | null>(null)
  useEffect(() => {
    if (target && (!show || show === target)) {
      open(target)
      routed()
    }
  }, [target, show, routed])
  const [offline, setOffline] = useState(false),
    [pulse, tick] = useState(0)
  const [vault, setVault] = useState<Vault | null>()
  const [keyNotice, notice] = useState('')
  const seenKey = 'ss:seen:' + api.scope
  const [seen, mark] = useState(() => {
    try {
      return Number(localStorage.getItem(seenKey)) || 0
    } catch {
      return 0
    }
  })
  const onSeen = useCallback(
    (seq: number) => {
      mark((last) => Math.max(last, seq))
      try {
        localStorage.setItem(seenKey, String(Math.max(seq, Number(localStorage.getItem(seenKey)) || 0)))
      } catch {}
    },
    [seenKey],
  )
  const request = useRef(0)
  const refresh = useCallback(async () => {
    const token = ++request.current
    try {
      const next = await api.read(me)
      if (token === request.current) {
        setInfo(next)
        setOffline(false)
        tick((n) => n + 1)
      }
      return next
    } catch (e) {
      if (token === request.current) setOffline(true)
      throw e
    }
  }, [api, me])
  const wake = useCallback(() => {
    if (!document.hidden) void refresh().catch(() => {})
  }, [refresh])
  useEffect(() => {
    const stop = api.listen(wake)
    const pause = () => setOffline(true)
    const sync = (e: StorageEvent) => {
      if (e.key === seenKey && e.newValue) mark((last) => Math.max(last, Number(e.newValue) || 0))
      if (e.key === 'ss:lock:' + api.scope) setVault(null)
    }
    window.addEventListener('storage', sync)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    window.addEventListener('offline', pause)
    return () => {
      ++request.current
      stop()
      window.removeEventListener('storage', sync)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', pause)
    }
  }, [api, wake, seenKey])
  useEffect(() => {
    wake()
    const id = setInterval(wake, show === 'chat' ? 15000 : show === 'pet' ? 24000 : 60000)
    return () => clearInterval(id)
  }, [day, wake, show])
  useEffect(() => {
    let live = true
    deviceVault(api.scope)
      .then((saved) => {
        if (live) setVault(saved ?? null)
      })
      .catch(() => {
        if (live) setVault(null)
      })
    return () => {
      live = false
    }
  }, [api])
  const onCheck = async () => {
    await api.checkIn(me)
    const next = await refresh()
    if (!next[me].includes(next.today)) throw Error('pending')
  }
  const unlock = async (value: Vault, remember: boolean) => {
    notice('')
    if (remember) {
      try {
        await deviceVault(api.scope, value)
      } catch {
        notice('Trình duyệt chưa lưu được khóa. Hãy giữ mã ghép đôi để mở lại.')
      }
    }
    setVault(value)
  }
  const lock = async () => {
    notice('')
    try {
      await deviceVault(api.scope, null)
    } catch {
      notice('Không xóa được khóa trên máy. Hãy xóa dữ liệu trang trên trình duyệt.')
    }
    try {
      localStorage.setItem('ss:lock:' + api.scope, String(Date.now()))
    } catch {}
    setVault(null)
  }
  const mine = info?.[me].includes(info.today),
    unread = (info?.last_peer ?? 0) > seen
  const live = info && info.room === vault?.fingerprint ? vault : null
  const panel = journal || cash
  const close = panel ? closePanel : () => open(null)
  return (
    <>
      <button
        className="petLink"
        title="Điểm danh cùng Mochi"
        aria-label={'Điểm danh · Chuỗi chung ' + (info?.streak ?? 0) + ' ngày'}
        onClick={() => open('pet')}
      >
        <CatBadge />
        <motion.b key={info?.streak} initial={{ scale: 0.7 }} animate={{ scale: 1 }}>
          {info?.streak ?? '–'}
        </motion.b>
        <span>ngày</span>
        {info && (mine ? <Check size={13} /> : <i className="newDot" />)}
      </button>
      <button
        className="round chatLink"
        title="Tin nhắn"
        aria-label={unread ? 'Tin nhắn mới' : 'Tin nhắn'}
        onClick={() => open('chat')}
      >
        <MessageCircle size={20} />
        {unread && <motion.i className="newDot" initial={{ scale: 0 }} animate={{ scale: 1 }} />}
      </button>
      <DialogPresence open={panel || !!show}>
        {cash && live && (
          <Cash
            api={api}
            vault={live}
            me={me}
            peerName={s[me === 'a' ? 'b' : 'a'].name}
            close={close}
            notice={keyNotice}
          />
        )}
        {journal && live && (
          <Journal
            api={api}
            vault={live}
            me={me}
            s={s}
            today={today}
            accept={accept}
            close={close}
            notice={keyNotice}
          />
        )}
        {(show || panel) && (!info || ((show === 'chat' || panel) && vault === undefined)) && (
          <Dialog
            className="pairSheet"
            close={close}
            title={
              cash ? 'Chi tiêu' : journal ? 'Nhật ký hằng ngày' : show === 'pet' ? 'Chuỗi chung' : 'Tin nhắn'
            }
          >
            {offline ? (
              <>
                <p>Tạm thời chưa kết nối được. Lịch của hai bạn vẫn được giữ nguyên.</p>
                <button className="primary" onClick={wake}>
                  <RefreshCw size={17} />
                  Thử lại
                </button>
              </>
            ) : (
              <p className="row">
                <LoaderCircle size={18} className="spin" />
                Đang kết nối…
              </p>
            )}
          </Dialog>
        )}
        {show === 'pet' && info && (
          <Streak s={s} info={info} close={close} checkIn={onCheck} offline={offline} />
        )}
        {(show === 'chat' || (panel && !live)) && info && vault !== undefined && (
          <Chat
            journal={journal}
            cash={cash}
            peerFocused={peerFocused}
            api={api}
            s={s}
            info={info}
            close={close}
            vault={live ?? null}
            unlock={unlock}
            lock={lock}
            notice={keyNotice}
            offline={offline}
            pulse={pulse}
            refresh={refresh}
            onSeen={onSeen}
          />
        )}
      </DialogPresence>
    </>
  )
}
