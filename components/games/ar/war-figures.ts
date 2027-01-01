// Chiến Tranh Trên Bàn — everything made of little boxes: soldiers in movable parts, the castles, the mines, the field.
// Light is painted on (the sun never moves), so one plain material draws them all. Figures look along +x.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WALL, type Fighter } from '@/lib/games/ar/war'

/** Size, middle, colour. */
type Box = [w: number, h: number, d: number, x: number, y: number, z: number, color: string]

const LIGHT = [0.86, 0.7, 1.1, 0.5, 0.95, 0.78]

function boxes(list: Box[]): THREE.BufferGeometry {
  const parts = list.map(([w, h, d, x, y, z, color]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z)
    const c = new THREE.Color(color)
    g.setAttribute('color', new THREE.Float32BufferAttribute(LIGHT.flatMap((v) => Array.from({ length: 4 }, () => [c.r * v, c.g * v, c.b * v]).flat()), 3))
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    return g
  })
  const all = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return all
}

const SKIN = '#E8B98A'
const STEEL = '#C9CED6'
const DARK = '#3A3A48'
const WOOD = '#8A5A32'
const GOLD = '#F2C230'

export type Figure = Fighter | 'mo'
export type Joint = 'body' | 'left' | 'right' | 'arm'
export const JOINTS: readonly Joint[] = ['body', 'left', 'right', 'arm']
export interface Model { parts: Record<Joint, THREE.BufferGeometry>; /** Where the legs and the arm turn. */ hip: number; stance: number; shoulder: [number, number, number]; size: number; /** Top of the head. */ tall: number }

function soldier(color: string, more: { head: Box[]; body?: Box[]; arm: Box[] }): Model {
  const leg = () => boxes([[0.15, 0.34, 0.14, 0, -0.17, 0, DARK]])
  return {
    parts: {
      body: boxes([[0.22, 0.36, 0.36, 0, 0.52, 0, color], [0.24, 0.07, 0.38, 0, 0.37, 0, DARK], [0.24, 0.24, 0.24, 0, 0.82, 0, SKIN], ...more.head, ...(more.body ?? [])]),
      left: leg(),
      right: leg(),
      arm: boxes([[0.11, 0.3, 0.11, 0, -0.12, 0, color], [0.1, 0.08, 0.1, 0, -0.29, 0, SKIN], ...more.arm]),
    },
    hip: 0.35, stance: 0.1, shoulder: [0, 0.66, 0.24], size: 1, tall: 1.05,
  }
}

