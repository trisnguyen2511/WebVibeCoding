// Chiến Tranh Trên Bàn — the castles. Three ages, three altogether different strongholds that tower over the field: a crag
// with a horned skull for a gate, a stone castle full of spires, a concrete fortress with a command tower. They are put
// together from pieces that come off one after the other as the castle is beaten down; what stands is always the first so
// many pieces, so that the whole castle is one draw call.
import type { BufferGeometry } from 'three'
import type { Age } from '@/lib/games/ar/war'
import { Clay, type Chunk } from './facets'
import type { Dress } from './war-troops'

export interface Flame { x: number; y: number; z: number; size: number; /** How many pieces have to stand for it to burn. */ needs: number }
export interface Fort { shape: BufferGeometry; chunks: readonly Chunk[]; /** How high the crossbow stands with so many pieces left. */ roof(n: number): number; /** Where the flag flies with so many left. */ mast(n: number): readonly [number, number, number]; flames: readonly Flame[]; tall: number }

/** How far before the middle of the castle the crossbow stands. */
export const PERCH_X = 0.35

interface Piece { /** The higher, the sooner it falls. */ stays: number; color: string; make: () => void; roof?: number; mast?: readonly [number, number, number]; flame?: readonly [number, number, number, number] }
type Add = (stays: number, color: string, make: () => void, more?: Pick<Piece, 'roof' | 'mast' | 'flame'>) => void

const WOOD = '#7A5230'
const WOOD2 = '#96683F'
const BONE = '#F1E8D2'
const HOLE = '#1B1524'

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** A fire in an iron basket. */
const brazier = (c: Clay, x: number, z: number, tall: number, color: string) => {
  for (const a of [0.5, 2.6, 4.7]) c.limb([x + Math.cos(a) * 0.36, 0, z + Math.sin(a) * 0.36], [x - Math.cos(a) * 0.1, tall, z - Math.sin(a) * 0.1], 0.055, 0.045, color, 3)
  c.post(0.16, 0.34, 0.26, 6, color, x, tall - 0.1, z).post(0.27, 0.2, 0.05, 6, '#FF9A3C', x, tall + 0.13, z, { lamp: true })
}

// In here the front looks along +z and the wall runs along x; `castle` turns it round to the field.

