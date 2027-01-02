// Chiến Tranh Trên Bàn — the field both armies fight over, and what lies behind it all when there is no room to be seen.
// Each half belongs to one side and looks like the age that side has reached: trodden earth, then cobbles, then asphalt.
import * as THREE from 'three'
import { CLAIM, MINES, WIDE, type Age } from '@/lib/games/ar/war'
import { LANDS, type MapId } from '@/lib/games/ar/war-maps'
import { Clay, type P3 } from './facets'
import { MINE } from './war-things'

/** Whole board in steps. Its length is what the player picks in metres. */
export const BOARD = { long: 32, wide: 9.4, thick: 0.16 }

/** How far the shadow under the board reaches beyond its edge, in steps. */
export const SHADE = 3
/**
 * The shadow where the board meets the table: darkest right at the edge and gone a hand further out. This, more than
 * anything, is what makes it lie on the table instead of hovering over it.
 */
export function shade(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  const px = 6
  c.width = Math.round((BOARD.long + SHADE * 2) * px)
  c.height = Math.round((BOARD.wide + SHADE * 2) * px)
  const g = c.getContext('2d')
  if (!g) return c
  const image = g.createImageData(c.width, c.height)
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const out = (at: number, all: number, half: number) => Math.max(0, Math.abs((at + 0.5) / px - all / 2 / px) - half)
    const far = Math.hypot(out(x, c.width, BOARD.long / 2), out(y, c.height, BOARD.wide / 2)) / SHADE
    image.data[(y * c.width + x) * 4 + 3] = far >= 1 ? 0 : 255 * (0.34 * (1 - far) ** 2 + 0.34 * Math.max(0, 1 - far * 7))
  }
  g.putImageData(image, 0, 0)
  return c
}

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const WOOD = '#7A5230'
const WOOD2 = '#96683F'
const BONE = '#F1E8D2'
const STONES = ['#8B8379', '#9C9387', '#7B746C', '#A79D8F'] as const

type Four = readonly [string, string, string, string]
/** What grows there. Open grass is the one that changes most from age to age. */
const GRASS: Record<MapId, readonly [Four, Four, Four]> = {
  dong: [['#D2A05E', '#C6954F', '#DCAE6B', '#B3A056'], ['#71B85A', '#7CC465', '#66AC52', '#8ACB6B'], ['#9AA56C', '#8F9B66', '#A4AE77', '#858F60']],
  ho: [['#8CB765', '#9CC26F', '#80AA5B', '#B3B568'], ['#6DB867', '#7AC472', '#62AC5E', '#88CC78'], ['#8AA877', '#7F9D6E', '#96B281', '#748F66']],
  da: [['#B59B68', '#A98F5E', '#C1A875', '#9A9058'], ['#9AA566', '#8E995E', '#A6B172', '#828C57'], ['#9A9A7C', '#8F8F73', '#A5A588', '#84846A']],
  rung: [['#7C9A4E', '#8AA859', '#6F8C46', '#96A04F'], ['#4F9450', '#5BA05A', '#468749', '#69AB61'], ['#6C8A5A', '#627F52', '#779564', '#58734A']],
  tuyet: [['#DCE6F2', '#CEDAE9', '#E8F0F8', '#C2D0E2'], ['#DCE6F2', '#CEDAE9', '#E8F0F8', '#C2D0E2'], ['#D2D9E4', '#C4CCDA', '#DEE4ED', '#B6C0D0']],
  cat: [['#E6C283', '#DAB575', '#EFCF95', '#CDA868'], ['#E9CA90', '#DDBD82', '#F2D7A2', '#D0AE72'], ['#D6BE92', '#C9B186', '#E1CBA2', '#BBA378']],
}
const ROAD: readonly (readonly [string, string, string])[] = [['#B98353', '#AD7849', '#C5905F'], ['#A89274', '#9C866A', '#B49F82'], ['#6A7186', '#626A7E', '#727A90']]
const ROAD_AT: Partial<Record<MapId, readonly [string, string, string]>> = { tuyet: ['#A9B5C9', '#9CA9BF', '#B6C1D3'] }
const COBBLES = ['#C9C0B2', '#B5AC9F', '#D6CEC2', '#A89F93'] as const
const EARTH: Partial<Record<MapId, readonly [string, string]>> = { tuyet: ['#8792AB', '#9EA9C0'], cat: ['#B98D58', '#CBA06A'] }

