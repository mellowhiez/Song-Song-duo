import { useEffect, useRef, type ReactNode, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import {
  X,
  Coffee,
  BriefcaseBusiness,
  Dumbbell,
  BookOpen,
  Utensils,
  BedDouble,
  Heart,
  Clapperboard,
  Car,
  CalendarDays,
  Cat,
  Dog,
  Rabbit,
  Bird,
  Flower2,
  Smile,
} from 'lucide-react'
import { type Book, type Lane } from './engine.ts'
export const icons = [
  BriefcaseBusiness,
  Dumbbell,
  BookOpen,
  Utensils,
  Coffee,
  Heart,
  Clapperboard,
  Car,
  CalendarDays,
  BedDouble,
]
export const faces = [Cat, Dog, Rabbit, Bird, Flower2, Smile]
export function Avatar({ book }: { book: Book }) {
  const Face = faces[book.avatar]
  return (
    <span className={'avatar tone-' + book.color}>
      <Face size={22} />
    </span>
  )
}
export function Brand() {
  return (
    <div className="brand">
      <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
        <g transform="rotate(19 20 20)">
          <rect x="7.8" y="4" width="10.5" height="29" rx="5.25" fill="#4c72ed" />
          <rect x="21.7" y="7" width="10.5" height="29" rx="5.25" fill="#ff8973" />
        </g>
      </svg>
      Song song
    </div>
  )
}
export function Seg({
  options,
  value,
  onChange,
  id,
}: {
  options: [string, ReactNode][]
  value: string
  onChange: (s: any) => void
  id: string
}) {
  return (
    <div className="seg" role="group">
      {options.map(([k, v]) => (
        <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>
          {k === value && (
            <motion.i transition={{ type: 'spring', bounce: 0.1, duration: 0.29 }} layoutId={id} />
          )}
          <span>{v}</span>
        </button>
      ))}
    </div>
  )
}
export function Dialog({
  title,
  close,
  children,
  foot,
  className = '',
  locked = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  foot?: ReactNode
  className?: string
  locked?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !locked) close()
      }}
      className={className}
    >
      <div className="sheet">
        <div className="sheetHead">
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng" className="round" onClick={close} disabled={locked}>
            <X size={20} />
          </button>
        </div>
        <div className="sheetMain">{children}</div>
        {foot && <div className="sheetFoot">{foot}</div>}
      </div>
    </dialog>
  )
}
export type Css = CSSProperties & Record<'--hour' | '--num', string | number>
export function Dot({ book }: { book: Book }) {
  return <span className={'bullet tone-' + book.color} />
}
export function label(lane: Lane, b: Book) {
  return lane === 'both' ? 'Lịch chung' : b.name
}