function crag(c: Clay, d: Dress, add: Add) {
  const rnd = dice(17)
  const gray = ['#8B8379', '#9C9387', '#7B746C', '#A79D8F']
  const rocks: [number, number, number, number, number][] = [[0, 1.0, -2.2, 2.4, 0], [-2.7, 0.8, -1.9, 1.9, 0.2], [2.8, 0.8, -2.0, 1.9, 0.3], [-4.2, 0.4, -1.3, 1.2, 0.4], [4.2, 0.4, -1.3, 1.15, 0.5]]
  rocks.forEach(([x, y, z, r, stays], i) => add(stays, gray[i % 4], () => c.gem(r, gray[i % 4], x, y, z, [1, 1.05, 0.9], { ry: i * 1.3, rx: i * 0.7 }), i === 0 ? { mast: [0, 3.2, -2.2] } : {}))
  // Jagged peaks behind it, the tallest in the middle.
  const peaks: [number, number, number, number, number, number][] = [[-2.3, -2.3, 1.5, 4.6, 0.1, 2.2], [2.4, -2.4, 1.5, 5.0, -0.12, 2.5], [0.1, -2.7, 1.9, 5.6, 0, 1.3], [-1.0, -3.0, 1.15, 7.0, 0.1, 3.9], [1.2, -3.0, 1.1, 6.6, -0.1, 4.3]]
  peaks.forEach(([x, z, r, h, tilt, stays], i) => add(stays, gray[(i + 1) % 4], () => {
    c.post(r, r * 0.72, h * 0.55, 6, gray[(i + 1) % 4], x, 0, z, { ry: i, rz: tilt })
    c.group(x - Math.sin(tilt) * h * 0.53, Math.cos(tilt) * h * 0.53, z, () => c.post(r * 0.78, r * 0.2, h * 0.47, 5, gray[i % 4], 0, 0, 0, { ry: i * 2 }), { rz: tilt * 1.8 })
  }, i === 2 ? { mast: [0.1, 5.6, -2.7] } : {}))
  add(5.3, gray[1], () => c.post(0.95, 0.5, 2.0, 5, gray[1], 0.1, 5.3, -2.8, { ry: 0.4 }).post(0.56, 0.1, 1.3, 5, gray[3], 0.1, 7.2, -2.8, { ry: 1.3, rz: 0.1 }), { mast: [0.1, 8.3, -2.8] })
  // The gate: the skull of something big.
  add(0.1, WOOD, () => c.box(2.3, 2.0, 2.6, HOLE, 0, 0, -0.9, { w2: 1.9 }).box(0.3, 2.3, 0.4, WOOD, -1.25, 0, 0.3).box(0.3, 2.3, 0.4, WOOD, 1.25, 0, 0.3).box(3.0, 0.32, 0.46, WOOD2, 0, 2.2, 0.3), { roof: 2.55 })
  const skull = (make: () => void) => () => { c.group(0, 0.75, -0.25, make, { size: 1.55 }) }
  add(1.7, BONE, skull(() => {
    c.box(1.5, 0.8, 0.9, BONE, 0, 1.25, 0, { w2: 1.15, d2: 0.8 }).box(1.0, 0.5, 0.9, BONE, 0, 0.8, 0.14, { w2: 1.35 }).box(1.1, 0.24, 0.7, BONE, 0, 2.04, -0.05, { w2: 0.6, d2: 0.5 })
    for (const s of [1, -1]) c.plate([[-0.2, 0.14], [0.2, 0.2], [0.24, -0.1], [0, -0.22], [-0.2, -0.1]], 0.12, HOLE, 0.36 * s, 1.66, 0.46, { bare: true }).gem(0.09, '#FF8A2E', 0.36 * s, 1.64, 0.52, [1, 1, 1], { lamp: true })
    c.plate([[-0.12, -0.1], [0.12, -0.1], [0, 0.16]], 0.12, HOLE, 0, 1.2, 0.56, { bare: true }).box(1.56, 0.12, 0.12, d.cloth, 0, 1.98, 0.38)
    for (let i = 0; i < 7; i++) c.limb([(i - 3) * 0.16, 0.86, 0.5], [(i - 3) * 0.16, 0.52, 0.5], 0.09, 0, BONE, 4)
  }), { roof: 4.25 })
  for (const s of [1, -1]) add(s > 0 ? 3.4 : 4.7, BONE, skull(() => c.bend([[0.6 * s, 2.0, 0], [1.2 * s, 2.15, 0.06], [1.7 * s, 2.6, 0.1], [1.86 * s, 3.2, 0.14], [1.6 * s, 3.7, 0.16]], 0.28, BONE, 5)))
  // Sharpened logs all along.
  for (const s of [1, -1]) for (let g = 0; g < 3; g++) add(1 + g * 0.9 + (s > 0 ? 0.3 : 0), WOOD2, () => {
    for (let i = 0; i < 3; i++) {
      const x = (1.72 + (g * 3 + i) * 0.34) * s
      const h = 2.0 + rnd() * 0.7
      const tilt = (rnd() - 0.5) * 0.09
      c.post(0.19, 0.17, h, 5, [WOOD, WOOD2, '#875C36'][(g + i) % 3], x, 0, 0.62 - Math.abs(x) * 0.04, { rz: tilt }).post(0.175, 0, 0.48, 5, '#CFA06B', x - Math.sin(tilt) * h, h - 0.02, 0.62 - Math.abs(x) * 0.04)
    }
    c.box(1.06, 0.14, 0.12, '#D9C9A2', (2.06 + g * 1.02) * s, 1.25, 0.84 - g * 0.04)
    c.post(0.34, 0.3, 0.1, 7, WOOD2, (2.06 + g * 1.02) * s, 1.3, 0.86, { rx: Math.PI / 2 }).post(0.2, 0.18, 0.13, 7, d.cloth, (2.06 + g * 1.02) * s, 1.3, 0.86, { rx: Math.PI / 2, bare: true })
  })
  // Lookouts on legs.
  for (const s of [1, -1]) {
    const x = 3.7 * s
    add(2.9 + (s > 0 ? 0.2 : 0), WOOD, () => {
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) c.limb([x + a * 1.5, 0, -0.9 + b * 1.5], [x + a, 4.4, -0.9 + b], 0.12, 0.09, WOOD)
      c.limb([x - 0.68, 1.1, -0.22], [x + 0.55, 3.0, -0.35], 0.055, 0.055, WOOD2).limb([x + 0.68, 1.1, -0.22], [x - 0.55, 3.0, -0.35], 0.055, 0.055, WOOD2).box(1.6, 0.18, 1.6, WOOD2, x, 3.3, -0.9)
    })
    add(5 + (s > 0 ? 0 : 0.5), d.cloth, () => {
      for (let i = 0; i < 5; i++) c.box(0.24, 0.5 + rnd() * 0.16, 0.1, i % 2 ? WOOD : WOOD2, x - 0.62 + i * 0.31, 3.44, -0.14)
      c.post(1.35, 1.26, 0.16, 6, '#D5AE74', x, 4.3, -0.9).post(1.3, 0, 1.5, 6, d.cloth, x, 4.42, -0.9).bend([[x, 5.8, -0.9], [x + 0.14 * s, 6.3, -0.9], [x + 0.44 * s, 6.6, -0.9]], 0.1, BONE)
    })
  }
  for (const s of [1, -1]) add(0.6 + s * 0.05, WOOD, () => brazier(c, 1.75 * s, 1.1, 1.0, WOOD), { flame: [1.75 * s, 1.3, 1.1, 1] })
}