/** A flat piece on the ground, drawn in x and z. */
const flat = (c: Clay, shape: readonly (readonly [number, number])[], y: number, color: string) => {
  const ps = shape.map(([x, z]) => [x, y, z] as P3)
  const area = shape.reduce((s, [x, z], i) => { const [a, b] = shape[(i + 1) % shape.length]; return s + x * b - a * z }, 0)
  c.solid(ps, [ps.map((_, i) => (area < 0 ? i : ps.length - 1 - i))], color, { bare: true })
}
const ring = (c: Clay, x: number, z: number, r: number, r2: number, y: number, n: number, color: string, every = 1) => {
  for (let i = 0; i < n; i += every) { const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]; flat(c, [[x + Math.cos(a) * r, z + Math.sin(a) * r], [x + Math.cos(b) * r, z + Math.sin(b) * r], [x + Math.cos(b) * r2, z + Math.sin(b) * r2], [x + Math.cos(a) * r2, z + Math.sin(a) * r2]], y, color) }
}
const disc = (c: Clay, x: number, z: number, r: number, y: number, n: number, color: (i: number) => string) => { for (let i = 0; i < n; i++) { const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]; flat(c, [[x, z], [x + Math.cos(a) * r, z + Math.sin(a) * r], [x + Math.cos(b) * r, z + Math.sin(b) * r]], y, color(i)) } }

const pine = (c: Clay, x: number, z: number, s: number, leaf: string, snow: boolean) => {
  c.post(0.11 * s, 0.08 * s, 1.35 * s, 5, WOOD, x, 0, z)
  for (let i = 0; i < 3; i++) c.post((0.64 - i * 0.16) * s, i === 2 ? 0 : 0.1 * s, (0.72 - i * 0.06) * s, 6, snow && i ? '#EEF4FB' : leaf, x, (1.15 + i * 0.44) * s, z, { ry: i * 0.5 })
}
const sandbags = (c: Clay, x: number, z: number, along: number) => { for (let r = 0; r < 2; r++) for (let i = 0; i < 4 - r; i++) c.box(0.46, 0.22, 0.32, ['#C2B189', '#AE9E74', '#D0C198'][(i + r) % 3], x + (i * 0.44 + r * 0.22 - 0.66) * along, r * 0.2, z, { w2: 0.38, d2: 0.24 }) }

export interface Ground { shape: THREE.BufferGeometry; /** Torches: where, and how high the fire sits. */ fires: readonly (readonly [number, number, number])[] }