export function figures(color: string): Record<Figure, Model> {
  return {
    kiem: soldier(color, {
      head: [[0.28, 0.12, 0.28, 0, 0.95, 0, STEEL], [0.05, 0.16, 0.06, 0.13, 0.84, 0, STEEL], [0.08, 0.12, 0.05, 0, 1.06, 0, color]],
      body: [[0.06, 0.4, 0.32, 0.2, 0.52, -0.17, color], [0.07, 0.12, 0.1, 0.22, 0.52, -0.17, STEEL], [0.1, 0.1, 0.1, 0.1, 0.52, -0.2, SKIN]],
      arm: [[0.5, 0.06, 0.035, 0.32, -0.28, 0, '#EEF1F5'], [0.05, 0.16, 0.06, 0.08, -0.28, 0, GOLD]],
    }),
    cung: soldier(color, {
      head: [[0.29, 0.14, 0.29, -0.02, 0.94, 0, '#4B6B3C'], [0.06, 0.26, 0.28, -0.13, 0.82, 0, '#4B6B3C']],
      body: [[0.12, 0.34, 0.12, -0.16, 0.58, 0.05, WOOD], [0.3, 0.08, 0.08, 0.16, 0.6, -0.2, color], [0.05, 0.3, 0.05, 0.36, 0.6, -0.2, WOOD], [0.05, 0.16, 0.05, 0.31, 0.8, -0.2, WOOD], [0.05, 0.16, 0.05, 0.31, 0.4, -0.2, WOOD]],
      arm: [],
    }),
    lon: {
      parts: {
        body: boxes([[0.42, 0.56, 0.62, 0, 0.72, 0, '#7D9A62'], [0.46, 0.2, 0.66, 0, 0.45, 0, color], [0.44, 0.1, 0.64, 0, 0.98, 0, color], [0.32, 0.3, 0.32, 0.06, 1.18, 0, '#8CAB6E'], [0.08, 0.07, 0.26, 0.22, 1.22, 0, DARK], [0.08, 0.2, 0.08, 0.02, 1.38, 0.17, '#EDE6D2'], [0.08, 0.2, 0.08, 0.02, 1.38, -0.17, '#EDE6D2'], [0.18, 0.5, 0.18, 0.04, 0.7, -0.4, '#7D9A62']]),
        left: boxes([[0.24, 0.42, 0.24, 0, -0.21, 0, '#6B8553']]),
        right: boxes([[0.24, 0.42, 0.24, 0, -0.21, 0, '#6B8553']]),
        arm: boxes([[0.19, 0.5, 0.19, 0, -0.2, 0, '#7D9A62'], [0.66, 0.14, 0.14, 0.36, -0.46, 0, WOOD], [0.3, 0.26, 0.26, 0.72, -0.46, 0, '#6F4523']]),
      },
      hip: 0.43, stance: 0.17, shoulder: [0.02, 0.92, 0.42], size: 1.45, tall: 1.5,
    },
    mo: soldier('#9A8F7E', {
      head: [[0.3, 0.1, 0.3, 0, 0.95, 0, GOLD], [0.1, 0.07, 0.1, 0.14, 0.99, 0, '#FFF6C8']],
      body: [[0.05, 0.1, 0.38, 0.1, 0.62, 0, color]],
      arm: [[0.42, 0.05, 0.05, 0.24, -0.28, 0, WOOD], [0.06, 0.36, 0.06, 0.44, -0.28, 0, STEEL]],
    }),
  }
}

/** Anything small and hard: arrows, bolts, splinters. */
export const splinter = () => boxes([[1, 1, 1, 0, 0, 0, '#FFFFFF']])
export const arrow = () => boxes([[0.5, 0.045, 0.045, 0, 0, 0, '#5A3D22'], [0.1, 0.08, 0.08, 0.27, 0, 0, '#F4F6F8'], [0.1, 0.12, 0.03, -0.22, 0, 0, '#FFFFFF']])
export const bolt = () => boxes([[1, 0.11, 0.11, 0, 0, 0, '#4A3320'], [0.24, 0.2, 0.2, 0.55, 0, 0, '#F4F6F8'], [0.2, 0.28, 0.06, -0.42, 0, 0, '#E5484D'], [0.2, 0.06, 0.28, -0.42, 0, 0, '#E5484D']])
/** Turns on its own axis, aims along +x. */
export const crossbow = (color: string) => boxes([[0.16, 0.4, 0.16, 0, 0.2, 0, WOOD], [1, 0.14, 0.18, 0.1, 0.45, 0, WOOD], [0.12, 0.1, 1.1, 0.42, 0.5, 0, color], [0.3, 0.08, 0.14, 0.32, 0.5, 0.42, color], [0.3, 0.08, 0.14, 0.32, 0.5, -0.42, color]])

// ── Castle ────────────────────────────────────────────────────

export const BRICK = 0.5
/** Where the crossbow stands, in steps from the middle of the castle, towards the enemy. */
export const PERCH: [number, number, number] = [0.25, 3, 0]
export interface Brick { x: number; y: number; z: number; color: string }