function keep(c: Clay, d: Dress, add: Add) {
  const rnd = dice(29)
  const [wall, low, pale] = ['#B3ACA4', '#97908A', '#CEC8BD']
  const merlons = (long: number, x: number, y: number, z: number, n: number, deep = false) => { for (let i = 0; i < n; i++) { const k = -long / 2 + (long / n) * (i + 0.5); const w = (long / n) * 0.56; if (deep) c.box(0.28, 0.4, w, pale, x, y, z + k); else c.box(w, 0.4, 0.28, pale, x + k, y, z) } }
  const stones = (long: number, high: number, x: number, y: number, z: number, n: number) => { for (let i = 0; i < n; i++) c.box(0.3 + rnd() * 0.26, 0.17 + rnd() * 0.08, 0.05, rnd() < 0.5 ? low : pale, x + (rnd() - 0.5) * long, y + rnd() * high, z, { bare: true }) }
  const tower = (x: number, z: number, r: number, h: number, roof: number, stays: number, top?: boolean) => {
    const cut = h * 0.55
    add(stays, wall, () => { c.post(r * 1.16, r, 0.6, 8, low, x, 0, z).post(r, r * 0.97, cut, 8, wall, x, 0, z); stones(r, cut - 1, x, 0.7, z + r * 0.9, 4); c.box(0.17, 0.62, 0.1, HOLE, x, cut * 0.6, z + r * 0.92, { bare: true }) })
    add(stays + 2, wall, () => { c.post(r * 0.97, r * 0.94, h - cut, 8, wall, x, cut, z).box(0.17, 0.62, 0.1, HOLE, x, cut + (h - cut) * 0.4, z + r * 0.9, { bare: true }); stones(r, h - cut - 0.6, x, cut + 0.1, z + r * 0.88, 2) })
    add(stays + 3.2, d.cloth, () => {
      c.post(r * 0.94, r * 1.24, 0.4, 8, low, x, h - 0.05, z).post(r * 1.24, r * 1.24, 0.32, 8, pale, x, h + 0.34, z)
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.26; c.box(0.3, 0.36, 0.26, pale, x + Math.cos(a) * r * 1.1, h + 0.64, z + Math.sin(a) * r * 1.1, { ry: -a }) }
      c.post(r * 1.14, 0, roof, 8, d.cloth, x, h + 0.78, z).post(r * 1.22, r * 1.12, 0.12, 8, d.dark, x, h + 0.7, z)
      if (!top) c.limb([x, h + 0.6 + roof, z], [x, h + 1.6 + roof, z], 0.04, 0.03, WOOD, 3).plate([[0, 0], [0.8, -0.12], [0, -0.44]], 0.04, d.cloth, x, h + 1.55 + roof, z)
    }, top ? { mast: [x, h + 0.6 + roof, z] } : {})
  }
  const banner = (x: number, y: number, z: number, k: number) => c.box(0.9 * k, 0.07, 0.12, WOOD, x, y, z).plate([[-0.34 * k, 0], [-0.34 * k, -1.1 * k], [0, -1.45 * k], [0.34 * k, -1.1 * k], [0.34 * k, 0]], 0.06, d.cloth, x, y, z + 0.02).plate([[0, 0.2 * k], [-0.16 * k, 0], [0, -0.2 * k], [0.16 * k, 0]], 0.1, d.trim, x, y - 0.55 * k, z + 0.02, { bare: true })
  // The long wall, a stretch at a time.
  for (const s of [1, -1]) for (let g = 0; g < 2; g++) {
    const x = (1.9 + g * 1.5) * s
    add(0.2 + g * 0.1, wall, () => { c.box(1.56, 2.0, 1.0, wall, x, 0, 0).box(1.58, 0.5, 1.16, low, x, 0, 0); stones(1.2, 1.1, x, 0.6, 0.52, 6) })
    add(1.6 + g * 0.8 + (s > 0 ? 0.2 : 0), pale, () => { c.box(1.56, 0.8, 1.0, wall, x, 2.0, 0).box(1.58, 0.2, 1.24, low, x, 2.7, 0); merlons(1.5, x, 2.88, 0.46, 3); banner(x, 2.5, 0.56, 1) })
  }
  tower(-4.15, 0.05, 0.88, 4.4, 2.3, 0.9)
  tower(4.15, 0.05, 0.88, 4.4, 2.3, 1.2)
  // Gatehouse.
  add(0.1, wall, () => {
    c.box(2.1, 2.6, 1.4, wall, 0, 0, 0.1).plate([[-0.82, 0], [0.82, 0], [0.82, 1.5], [0.48, 2.1], [0, 2.34], [-0.48, 2.1], [-0.82, 1.5]], 0.14, pale, 0, 0, 0.82).plate([[-0.64, 0], [0.64, 0], [0.64, 1.44], [0.38, 1.9], [0, 2.1], [-0.38, 1.9], [-0.64, 1.44]], 0.18, HOLE, 0, 0, 0.83, { bare: true })
    for (const x of [-0.42, -0.14, 0.14, 0.42]) c.box(0.07, 1.86, 0.06, '#69717F', x, 0.02, 0.94, { bare: true })
    for (const y of [0.45, 0.9, 1.35]) c.box(1.22, 0.07, 0.06, '#69717F', 0, y, 0.95, { bare: true })
    c.box(1.3, 0.1, 1.0, WOOD, 0, 0, 1.4)
  }, { roof: 2.6 })
  add(2, wall, () => { c.box(2.1, 1.5, 1.4, wall, 0, 2.6, 0.1).box(2.3, 0.2, 1.64, low, 0, 4.0, 0.1); merlons(2.2, 0, 4.18, 0.8, 4); c.plate([[-0.42, 0.52], [-0.42, -0.25], [0, -0.62], [0.42, -0.25], [0.42, 0.52]], 0.1, d.trim, 0, 3.3, 0.84).plate([[-0.33, 0.43], [-0.33, -0.2], [0, -0.5], [0.33, -0.2], [0.33, 0.43]], 0.16, d.cloth, 0, 3.3, 0.84, { bare: true }) }, { roof: 4.2 })
  tower(-1.42, 0.45, 0.62, 4.5, 1.9, 1.4)
  tower(1.42, 0.45, 0.62, 4.5, 1.9, 1.5)
  // The keep.
  add(0, wall, () => { c.box(3.6, 3.6, 2.6, wall, 0, 0, -2.5); stones(3, 0.6, 0, 2.9, -1.18, 5) }, { mast: [0, 3.6, -2.5] })
  add(2.4, wall, () => { c.box(3.5, 3.4, 2.5, wall, 0, 3.6, -2.5); stones(2.8, 2.2, 0, 4, -1.23, 12); for (const x of [-0.95, 0.95]) c.plate([[-0.24, 0], [0.24, 0], [0.24, 0.6], [0, 0.92], [-0.24, 0.6]], 0.1, '#FFC863', x, 5.3, -1.22, { lamp: true }) }, { mast: [0, 7, -2.5] })
  add(4.2, pale, () => { c.box(3.8, 0.3, 2.8, low, 0, 6.9, -2.5); merlons(3.7, 0, 7.18, -1.2, 5); for (const x of [1.76, -1.76]) merlons(2.5, x, 7.18, -2.5, 3, true); banner(0, 6.6, -1.16, 1.7) }, { mast: [0, 7.2, -2.5] })
  tower(-1.85, -2.9, 0.62, 7.9, 2.2, 1.9)
  tower(1.85, -2.9, 0.62, 7.9, 2.2, 2.1)
  tower(0, -3.1, 0.92, 9.2, 3.0, 1.0, true)
  for (const s of [1, -1]) add(0.5 + s * 0.05, WOOD, () => brazier(c, 2.25 * s, 1.15, 1.05, '#69717F'), { flame: [2.25 * s, 1.35, 1.15, 0.9] })
}

