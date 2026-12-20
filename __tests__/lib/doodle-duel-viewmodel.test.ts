// FPS-style held-item viewmodel (lib/games/doodle-duel/viewmodel.ts): the glove + item
// have an authored camera-fixed rest pose; the tracked wrist only nudges it.
import fixture from './fixtures/doodle-duel-fist-landmarks.json'
import { mapHandToScreen } from '@/lib/games/doodle-duel/camera-frame'
import { CameraModel, makeCamera, screenRay, screenToWorld, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { OneEuro, P3, PointSetFilter, easeFactor } from '@/lib/games/doodle-duel/filters'
import { GRIP_BASE, GripKind, HOLDS, HoldSpec, REF_PALM_M, STRING_HOLD, holdFor } from '@/lib/games/doodle-duel/grip'
import { HAND_BONES, TEMPLATE_ROLL, depthFromPalm, landmarksToWorld, placeTemplateHand, templateHand } from '@/lib/games/doodle-duel/hand-model'
import { Landmark, palmCenter, palmSize } from '@/lib/games/doodle-duel/hand-pose'
import { TOUCH_REST, handDistance } from '@/lib/games/doodle-duel/interaction'
import { portraitMetric } from '@/lib/games/doodle-duel/orientation'
import { Vec3, dist } from '@/lib/games/doodle-duel/vec'
import {
  Quat,
  VIEWMODEL,
  ViewAxes,
  ViewmodelClass,
  ViewmodelInput,
  ViewmodelOutput,
  ViewmodelState,
  aimAngles,
  blendItemPose,
  createAxisState,
  createItemPose,
  createViewmodelOutput,
  createViewmodelState,
  createSideLatch,
  eyeRayLocal,
  gloveJoints,
  measureSide,
  rayDelta,
  rayQuat,
  screenRayLocal,
  stepBowSlot,
  stepSideLatch,
  handQuat,
  liftedOrigin,
  mirrorQuat,
  palmOf,
  placeItem,
  quat,
  quatAngle,
  quatConj,
  quatFromBasis,
  quatFromRotVec,
  quatMul,
  resetViewmodel,
  restPose,
  rotVecOf,
  rotateVec,
  stepAxis,
  stepLostBlend,
  stepViewmodel,
  viewmodelClass,
} from '@/lib/games/doodle-duel/viewmodel'
import { FUSIONS, WEAPONS, Weapon } from '@/lib/games/doodle-duel/weapons'

const DEG = Math.PI / 180
const R2D = 180 / Math.PI
const ALL: Weapon[] = [...WEAPONS, ...FUSIONS]

// ── camera + synthetic hands ─────────────────────────────────

const SCREEN = { w: 390, h: 844 }
const cam: CameraModel = makeCamera(SCREEN.w, SCREEN.h)

function axesOf(c: CameraModel): ViewAxes {
  const f = screenRay(c, c.width / 2, c.height / 2)
  const rl = Math.hypot(f.z, f.x)
  const right = { x: -f.z / rl, y: 0, z: f.x / rl }
  const up = { x: right.y * f.z - right.z * f.y, y: right.z * f.x - right.x * f.z, z: right.x * f.y - right.y * f.x }
  return { right, up, back: { x: -f.x, y: -f.y, z: -f.z }, eye: { ...c.pos } }
}
const AX = axesOf(cam)
const Q_CAM = quatFromBasis(AX.right, AX.up, AX.back, quat())

/** Camera-local point → world. */
function toWorld(p: Vec3): Vec3 {
  const w = rotateVec(Q_CAM, p, { x: 0, y: 0, z: 0 })
  return { x: AX.eye.x + w.x, y: AX.eye.y + w.y, z: AX.eye.z + w.z }
}

/**
 * A gripping hand (template 'grab' pose, right or mirrored left) turned by a camera-local
 * rotation (roll about the view axis, pitch about camera right, yaw about camera up), with its
 * palm at camera-local (x, y, −0.5).
 */
function hand(roll: number, pitch: number, yaw: number, side: 1 | -1 = 1, at: Vec3 = { x: 0.12, y: -0.15, z: -0.5 }): Vec3[] {
  const q = quatMul(quatFromRotVec(0, 0, roll, quat()), quatMul(quatFromRotVec(0, yaw, 0, quat()), quatFromRotVec(pitch, 0, 0, quat()), quat()), quat())
  const t = templateHand('grab').map((j) => ({ x: j.x * side * 0.85, y: j.y * 0.85, z: j.z * 0.85 }))
  const c = { x: 0, y: 0, z: 0 }
  palmOf(t, c)
  return t.map((j) => {
    const r = rotateVec(q, { x: j.x - c.x, y: j.y - c.y, z: j.z - c.z }, { x: 0, y: 0, z: 0 })
    return toWorld({ x: at.x + r.x, y: at.y + r.y, z: at.z + r.z })
  })
}

function input(tracked: Vec3[] | null, dtMs: number, o: Partial<ViewmodelInput> = {}): ViewmodelInput {
  const palm = { x: 0, y: 0, z: 0 }
  const length = tracked ? palmOf(tracked, palm) : 0.0776
  if (!tracked) Object.assign(palm, toWorld({ x: 0.12, y: -0.15, z: -0.5 }))
  return { dtMs, cls: 'default', tracked, cam: AX, side: 1, palm, length, aim: null, reduced: false, ...o }
}

/** Roll / pitch / yaw (deg) of a camera-local rotation: rotation-vector components (z, x, y). */
function angles(q: Quat): { roll: number; pitch: number; yaw: number } {
  const v = rotVecOf(q, { x: 0, y: 0, z: 0 })
  return { roll: v.z * R2D, pitch: v.x * R2D, yaw: v.y * R2D }
}

/** Seeded RNG (mulberry32). */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Run a tracked-angle signal (deg, sampled at 30 Hz like the tracker) through the viewmodel at `fps`. */
function runSignal(sig: (tMs: number) => [number, number, number], ms: number, fps = 60, cls: ViewmodelClass = 'default', reduced = true): { t: number; out: ViewmodelOutput }[] {
  const s = createViewmodelState()
  const res: { t: number; out: ViewmodelOutput }[] = []
  const dt = 1000 / fps
  const n = Math.round((ms * fps) / 1000)
  for (let i = 0; i <= n; i++) {
    const t = (i * 1000) / fps
    const tt = Math.floor((t + 1e-6) / (1000 / 30)) * (1000 / 30) // the tracker's 30 Hz sample-and-hold
    const [r, p, y] = sig(tt)
    const out = stepViewmodel(s, input(hand(r * DEG, p * DEG, y * DEG), dt, { cls, reduced }), createViewmodelOutput())
    res.push({ t, out })
  }
  return res
}

// ── recorded MediaPipe landmarks through the real display pipeline ──

interface FixFrame {
  t: number
  roll: number
  lm: number[] | null
}
interface Fix {
  video: { w: number; h: number }
  clips: Record<string, { frames: FixFrame[] }>
}
const FIX = fixture as Fix

type LM = [number, number, number][]
function clipLm(name: string): { t: number; lm: LM | null }[] {
  return FIX.clips[name].frames.map((f) => ({ t: f.t, lm: f.lm ? Array.from({ length: 21 }, (_, j) => [f.lm![j * 3] / 1e4, f.lm![j * 3 + 1] / 1e4, f.lm![j * 3 + 2] / 1e4] as [number, number, number]) : null }))
}

/** Extra phone-like tracker noise: σ = level × frame width (x, y), 1.5× in z, AR(1) ρ 0.3 (seeded). */
function noisy(frames: { t: number; lm: LM | null }[], level: number, seed = 7) {
  if (level <= 0) return frames
  const R = rng(seed)
  const gauss = () => {
    let u = 0
    while (u === 0) u = R()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R())
  }
  const st = Array.from({ length: 21 }, () => [0, 0, 0])
  const b = Math.sqrt(1 - 0.09)
  const sy = (level * FIX.video.w) / FIX.video.h
  return frames.map((f) => {
    if (!f.lm) return f
    const lm = f.lm.map((p, j) => {
      const s = st[j]
      s[0] = 0.3 * s[0] + b * gauss()
      s[1] = 0.3 * s[1] + b * gauss()
      s[2] = 0.3 * s[2] + b * gauss()
      return [p[0] + s[0] * level, p[1] + s[1] * sy, p[2] + (j === 0 ? 0 : s[2] * 1.5 * level)] as [number, number, number]
    })
    return { ...f, lm }
  })
}

