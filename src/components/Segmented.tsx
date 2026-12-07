import { useId, type KeyboardEvent } from 'react'
import { motion } from 'motion/react'
import { SPRING } from '../lib/physics'

type Option<T> = { value: T; label: string }

/** iOS-style segmented control. The raised thumb springs to the chosen option. */
export default function Segmented<T extends string | number>({ options, value, onChange, label, small }: {
  options: Option<T>[]; value: T; onChange: (v: T) => void; label: string; small?: boolean
}) {
  const id = useId()
  const i = options.findIndex(o => o.value === value)
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = options[(i + step + options.length) % options.length]
    onChange(next.value)
    ;(e.currentTarget.querySelectorAll('button')[options.indexOf(next)] as HTMLButtonElement | undefined)?.focus()
  }
  return (
    <div className={'seg' + (small ? ' small' : '')} role="radiogroup" aria-label={label} onKeyDown={onKey}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(o => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)}>
          {o.value === value && <motion.span className="seg-thumb" layoutId={id} transition={SPRING} />}
          <span className="seg-label">{o.label}</span>
        </button>
      ))}
    </div>
  )
}
