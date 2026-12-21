// Tiny immutable 3D vector helpers (plain objects so game state stays serialisable).

export interface Vec3 {
  x: number
  y: number
  z: number
}

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z })
export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
export const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s })
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
export const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z)
export const dist = (a: Vec3, b: Vec3) => len(sub(a, b))
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t))
export function norm(a: Vec3): Vec3 {
  const l = len(a)
  return l > 1e-9 ? scale(a, 1 / l) : v3(0, 0, -1)
}

/** Closest distance between segment a→b and point p, plus the segment parameter t. */
export function segmentPointDistance(a: Vec3, b: Vec3, p: Vec3): { d: number; t: number } {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  const t = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0
  return { d: dist(add(a, scale(ab, t)), p), t }
}

/**
 * Where segment a→b crosses the plane z = planeZ (null if it doesn't).
 * All shields in the game face along the z axis, so this is all we need.
 */
export function crossZPlane(a: Vec3, b: Vec3, planeZ: number): { point: Vec3; t: number } | null {
  if ((a.z - planeZ) * (b.z - planeZ) > 0 || a.z === b.z) return null
  const t = (planeZ - a.z) / (b.z - a.z)
  return { point: lerp3(a, b, t), t }
}

/** Distance from point p to the infinite ray origin + s·dir (s ≥ 0), and s. */
export function rayPointDistance(origin: Vec3, dir: Vec3, p: Vec3): { d: number; s: number } {
  const d = norm(dir)
  const s = Math.max(0, dot(sub(p, origin), d))
  return { d: dist(add(origin, scale(d, s)), p), s }
}

// ── Horizontal frames (party / circle layout) ─────────────────
// Every fighter has a horizontal facing; the engine measures sideways offsets,
// shield planes and ground lanes in frames built from it. These helpers keep
// axis-aligned vectors EXACT (no 0.9999999 after normalising), so the classic
// duel — where every axis is ±x / ±z — computes bit-for-bit what it always did.

/** Horizontal (y = 0) unit vector along `a`; exactly (0, 0, ±1) / (±1, 0, 0) on an axis. `fallback` when `a` has no horizontal length. */
export function flatUnit(a: Vec3, fallback: Vec3 = v3(0, 0, -1)): Vec3 {
  if (a.x === 0 && a.z === 0) return fallback
  if (a.x === 0) return v3(0, 0, Math.sign(a.z))
  if (a.z === 0) return v3(Math.sign(a.x), 0, 0)
  const l = Math.hypot(a.x, a.z)
  return v3(a.x / l, 0, a.z / l)
}

/** The right-hand side of someone looking along horizontal `f` (y up): (0,0,-1) → (1,0,0). */
export const rightOf = (f: Vec3): Vec3 => v3(-f.z || 0, 0, f.x || 0)

/**
 * Where segment a→b crosses the plane through `o` with normal `n` (null if it doesn't).
 * With n = (0, 0, ±1) this is exactly `crossZPlane(a, b, o.z)`.
 */
export function crossPlane(a: Vec3, b: Vec3, o: Vec3, n: Vec3): { point: Vec3; t: number } | null {
  const da = dot(sub(a, o), n)
  const db = dot(sub(b, o), n)
  const ab = dot(sub(b, a), n)
  if (da * db > 0 || ab === 0) return null
  const t = dot(sub(o, a), n) / ab
  return { point: lerp3(a, b, t), t }
}

/** Yaw (radians) of horizontal direction d: 0 = towards -z, positive = turned left (three.js `rotation.y`). */
export const yawOf = (d: Vec3): number => Math.atan2(-d.x, -d.z)

/** Wrap an angle to (-π, π]. */
export function wrapAngle(a: number): number {
  const w = Math.atan2(Math.sin(a), Math.cos(a))
  return w === -Math.PI ? Math.PI : w
}
