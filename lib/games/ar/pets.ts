// Xây Nhà Quanh Mình — animals that walk about the house by themselves. In blocks, like everything else that is built.
// Only on one's own phone: they are company, not part of the building.
import { inside, keyOf, kind, HEIGHT, type Cell, type World } from './world'

export const PETS = ['meo', 'cho', 'ga', 'tho'] as const
export type PetKind = (typeof PETS)[number]
export const PET: Record<PetKind, { name: string; icon: string; /** Blocks a second. */ speed: number; /** Seconds it likes to stand about. */ rest: number }> = {
  meo: { name: 'Mèo', icon: '🐈', speed: 0.9, rest: 4 },
  cho: { name: 'Chó', icon: '🐕', speed: 1.2, rest: 2 },
  ga: { name: 'Gà', icon: '🐔', speed: 0.7, rest: 1.5 },
  tho: { name: 'Thỏ', icon: '🐇', speed: 1.1, rest: 3 },
}
export const MOST_PETS = 8
/** Blocks from the sheet: no further. */
const YARD = 9
/** Somebody this close is worth a look. */
const NEAR = 3

export interface Pet { id: number; kind: PetKind; x: number; y: number; z: number; face: number; /** Where it is going, one block away. */ to: Cell | null; wait: number; /** Blocks walked, for the legs. */ step: number; moving: boolean; /** Seconds of being happy left. */ happy: number }

const water = kind('water')
const solid = (world: World, c: Cell) => { const t = world.get(keyOf(c)); return t !== undefined && t !== water }
/** Whether an animal can stand here: free itself, and something underneath. */
const stands = (world: World, c: Cell) => inside(c) && !world.has(keyOf(c)) && (c[1] === 0 || solid(world, [c[0], c[1] - 1, c[2]]))

/** The next block over, one up or down at most. */
export function nextCells(world: World, [x, y, z]: Cell): Cell[] {
  const out: Cell[] = []
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    // Put down further out, it may walk there and back, but no further.
    if (Math.abs(x + dx) > Math.max(YARD, Math.abs(x)) || Math.abs(z + dz) > Math.max(YARD, Math.abs(z))) continue
    for (const dy of [0, 1, -1]) {
      const c: Cell = [x + dx, y + dy, z + dz]
      if (c[1] < 0 || !stands(world, c)) continue
      // No jumping through a ceiling, nor down through a ledge.
      if (dy === 1 && solid(world, [x, y + 1, z])) continue
      if (dy === -1 && solid(world, [x + dx, y, z + dz])) continue
      out.push(c)
      break
    }
  }
  return out
}

export class Pets {
  list: Pet[] = []
  private nr = 0

  constructor(private rnd: () => number = Math.random) {}

  add(kind: PetKind, [x, y, z]: Cell): boolean {
    if (this.list.length >= MOST_PETS) return false
    this.list.push({ id: ++this.nr, kind, x, y, z, face: this.rnd() * 6, to: null, wait: 1, step: 0, moving: false, happy: 1.5 })
    return true
  }

  clear() { this.list = [] }

  /** `eye`: the phone, in blocks. */
  step(world: World, dt: number, eye: readonly number[] | null) {
    for (const p of this.list) this.walk(p, world, dt, eye)
  }

  private walk(p: Pet, world: World, dt: number, eye: readonly number[] | null) {
    const at: Cell = [Math.round(p.x), Math.round(p.y), Math.round(p.z)]
    p.happy = Math.max(0, p.happy - dt)
    // Somebody took the floor away, or built right here.
    if (!p.to && !stands(world, at)) {
      let y = at[1]
      if (world.has(keyOf(at))) while (y < HEIGHT - 1 && world.has(keyOf([at[0], y, at[2]]))) y++
      else while (y > 0 && !solid(world, [at[0], y - 1, at[2]])) y--
      p.y += Math.max(-6 * dt, Math.min(6 * dt, y - p.y))
      if (Math.abs(p.y - y) < 0.01) p.y = y
      return
    }
    const near = eye && Math.hypot(eye[0] - p.x, eye[2] - p.z) < NEAR
    if (!p.to) {
      p.moving = false
      p.y += Math.max(-6 * dt, Math.min(6 * dt, at[1] - p.y))
      if (near && eye) this.turn(p, Math.atan2(eye[2] - p.z, eye[0] - p.x), dt)
      p.wait -= dt
      if (p.wait > 0) return
      const ways = nextCells(world, at)
      if (!ways.length || this.rnd() < 0.18) { p.wait = PET[p.kind].rest * (0.5 + this.rnd()); return }
      // Rather on the way it is going already.
      const ahead = ways.filter((c) => Math.cos(Math.atan2(c[2] - p.z, c[0] - p.x) - p.face) > 0.7)
      p.to = ahead.length && this.rnd() < 0.7 ? ahead[0] : ways[Math.floor(this.rnd() * ways.length)]
      return
    }
    const { to } = p
    if (!stands(world, to)) { p.to = null; p.x = at[0]; p.z = at[2]; p.y = at[1]; p.wait = 0.5; return }
    const [dx, dz] = [to[0] - p.x, to[2] - p.z]
    const left = Math.hypot(dx, dz)
    p.moving = true
    this.turn(p, Math.atan2(dz, dx), dt)
    const go = PET[p.kind].speed * dt
    if (left <= go) { p.x = to[0]; p.z = to[2]; p.y = to[1]; p.to = null; p.wait = 0; return }
    p.x += (dx / left) * go
    p.z += (dz / left) * go
    p.step += go
    // Up early, down late: over the edge of the block, not through it.
    const share = to[1] > p.y ? Math.min(1, dt * 7) : left < 0.5 ? Math.min(1, dt * 9) : 0
    p.y += (to[1] - p.y) * share
  }

  private turn(p: Pet, to: number, dt: number) {
    const d = Math.atan2(Math.sin(to - p.face), Math.cos(to - p.face))
    p.face += d * Math.min(1, dt * 7)
  }

  /** The one looked at from close by is happy about it. */
  pat(eye: readonly number[], dir: readonly number[]): Pet | null {
    for (const p of this.list) {
      const to = [p.x - eye[0], p.y + 0.35 - eye[1], p.z - eye[2]]
      const far = Math.hypot(...to)
      if (far > NEAR || (to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2]) / (far * Math.hypot(...dir)) < 0.96) continue
      p.happy = Math.max(p.happy, 1)
      return p
    }
    return null
  }
}

const KEY = 'wv-ar-xay-nha-thu'
export function loadPets(): [PetKind, Cell][] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.slice(0, MOST_PETS).flatMap((r): [PetKind, Cell][] => {
      const kind = PETS.find((k) => k === r?.[0])
      const at: unknown = r?.[1]
      return kind && Array.isArray(at) && at.length === 3 && at.every(Number.isInteger) && inside(at as Cell) ? [[kind, at as Cell]] : []
    })
  } catch { return [] }
}
export function savePets(list: readonly Pet[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.map((p) => [p.kind, [Math.round(p.x), Math.max(0, Math.round(p.y)), Math.round(p.z)]]))) } catch { /* private mode */ }
}
