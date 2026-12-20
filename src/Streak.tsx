import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Check, Heart, PawPrint, Eye, LoaderCircle, Trophy, RotateCcw } from 'lucide-react'
import { Mochi } from './Mochi.tsx'
import { progress, other, type Overview } from './together.ts'
import { people, pretty, shift, short, wd, type State } from './engine.ts'
import { Dialog, Avatar } from './ui.tsx'

export function Streak({
  s,
  info,
  close,
  checkIn,
  offline,
}: {
  s: State
  info: Overview
  close: () => void
  checkIn: () => Promise<void>
  offline: boolean
}) {
  const { today, me, streak, best } = info
  const mine = info[me].includes(today),
    both = mine && info[other(me)].includes(today)
  const [pending, setPending] = useState(false),
    [error, setError] = useState(false)
  const [preview, previewDay] = useState<number | null>(null)
  const [joy, celebrate] = useState(0),
    [happy, smile] = useState(false)
  const prev = useRef(streak)
  useEffect(() => {
    if (streak > prev.current) celebrate((n) => n + 1)
    prev.current = streak
  }, [streak])
  useEffect(() => {
    if (!joy) return
    smile(true)
    const timer = setTimeout(() => smile(false), 1850)
    return () => clearTimeout(timer)
  }, [joy])
  useEffect(() => {
    previewDay(null)
    setError(false)
  }, [today])
  const { remaining, next } = progress(streak)
  const viewing = preview !== null
  const dates = Array.from({ length: 7 }, (_, i) => shift(today, i - 6))
  async function mark() {
    if (mine || pending || offline) return
    setPending(true)
    setError(false)
    try {
      await checkIn()
      celebrate((n) => n + 1)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }
  const milestone = streak > 0 && streak % 10 === 0 && both
  return (
    <Dialog
      title="Chuỗi chung"
      close={close}
      className="pairSheet petSheet"
      foot={
        <div className="streakFoot">
          {(error || offline) && (
            <p role="alert">
              {offline
                ? 'Đang kết nối lại. Hãy kiểm tra mạng trước khi điểm danh.'
                : 'Chưa xác nhận được lượt điểm danh. Hãy thử lại.'}
            </p>
          )}
          {viewing ? (
            <button className="primary" onClick={() => previewDay(null)}>
              <RotateCcw size={17} />
              Quay lại hôm nay
            </button>
          ) : (
            <button
              className={'primary markBtn' + (mine ? ' marked' : '')}
              disabled={pending || mine || offline}
              onClick={mark}
            >
              {pending ? (
                <LoaderCircle className="spin" size={19} />
              ) : mine ? (
                <Check size={19} />
              ) : (
                <PawPrint size={20} />
              )}
              {pending
                ? 'Đang điểm danh…'
                : both
                  ? 'Cả hai đã điểm danh'
                  : mine
                    ? 'Bạn đã điểm danh'
                    : 'Điểm danh hôm nay'}
            </button>
          )}
          <span>Thiếu một lượt khi qua 0h giờ Việt Nam, chuỗi về 0.</span>
        </div>
      }
    >
      <div className="catCard">
        <div className="catStats">
          <div>
            <motion.strong
              key={preview ?? streak}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {preview ?? streak}
            </motion.strong>{' '}
            ngày
          </div>
          <small>
            {viewing ? (
              <>
                <Eye size={14} /> Xem trước
              </>
            ) : (
              <>
                <Trophy size={14} /> Kỷ lục {best}
              </>
            )}
          </small>
        </div>
        <button
          className="catStage"
          onClick={() => celebrate((n) => n + 1)}
          aria-label="Vuốt ve Mochi"
          title="Chạm để vuốt ve Mochi"
        >
          <motion.div
            className="catDrawing"
            initial={false}
            animate={happy ? { y: [0, -8, 0, -3, 0] } : { y: 0 }}
            transition={{ duration: 0.52, ease: 'easeInOut' }}
          >
            <Mochi days={preview ?? streak} happy={happy} />
          </motion.div>
          <AnimatePresence>
            {happy && (
              <div className="purr" key={'hoot' + joy} aria-hidden="true">
                {Array.from({ length: milestone ? 14 : 7 }, (_, i) => (
                  <motion.span
                    key={i}
                    initial={{ opacity: 0, scale: 0.3, x: 0, y: 0 }}
                    animate={{
                      opacity: [0, 1, 1, 0],
                      y: -85 - (i % 4) * 14,
                      x: (i % 2 ? -1 : 1) * (41 + ((i * 31) % 93)),
                      rotate: (i % 2 ? -1 : 1) * 22,
                      scale: [0.2, 1, 0.9, 0.35],
                    }}
                    transition={{ duration: 1.22, delay: i * 0.045, ease: 'easeOut' }}
                  >
                    {i % 3 === 0 ? (
                      <PawPrint size={18} fill="#fff5d5" />
                    ) : (
                      <Heart size={15 + (i % 4) * 2} fill="currentColor" />
                    )}
                  </motion.span>
                ))}
              </div>
            )}
          </AnimatePresence>
        </button>
        <div className="catCaption" aria-live="polite">
          <b>
            {viewing
              ? 'Mochi ở mốc ' + preview + ' ngày'
              : milestone
                ? 'Mochi tròn hơn rồi!'
                : both
                  ? 'Mochi no căng rồi!'
                  : mine
                    ? 'Mochi đang đợi ' + s[other(me)].name
                    : info[other(me)].includes(today)
                      ? s[other(me)].name + ' đang đợi bạn'
                      : 'Hôm nay, cùng nuôi Mochi nhé!'}
          </b>
          <button onClick={() => previewDay(viewing ? null : next)}>
            <Eye size={14} />
            {viewing ? 'Hôm nay' : 'Xem lúc lớn'}
          </button>
        </div>
        {viewing ? (
          <div className="ageSteps">
            {[0, 10, 30, 60, next]
              .filter((v, i, arr) => arr.indexOf(v) === i)
              .sort((a, b) => a - b)
              .map((day) => (
                <button key={day} aria-pressed={preview === day} onClick={() => previewDay(day)}>
                  {day} ngày
                </button>
              ))}
          </div>
        ) : (
          <div className="feedTrack">
            <div className="tenDots" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <motion.i
                  key={i}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ delay: i * 0.03 }}
                  className={i < streak % 10 ? 'fed' : ''}
                />
              ))}
            </div>
            <span>
              Còn {remaining} ngày để Mochi tròn hơn · Mốc {next} ngày
            </span>
          </div>
        )}
      </div>
      <div className="checkPair">
        {people.map((p) => {
          const done = info[p].includes(today)
          return (
            <div className={done ? 'here' : ''} key={p}>
              <Avatar book={s[p]} />
              <span>
                <b>
                  {s[p].name}
                  {p === me ? ' · Bạn' : ''}
                </b>
                <small>{done ? 'Đã điểm danh' : 'Chưa điểm danh'}</small>
              </span>
              {done && (
                <motion.i
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', damping: 10 }}
                >
                  <Check size={13} />
                </motion.i>
              )}
            </div>
          )
        })}
      </div>
      <section className="weekPaws" aria-label="Điểm danh 7 ngày gần nhất">
        {dates.map((d) => {
          const count = people.filter((p) => info[p].includes(d)).length
          return (
            <div
              key={d}
              className={d === today ? 'pawToday' : ''}
              aria-label={pretty(d) + ' · ' + count + '/2 lượt'}
              title={pretty(d) + ' · ' + count + '/2 lượt'}
            >
              <small>{d === today ? 'Nay' : short[wd(d)]}</small>
              <span className={'paw' + count}>
                {count === 2 ? (
                  <Heart size={15} fill="currentColor" />
                ) : count === 1 ? (
                  '½'
                ) : (
                  Number(d.slice(-2))
                )}
              </span>
            </div>
          )
        })}
      </section>
    </Dialog>
  )
}