/** Side 0's half of the board; the other one is the same turned half way round, as the land itself is. */
export function half(map: MapId, age: Age): Ground {
  const c = new Clay()
  const rnd = dice(7 + age * 31)
  const of = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]
  const fires: [number, number, number][] = []
  const [x0, zz] = [-BOARD.long / 2, BOARD.wide / 2]
  const [nx, nz] = [26, 15]
  const grass = GRASS[map][age]
  const road = ROAD_AT[map] && age < 2 ? ROAD_AT[map]! : ROAD[age]
  const spot: P3[] = []
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const [ex, ez] = [i === 0 || i === nx, j === 0 || j === nz]
    spot.push([x0 + (i / nx) * -x0 + (ex ? 0 : (rnd() - 0.5) * 0.34), ex || ez ? 0 : (rnd() - 0.5) * 0.03, -zz + (j / nz) * zz * 2 + (ez ? 0 : (rnd() - 0.5) * 0.34)])
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const [a, b, d, e] = [i * (nz + 1) + j, i * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j].map((k) => spot[k])
    for (const t of (i + j) % 2 ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]]) {
      const [x, z] = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3]
      const wood = LANDS[map].woods.some((w) => Math.hypot(w.x - x, w.z - z) < w.r + 0.1)
      const bare = LANDS[map].blocks.some((w) => Math.hypot(w.x - x, w.z - z) < w.r + 0.25)
      const on = Math.abs(z) < (age === 2 ? 1.1 : 1.2 + Math.sin(x * 0.8) * 0.22 + rnd() * 0.25)
      c.solid(t, [[0, 1, 2]], wood ? (map === 'tuyet' ? of(['#AEBFD6', '#A2B4CD']) : of(['#3F7440', '#386A3B', '#477E46'])) : bare ? (map === 'ho' ? '#E8D29A' : of(['#948B80', '#A0978B'])) : on ? of(road) : of(grass), { bare: true })
    }
  }
  // The side of the board: broken earth, with rocks sticking out of it.
  const [deep, soil] = EARTH[map] ?? ['#6B4A34', '#80593E']
  for (let i = 0; i < 18; i++) for (const s of [1, -1]) c.gem(0.22 + rnd() * 0.2, rnd() < 0.5 ? deep : soil, x0 + 0.4 + i * 0.88 + rnd() * 0.4, -0.22, s * (zz - 0.06), [1.3, 0.7, 0.7], { ry: rnd() * 6, bare: true })
  for (let i = 0; i < 10; i++) c.gem(0.24 + rnd() * 0.2, rnd() < 0.5 ? deep : soil, x0 + 0.05, -0.22, -zz + 0.5 + i * 0.93, [0.7, 0.7, 1.3], { ry: rnd() * 6, bare: true })

  const inTheWay = (x: number, z: number, r: number) => [...LANDS[map].blocks, ...LANDS[map].woods].some((b) => Math.hypot(b.x - x, b.z - z) < b.r + r)
  if (age === 1) for (let i = 0; i < 74; i++) {
    const [x, z] = [x0 + 2.4 + rnd() * (-x0 - 2.6), (rnd() * 2 - 1) * 1.1]
    if (!inTheWay(x, z, 0.1)) { const [w, d, a] = [0.2 + rnd() * 0.12, 0.15 + rnd() * 0.1, rnd() * 0.5]; flat(c, [0, 1, 2, 3, 4].map((k) => { const t = a + k * 1.257; return [x + Math.cos(t) * w, z + Math.sin(t) * d] as const }), 0.03, of(COBBLES)) }
  }
  if (age === 2) {
    for (let i = 0; i < 9; i++) { const x = -0.9 - i * 1.5; if (!inTheWay(x, 0, 0.3)) flat(c, [[x, -0.05], [x - 0.75, -0.05], [x - 0.75, 0.05], [x, 0.05]], 0.03, '#F3EBD3') }
    for (const z of [1.02, -1.02]) for (let i = 0; i < 12; i++) { const x = -i * 1.15; if (!inTheWay(x - 0.5, z, 0.3)) flat(c, [[x, z - 0.035], [x - 1.15, z - 0.035], [x - 1.15, z + 0.035], [x, z + 0.035]], 0.03, '#D9D2BC') }
  }
  // Something small here and there on the grass: nobody trips over it.
  for (let i = 0; i < 46; i++) {
    const [x, z] = [x0 + 2.6 + rnd() * (-x0 - 2.8), (1.5 + rnd() * 2.7) * (rnd() < 0.5 ? 1 : -1)]
    if (inTheWay(x, z, 0.2)) continue
    if (age === 2 && i < 5) { const r = 0.34 + rnd() * 0.2; disc(c, x, z, r, 0.026, 7, () => of(['#4B4742', '#403D3A'])); for (let k = 0; k < 7; k++) c.gem(0.09, '#7C7266', x + Math.cos(k * 0.9) * r, 0.02, z + Math.sin(k * 0.9) * r, [1, 0.7, 1], { bare: true }); continue }
    if (i % 3 === 0) c.gem(0.07 + rnd() * 0.08, of(map === 'tuyet' ? ['#FFFFFF', '#B9CBDD'] : STONES), x, 0.02, z, [1, 0.7, 1], { bare: true })
    else for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; c.limb([x, 0, z], [x + Math.cos(a) * 0.14, 0.2 + rnd() * 0.16, z + Math.sin(a) * 0.14], 0.05, 0, map === 'tuyet' ? '#8FA3B8' : map === 'cat' ? '#B99A55' : ['#C2A84C', '#4F9A45', '#7C8A4E'][age], 3, { bare: true }) }
  }

  // Along both edges stands what tells the age; the mines need their place.
  const taken: (readonly [number, number])[] = [...MINES.map((m) => [m.x, Math.sign(m.z) * (WIDE + 0.75)] as const), ...MINES.map((m) => [m.x - 1.15, Math.sign(m.z) * (WIDE + 0.75)] as const), MINE]
  const free = (x: number, z: number, r: number) => x < -0.3 && !taken.some(([a, b]) => Math.hypot(a - x, b - z) < 1.15 + r) && !inTheWay(x, z, r)
  const torch = (x: number, z: number) => { if (!free(x, z, 0)) return; c.limb([x, 0, z], [x, 1.25, z], 0.07, 0.055, WOOD).post(0.1, 0.17, 0.18, 5, age ? '#69717F' : '#5A3E26', x, 1.2, z); fires.push([x, 1.36, z]) }
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) {
    const x = -1.5 - i * 1.28 - rnd() * 0.3
    const z = s * (WIDE + 0.75 + rnd() * 0.4)
    const what = (i * 3 + (s > 0 ? 1 : 0)) % 5
    if (!free(x, z, 0.2)) continue
    if (age < 2 && what === 0) torch(x, s * (WIDE + 0.5))
    else if (map === 'tuyet' && age < 2) pine(c, x, z, 0.75 + rnd() * 0.3, '#3F6F66', true)
    else if (age === 0) {
      if (what === 1 || what === 4) {
        const h = 1.5 + rnd() * 0.7
        c.limb([x, 0, z], [x + 0.18, h, z], 0.12, 0.08, WOOD, 5)
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + i; c.limb([x + 0.18, h, z], [x + 0.18 + Math.cos(a) * 0.8, h - 0.16 + (k % 2) * 0.2, z + Math.sin(a) * 0.8], 0.15, 0, ['#5E9C4B', '#6FAE56', '#4F8A41'][k % 3], 3) }
      } else if (what === 2) { for (let k = 0; k < 4; k++) for (const e of [1, -1]) c.bend([[x + k * 0.3, 0, z + 0.06 * e], [x + k * 0.3 + 0.03, 0.44, z + 0.34 * e], [x + k * 0.3 + 0.04, 0.76, z + 0.14 * e]], 0.06, BONE) }
      else c.gem(0.34 + rnd() * 0.16, of(STONES), x, 0.16, z, [1, 1.2, 0.9], { ry: i }).gem(0.22, of(STONES), x + 0.4, 0.08, z, [1, 1, 1], { ry: i * 2 })
    } else if (age === 1) {
      if (what === 1) { c.limb([x, 0, z], [x, 1.8, z], 0.055, 0.05, WOOD).limb([x - 0.34, 1.7, z], [x + 0.34, 1.7, z], 0.04, 0.04, WOOD).plate([[-0.28, 0], [-0.28, -0.8], [0, -1.02], [0.28, -0.8], [0.28, 0]], 0.05, '#F4C04A', x, 1.68, z) }
      else if (what === 3) for (let k = 0; k < 4; k++) c.limb([x + k * 0.26 - 0.4, 0, z + 0.14 * s], [x + k * 0.26 - 0.3, 0.72 + (k % 2) * 0.12, z - 0.2 * s], 0.08, 0, WOOD2)
      else pine(c, x, z, 0.7 + rnd() * 0.3, of(['#3F8A48', '#4A9852', '#367A40']), false)
    } else if (what === 0) { c.limb([x, 0, z], [x, 2.3, z], 0.06, 0.05, '#3F4654').limb([x, 2.28, z], [x, 2.34, z - 0.7 * s], 0.05, 0.045, '#3F4654').box(0.24, 0.08, 0.4, '#FFF0B8', x, 2.24, z - 0.72 * s, { lamp: true }) }
    else if (what === 1) for (const [a, b] of [[1, 1], [-1, 1], [1, -1]]) c.limb([x - 0.36 * a, 0.03, z - 0.36 * b], [x + 0.36 * a, 0.76, z + 0.36 * b], 0.075, 0.075, '#7A7168')
    else if (what === 2) sandbags(c, x, z, 1)
    else if (what === 3) for (const [a, b, k] of [[0, 0, '#B5452F'], [0.36, 0.1, '#5F6C42'], [0.14, -0.3, '#60708A']] as const) c.post(0.17, 0.17, 0.5, 7, k, x + a, 0, z + b * s)
    else { c.box(0.9, 0.9, 0.16, '#B3A999', x, 0, z + 0.2 * s).plate([[-0.45, 0], [0.2, 0], [-0.1, 0.5], [-0.45, 0.66]], 0.16, '#B3A999', x, 0.88, z + 0.2 * s).box(0.3, 0.34, 0.2, '#1E1C26', x + 0.08, 0.34, z + 0.2 * s, { bare: true }); for (let k = 0; k < 3; k++) c.gem(0.13, '#9C9284', x - 0.4 + k * 0.4, 0.04, z - 0.14 * s, [1, 0.8, 1], { ry: k }) }
  }
  return { shape: c.geometry(), fires }
}