/** Same hand seen through a wider lens: `k` times as big in the picture. */
function shrink(frames: { t: number; lm: LM | null }[], k: number) {
  return frames.map((f) => {
    if (!f.lm) return f
    const c = [0, 5, 9, 13, 17].reduce((a, j) => [a[0] + f.lm![j][0] / 5, a[1] + f.lm![j][1] / 5], [0, 0])
    return { ...f, lm: f.lm.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, p[2] * k] as [number, number, number]) }
  })
}

/** Turn the recorded hand about the picture's vertical axis (85° ≈ a hammer fist, palm edge-on). */
function turnVertical(frames: { t: number; lm: LM | null }[], deg: number) {
  const a = deg * DEG
  return frames.map((f) => {
    if (!f.lm) return f
    const cx = [0, 5, 9, 13, 17].reduce((s, j) => s + f.lm![j][0] / 5, 0)
    const lm = f.lm.map((p) => [cx + (p[0] - cx) * Math.cos(a) + p[2] * Math.sin(a), p[1], -(p[0] - cx) * Math.sin(a) + p[2] * Math.cos(a)] as [number, number, number])
    return { ...f, lm: lm.map((p) => [p[0], p[1], p[2] - lm[0][2]] as [number, number, number]) }
  })
}

/** battle.tsx: mapHandToScreen → One-Euro → 22 ms display ease → landmarksToWorld (×0.8) → viewmodel at 60 fps. */
function runRecorded(frames: { t: number; lm: LM | null }[], lens = 1, onJoints?: (joints: Vec3[], t: number) => void): { t: number; q: Quat }[] {
  const lmF = new PointSetFilter()
  const dF = new OneEuro({ minCutoff: 1, beta: 4, dCutoff: 1 })
  let screen: P3[] | null = null
  let display: P3[] | null = null
  let depth = 0.5
  let palmNorm = 0.2
  const s = createViewmodelState()
  const out = createViewmodelOutput()
  const res: { t: number; q: Quat }[] = []
  const DT = 1000 / 60
  const T = frames.length * (1000 / 30)
  let fi = 0
  for (let t = 0; t < T; t += DT) {
    while (fi < frames.length && frames[fi].t <= t + 1e-6) {
      const fr = frames[fi++]
      if (!fr.lm) continue
      const lm: Landmark[] = fr.lm.map(([x, y, z]) => ({ x, y, z }))
      screen = lmF.filter(mapHandToScreen(lm, FIX.video, SCREEN, true, 1), fr.t)
      const ps = palmSize(portraitMetric(lm, FIX.video.w, FIX.video.h))
      depth = Math.max(0, Math.min(1, dF.filter(depthFromPalm(ps, lens), fr.t)))
      palmNorm = ps / lens
    }
    if (!screen) continue
    const target = screen
    const k = easeFactor(DT, 22)
    display = display ? display.map((d, i) => ({ x: d.x + (target[i].x - d.x) * k, y: d.y + (target[i].y - d.y) * k, z: (d.z ?? 0) + ((target[i].z ?? 0) - (d.z ?? 0)) * k })) : target.map((p) => ({ ...p }))
    const pc = palmCenter(display as Landmark[])
    const joints = landmarksToWorld(cam, display as Landmark[], (l) => ({ x: pc.x + (l.x - pc.x) * 0.8, y: pc.y + (l.y - pc.y) * 0.8 }), handDistance(depth), palmNorm / 0.8)
    onJoints?.(joints, t)
    stepViewmodel(s, input(joints, DT, { reduced: true }), out)
    res.push({ t, q: { ...out.q } })
  }
  return res
}

const rms = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length
  return Math.sqrt(v.reduce((a, x) => a + (x - m) * (x - m), 0) / v.length)
}
const p2p = (v: number[]) => Math.max(...v) - Math.min(...v)

/** Item roll (deg) per display frame from `skipMs` on. */
const rolls = (r: { t: number; q: Quat }[], skipMs = 500) => r.filter((x) => x.t >= skipMs).map((x) => angles(x.q).roll)

// ═════════════════════════════════════════════════════════════