function bunker(c: Clay, d: Dress, add: Add) {
  const [wall, low, pale, dark] = ['#A9B0AA', '#8A918C', '#C6CCC3', '#3F4654']
  const sand = ['#C2B189', '#AE9E74', '#D0C198']
  const hazard = (long: number, x: number, y: number, z: number) => { const n = Math.round(long / 0.36); c.box(long, 0.26, 0.05, '#F2B630', x, y, z, { bare: true }); for (let i = 0; i < n; i++) c.plate([[0, 0.01], [0.17, 0.01], [0.3, 0.25], [0.13, 0.25]], 0.07, '#22252B', x - long / 2 + 0.03 + i * 0.36, y, z, { bare: true }) }
  for (const s of [1, -1]) for (let g = 0; g < 2; g++) {
    const x = (2.0 + g * 1.35) * s
    add(0.3 + g * 0.2, wall, () => { c.box(1.38, 1.7, 2.0, wall, x, 0, -0.2, { d2: 1.35 }).box(0.24, 1.72, 2.1, low, x + 0.62 * s, 0, -0.17, { d2: 1.42 }); hazard(1.1, x - 0.05 * s, 0.12, 0.74) })
    add(1.8 + g * 0.9 + (s > 0 ? 0.25 : 0), pale, () => {
      c.box(1.38, 1.1, 1.35, wall, x, 1.7, -0.2, { d2: 0.95 }).box(1.42, 0.24, 1.2, pale, x, 2.8, -0.2).box(0.94, 0.26, 0.2, '#14161A', x, 2.02, 0.36, { bare: true }).limb([x, 2.14, 0.3], [x, 2.14, 1.1], 0.06, 0.05, dark, 5)
      c.box(1.3, 0.16, 0.1, d.cloth, x, 2.52, 0.31, { bare: true })
    })
  }
  // Blast door.
  add(0, low, () => {
    c.box(2.8, 2.6, 2.2, low, 0, 0, -0.3, { w2: 2.6, d2: 1.9 }).plate([[-1.06, 0], [1.06, 0], [1.06, 1.7], [0.7, 2.3], [-0.7, 2.3], [-1.06, 1.7]], 0.24, '#F2B630', 0, 0, 0.74).plate([[-0.9, 0], [0.9, 0], [0.9, 1.62], [0.58, 2.12], [-0.58, 2.12], [-0.9, 1.62]], 0.3, dark, 0, 0, 0.75, { bare: true })
    for (const y of [0.5, 1.05, 1.6]) c.box(1.66, 0.07, 0.06, '#6A7488', 0, y, 0.91, { bare: true })
    c.box(0.07, 2.08, 0.06, '#14161A', 0, 0, 0.92, { bare: true })
  }, { roof: 2.6 })
  add(2.1, d.cloth, () => {
    c.box(2.6, 1.3, 1.9, low, 0, 2.6, -0.3, { w2: 2.4, d2: 1.7 }).box(2.7, 0.24, 1.96, pale, 0, 3.9, -0.3).box(2.0, 0.52, 0.12, d.cloth, 0, 3.0, 0.6).plate(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * 0.628; const r = i % 2 ? 0.1 : 0.25; return [Math.cos(a) * r, Math.sin(a) * r] as const }), 0.1, '#F6F2E4', 0, 3.26, 0.66, { bare: true })
    for (const x of [1.14, -1.14]) c.gem(0.13, '#FF5038', x, 3.66, 0.56, [1, 1, 1], { lamp: true })
  }, { roof: 4.12 })
  // Command tower.
  add(0.1, wall, () => c.box(3.4, 3.4, 2.6, wall, 0, 0, -2.6, { w2: 3.0, d2: 2.4 }), { mast: [0, 3.4, -2.6] })
  add(2.3, wall, () => { c.box(2.9, 3.9, 2.4, wall, 0, 3.4, -2.6, { w2: 2.0, d2: 1.8 }); for (const s of [1, -1]) c.box(0.28, 3.9, 2.5, low, 0.9 * s, 3.4, -2.58, { d2: 1.9, lean: -0.24 * s }); for (const y of [4.3, 5.4]) c.box(0.9, 0.22, 0.1, '#FFE08A', 0, y, -1.42 - (y - 4.3) * 0.08, { lamp: true }) }, { mast: [0, 7.3, -2.6] })
  add(3.6, '#7FD8F5', () => { c.box(2.2, 0.6, 1.9, low, 0, 7.3, -2.6, { w2: 3.3, d2: 2.8 }).box(3.1, 0.8, 2.6, '#8BE0FA', 0, 7.9, -2.6, { w2: 3.4, d2: 2.9, lamp: true }); for (const x of [-1.55, -0.78, 0, 0.78, 1.55]) c.box(0.12, 0.82, 2.72, dark, x, 7.9, -2.6, { d2: 3.0, lean: x * 0.08, bare: true }) }, { mast: [0, 8.7, -2.6] })
  add(4.4, dark, () => c.box(3.6, 0.44, 3.1, dark, 0, 8.7, -2.6, { w2: 2.8, d2: 2.3 }).box(3.64, 0.14, 3.14, d.cloth, 0, 8.68, -2.6, { bare: true }), { mast: [-0.8, 9.1, -2.6] })
  add(5.2, pale, () => { c.post(0.13, 0.09, 0.8, 5, dark, 0.9, 9.1, -2.5); c.group(0.9, 9.9, -2.5, () => c.post(0.14, 1.0, 0.42, 9, pale).limb([0, 0.3, 0], [0, 1.0, 0], 0.03, 0.03, dark, 3).gem(0.09, '#FF5038', 0, 1.05, 0, [1, 1, 1], { lamp: true }), { ry: -0.5, rx: 0.95 }) })
  add(5.6, dark, () => { c.limb([-0.8, 9.1, -2.6], [-0.8, 12.4, -2.6], 0.1, 0.05, dark); for (const y of [0.9, 1.7, 2.5]) c.box(1.0 - y * 0.25, 0.06, 0.06, dark, -0.8, 9.1 + y, -2.6, { bare: true }); c.gem(0.13, '#FF5038', -0.8, 12.5, -2.6, [1, 1, 1], { lamp: true }) }, { mast: [-0.8, 10.6, -2.6] })
  // Gun turrets at both ends.
  for (const s of [1, -1]) {
    const x = 4.15 * s
    add(0.8 + (s > 0 ? 0.3 : 0), wall, () => c.post(1.1, 1.0, 1.9, 6, wall, x, 0, -0.2))
    add(3 + (s > 0 ? 0.3 : 0), pale, () => c.post(1.0, 0.94, 1.7, 6, wall, x, 1.9, -0.2).post(1.1, 1.1, 0.24, 6, pale, x, 3.6, -0.2).post(0.98, 0.97, 0.3, 6, d.cloth, x, 3.1, -0.2))
    add(4.8 + (s > 0 ? 0.3 : 0), '#7E8B58', () => c.group(x, 3.84, -0.2, () => { c.post(0.56, 0.5, 0.28, 7, dark).box(1.1, 0.68, 1.1, '#84935A', 0, 0.26, 0, { w2: 0.7, d2: 0.76 }).box(0.34, 0.69, 1.12, d.cloth, 0, 0.26, 0, { w2: 0.24, d2: 0.78, bare: true }); for (const b of [0.2, -0.2]) c.limb([b, 0.56, 0.3], [b, 1.2, 1.9], 0.1, 0.08, dark, 5).limb([b, 1.16, 1.8], [b, 1.26, 2.04], 0.13, 0.13, dark, 5) }, { ry: -0.18 * s }))
  }
  for (const s of [1, -1]) add(0.4 + s * 0.05, sand[0], () => { for (let r = 0; r < 2; r++) for (let i = 0; i < 4 - r; i++) c.box(0.5, 0.24, 0.34, sand[(i + r) % 3], (1.6 + i * 0.48 + r * 0.24) * s, r * 0.22, 1.16, { w2: 0.42, d2: 0.26, ry: ((i * 7) % 3 - 1) * 0.08 }) }, { flame: [1.5 * s, 0.5, 1.3, 0] })
}

