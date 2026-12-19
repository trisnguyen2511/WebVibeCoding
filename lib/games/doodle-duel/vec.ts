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