describe('doodle-duel viewmodel — per-axis filter', () => {
  it('ignores wobbles inside the dead band (a 4° wrist turn held still never moves the item)', () => {
    const r = runSignal(() => [4, 4, 4], 2000)
    for (const { out } of r) {
      expect(out.roll).toBe(0)
      expect(out.pitch).toBe(0)
      expect(out.yaw).toBe(0)
    }
  })

  it('keeps any sustained turn inside its soft limit and never returns NaN', () => {
    for (const sig of [[90, 0, 0], [-90, 0, 0], [0, 89, 0], [0, -89, 0], [0, 0, 89], [0, 0, -89]] as [number, number, number][]) {
      const r = runSignal(() => sig, 2000)
      const A = VIEWMODEL.axes.default
      for (const { out } of r) {
        for (const v of [out.roll, out.pitch, out.yaw]) expect(Number.isFinite(v)).toBe(true)
        expect(Math.abs(out.roll)).toBeLessThanOrEqual(A.roll.limit + 1e-9)
        expect(Math.abs(out.pitch)).toBeLessThanOrEqual(A.pitch.limit + 1e-9)
        expect(Math.abs(out.yaw)).toBeLessThanOrEqual(A.yaw.limit + 1e-9)
      }
    }
  })

  it('only nudges: a large deliberate roll shows at a fraction of the real turn, capped at ±12°', () => {
    const r = runSignal((t) => [t > 300 ? 40 : 0, 0, 0], 1500)
    const last = r[r.length - 1].out.roll * R2D
    expect(last).toBeGreaterThan(5)
    expect(last).toBeLessThan(12)
  })

  it('rejects ±15° white-noise roll at 30 Hz (item stays within ±3° of rest) and ±15° pitch/yaw noise (±4°)', () => {
    const R = rng(3)
    const noise = new Map<number, number[]>()
    const sig = (t: number): [number, number, number] => {
      let v = noise.get(t)
      if (!v) noise.set(t, (v = [(R() * 2 - 1) * 15, (R() * 2 - 1) * 15, (R() * 2 - 1) * 15]))
      return t < 100 ? [0, 0, 0] : [v[0], 0, 0]
    }
    for (const { t, out } of runSignal(sig, 5000)) if (t > 300) expect(Math.abs(out.roll * R2D)).toBeLessThanOrEqual(3)
    const sig2 = (t: number): [number, number, number] => {
      let v = noise.get(t)
      if (!v) noise.set(t, (v = [(R() * 2 - 1) * 15, (R() * 2 - 1) * 15, (R() * 2 - 1) * 15]))
      return t < 100 ? [0, 0, 0] : [0, v[1], v[2]]
    }
    for (const { t, out } of runSignal(sig2, 5000)) {
      if (t <= 300) continue
      expect(Math.abs(out.pitch * R2D)).toBeLessThanOrEqual(4)
      expect(Math.abs(out.yaw * R2D)).toBeLessThanOrEqual(4)
    }
  })

  it('follows a deliberate 35° turn (250 ms) promptly and without overshoot', () => {
    const ramp = (t: number) => (t < 1000 ? 0 : t > 1250 ? 35 : ((t - 1000) / 250) * 35)
    const r = runSignal((t) => [ramp(t), 0, 0], 2600)
    const final = r[r.length - 1].out.roll
    const at = (ms: number) => r.find((x) => x.t >= ms)!.out.roll
    // 90 % of the way within 300 ms after the wrist stops; never more than 2 % past the settled value
    // (the slow 6 s re-centre is the only thing that brings it down afterwards).
    expect(at(1550)).toBeGreaterThanOrEqual(0.9 * final)
    const peak = Math.max(...r.map((x) => x.out.roll))
    expect(peak).toBeLessThanOrEqual(final * 1.02 + 0.2 * DEG + (at(1600) - final))
    expect(peak).toBeLessThanOrEqual(at(1600) * 1.02)
  })

  it('is frame-rate independent (30 / 60 / 120 fps agree within 0.3°)', () => {
    const sig = (t: number): [number, number, number] => [25 * Math.sin(t / 400), 20 * Math.sin(t / 530 + 1), 18 * Math.cos(t / 610)]
    const finals = [30, 60, 120].map((fps) => {
      const r = runSignal(sig, 3000, fps)
      return r[r.length - 1].out
    })
    for (const o of finals.slice(1)) {
      expect(Math.abs(o.roll - finals[0].roll) * R2D).toBeLessThan(0.3)
      expect(Math.abs(o.pitch - finals[0].pitch) * R2D).toBeLessThan(0.3)
      expect(Math.abs(o.yaw - finals[0].yaw) * R2D).toBeLessThan(0.3)
    }
  })

  it('stepAxis: a zero-gain axis never moves', () => {
    const s = createAxisState()
    const t = VIEWMODEL.axes.upright.roll
    for (let i = 0; i < 100; i++) expect(stepAxis(s, t, (i % 2 ? 1 : -1) * 60 * DEG, 16)).toBe(0)
  })
})

describe('doodle-duel viewmodel — recorded MediaPipe data (real tracker output)', () => {
  const still = clipLm('still')
  const slow = clipLm('slow')

  it('fist held still: item roll jitter < 1° RMS with phone-level and dim-light noise', () => {
    for (const level of [0.004, 0.008]) {
      const r = rolls(runRecorded(noisy(still, level)))
      expect(rms(r)).toBeLessThan(1)
    }
  })

  it('fist held still through a 0.5× (wide) lens: < 1° RMS', () => {
    expect(rms(rolls(runRecorded(noisy(shrink(still, 0.55), 0.004), 0.55)))).toBeLessThan(1)
  })

  it('pitch and yaw stay locked while still (< 0.5° RMS)', () => {
    const r = runRecorded(noisy(still, 0.008)).filter((x) => x.t >= 500)
    expect(rms(r.map((x) => angles(x.q).pitch))).toBeLessThan(0.5)
    expect(rms(r.map((x) => angles(x.q).yaw))).toBeLessThan(0.5)
  })

  it('moving slowly (±12° wrist roll, ±60 px drift): noise adds < 3° p2p to the item roll', () => {
    for (const level of [0.004, 0.008]) {
      const clean = rolls(runRecorded(slow))
      const dirty = rolls(runRecorded(noisy(slow, level)))
      const n = Math.min(clean.length, dirty.length)
      const err = dirty.slice(0, n).map((v, i) => v - clean[i])
      expect(p2p(err)).toBeLessThan(3)
    }
  })

  it('a slow ±12° wrist roll shows only as a small nudge (|roll| ≤ 12°, never the full turn)', () => {
    const r = rolls(runRecorded(slow))
    expect(Math.max(...r.map(Math.abs))).toBeLessThanOrEqual(12)
  })

  it('fist turned edge-on (85°, hammer grip): no handedness flips — item roll p2p < 3°', () => {
    const r = rolls(runRecorded(noisy(turnVertical(still, 85), 0.004)))
    expect(p2p(r)).toBeLessThan(3)
    // and every frame-to-frame step is tiny (a flip used to be 50–180° in one frame)
    for (let i = 1; i < r.length; i++) expect(Math.abs(r[i] - r[i - 1])).toBeLessThan(1)
  })

  it('a deliberate 35° turn on the real data still shows (as a nudge), and settles without overshoot', () => {
    const r = runRecorded(clipLm('turn'))
    const roll = r.map((x) => angles(x.q).roll)
    const held = roll.filter((_, i) => r[i].t >= 2600 && r[i].t < 3400)
    const m = held.reduce((a, b) => a + b, 0) / held.length
    expect(Math.abs(m)).toBeGreaterThan(4)
    expect(Math.abs(m)).toBeLessThanOrEqual(12)
  })
})

