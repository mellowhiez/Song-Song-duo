import { useLayoutEffect, useRef, type ReactNode, type CSSProperties } from 'react'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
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
import type { Book } from './engine.ts'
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
// Keep the last approved screen in the native modal layer until its exit ends.
// Switching screens inside an open dialog still replaces the contents immediately.
export function DialogPresence({ open, children }: { open: boolean; children: ReactNode }) {
  return <AnimatePresence>{open && <>{children}</>}</AnimatePresence>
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
  const present = useIsPresent()
  const reduced = useReducedMotion()
  const bottom = matchMedia('(max-width: 540px)').matches
  const resting = { opacity: 1, y: bottom ? '0%' : 0, scale: 1 }
  const dismiss = () => {
    if (present && !locked) close()
  }
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <motion.dialog
      ref={ref}
      initial={reduced ? false : bottom ? { y: '78%', opacity: 0.5 } : { y: 15, scale: 0.96, opacity: 0 }}
      animate={resting}
      transition={{ duration: bottom ? 0.3 : 0.25, ease: [0.2, 0.86, 0.3, 1] }}
      exit={{
        opacity: 0,
        y: reduced ? resting.y : bottom ? '100%' : 16,
        scale: reduced || bottom ? 1 : 0.96,
        transition: { duration: reduced ? 0 : bottom ? 0.25 : 0.19, ease: [0.38, 0, 0.82, 0.58] },
      }}
      data-closing={!present}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss()
      }}
      className={className}
    >
      <div className="sheet" inert={!present}>
        <div className="sheetHead">
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng" className="round" onClick={dismiss} disabled={locked}>
            <X size={20} />
          </button>
        </div>
        <div className="sheetMain">{children}</div>
        {foot && <div className="sheetFoot">{foot}</div>}
      </div>
    </motion.dialog>
  )
}
export type Css = CSSProperties & Record<'--hour' | '--num', string | number>
export function Dot({ book }: { book: Book }) {
  return <span className={'bullet tone-' + book.color} />
}
