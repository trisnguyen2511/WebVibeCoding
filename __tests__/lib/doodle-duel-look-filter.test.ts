import { cameraAngles } from '@/lib/games/doodle-duel/ar-view'
import {
  adaptiveTau,
  blend,
  GYRO_LOOK,
  GYRO_LOOK_REDUCED_MOTION,
  LookFilter,
  LookFilterParams,
  softClamp,
} from '@/lib/games/doodle-duel/look-filter'

/** Small seeded RNG so the jitter is reproducible. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

interface Sim {
  /** Output samples: time (ms) and look offset (deg). */
  out: { t: number; yaw: number; pitch: number }[]
}

/**
 * Drive the filter like the game does: sensor events at `sensorHz`, rendered
 * frames at `fps`, interleaved by timestamp. `truth(t)` is the real heading.
 */
function simulate(
  truth: (t: number) => { yaw: number; pitch: number },
  durationMs: number,
  opts: {
    fps?: number
    sensorHz?: number
    params?: LookFilterParams
    noise?: (t: number) => { yaw: number; pitch: number }
  } = {}
): Sim {
  const frameDt = 1000 / (opts.fps ?? 60)
  const sensorDt = 1000 / (opts.sensorHz ?? 60)
  const f = new LookFilter(opts.params ?? GYRO_LOOK)
  const out: Sim['out'] = []
  let k = 0
  let lastFrame = 0
  // Integer-indexed clocks so sensor and frame timestamps never drift apart.
  for (let j = 1; j * frameDt <= durationMs + 1e-9; j++) {
    const t = j * frameDt
    while (k * sensorDt <= t + 1e-6) {
      const ts = k * sensorDt
      const tr = truth(ts)
      const n = opts.noise ? opts.noise(ts) : { yaw: 0, pitch: 0 }
      f.push({ yaw: tr.yaw + n.yaw, pitch: tr.pitch + n.pitch }, ts)
      k++
    }
    const o = f.step(t - lastFrame)
    lastFrame = t
    if (o) out.push({ t, ...o })
  }
  return { out }
}

const rms = (xs: number[]) => Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / xs.length)

/** Linear interpolation of a simulated run at time t. */
function yawAt(sim: Sim, t: number): number {
  const i = sim.out.findIndex((o) => o.t >= t)
  if (i < 0) return sim.out[sim.out.length - 1].yaw
  if (i === 0) return sim.out[0].yaw
  const a = sim.out[i - 1]
  const b = sim.out[i]
  return a.yaw + ((b.yaw - a.yaw) * (t - a.t)) / (b.t - a.t)
}

/** A brisk deliberate 90° turn: smooth ramp from 0 to 90° over 300 ms, starting at t=200. */
const TURN_END = 500
const turn = (t: number) => {
  const u = Math.max(0, Math.min(1, (t - 200) / 300))
  return { yaw: 90 * (u * u * (3 - 2 * u)), pitch: 0 }
}
/** Limits opened up so the soft clamp doesn't hide the filter response. */
const OPEN: LookFilterParams = { ...GYRO_LOOK, yawLimitDeg: 720, pitchLimitDeg: 720 }

/** Hold still at `yaw` for n frames of 16 ms, feeding a sample each frame. */
function hold(f: LookFilter, yaw: number, pitch: number, n: number, t0: number) {
  let t = t0
  let o = f.step(0)
  for (let i = 0; i < n; i++) {
    t += 16
    f.push({ yaw, pitch }, t)
    o = f.step(16)
  }
  return { t, o }
}

describe('doodle-duel look filter — maths helpers', () => {
  it('blend is the exact first-order factor and frame-rate independent', () => {
    expect(blend(0, 100)).toBe(0)
    expect(blend(16, 0)).toBe(1)
    // Two 8 ms steps == one 16 ms step.
    expect(1 - (1 - blend(8, 100)) ** 2).toBeCloseTo(blend(16, 100), 10)
  })

  it('softClamp is linear in the middle, smooth at the knee and never exceeds the limit', () => {
    expect(softClamp(10, 50, 12)).toBe(10)
    expect(softClamp(-38, 50, 12)).toBe(-38)
    expect(softClamp(70, 50, 12)).toBeLessThan(50)
    expect(softClamp(70, 50, 12)).toBeGreaterThan(softClamp(55, 50, 12))
    expect(softClamp(1e6, 50, 12)).toBeCloseTo(50, 5)
    expect(softClamp(-1e6, 50, 12)).toBeCloseTo(-50, 5)
    expect(softClamp(38.001, 50, 12) - softClamp(37.999, 50, 12)).toBeCloseTo(0.002, 4)
  })

  it('adaptiveTau is long when still and short on a turn', () => {
    expect(adaptiveTau(0, GYRO_LOOK)).toBe(GYRO_LOOK.steadyTauMs)
    expect(adaptiveTau(30, GYRO_LOOK)).toBeCloseTo(GYRO_LOOK.turnTauMs, 6)
    expect(adaptiveTau(2, GYRO_LOOK)).toBeLessThan(GYRO_LOOK.steadyTauMs)
    expect(adaptiveTau(2, GYRO_LOOK)).toBeGreaterThan(GYRO_LOOK.turnTauMs)
  })

  it('reduced-motion tuning smooths harder', () => {
    expect(GYRO_LOOK_REDUCED_MOTION.steadyTauMs).toBeGreaterThan(GYRO_LOOK.steadyTauMs)
    expect(GYRO_LOOK_REDUCED_MOTION.turnTauMs).toBeGreaterThan(GYRO_LOOK.turnTauMs)
  })
})