describe('doodle-duel viewmodel — item classes', () => {
  it('upright items (cups, bowls, food) never tip: model up axis within 3° of its rest for any wrist turn or hand speed', () => {
    const R = rng(11)
    for (const id of ['milk-tea', 'cocoa', 'pho-bo', 'lau-thai', 'hotpot-deluxe', 'li-xi']) {
      const w = ALL.find((x) => x.id === id)!
      const hold = holdFor(w)
      expect(hold.upright).toBe(true)
      const rest = restPose(hold, 1)
      const up0 = rotateVec(rest.item, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 })
      const s = createViewmodelState()
      const out = createViewmodelOutput()
      for (let i = 0; i < 300; i++) {
        const j = hand((R() * 2 - 1) * 45 * DEG, (R() * 2 - 1) * 45 * DEG, (R() * 2 - 1) * 45 * DEG, 1, { x: (R() * 2 - 1) * 0.15, y: (R() * 2 - 1) * 0.2, z: -0.5 })
        stepViewmodel(s, input(j, 16, { cls: viewmodelClass(hold, false), reduced: false }), out)
        const q = quatMul(out.q, rest.item, quat())
        const up = rotateVec(q, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 })
        const ang = Math.acos(Math.min(1, up.x * up0.x + up.y * up0.y + up.z * up0.z)) * R2D
        expect(ang).toBeLessThanOrEqual(3)
      }
    }
  })

  it('shields roll at most ±6° and never pitch or yaw with the wrist', () => {
    const r = runSignal(() => [60, 40, 40], 3000, 60, 'shield', false)
    for (const { out } of r) {
      expect(Math.abs(out.roll * R2D)).toBeLessThanOrEqual(6)
      expect(out.pitch).toBe(0)
      expect(out.yaw).toBe(0)
      expect(out.swayRoll).toBe(0)
      expect(out.breathPitch).toBe(0)
    }
  })

  it('aimed items turn towards the target, clamped to ±25°', () => {
    const fwd = { x: -0.3, y: 0.1, z: -0.95 }
    const l = Math.hypot(fwd.x, fwd.y, fwd.z)
    const f = { x: fwd.x / l, y: fwd.y / l, z: fwd.z / l }
    const target = { x: 0, y: 0, z: -1 }
    const s = createViewmodelState()
    const out = createViewmodelOutput()
    for (let i = 0; i < 120; i++) stepViewmodel(s, input(null, 16, { aim: { forward: f, target } }), out)
    const e0 = aimAngles(f, target)
    expect(Math.sign(out.aimYaw)).toBe(Math.sign(e0.yaw))
    const after = rotateVec(out.q, f, { x: 0, y: 0, z: 0 })
    const before = Math.acos(f.x * target.x + f.y * target.y + f.z * target.z)
    const now = Math.acos(Math.min(1, after.x * target.x + after.y * target.y + after.z * target.z))
    expect(now).toBeLessThan(before * 0.65)
    // A target far off to the side is clamped.
    const s2 = createViewmodelState()
    for (let i = 0; i < 120; i++) stepViewmodel(s2, input(null, 16, { aim: { forward: f, target: { x: 1, y: 0, z: 0 } } }), out)
    expect(Math.abs(out.aimYaw)).toBeLessThanOrEqual(VIEWMODEL.aim.limit + 1e-9)
  })
})