/** What stands on the field besides soldiers: boulders, trees, the lake, the rings in which a mine is taken. */
export function terrain(map: MapId, mines: boolean): THREE.BufferGeometry {
  const c = new Clay()
  const { blocks, woods } = LANDS[map]
  const rnd = dice(23)
  if (map === 'ho') for (const { x, z, r } of blocks) {
    disc(c, x, z, r + 0.02, 0.035, 18, (i) => ['#3E9FD6', '#4AABDF', '#3793CB'][i % 3])
    disc(c, x + 0.1, z - 0.08, r * 0.62, 0.04, 11, (i) => ['#2F83BE', '#3A8FC9'][i % 2])
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; c.gem(0.13 + rnd() * 0.11, STONES[i % 4], x + Math.cos(a) * (r + 0.06), 0.05, z + Math.sin(a) * (r + 0.06), [1, 0.8, 1], { ry: i }) }
    for (const [px, pz] of [[-0.5, 0.6], [0.7, -0.35], [0.2, 0.9], [-0.85, -0.2]]) { disc(c, x + px * r * 0.9, z + pz * r * 0.9, 0.19, 0.055, 6, () => '#5FB04E'); c.gem(0.07, '#FFB8D8', x + px * r * 0.9, 0.1, z + pz * r * 0.9, [1, 1, 1], { bare: true }) }
    c.plate([[-0.46, 0.2], [-0.6, 0], [-0.46, -0.2], [0.3, -0.2], [0.62, 0], [0.3, 0.2]], 0.16, WOOD2, x, 0.13, z, { rx: Math.PI / 2 }).plate([[-0.4, 0.13], [-0.4, -0.13], [0.26, -0.13], [0.46, 0], [0.26, 0.13]], 0.18, '#5A3E26', x, 0.13, z, { rx: Math.PI / 2, bare: true })
  } else if (map === 'cat') for (const { x, z, r } of blocks) {
    // What is left of a temple: broken steps and a few pillars, each of another height.
    for (let i = 0; i < 3; i++) c.box(r * (1.7 - i * 0.42), 0.2, r * (1.7 - i * 0.42), ['#CDA86C', '#DBBA82', '#E8CE98'][i], x, i * 0.2, z)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + x
      const tall = 0.5 + rnd() * 0.95
      const [px, pz] = [x + Math.cos(a) * r * 0.68, z + Math.sin(a) * r * 0.68]
      c.box(0.34, 0.12, 0.34, '#EED8A8', px, 0, pz).post(0.14, 0.12, tall, 6, '#DDBE86', px, 0.1, pz).box(0.32, 0.12, 0.32, '#EED8A8', px, 0.1 + tall, pz, { rz: (rnd() - 0.5) * 0.16 })
    }
    c.limb([x + r * 0.25, 0.1, z - r * 0.9], [x + r * 0.85, 0.1, z - r * 0.8], 0.13, 0.13, '#DDBE86', 6)
  } else for (const { x, z, r } of blocks) {
    const tall = r * 1.5
    c.post(r * 0.86, r * 0.5, tall, 6, STONES[0], x, 0, z, { ry: x }).post(r * 0.5, r * 0.12, tall * 0.5, 5, STONES[1], x + 0.04, tall - 0.02, z, { ry: z, rz: 0.1 })
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + x; const s = r * (0.34 + rnd() * 0.2); c.gem(s, STONES[i % 4], x + Math.cos(a) * r * 0.66, s * 0.6, z + Math.sin(a) * r * 0.66, [1, 1.25, 1], { ry: i * 1.7 }) }
    if (map === 'tuyet') c.post(r * 0.56, r * 0.3, 0.2, 6, '#F4F8FC', x, tall - 0.06, z, { ry: x }).post(r * 0.3, 0, tall * 0.28, 5, '#FFFFFF', x + 0.01, tall * 1.26, z, { ry: z })
  }
  for (const { x, z, r } of woods) {
    const n = Math.round(r * 7)
    // Spread like the seeds of a sunflower: no two trees on top of each other. Crowns above everybody's heads, so that soldiers below can still be seen.
    for (let i = 0; i < n; i++) {
      const d = r * 0.95 * Math.sqrt((i + 0.5) / n)
      const a = i * 2.4 + x
      pine(c, x + Math.cos(a) * d, z + Math.sin(a) * d, 0.85 + rnd() * 0.4, (map === 'tuyet' ? ['#3F6F66', '#487C71', '#37625B'] : ['#3F8A48', '#4A9852', '#367A40'])[i % 3], map === 'tuyet')
    }
  }
  if (mines) for (const at of MINES) ring(c, at.x, at.z, CLAIM.near - 0.1, CLAIM.near, 0.036, 32, '#FFCB45', 2)
  return c.geometry()
}

