// Gesture physics shared by sheets and the calendar.
// Values follow Apple's "Designing Fluid Interfaces" (WWDC 2018), translated for Motion.

/** Where a flick will come to rest, using scroll-style exponential deceleration (px/s in, px out). */
export function project(velocity: number, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate)
}

/** Soft boundary: the further past the edge, the less the element follows. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  const sign = Math.sign(overshoot)
  const o = Math.abs(overshoot)
  return sign * ((o * dimension * constant) / (dimension + constant * o))
}

/** Movement before a press becomes a drag. Below this it is still a tap. */
export const DRAG_SLOP = 8

/** Critically damped: no overshoot. The default for anything that wasn't thrown. */
export const SPRING = { type: 'spring', bounce: 0, duration: 0.42 } as const
/** After a flick: same settle, no overshoot. The finger's velocity is handed off so it still feels thrown. */
export const SPRING_THROWN = { type: 'spring', bounce: 0, duration: 0.42 } as const

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A short, light tick on devices that support it (Android). Only for commits, never for every tap. */
export function tick() {
  if (!prefersReducedMotion()) navigator.vibrate?.(8)
}

/** Finger velocity from the last ~100ms of pointer samples (px/s). Stops count: a finger held still has no velocity. */
export class VelocityTracker {
  private s: { t: number; p: number }[] = []
  reset() { this.s = [] }
  add(t: number, p: number) {
    this.s.push({ t, p })
    while (this.s.length > 2 && t - this.s[0].t > 100) this.s.shift()
  }
  velocity() {
    if (this.s.length < 2) return 0
    const a = this.s[0], b = this.s[this.s.length - 1]
    const dt = (b.t - a.t) / 1000
    return dt > 0 ? (b.p - a.p) / dt : 0
  }
}