describe('doodle-duel viewmodel — authored rest poses for every item', () => {
  const lean = (v: Vec3) => Math.atan2(-v.x, v.y) * R2D // + = top leans left (towards the middle for a right hand)
  const y = (q: Quat) => rotateVec(q, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 })

  it('every weapon has a finite, unit-quaternion rest pose for both hands, with the item near the fist', () => {
    for (const w of ALL) {
      const hold = holdFor(w)
      for (const side of [1, -1] as const) {
        const r = restPose(hold, side)
        expect(Math.hypot(r.item.x, r.item.y, r.item.z, r.item.w)).toBeCloseTo(1, 6)
        expect(r.joints).toHaveLength(21)
        for (const j of r.joints) for (const v of [j.x, j.y, j.z]) expect(Number.isFinite(v)).toBe(true)
        expect(Math.hypot(r.anchor.x, r.anchor.y, r.anchor.z)).toBeLessThan(1.6)
      }
    }
  })

  it('handles (hammers, candy cane, rockets, lanterns, bread): the handle stands up, leaning 8–22° towards the middle', () => {
    for (const w of ALL) {
      const hold = holdFor(w)
      if (hold.grip !== 'power' || hold.axis !== 'thumb' || hold.face || w.use === 'bow') continue
      const handle = y(restPose(hold, 1).basis)
      expect(lean(handle)).toBeGreaterThanOrEqual(8)
      expect(lean(handle)).toBeLessThanOrEqual(22)
      expect(handle.y).toBeGreaterThan(0.8)
    }
    // the hammer head is up
    for (const id of ['thunder-hammer', 'storm-hammer']) expect(y(restPose(holdFor(ALL.find((w) => w.id === id)!), 1).item).y).toBeGreaterThan(0.8)
  })

  it('guns: grip raked 10–22°, barrel into the screen and towards the middle', () => {
    for (const id of ['water-gun', 'ice-gun']) {
      const hold = holdFor(ALL.find((w) => w.id === id)!)
      expect(hold.aim).toBe(true)
      const r = restPose(hold, 1)
      const grip = lean(y(r.basis))
      expect(grip).toBeGreaterThanOrEqual(10)
      expect(grip).toBeLessThanOrEqual(22)
      expect(r.forward.z).toBeLessThan(-0.4)
      expect(r.forward.x).toBeLessThan(0)
    }
  })

  it('bows / slingshot: limb within 8° of vertical', () => {
    for (const w of ALL.filter((x) => x.use === 'bow')) expect(Math.abs(lean(y(restPose(holdFor(w), 1).basis)))).toBeLessThanOrEqual(8)
  })

  // Palm normal (out of the palm) of a rest hand, camera-local.
  const palmNormal = (r: { joints: Vec3[] }) => {
    const J = r.joints
    const a = { x: J[17].x - J[5].x, y: J[17].y - J[5].y, z: J[17].z - J[5].z }
    const u = { x: J[9].x - J[0].x, y: J[9].y - J[0].y, z: J[9].z - J[0].z }
    const n = { x: -(a.y * u.z - a.z * u.y), y: -(a.z * u.x - a.x * u.z), z: -(a.x * u.y - a.y * u.x) }
    const l = Math.hypot(n.x, n.y, n.z)
    return { x: n.x / l, y: n.y / l, z: n.z / l }
  }
  // Distal finger joints in front of a ball (radius R palm lengths, centre c) and inside its outline.
  const covering = (r: { joints: Vec3[] }, c: Vec3, R: number) =>
    [7, 8, 11, 12, 15, 16, 19, 20].filter((j) => {
      const p = r.joints[j]
      const dxy = Math.hypot(p.x - c.x, p.y - c.y)
      return dxy < R && p.z > c.z + Math.sqrt(R * R - dxy * dxy)
    }).length

  it('balls and summons: palm turned up, fingers curled round the ball, the ball itself at least ~60 % visible; figures upright (±10°)', () => {
    for (const w of ALL) {
      const hold = holdFor(w)
      if (hold.grip !== 'ball') continue
      const r = restPose(hold, 1)
      expect(palmNormal(r).y).toBeGreaterThan(0.6)
      const R = 0.5 // ball items are scaled to about half a palm length in radius
      // the ball sits up in the hand, not hidden inside the fist
      expect(r.anchor.y).toBeGreaterThan(0.3)
      // no more than 2 of the 8 finger-end joints cross in front of it
      expect(covering(r, r.anchor, R)).toBeLessThanOrEqual(2)
      // at least 3 fingertips reach its surface (it is held, not balanced on straight fingers)
      const wrap = [8, 12, 16, 20].filter((t) => Math.abs(dist(r.joints[t], r.anchor) - R) < 0.35).length
      expect(wrap).toBeGreaterThanOrEqual(3)
      if (w.use === 'summon' || w.use === 'throw') expect(Math.abs(lean(y(r.item)))).toBeLessThanOrEqual(10)
    }
  })

  it('bowls sit on an open, palm-up hand (fingers nearly straight, nothing in front of the bowl)', () => {
    for (const id of ['pho-bo', 'lau-thai', 'hotpot-deluxe']) {
      const hold = holdFor(ALL.find((w) => w.id === id)!)
      expect(hold.grip).toBe('tray')
      expect(hold.upright).toBe(true)
      const r = restPose(hold, 1)
      expect(palmNormal(r).y).toBeGreaterThan(0.8)
      expect(r.anchor.y).toBeGreaterThan(0.2)
      expect(covering(r, r.anchor, 0.5)).toBe(0)
    }
  })

  it('shield grip bars are within 8° of vertical', () => {
    for (const w of ALL.filter((x) => x.use === 'shield')) {
      if (HOLDS[w.id]?.present) continue // pans / fan / umbrella: their own handle, not a bar
      expect(Math.abs(lean(y(restPose(holdFor(w), 1).basis)))).toBeLessThanOrEqual(8)
    }
  })

  it('cups stand upright (within 15°, rim a little towards you)', () => {
    for (const id of ['milk-tea', 'cocoa']) {
      const up = y(restPose(holdFor(ALL.find((w) => w.id === id)!), 1).item)
      expect(Math.acos(up.y) * R2D).toBeLessThanOrEqual(15)
      expect(up.z).toBeGreaterThan(0)
    }
  })

  it('every grip default and every per-item pose is used by a real weapon or the bow string', () => {
    for (const g of Object.keys(GRIP_BASE) as GripKind[]) expect(GRIP_BASE[g].present).toHaveLength(3)
    expect(restPose(STRING_HOLD, 1).joints).toHaveLength(21)
    for (const id of Object.keys(HOLDS)) expect(ALL.some((w) => w.id === id)).toBe(true)
  })

  it('a left hand is the right hand mirrored (rest rotation, joints, anchor) for every hold', () => {
    const holds: HoldSpec[] = [...ALL.map((w) => holdFor(w)), STRING_HOLD]
    for (const hold of holds) {
      const r = restPose(hold, 1)
      const l = restPose(hold, -1)
      const m = mirrorQuat(r.item, quat())
      expect(quatAngle(m, l.item)).toBeLessThan(1e-6)
      expect(l.anchor.x).toBeCloseTo(-r.anchor.x, 9)
      expect(l.anchor.y).toBeCloseTo(r.anchor.y, 9)
      for (let i = 0; i < 21; i++) {
        expect(l.joints[i].x).toBeCloseTo(-r.joints[i].x, 9)
        expect(l.joints[i].z).toBeCloseTo(r.joints[i].z, 9)
      }
    }
  })

  it('the gun keeps its trigger finger pulled while firing (a separate cached rest)', () => {
    const hold = holdFor(ALL.find((w) => w.id === 'water-gun')!)
    const a = restPose(hold, 1)
    const b = restPose(hold, 1, true)
    expect(a).not.toBe(b)
    expect(dist(a.joints[8], b.joints[8])).toBeGreaterThan(0.01)
    expect(restPose(hold, 1, true)).toBe(b)
  })
})