// ── Behind it all, by night ───────────────────────────────────

const quad = (c: Clay, a: number, far: number, across: number, y: number, w: number, h: number, color: string) => {
  const [dx, dz] = [Math.cos(a), Math.sin(a)]
  const at = (k: number, yy: number): P3 => [dx * far - dz * k, yy, dz * far + dx * k]
  c.solid([at(across - w / 2, y), at(across + w / 2, y), at(across + w / 2, y + h), at(across - w / 2, y + h)], [[0, 1, 2, 3], [3, 2, 1, 0]], color, { bare: true, lamp: true })
}

/** What one sees past the table, in metres around it, the most of it along +x: burning mountains, snowy peaks, a city. */
export function horizon(age: Age): THREE.BufferGeometry {
  const c = new Clay()
  const rnd = dice(91 + age)
  const on = { bare: true }
  const at = (a: number, far: number) => [Math.cos(a) * far, Math.sin(a) * far] as const
  if (age === 0) {
    const volcano = (a: number, far: number, r: number, h: number) => {
      const [x, z] = at(a, far)
      c.post(r, r * 0.2, h, 9, '#6B4A72', x, -1.5, z, on).post(r * 0.19, r * 0.15, 0.3, 9, '#FF8A3A', x, h - 1.55, z, { lamp: true }).gem(r * 0.2, '#8A4A5E', x, h + 0.6, z, [1.5, 0.8, 1.5], on).gem(r * 0.3, '#5E3F66', x + r * 0.2, h + 2.2, z - r * 0.2, [1.5, 0.8, 1.5], on)
      // Lava runs down the side we see.
      for (const [off, long, w] of [[0.1, 0.72, 0.7], [-0.5, 0.45, 0.5], [0.62, 0.5, 0.45]]) for (let i = 0; i < 5; i++) {
        const [k, k2] = [(i / 5) * long, ((i + 1) / 5) * long]
        const p = (t: number, s: number): P3 => { const rr = r * (0.2 + 0.8 * t) * 1.0; const b = a + Math.PI + off * (0.7 + t * 0.5) + Math.sin(t * 9 + off * 7) * 0.05 + (s * w * 0.16 * (1 - t * 0.5)) / (t + 0.25); return [x + Math.cos(b) * rr, h * (1 - t) - 1.5, z + Math.sin(b) * rr] }
        c.solid([p(k, -1), p(k, 1), p(k2, 1), p(k2, -1)], [[0, 1, 2, 3], [3, 2, 1, 0]], i < 2 ? '#FFC04A' : '#FF6A2A', { bare: true, lamp: true })
      }
    }
    volcano(-0.28, 42, 13, 12)
    volcano(2.5, 46, 11, 9)
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + rnd() * 0.14; const [x, z] = at(a, 36 + rnd() * 9); c.post(3 + rnd() * 2.6, 0.6 + rnd() * 1.6, 2.6 + rnd() * 3.4, 6, ['#7A4E6E', '#6A4568', '#8A5A70'][i % 3], x, -1, z, { bare: true, ry: i }) }
  } else if (age === 1) {
    for (let i = 0; i < 30; i++) {
      const front = i % 2
      const a = (i / 30) * 6.283 + rnd() * 0.12
      const [x, z] = at(a, front ? 34 + rnd() * 3 : 46 + rnd() * 5)
      const h = (front ? 4.5 : 9.5) + rnd() * (front ? 2.5 : 5)
      const r = h * (front ? 1.0 : 0.72)
      const [hill, snow] = front ? ['#4E5C94', '#B9C8EC'] : ['#6272B0', '#E4ECFF']
      c.post(r, 0, h, 6, hill, x, -1.2, z, { bare: true, ry: i }).post(r * 0.42, 0, h * 0.425, 6, snow, x, h * 0.585 - 1.2, z, { bare: true, ry: i })
    }
    // A castle on a hill far away.
    const [x, z] = at(0.34, 31)
    c.post(4, 2.4, 2.4, 7, '#46548A', x, -1, z, on)
    for (const [k, h, r] of [[0, 2.8, 0.55], [1.1, 1.7, 0.4], [-1.1, 1.9, 0.4]]) c.post(r, r * 0.95, h, 6, '#7C8AC2', x, 1.3, z + k, on).post(r * 1.3, 0, r * 2.6, 6, '#5563A0', x, 1.3 + h, z + k, on).box(0.05, 0.3, 0.16, '#FFD98A', x - r * 1.02, 1.3 + h * 0.6, z + k, { lamp: true })
  } else for (let i = 0; i < 64; i++) {
    const front = i % 2
    const a = (i / 64) * 6.283
    const far = front ? 32 + rnd() * 3 : 42 + rnd() * 5
    const [x, z] = at(a, far)
    const h = (front ? 3 : 7) + rnd() * (front ? 4.5 : 9)
    const w = 2.2 + rnd() * 1.6
    c.box(w, h + 1, w, front ? '#3E4A82' : '#56639F', x, -1, z, { bare: true, ry: -a })
    if (i % 7 === 0) c.box(w * 0.5, 1.6, w * 0.5, '#3E4A82', x, h, z, { bare: true, ry: -a }).limb([x, h + 1.5, z], [x, h + 3.6, z], 0.08, 0.05, '#3E4A82', 3, on).gem(0.17, '#FF5A45', x, h + 3.7, z, [1, 1, 1], { lamp: true })
    for (let k = 0; k < (front ? 11 : 9); k++) quad(c, a, far - w / 2 - 0.05, (Math.floor(rnd() * 5) - 2) * w * 0.17, 0.3 + Math.floor(rnd() * ((h - 0.8) / 0.62)) * 0.62, w * 0.1, 0.34, rnd() < 0.72 ? '#FFD27A' : '#8BE0FA')
  }
  return c.geometry()
}

