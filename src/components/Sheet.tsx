import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { DRAG_SLOP, SPRING, SPRING_THROWN, VelocityTracker, prefersReducedMotion, project, rubberband } from '../lib/physics'

type Props = {
  label: string
  /** 'card' sizes to its content; 'full' is a full-height modal with the page peeking behind. */
  variant?: 'card' | 'full'
  onClose: () => void
  /** Children get `close`, which animates the sheet away along the path it came in on, then calls onClose. */
  children: (close: () => void) => ReactNode
}

let openSheets = 0

/**
 * A bottom sheet that rises from the bottom edge and leaves the same way.
 * Grab the handle or the header to drag it: it tracks 1:1, resists past the top,
 * and on release projects the flick to decide whether to dismiss or settle back.
 * Any animation can be grabbed mid-flight.
 */
export default function Sheet({ label, variant = 'card', onClose, children }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const height = useRef(typeof window === 'undefined' ? 800 : window.innerHeight)
  const [startsReduced] = useState(prefersReducedMotion)
  const reduced = useRef(startsReduced)
  const y = useMotionValue(startsReduced ? 0 : 2000) // off-screen until measured
  const fade = useMotionValue(startsReduced ? 0 : 1)
  // The scrim follows the sheet's position, so dragging it down lightens the page behind in step
  const scrim = useTransform(() => Math.min(fade.get(), 1 - Math.min(1, Math.max(0, y.get() / height.current))))
  const closing = useRef(0)
  const drag = useRef<{ id: number; startY: number; from: number; active: boolean } | null>(null)
  const tracker = useRef(new VelocityTracker())
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => { onCloseRef.current = onClose })

  useLayoutEffect(() => {
    if (panel.current) height.current = panel.current.offsetHeight
    if (reduced.current) { animate(fade, 1, { duration: 0.2 }); return }
    y.set(height.current + 24)
    animate(y, 0, SPRING)
  }, [y, fade])

  const close = useCallback((velocity = 0) => {
    const token = ++closing.current
    const done = () => { if (closing.current === token) onCloseRef.current() }
    if (reduced.current) { animate(fade, 0, { duration: 0.18 }).then(done); return }
    // Starts from wherever the sheet is right now and keeps the finger's speed
    animate(y, height.current + 24, { ...SPRING, duration: 0.36, velocity }).then(done)
  }, [y, fade])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    openSheets++
    document.documentElement.classList.add('sheet-open')
    panel.current?.focus({ preventScroll: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      if (--openSheets === 0) document.documentElement.classList.remove('sheet-open')
    }
  }, [close])

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const t = e.target as Element
    if (!t.closest('[data-grab]') || t.closest('input, select, textarea')) return
    if (e.button !== 0) return
    closing.current++ // grabbing a sheet that is closing cancels the close
    y.stop()
    drag.current = { id: e.pointerId, startY: e.clientY, from: y.get(), active: false }
    tracker.current.reset()
    tracker.current.add(e.timeStamp, e.clientY)
  }
  // Follows the finger 1:1 once it has moved past the slop; resists above the resting position
  const follow = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return false
    tracker.current.add(e.timeStamp, e.clientY)
    if (!d.active) {
      if (Math.abs(e.clientY - d.startY) < DRAG_SLOP) return false
      d.active = true
      d.startY = e.clientY // track 1:1 from here, no jump
      if (e.type === 'pointermove') panel.current?.setPointerCapture(e.pointerId)
    }
    const raw = d.from + (e.clientY - d.startY)
    y.set(raw < 0 ? rubberband(raw, height.current) : raw)
    return true
  }
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => { follow(e) }
  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (e.type === 'pointerup') follow(e) // the release point counts too
    drag.current = null
    if (!d.active) return
    const v = tracker.current.velocity()
    const resting = y.get() + project(v)
    if (resting > height.current * 0.45 || (v > 900 && y.get() > 0)) close(v)
    else animate(y, 0, { ...(Math.abs(v) > 300 ? SPRING_THROWN : SPRING), velocity: v })
  }

  return (
    <div className="sheet-root" role="presentation">
      <motion.div className="sheetBg" style={{ opacity: scrim }} onClick={() => close()} aria-hidden="true" />
      <motion.div ref={panel} className={'sheet ' + variant} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
        style={{ y, opacity: fade }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <div className="grabber" data-grab aria-hidden="true"><span /></div>
        {children(() => close())}
      </motion.div>
    </div>
  )
}