describe('doodle-duel viewmodel — glove and item', () => {
  it('k = 0 draws exactly the tracked joints; k = 1 exactly the authored grip', () => {
    const hold = holdFor(ALL.find((w) => w.id === 'thunder-hammer')!)
    const rest = restPose(hold, 1)
    const tracked = hand(0.3, 0.2, -0.4)
    const o = { x: 0, y: 0, z: 0 }
    const L = palmOf(tracked, o)
    const out0 = gloveJoints(tracked, rest, Q_CAM, o, L, 0, 1, [])
    for (let i = 0; i < 21; i++) expect(out0[i]).toEqual(tracked[i])
    const out1 = gloveJoints(tracked, rest, Q_CAM, o, L, 1, 1, [])
    for (let i = 0; i < 21; i++) {
      const want = rotateVec(Q_CAM, rest.joints[i], { x: 0, y: 0, z: 0 })
      expect(out1[i].x).toBeCloseTo(o.x + want.x * L, 9)
      expect(out1[i].y).toBeCloseTo(o.y + want.y * L, 9)
      expect(out1[i].z).toBeCloseTo(o.z + want.z * L, 9)
    }
  })

  it('half-way through the grip blend the bones keep their length (within 2 %)', () => {
    const hold = holdFor(ALL.find((w) => w.id === 'fireball')!)
    const rest = restPose(hold, 1)
    const tracked = hand(0.6, -0.3, 0.5)
    const o = { x: 0, y: 0, z: 0 }
    const L = palmOf(tracked, o)
    const a = gloveJoints(tracked, rest, Q_CAM, o, L, 0, 1, [])
    const b = gloveJoints(tracked, rest, Q_CAM, o, L, 1, 1, [])
    const m = gloveJoints(tracked, rest, Q_CAM, o, L, 0.5, 1, [])
    for (const [i, j] of HAND_BONES) {
      const want = (dist(a[i], a[j]) + dist(b[i], b[j])) / 2
      expect(Math.abs(dist(m[i], m[j]) - want) / want).toBeLessThan(0.02)
    }
  })

  it('is rigid: for random wrist motion the item stays at the same place in the fist (same rotation as the glove)', () => {
    const R = rng(5)
    const hold = holdFor(ALL.find((w) => w.id === 'thunder-hammer')!)
    const rest = restPose(hold, 1)
    const s = createViewmodelState()
    const out = createViewmodelOutput()
    const qView = quat()
    const pose = createItemPose()
    let ref: Vec3 | null = null
    for (let i = 0; i < 400; i++) {
      const j = hand((R() * 2 - 1) * 0.8, (R() * 2 - 1) * 0.8, (R() * 2 - 1) * 0.8, 1, { x: (R() * 2 - 1) * 0.1, y: -0.15 + (R() * 2 - 1) * 0.1, z: -0.5 })
      const inp = input(j, 16, { reduced: false })
      stepViewmodel(s, inp, out)
      if (i < 30) continue // past the equip raise
      quatMul(Q_CAM, out.q, qView)
      const origin = liftedOrigin(inp.palm, AX.up, out.breathLift, out.length, { x: 0, y: 0, z: 0 })
      const glove = gloveJoints(j, rest, qView, origin, out.length, 1, 1, [])
      placeItem(rest, qView, origin, out.length, AX.up, -out.drop, 1, pose)
      // Item pivot and item rotation in the glove's own frame (joint 9 + the glove's hand rotation).
      const qh = quat()
      expect(handQuat(glove, 1, qh)).toBe(true)
      const inv = quatConj(qh, quat())
      const local = rotateVec(inv, { x: (pose.pos.x - glove[9].x) / out.length, y: (pose.pos.y - glove[9].y) / out.length, z: (pose.pos.z - glove[9].z) / out.length }, { x: 0, y: 0, z: 0 })
      const rel = quatMul(inv, pose.q, quat())
      expect(quatAngle(rel, quatMul(quatConj(rest.frame, quat()), rest.item, quat()))).toBeLessThan(1e-6)
      if (!ref) ref = local
      else expect(dist(local, ref)).toBeLessThan(1e-6)
    }
  })

  it('places the item pivot at the rest anchor, rotated with the glove', () => {
    const rest = restPose(holdFor(ALL.find((w) => w.id === 'dart')!), 1)
    const p = placeItem(rest, Q_CAM, { x: 1, y: 2, z: 3 }, 0.1, AX.up, 0, 1, createItemPose())
    const a = rotateVec(Q_CAM, rest.anchor, { x: 0, y: 0, z: 0 })
    expect(p.pos.x).toBeCloseTo(1 + a.x * 0.1, 9)
    expect(p.pos.y).toBeCloseTo(2 + a.y * 0.1, 9)
    expect(p.pos.z).toBeCloseTo(3 + a.z * 0.1, 9)
    expect(quatAngle(p.q, quatMul(Q_CAM, rest.item, quat()))).toBeLessThan(1e-6)
  })
})

describe('doodle-duel viewmodel — sway, breathing, equip, reduced motion', () => {
  const p = toWorld({ x: 0.1, y: -0.15, z: -0.5 })
  function moving(vx: number, vy: number, ms: number, s: ViewmodelState, out: ViewmodelOutput, cls: ViewmodelClass = 'default', reduced = false) {
    const dt = 1000 / 60
    for (let t = 0; t < ms; t += dt) {
      p.x += AX.right.x * vx * (dt / 1000) + AX.up.x * vy * (dt / 1000)
      p.y += AX.right.y * vx * (dt / 1000) + AX.up.y * vy * (dt / 1000)
      p.z += AX.right.z * vx * (dt / 1000) + AX.up.z * vy * (dt / 1000)
      stepViewmodel(s, { ...input(null, dt, { cls, reduced }), palm: { ...p } }, out)
    }
  }

  it('sideways hand speed sways the item a little (lags into the move, |roll| ≤ 3°, ≤ 5° yaw), then settles', () => {
    const s = createViewmodelState()
    const out = createViewmodelOutput()
    moving(2, 0, 400, s, out)
    expect(out.swayYaw).toBeLessThan(0)
    expect(Math.abs(out.swayYaw * R2D)).toBeLessThanOrEqual(5)
    expect(Math.abs(out.swayRoll * R2D)).toBeLessThanOrEqual(3)
    expect(Math.abs(out.swayRoll * R2D)).toBeGreaterThan(0.5)
    moving(0, 0, 400, s, out)
    expect(Math.abs(out.swayYaw * R2D)).toBeLessThan(0.5)
    expect(Math.abs(out.swayRoll * R2D)).toBeLessThan(0.5)
  })

  it('total roll never exceeds 12° for any input (1000 seeded random runs)', () => {
    const R = rng(42)
    for (let run = 0; run < 1000; run++) {
      const s = createViewmodelState()
      const out = createViewmodelOutput()
      const roll = (R() * 2 - 1) * 90 * DEG
      const j = hand(roll, (R() * 2 - 1) * 0.5, (R() * 2 - 1) * 0.5)
      stepViewmodel(s, input(hand(0, 0, 0), 16), out)
      for (let i = 0; i < 6; i++) {
        const inp = input(j, 16 + R() * 30, { reduced: false })
        inp.palm.x += (R() * 2 - 1) * 0.05 * i
        stepViewmodel(s, inp, out)
        expect(Math.abs(angles(out.q).roll)).toBeLessThanOrEqual(12 + 1e-6)
      }
    }
  })

  it('breathes only while the hand is still (≤ 0.8°)', () => {
    const s = createViewmodelState()
    const out = createViewmodelOutput()
    let maxB = 0
    for (let i = 0; i < 400; i++) {
      stepViewmodel(s, input(null, 16), out)
      maxB = Math.max(maxB, Math.abs(out.breathPitch))
    }
    expect(maxB * R2D).toBeGreaterThan(0.3)
    expect(maxB * R2D).toBeLessThanOrEqual(0.8 + 1e-9)
    moving(1.5, 0, 600, s, out)
    expect(Math.abs(out.breathPitch)).toBe(0)
  })

  it('a new item rises into the fist in 180 ms (scale 0.7 → 1, from below), no overshoot', () => {
    const s = createViewmodelState()
    const out = createViewmodelOutput()
    resetViewmodel(s, true)
    let prevScale = 0
    let t = 0
    while (t < 300) {
      stepViewmodel(s, input(null, 10), out)
      t += 10
      expect(out.scale).toBeGreaterThanOrEqual(prevScale)
      expect(out.scale).toBeLessThanOrEqual(1)
      prevScale = out.scale
      if (t >= VIEWMODEL.equip.ms) {
        expect(out.scale).toBe(1)
        expect(out.drop).toBe(0)
      }
    }
  })

  it('prefers-reduced-motion: no sway, no breathing, no raise — and a still hand gives identical frames', () => {
    const s = createViewmodelState()
    const out = createViewmodelOutput()
    resetViewmodel(s, true)
    moving(2, -2, 300, s, out, 'default', true)
    expect(out.swayRoll).toBe(0)
    expect(out.swayPitch).toBe(0)
    expect(out.swayYaw).toBe(0)
    expect(out.breathPitch).toBe(0)
    expect(out.breathLift).toBe(0)
    expect(out.drop).toBe(0)
    expect(out.scale).toBe(1)
    const j = hand(0.1, 0, 0)
    const a = createViewmodelOutput()
    const s2 = createViewmodelState()
    for (let i = 0; i < 60; i++) stepViewmodel(s2, input(j, 16, { reduced: true }), a)
    const q0 = { ...a.q }
    for (let i = 0; i < 60; i++) {
      stepViewmodel(s2, input(j, 16, { reduced: true }), a)
      expect(a.q).toEqual(q0)
    }
  })
})