const GLOW: readonly (readonly [string, string])[] = [['#FF7A3C', '#6A2C5A'], ['#A99BEA', '#3A4690'], ['#FF9A5C', '#4A3F8C']]
/** The light along the horizon: strong at its foot, nothing at its top. */
export function dusk(age: Age): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(70, 70, 30, 32, 4, true).translate(0, 13, 0)
  const [low, high] = GLOW[age].map((c) => new THREE.Color(c))
  const tone = new THREE.Color()
  const list: number[] = []
  for (let i = 0; i < g.attributes.position.count; i++) { const k = Math.max(0, Math.min(1, (g.attributes.position.getY(i) + 2) / 30)); tone.copy(low).lerp(high, Math.min(1, k * 1.9)); list.push(tone.r, tone.g, tone.b, 0.85 * (1 - k) ** 1.4) }
  g.setAttribute('color', new THREE.Float32BufferAttribute(list, 4))
  return g
}
/** Mist at the foot of it all. */
export function mist(age: Age): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(30, 30, 5, 32, 1, true).translate(0, 1.5, 0)
  const tone = new THREE.Color(GLOW[age][1]).multiplyScalar(0.75)
  const list: number[] = []
  for (let i = 0; i < g.attributes.position.count; i++) list.push(tone.r, tone.g, tone.b, g.attributes.position.getY(i) > 1.5 ? 0 : 0.95)
  g.setAttribute('color', new THREE.Float32BufferAttribute(list, 4))
  return g
}
/** A searchlight: a long cone on its tip, fading as it goes up. */
export function beam(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1.7, 0.12, 26, 8, 1, true).translate(0, 13, 0)
  const list: number[] = []
  for (let i = 0; i < g.attributes.position.count; i++) list.push(0.72, 0.86, 1, g.attributes.position.getY(i) > 13 ? 0 : 0.34)
  g.setAttribute('color', new THREE.Float32BufferAttribute(list, 4))
  return g
}