const BUILD = [crag, keep, bunker] as const

/** Side 0's castle around its own middle, the front looking along +x. */
export function castle(d: Dress, age: Age): Fort {
  const c = new Clay()
  const pieces: Piece[] = []
  BUILD[age](c, d, (stays, color, make, more = {}) => pieces.push({ stays, color, make, ...more }))
  pieces.sort((a, b) => a.stays - b.stays)
  c.group(0, 0, 0, () => pieces.forEach((p) => c.chunk(p.color, p.make)), { ry: Math.PI / 2 })
  const best = <T,>(of: (p: Piece) => T | undefined, n: number, or: T, high: (t: T) => number) => pieces.slice(0, n).reduce((top, p) => { const t = of(p); return t !== undefined && high(t) > high(top) ? t : top }, or)
  const turned = ([x, y, z]: readonly [number, number, number]) => [z, y, -x] as const
  return {
    shape: c.geometry(), chunks: c.chunks,
    roof: (n) => best((p) => p.roof, n, 0, (y) => y),
    mast: (n) => turned(best((p) => p.mast, n, [0, 0, -2] as const, (at) => at[1])),
    flames: pieces.flatMap((p, i) => (p.flame?.[3] ? [{ x: p.flame[2], y: p.flame[1], z: -p.flame[0], size: p.flame[3], needs: i + 1 }] : [])),
    tall: [8.4, 12.5, 12.5][age],
  }
}