describe('doodle-duel viewmodel — touch template and tracking loss', () => {
  it('the touch template has a constant roll: dragging it across the screen never rocks the hand', () => {
    const ref = placeTemplateHand(cam, 0, 600, 0.55, 'grab', TEMPLATE_ROLL)
    const q0 = quat()
    handQuat(ref, 1, q0)
    for (let x = 0; x <= SCREEN.w; x += 39) {
      const q = quat()
      handQuat(placeTemplateHand(cam, x, 600, 0.55, 'grab', TEMPLATE_ROLL), 1, q)
      expect(quatAngle(q, q0)).toBeLessThan(1e-9)
    }
  })

  it('touch mode: no tracked delta at all — the item sits exactly in its rest pose when still (reduced motion)', () => {
    const s = createViewmodelState()
    const out = createViewmodelOutput()
    for (let i = 0; i < 30; i++) stepViewmodel(s, input(null, 16, { reduced: true }), out)
    expect(quatAngle(out.q, quat())).toBe(0)
  })

  it('tracking lost / found: the item blends over 150 ms, never more than 15° per frame', () => {
    const a = createItemPose()
    const b = createItemPose()
    quatFromRotVec(0, 0, 0, a.q)
    quatFromRotVec(0.6, -0.4, 0.9, b.q)
    b.pos.x = 0.3
    b.scale = 2
    let lost = 0
    const shown = createItemPose()
    let prev = { ...a.q }
    let t = 0
    while (lost < 1) {
      lost = stepLostBlend(lost, true, 1000 / 60)
      t += 1000 / 60
      const k = lost * lost * (3 - 2 * lost)
      blendItemPose(a, b, k, shown)
      expect(quatAngle(prev, shown.q) * R2D).toBeLessThanOrEqual(15)
      prev = { ...shown.q }
    }
    expect(t).toBeGreaterThanOrEqual(VIEWMODEL.lostBlendMs - 1e-6)
    expect(t).toBeLessThan(VIEWMODEL.lostBlendMs + 20)
    expect(quatAngle(shown.q, b.q)).toBeLessThan(1e-6)
    expect(stepLostBlend(1, false, 75)).toBeCloseTo(0.5, 9)
  })

  it('touch: handedness comes from the setting — an edge-on hand flipping sides never mirrors the glove', () => {
    // Palm normal sign flipping every 100 ms (an edge-on hand's noise) — the measured hand rotation stays continuous.
    const q = quat()
    let prev: Quat | null = null
    for (let i = 0; i < 20; i++) {
      const j = hand(0, 0, (i % 2 ? 1 : -1) * 88 * DEG)
      expect(handQuat(j, 1, q)).toBe(true)
      if (prev) expect(quatAngle(prev, q) * R2D).toBeLessThan(180)
      prev = { ...q }
    }
    const right = quat()
    const left = quat()
    handQuat(hand(0, 0, 0, 1), 1, right)
    handQuat(hand(0, 0, 0, -1), -1, left)
    // a left hand (with the setting) reads as the right one mirrored — never as a flipped right hand
    expect(quatAngle(mirrorQuat(right, quat()), left)).toBeLessThan(1e-6)
  })
})

