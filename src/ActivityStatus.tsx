import { Check, X, Clock3, Radio, Trash2, RotateCcw, CircleOff } from 'lucide-react'
import { type ActivityPhase, type Hit, pretty, rangeText } from './engine.ts'
import { Dialog } from './ui.tsx'
import { productive } from './focus.ts'

export const phaseLabel = {
  upcoming: 'Sắp diễn ra',
  active: 'Đang diễn ra',
  done: 'Đã hoàn thành',
  cancelled: 'Đã hủy',
}
export function StatusMark({ phase }: { phase: ActivityPhase }) {
  if (phase !== 'done' && phase !== 'cancelled') return null
  const Mark = phase === 'done' ? Check : X
  return <Mark className={'statusMark ' + phase} size={15} strokeWidth={3.25} aria-hidden="true" />
}
export function StatusLabel({ phase }: { phase: ActivityPhase }) {
  return (
    <span className={'statusLabel ' + phase}>
      {phase === 'upcoming' ? (
        <Clock3 size={16} />
      ) : phase === 'active' ? (
        <Radio size={17} />
      ) : (
        <StatusMark phase={phase} />
      )}
      {phaseLabel[phase]}
    </span>
  )
}

export function CancelSheet({
  hit,
  name,
  phase,
  busy,
  mayChange,
  error,
  back,
  remove,
  change,
}: {
  hit: Hit
  name: string
  phase: ActivityPhase
  busy: boolean
  mayChange: boolean
  error: string
  back: () => void
  remove: () => void
  change: (cancel: boolean) => void
}) {
  const restore = phase === 'cancelled'
  return (
    <Dialog
      title={restore ? 'Buổi đã hủy' : 'Hủy buổi này?'}
      locked={busy}
      close={back}
      foot={
        <>
          {restore ? (
            <button className="soft destructive" aria-label="Xóa lịch" disabled={busy} onClick={remove}>
              <Trash2 size={18} />
            </button>
          ) : (
            <button className="soft grow" disabled={busy} onClick={back}>
              Quay lại
            </button>
          )}
          {mayChange && (
            <button
              disabled={busy}
              className={(restore ? 'primary' : 'danger') + ' grow'}
              onClick={() => change(!restore)}
            >
              {restore ? <RotateCcw size={16} /> : <CircleOff size={16} />}
              {busy ? 'Đang lưu…' : restore ? 'Khôi phục' : 'Xác nhận hủy'}
            </button>
          )}
        </>
      }
    >
      <div className="cancelSummary">
        <StatusLabel phase={phase} />
        <strong>{hit.e.title}</strong>
        <span>
          {pretty(hit.day)} · {rangeText(hit.e)} · {hit.lane === 'both' ? 'Cả hai' : name}
        </span>
      </div>
      {restore ? (
        <>
          <p>Buổi này không tính coin và không gửi nhắc lịch.</p>
          {hit.e.note && <p className="longText muted">{hit.e.note}</p>}
        </>
      ) : (
        <>
          <p>
            {hit.lane === 'both' ? 'Buổi này sẽ bị hủy cho cả hai.' : 'Chỉ hủy buổi này của bạn.'}{' '}
            {hit.e.days.length > 0 ? 'Các buổi lặp khác vẫn giữ nguyên.' : ''}
          </p>
          {productive(hit.e.kind) && (
            <p className="cancelImpact">
              Bạn sẽ mất toàn bộ coin và phút đã tích lũy từ buổi này. Thời gian Deep Focus và các buổi khác
              vẫn được tính.
            </p>
          )}
          {hit.e.remindBefore && phase === 'upcoming' && (
            <p className="muted small">Lời nhắc cho buổi này cũng sẽ tắt.</p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </Dialog>
  )
}
