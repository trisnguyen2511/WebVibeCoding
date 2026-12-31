'use client'
import { useEffect, useRef } from 'react'

// A short fireworks show on a canvas laid over the page. Only the app's own violet and white: on the dark
// theme the sparks are light and add up where they cross; on the light theme white would vanish, so the same
// hue goes darker instead.
const DARK = ['#A78BFA', '#7C3AED', '#FFFFFF', '#EDE9FE']
const LIGHT = ['#7C3AED', '#5B21B6', '#A78BFA', '#4C1D95']

/** Seconds from the start at which a rocket leaves the ground; the last three go up together. */
const LAUNCHES = [0, 0.45, 1.05, 1.6, 2.3, 2.85, 3.5, 4.3, 4.42, 4.55]
/** Nothing is drawn after this many seconds, whatever is still in the air. */
const HARD_STOP = 8

interface Rocket { x: number; drift: number; from: number; to: number; start: number; rise: number; color: number; big: boolean; burst: boolean; px: number; py: number }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; ttl: number; size: number; color: number; glitter: boolean }

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/**
 * Runs the show on `canvas` and calls `onEnd` once when it is over or the tab is hidden.
 * Returns a function that stops it at once without calling `onEnd`.
 */
export function runFireworks(canvas: HTMLCanvasElement, onEnd: () => void): () => void {
  const context = canvas.getContext('2d')
  if (!context) { onEnd(); return () => {} }
  const ctx: CanvasRenderingContext2D = context
  const light = document.documentElement.getAttribute('data-theme') === 'light'
  const palette = light ? LIGHT : DARK
  let [w, h, small] = [0, 0, false]
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    w = window.innerWidth
    h = window.innerHeight
    small = w < 640
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()

  // A phone gets fewer sparks, and a burst that would go over the limit is thinned instead.
  const maxSparks = small ? 360 : 560
  const rockets: Rocket[] = LAUNCHES.map((start, i) => {
    const big = i >= LAUNCHES.length - 3
    // Spread across the width, never twice in the same place in a row.
    const slot = big ? [0.24, 0.76, 0.5][i - (LAUNCHES.length - 3)] : [0.3, 0.7, 0.5, 0.2, 0.8, 0.42, 0.62][i % 7]
    return {
      x: (slot + rand(-0.06, 0.06)) * w, drift: rand(-14, 14), from: h + 12, to: h * rand(0.16, big ? 0.3 : 0.4),
      start, rise: rand(0.75, 0.95), color: i % palette.length, big, burst: false, px: NaN, py: NaN,
    }
  })
  let sparks: Spark[] = []

  function explode(r: Rocket, x: number, y: number) {
    const reach = Math.max(210, Math.min(Math.min(w, h) * 0.62, 470)) * (r.big ? 1.12 : rand(0.8, 1))
    const count = Math.min(Math.round((small ? 54 : 78) * (r.big ? 1.2 : 1)), maxSparks - sparks.length)
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2)
      // Most sparks ride the outer shell, a few fill the inside.
      const speed = reach * (Math.random() < 0.72 ? rand(0.86, 1) : rand(0.25, 0.75))
      const glitter = Math.random() < 0.22
      sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, ttl: rand(1.25, r.big ? 2.3 : 1.9),
        size: rand(1.1, 2.1) * (small ? 1 : 1.15) * (light ? 1.2 : 1), glitter,
        color: glitter ? (light ? 3 : 2) : Math.random() < 0.8 ? r.color : (r.color + 1) % palette.length,
      })
    }
    // The flash at the heart of the burst; it fades with the trails.
    const glow = ctx.createRadialGradient(x, y, 0, x, y, reach * 0.3)
    glow.addColorStop(0, light ? 'rgba(124,58,237,0.28)' : 'rgba(255,255,255,0.55)')
    glow.addColorStop(0.4, light ? 'rgba(124,58,237,0.1)' : 'rgba(167,139,250,0.22)')
    glow.addColorStop(1, 'rgba(124,58,237,0)')
    ctx.globalAlpha = 1
    ctx.fillStyle = glow
    ctx.fillRect(x - reach * 0.3, y - reach * 0.3, reach * 0.6, reach * 0.6)
  }

  let frame = 0
  let over = false
  let began = 0
  let last = 0

  function stop() {
    if (over) return
    over = true
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', onHide)
  }
  function end() { if (!over) { stop(); onEnd() } }
  function onHide() { if (document.hidden) end() }

  function tick(now: number) {
    if (over) return
    if (!began) { began = now; last = now }
    const t = (now - began) / 1000
    // A long gap (a stalled frame) must not throw the sparks across the screen.
    const dt = Math.min((now - last) / 1000, 0.034)
    last = now

    // Everything already drawn fades a little: that is what leaves the trails. The step is capped like the
    // sparks' own, so a slow phone keeps its tails instead of showing bare dots.
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = 1
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 9.5)})`
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = light ? 'source-over' : 'lighter'
    ctx.lineCap = 'round'

    let waiting = false
    for (const r of rockets) {
      if (r.burst) continue
      waiting = true
      const p = (t - r.start) / r.rise
      if (p < 0) continue
      const eased = 1 - (1 - Math.min(p, 1)) * (1 - Math.min(p, 1))
      const x = r.x + r.drift * eased
      const y = r.from + (r.to - r.from) * eased
      if (p >= 1) { r.burst = true; explode(r, x, y); continue }
      // Drawn from where it was to where it is, so the tail stays unbroken at any frame rate.
      ctx.globalAlpha = 0.85
      ctx.strokeStyle = palette[light ? 0 : 3]
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(r.px === r.px ? r.px : x, r.py === r.py ? r.py : y)
      ctx.lineTo(x, y)
      ctx.stroke()
      r.px = x
      r.py = y
    }

    const drag = Math.exp(-2.3 * dt)
    const alive: Spark[] = []
    for (const s of sparks) {
      s.age += dt
      if (s.age >= s.ttl) continue
      s.vx *= drag
      s.vy = s.vy * drag + 130 * dt
      const [px, py] = [s.x, s.y]
      s.x += s.vx * dt
      s.y += s.vy * dt
      const left = 1 - s.age / s.ttl
      // Glitter flickers as it dies.
      const flicker = s.glitter && left < 0.55 && Math.random() < 0.45 ? 0.25 : 1
      ctx.globalAlpha = Math.min(1, left * 1.6) * flicker
      ctx.strokeStyle = palette[s.color]
      ctx.lineWidth = s.size * (1.1 + 0.9 * left)
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(s.x, s.y)
      ctx.stroke()
      alive.push(s)
    }
    sparks = alive

    if ((!waiting && sparks.length === 0) || t >= HARD_STOP) { end(); return }
    frame = requestAnimationFrame(tick)
  }

  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', onHide)
  if (document.hidden) { end(); return stop }
  frame = requestAnimationFrame(tick)
  return stop
}

/** The canvas for one show. It sits above the page, lets every tap through, and asks to be removed when done. */
export function Fireworks({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    return runFireworks(canvas, () => done.current())
  }, [])
  return <canvas ref={ref} aria-hidden data-season-fireworks className="pointer-events-none fixed inset-0 z-50 h-full w-full" />
}