/** Side 0's castle around its own middle, the front looking along +x. In the order in which it stands longest. */
export function castle(color: string): Brick[] {
  const out: (Brick & { stays: number })[] = []
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const put = (i: number, j: number, k: number, special?: string) => {
    const grey = 0.27 + rnd() * 0.13
    out.push({ x: i * BRICK, y: (j + 0.5) * BRICK, z: k * BRICK, color: special ?? `#${new THREE.Color(grey, grey, grey * 1.04).getHexString()}`, stays: j + rnd() * 1.6 })
  }
  // Front wall with a gate, battlements on top.
  for (let k = -4; k <= 4; k++) for (let j = 0; j < 4; j++) {
    if (Math.abs(k) <= 1 && j < 2) continue
    if (j === 3 && k % 2) continue
    put(2, j, k, j === 3 ? color : undefined)
  }
  // Corner towers.
  for (const c of [-5, 5]) for (let i = 1; i <= 2; i++) for (let k = 0; k <= 1; k++) for (let j = 0; j < 6; j++) {
    if (j === 5 && (i + k) % 2) continue
    put(i, j, c - Math.sign(c) * k, j === 5 ? color : undefined)
  }
  // The keep, a walkway short of the wall: this is what carries the crossbow.
  for (let i = -1; i <= 1; i++) for (let k = -2; k <= 2; k++) for (let j = 0; j < 6; j++) {
    const edge = Math.abs(i) === 1 || Math.abs(k) === 2
    if (!edge && j < 5) continue
    put(i, j, k, j === 4 && edge ? color : undefined)
  }
  return out.sort((a, b) => a.stays - b.stays)
}
export const FLAG_AT: [number, number, number] = [-0.5, 3, 0]
export const flag = (color: string) => boxes([[0.07, 1.5, 0.07, 0, 0.75, 0, WOOD], [0.04, 0.45, 0.75, 0, 1.25, 0.4, color]])

// ── Mine ──────────────────────────────────────────────────────

/** Beside the field, on side 0; mirrored for side 1. */
export const MINE: [number, number] = [-(WALL - 1.3), 2.75]
export const GATE: [number, number] = [-WALL, 0.4]
export const mine = () => boxes([
  [0.7, 0.5, 0.6, 0, 0.25, 0.15, '#6E6A72'], [0.5, 0.4, 0.5, 0.5, 0.2, 0.2, '#7C7882'], [0.45, 0.35, 0.45, -0.5, 0.17, 0.2, '#625E68'], [0.4, 0.35, 0.4, 0.1, 0.62, 0.2, '#7C7882'],
  [0.2, 0.2, 0.2, 0.1, 0.45, -0.18, GOLD], [0.18, 0.18, 0.18, 0.5, 0.3, -0.08, GOLD], [0.16, 0.16, 0.16, -0.45, 0.28, -0.05, GOLD], [0.15, 0.15, 0.15, 0.15, 0.84, 0.15, GOLD],
])

// ── The field ─────────────────────────────────────────────────

/** Whole board in steps. Its length is what the player picks in metres. */
export const BOARD = { long: 24, wide: 7.6, thick: 0.25 }

export function ground(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  const px = 16
  c.width = BOARD.long * px
  c.height = BOARD.wide * px
  const g = c.getContext('2d')
  if (!g) return c
  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const cell = 4
  for (let x = 0; x < c.width; x += cell) for (let y = 0; y < c.height; y += cell) {
    const z = Math.abs(y + cell / 2 - c.height / 2) / px
    // A trodden road down the middle with a ragged edge.
    const road = z < 1.15 + Math.sin(x * 0.05) * 0.2 + rnd() * 0.35
    g.fillStyle = road ? `hsl(34 ${30 + rnd() * 6}% ${46 + rnd() * 8}%)` : `hsl(${98 + rnd() * 14} ${34 + rnd() * 10}% ${34 + rnd() * 9}%)`
    g.fillRect(x, y, cell, cell)
  }
  for (let i = 0; i < 90; i++) {
    const y = rnd() * c.height
    if (Math.abs(y - c.height / 2) < 1.7 * px) continue
    g.fillStyle = ['#F2E27A', '#F4F4F0', '#4C7A3A', '#4C7A3A'][Math.floor(rnd() * 4)]
    g.fillRect(Math.floor((rnd() * c.width) / 2) * 2, Math.floor(y / 2) * 2, 2, 2)
  }
  g.fillStyle = 'rgba(255,255,255,0.35)'
  for (let y = px; y < c.height - px; y += 12) g.fillRect(c.width / 2 - 1, y, 2, 6)
  return c
}