describe('doodle-duel viewmodel — perspective, handedness latch, bow slot (round 2)', () => {
  const W = SCREEN.w
  const H = SCREEN.h
  /** Screen lean (deg, + = top to the right) of a model segment held at screen point (fx, fy). */
  function screenLean(item: Quat, fx: number, fy: number, withRay: boolean): number {
    const palm = screenToWorld(cam, fx * W, fy * H, handDistance(0.5))
    const ref = screenRayLocal(TOUCH_REST.x, TOUCH_REST.portraitY, cam.fovV, W / H, { x: 0, y: 0, z: 0 })
    const ray = eyeRayLocal(AX, palm, { x: 0, y: 0, z: 0 })
    const qRay = withRay ? rayDelta(ray, ref, quat()) : quat()
    const q = quatMul(quatMul(Q_CAM, qRay, quat()), item, quat())
    const a = rotateVec(q, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 })
    const top = { x: palm.x + a.x * 0.25, y: palm.y + a.y * 0.25, z: palm.z + a.z * 0.25 }
    const s0 = worldToScreen(cam, palm)
    const s1 = worldToScreen(cam, top)
    return Math.atan2(s1.x - s0.x, s0.y - s1.y) * R2D
  }
  const SPOTS: [number, number][] = [
    [0.3, 0.62], // left
    [0.62, 0.6], // mid
    [0.85, 0.66], // right
    [0.6, 0.4], // high
    [TOUCH_REST.x, TOUCH_REST.portraitY], // resting spot
  ]

  it('rayQuat turns −z exactly onto the ray, with no roll (camera up stays in the vertical plane)', () => {
    for (const d of [{ x: 0.3, y: -0.2, z: -0.93 }, { x: -0.5, y: 0.4, z: -0.77 }, { x: 0, y: 0, z: -1 }]) {
      const l = Math.hypot(d.x, d.y, d.z)
      const u = { x: d.x / l, y: d.y / l, z: d.z / l }
      const q = rayQuat(u, quat())
      const f = rotateVec(q, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 })
      expect(dist(f, u)).toBeLessThan(1e-9)
      // the turned right axis stays horizontal (no roll)
      expect(Math.abs(rotateVec(q, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }).y)).toBeLessThan(1e-9)
    }
    // at the resting spot the perspective turn is exactly nothing
    const ref = screenRayLocal(TOUCH_REST.x, TOUCH_REST.portraitY, cam.fovV, W / H, { x: 0, y: 0, z: 0 })
    expect(quatAngle(rayDelta(ref, ref, quat()), quat())).toBeLessThan(1e-9)
  })

  it('a hammer keeps its on-screen lean anywhere on screen (left / mid / right / high / rest: spread < 8°)', () => {
    for (const id of ['thunder-hammer', 'storm-hammer', 'keo-gay', 'fireworks']) {
      const item = restPose(holdFor(ALL.find((w) => w.id === id)!), 1).item
      const leans = SPOTS.map(([fx, fy]) => screenLean(item, fx, fy, true))
      expect(Math.max(...leans) - Math.min(...leans)).toBeLessThan(8)
    }
    // (without the ray term the same hammer fans out more)
    const item = restPose(holdFor(ALL.find((w) => w.id === 'thunder-hammer')!), 1).item
    const raw = SPOTS.map(([fx, fy]) => screenLean(item, fx, fy, false))
    const fixed = SPOTS.map(([fx, fy]) => screenLean(item, fx, fy, true))
    expect(Math.max(...fixed) - Math.min(...fixed)).toBeLessThan(Math.max(...raw) - Math.min(...raw))
  })

  it('camera hand: left / right is read when the grip starts and kept for the whole hold', () => {
    const right = hand(0, 0, 0, 1)
    const left = hand(0, 0, 0, -1)
    expect(measureSide(right, AX.eye)).toBe(1)
    expect(measureSide(left, AX.eye)).toBe(-1)
    // grip starts with a left hand (setting says right): the glove is a left hand
    const l = createSideLatch()
    expect(stepSideLatch(l, measureSide(left, AX.eye), true, 16, 1)).toBe(-1)
    // later the edge-on fist reads the other way every other frame — never flips
    for (let t = 0; t < 3000; t += 16) expect(stepSideLatch(l, t % 32 ? 1 : -1, false, 16, 1)).toBe(-1)
    // even a steady opposite reading after the latch window keeps the side until the next grip
    for (let t = 0; t < 1000; t += 16) expect(stepSideLatch(l, 1, false, 16, 1)).toBe(-1)
    expect(stepSideLatch(l, 1, true, 16, -1)).toBe(1) // next grip: read afresh
  })

  it('recorded fist (incl. turning edge-on): the latched glove side never changes during a hold, while per-frame readings may', () => {
    for (const name of Object.keys(FIX.clips)) {
      const l = createSideLatch()
      const sides: number[] = []
      const raw: number[] = []
      let first = true
      runRecorded(clipLm(name), 1, (j) => {
        const m = measureSide(j, AX.eye)
        raw.push(m)
        sides.push(stepSideLatch(l, m, first, 1000 / 60, 1))
        first = false
      })
      expect(new Set(sides).size).toBe(1)
      // and it is the hand the camera mostly sees
      const majority = raw.filter((v) => v === sides[0]).length / raw.length
      expect(majority).toBeGreaterThan(0.5)
    }
  })

  it('camera hand: a steady different reading in the first 350 ms (the fist still forming) wins once', () => {
    const l = createSideLatch()
    stepSideLatch(l, 1, true, 16, 1)
    let side: 1 | -1 = 1
    for (let t = 0; t < 200; t += 16) side = stepSideLatch(l, -1, false, 16, 1)
    expect(side).toBe(-1)
    // a short blip inside the window does not switch back
    for (let t = 0; t < 80; t += 16) side = stepSideLatch(l, 1, false, 16, 1)
    expect(side).toBe(-1)
    // no reading (degenerate joints) at grip start: the setting decides
    expect(stepSideLatch(createSideLatch(), 0, true, 16, -1)).toBe(-1)
  })

  it('bow pull: glove + bow glide to the fixed screen slot in 150 ms and back, never jumping', () => {
    let b = 0
    let prev = 0
    for (let t = 0; t < 150; t += 16) {
      b = stepBowSlot(b, true, 16)
      expect(b - prev).toBeLessThanOrEqual(16 / 150 + 1e-9)
      prev = b
    }
    expect(stepBowSlot(b, true, 16)).toBe(1)
    expect(stepBowSlot(1, false, 75)).toBeCloseTo(0.5, 9)
  })

  // Bow model (weapon-models.tsx): limb tips at y = ±BOW_R·sin(0.45π), z = BOW_R·(1 − cos(0.45π)), BOW_R = 0.22.
  const BOW_R = 0.22
  const TIPS = [1, -1].map((s) => ({ x: 0, y: s * BOW_R * Math.sin(Math.PI * 0.45), z: BOW_R * (1 - Math.cos(Math.PI * 0.45)) }))

  it('bow in the fist at the resting spot: both limb tips above 70 % of the screen height (clear of the weapon panel)', () => {
    for (const id of ['bow', 'fire-arrow', 'ice-arrow']) {
      const hold = holdFor(ALL.find((w) => w.id === id)!)
      const r = restPose(hold, 1)
      const palm = screenToWorld(cam, TOUCH_REST.x * W, TOUCH_REST.portraitY * H, handDistance(0.5))
      for (const tip of TIPS) {
        const m = { x: tip.x - hold.pivot[0], y: tip.y - hold.pivot[1], z: tip.z - hold.pivot[2] }
        const p = rotateVec(r.item, m, { x: 0, y: 0, z: 0 })
        const k = hold.scale / REF_PALM_M
        const loc = { x: r.anchor.x + p.x * k, y: r.anchor.y + p.y * k, z: r.anchor.z + p.z * k }
        const wv = rotateVec(Q_CAM, loc, { x: 0, y: 0, z: 0 })
        const P = { x: palm.x + wv.x * REF_PALM_M, y: palm.y + wv.y * REF_PALM_M, z: palm.z + wv.z * REF_PALM_M }
        expect(worldToScreen(cam, P).y / H).toBeLessThan(0.7)
      }
    }
  })

  it('bow while pulling: drawn in its slot with both limb tips on screen and above the panel, whatever the press point', () => {
    const slot = VIEWMODEL.bowSlot
    for (const depth of [0, 0.5, 1]) {
      const D = handDistance(depth)
      const dir = screenRayLocal(slot.x, slot.y, cam.fovV, W / H, { x: 0, y: 0, z: 0 })
      const centre = toWorld({ x: dir.x * D, y: dir.y * D, z: dir.z * D })
      for (const tip of TIPS) {
        const P = toWorld({ x: dir.x * D + tip.x * slot.scale, y: dir.y * D + tip.y * slot.scale, z: dir.z * D + tip.z * slot.scale })
        const sy = worldToScreen(cam, P).y / H
        expect(sy).toBeGreaterThan(0.08)
        expect(sy).toBeLessThan(0.74)
      }
      expect(worldToScreen(cam, centre).x / W).toBeCloseTo(slot.x, 1)
    }
  })
})