describe('doodle-duel look filter — stabilisation', () => {
  it('returns nothing until the first sensor sample, then starts centred', () => {
    const f = new LookFilter()
    expect(f.ready).toBe(false)
    expect(f.step(16)).toBeNull()
    f.push({ yaw: 123, pitch: 4 }, 0)
    expect(f.ready).toBe(true)
    const o = f.step(16)
    expect(o?.yaw).toBeCloseTo(0, 6)
    expect(o?.pitch).toBeCloseTo(0, 6)
  })

  it('reduces ±2° hand tremor at 60 Hz by at least 80% on a steady hold', () => {
    const r = rng(7)
    const rawYaw: number[] = []
    const noise = () => {
      const n = { yaw: (r() * 2 - 1) * 2, pitch: (r() * 2 - 1) * 2 }
      rawYaw.push(n.yaw)
      return n
    }
    const sim = simulate(() => ({ yaw: 0, pitch: 0 }), 4000, { noise })
    // Skip the first second (the first sample is itself noisy and becomes the anchor).
    const settled = sim.out.filter((o) => o.t > 1000)
    const meanY = settled.reduce((s, o) => s + o.yaw, 0) / settled.length
    const reduction = 1 - rms(settled.map((o) => o.yaw - meanY)) / rms(rawYaw)
    expect(reduction).toBeGreaterThanOrEqual(0.8)
    // And the frame-to-frame shiver (what you actually see) is tiny.
    const steps = settled.slice(1).map((o, i) => Math.abs(o.yaw - settled[i].yaw))
    expect(Math.max(...steps)).toBeLessThan(0.35)
  })

  it('tracks a brisk 90° turn: within 2° by 150 ms after the turn ends, no overshoot', () => {
    const sim = simulate(turn, 1500, { params: OPEN })
    expect(Math.abs(90 - yawAt(sim, TURN_END + 150))).toBeLessThan(2)
    expect(Math.max(...sim.out.map((o) => o.yaw)) - 90).toBeLessThan(2)
    expect(Math.abs(90 - sim.out[sim.out.length - 1].yaw)).toBeLessThan(0.5)
  })

  it('gives the same motion at 30, 60 and 120 fps', () => {
    const runs = [30, 60, 120].map((fps) => simulate(turn, 1200, { fps, params: OPEN }))
    // Mid-turn (up to 450°/s) the runs differ by less than one 30 fps frame of
    // time shift — the frame itself, not the filter, is the only difference.
    const crossing = (s: Sim, deg: number) => {
      const i = s.out.findIndex((o) => o.yaw >= deg)
      const p = s.out[i - 1]
      const q = s.out[i]
      return p.t + ((deg - p.yaw) * (q.t - p.t)) / (q.yaw - p.yaw)
    }
    for (const deg of [10, 45, 80, 88]) {
      const ts = runs.map((s) => crossing(s, deg))
      expect(Math.max(...ts) - Math.min(...ts)).toBeLessThan(20)
    }
    for (let t = 100; t <= 1150; t += 50) {
      const v = runs.map((s) => yawAt(s, t))
      expect(Math.max(...v) - Math.min(...v)).toBeLessThan(t > 700 ? 0.1 : 6)
    }
  })

  it('crossing the ±180° heading seam does not spin the view', () => {
    const headings = [178, 178.5, 179, 179.5, -179.8, -179.2, -178.6, -178]
    const f = new LookFilter(OPEN)
    let t = 0
    let maxAbs = 0
    for (const h of headings) {
      f.push({ yaw: h, pitch: 0 }, t)
      maxAbs = Math.max(maxAbs, Math.abs(f.step(16)?.yaw ?? 0))
      t += 16
    }
    for (let i = 0; i < 150; i++) {
      f.push({ yaw: -178, pitch: 0 }, t)
      maxAbs = Math.max(maxAbs, Math.abs(f.step(16)?.yaw ?? 0))
      t += 16
    }
    expect(maxAbs).toBeLessThan(4.5)
    expect(f.step(16)?.yaw).toBeCloseTo(4, 0)
  })

  it('359° → 1° wraps the short way too', () => {
    const f = new LookFilter(OPEN)
    f.push({ yaw: 359, pitch: 0 }, 0)
    let t = 0
    let o = f.step(16)
    for (let i = 0; i < 150; i++) {
      t += 16
      f.push({ yaw: 1, pitch: 0 }, t)
      o = f.step(16)
      expect(Math.abs(o?.yaw ?? 0)).toBeLessThan(2.5)
    }
    expect(o?.yaw).toBeCloseTo(2, 0)
  })

  it('a single glitch sample barely moves the view', () => {
    const f = new LookFilter(OPEN)
    let t = 0
    let maxAbs = 0
    for (let i = 0; i < 120; i++) {
      f.push({ yaw: i === 60 ? 40 : 0, pitch: 0 }, t)
      maxAbs = Math.max(maxAbs, Math.abs(f.step(16.7)?.yaw ?? 0))
      t += 16.7
    }
    expect(maxAbs).toBeLessThan(5)
  })

  it('holds the heading when looking straight up or down (where it is undefined)', () => {
    const f = new LookFilter(OPEN)
    f.push({ yaw: 10, pitch: 0 }, 0)
    let t = 0
    for (let i = 0; i < 80; i++) {
      t += 16
      f.push({ yaw: i % 2 ? 170 : -120, pitch: 85 }, t)
      f.step(16)
    }
    const o = f.step(16)
    expect(Math.abs(o?.yaw ?? 99)).toBeLessThan(0.5)
    expect(o?.pitch).toBeGreaterThan(80)
  })

  it('soft-clamps the look offset at the yaw / pitch limits', () => {
    const f = new LookFilter()
    f.push({ yaw: 0, pitch: 0 }, 0)
    let t = 0
    let o = f.step(16)
    for (let i = 0; i < 200; i++) {
      t += 16
      f.push({ yaw: Math.min(120, i * 2), pitch: Math.min(80, i * 2) }, t)
      o = f.step(16)
      expect(Math.abs(o?.yaw ?? 0)).toBeLessThanOrEqual(GYRO_LOOK.yawLimitDeg)
      expect(Math.abs(o?.pitch ?? 0)).toBeLessThanOrEqual(GYRO_LOOK.pitchLimitDeg)
    }
    expect(o?.yaw).toBeGreaterThan(GYRO_LOOK.yawLimitDeg - 1)
  })

  it('recentring glides back to straight ahead instead of snapping', () => {
    const f = new LookFilter(OPEN)
    f.push({ yaw: 0, pitch: 0 }, 0)
    const held = hold(f, 30, 10, 150, 0)
    expect(held.o?.yaw).toBeCloseTo(30, 0)
    f.recentre()
    f.push({ yaw: 30, pitch: 10 }, held.t + 16)
    const first = f.step(16)
    // First frame after recentring moves only a little…
    expect(Math.abs((held.o?.yaw ?? 0) - (first?.yaw ?? 0))).toBeLessThan(4)
    // …and it ends straight ahead.
    const end = hold(f, 30, 10, 150, held.t + 16)
    expect(Math.abs(end.o?.yaw ?? 99)).toBeLessThan(0.2)
    expect(Math.abs(end.o?.pitch ?? 99)).toBeLessThan(0.2)
  })

  it('recentring across the heading seam takes the short way round', () => {
    const f = new LookFilter(OPEN)
    f.push({ yaw: 170, pitch: 0 }, 0)
    const held = hold(f, -170, 0, 150, 0)
    f.recentre()
    let maxAbs = 0
    let t = held.t
    for (let i = 0; i < 150; i++) {
      t += 16
      f.push({ yaw: -170, pitch: 0 }, t)
      maxAbs = Math.max(maxAbs, Math.abs(f.step(16)?.yaw ?? 0))
    }
    expect(maxAbs).toBeLessThan(21)
  })

  it('ignores non-finite sensor readings', () => {
    const f = new LookFilter()
    f.push({ yaw: Number.NaN, pitch: 0 }, 0)
    expect(f.ready).toBe(false)
    f.push({ yaw: 5, pitch: 0 }, 0)
    f.push({ yaw: Number.POSITIVE_INFINITY, pitch: 0 }, 16)
    expect(Number.isFinite(f.step(16)?.yaw ?? Number.NaN)).toBe(true)
  })
})

describe('doodle-duel cameraAngles — continuity through the phone-upright pose', () => {
  it('is continuous as beta crosses 90° (where alpha/gamma swap roles)', () => {
    // Upright phone = W3C gimbal lock: alpha and gamma turn about the same
    // axis, so (30, 90, 10) and (40, 90, 0) are the same pose — so must the camera be.
    const a = cameraAngles(30, 90, 10)
    const b = cameraAngles(40, 90, 0)
    expect(a.yaw).toBeCloseTo(b.yaw, 6)
    expect(a.pitch).toBeCloseTo(b.pitch, 6)
    // Tilting through upright changes pitch smoothly and leaves the heading alone.
    const lo = cameraAngles(30, 89.9, 10)
    const hi = cameraAngles(30, 90.1, 10)
    expect(Math.abs(lo.yaw - hi.yaw)).toBeLessThan(0.01)
    expect(Math.abs(lo.pitch - hi.pitch)).toBeLessThan(0.25)
  })
})
