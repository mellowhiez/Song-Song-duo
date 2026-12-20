import { useState, useId, useRef, useLayoutEffect, type KeyboardEvent } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { icons } from './ui.tsx'
import { types, type Entry } from './engine.ts'
import './activity.css'

export function ActivityField({
  value,
  color,
  patch,
}: {
  value: Entry
  color: number
  patch: (changes: Partial<Entry>) => void
}) {
  const id = useId()
  const [active, highlight] = useState<number | null>(null)
  const field = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const shown = active !== null
  const Icon = icons[value.kind] ?? icons[0]
  function close() {
    highlight(null)
    trigger.current?.focus({ preventScroll: true })
  }
  function choose(kind: number) {
    patch({
      kind,
      title: !value.title.trim() || value.title === types[value.kind] ? types[kind] : value.title,
    })
    close()
  }
  useLayoutEffect(() => {
    if (!shown) return
    const box = menu.current!
    const sheet = box.closest('.sheetMain')
    if (sheet) {
      const margin = sheet.getBoundingClientRect()
      const bounds = box.getBoundingClientRect()
      const space = margin.height - trigger.current!.offsetHeight - 24
      box.style.maxHeight = Math.max(94, space) + 'px'
      const scroll = Math.min(bounds.bottom, bounds.top + Math.max(94, space)) - margin.bottom + 8
      if (scroll > 0) sheet.scrollTop += scroll
    }
    const dismiss = (ev: Event) => {
      if (!field.current?.contains(ev.target as Node)) highlight(null)
    }
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss, true)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss, true)
    }
  }, [shown])
  useLayoutEffect(() => {
    if (active === null) return
    const option = menu.current?.querySelectorAll('button')[active]
    if (option) {
      option.focus({ preventScroll: true })
      option.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [active])
  function move(e: KeyboardEvent) {
    if (e.key === 'Escape' && shown) {
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    }
    if (e.key === 'Tab' && shown) {
      close()
      return
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const last = icons.length - 1
    if (e.key === 'Home') highlight(0)
    else if (e.key === 'End') highlight(last)
    else if (active === null) highlight(value.kind)
    else {
      const step = e.key === 'ArrowUp' ? -2 : e.key === 'ArrowDown' ? 2 : e.key === 'ArrowLeft' ? -1 : 1
      highlight((active + step + icons.length) % icons.length)
    }
  }
  return (
    <div className={'group titleInput activityField tone-' + color}>
      <div ref={field} className="activityAnchor" onKeyDown={move}>
        <button
          ref={trigger}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={shown}
          aria-controls={shown ? id : undefined}
          aria-label={'Chọn biểu tượng hoạt động · ' + types[value.kind]}
          title="Chọn biểu tượng hoạt động"
          className="eventIcon"
          onClick={() => (shown ? close() : highlight(value.kind))}
        >
          <Icon key={value.kind} size={22} />
          <ChevronDown size={15} />
        </button>
        {shown && (
          <div className="activityList" id={id} ref={menu} role="listbox" aria-label="Biểu tượng hoạt động">
            {icons.map((Item, index) => (
              <button
                key={types[index]}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === value.kind}
                onClick={() => choose(index)}
              >
                <Item size={19} />
                <span>{types[index]}</span>
                {index === value.kind && <Check size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <input
        aria-label="Tên hoạt động"
        maxLength={80}
        placeholder="Tên hoạt động"
        value={value.title}
        onChange={(e) => patch({ title: e.target.value })}
      />
    </div>
  )
}
