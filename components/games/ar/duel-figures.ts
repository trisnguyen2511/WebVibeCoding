// Đấu Trên Giấy — the animals, the sheet and the ink around it. Centimetres; animals look along +x.
import * as THREE from 'three'
import { type Animal, SHEET } from '@/lib/games/ar/duel'
import type { Hat } from '@/lib/games/ar/hats'
import { boxes, type Box } from './boxes'
import { hatBoxes } from './hat-figures'

const CREAM = '#FFF4DE'
const INK = '#1B1B2A'
const PINK = '#F7A8B8'

/** How far the paper floats above the table. */
export const FLOAT = 0.8
export const TRAY = { x: SHEET.x + 2.6, z: SHEET.z + 2.6 }

const eyes = (x: number, y: number, z: number, size = 0.24): Box[] => [1, -1].flatMap((s): Box[] => [[0.16, size * 1.6, size * 1.15, x - 0.02, y, z * s, INK, 'cau'], [0.1, size * 0.55, size * 0.5, x + 0.05, y + size * 0.4, z * s - size * 0.15, '#FFFFFF', 'cau']])

const HEADS: Record<Animal, (color: string) => Box[]> = {
  tho: (c) => [
    [1.35, 1.2, 1.5, 0.05, 2.15, 0, c], [0.66, 0.66, 1.05, 0.58, 1.9, 0, CREAM, 'cau'], [0.2, 0.2, 0.3, 0.88, 2.08, 0, PINK, 'cau'],
    [0.38, 1.7, 0.52, -0.2, 3.4, 0.42, c, 'cau'], [0.38, 1.7, 0.52, -0.2, 3.4, -0.42, c, 'cau'], [0.16, 1.2, 0.28, -0.06, 3.4, 0.42, PINK, 'cau'], [0.16, 1.2, 0.28, -0.06, 3.4, -0.42, PINK, 'cau'],
    [0.5, 0.5, 0.5, -0.95, 0.9, 0, CREAM, 'cau'], ...eyes(0.74, 2.36, 0.42),
  ],
  gau: (c) => [
    [1.5, 1.35, 1.8, 0.05, 2.2, 0, c], [0.72, 0.74, 1.15, 0.68, 1.95, 0, CREAM, 'cau'], [0.26, 0.28, 0.42, 1.0, 2.14, 0, INK, 'cau'],
    [0.36, 0.55, 0.55, -0.05, 2.98, 0.72, c, 'cau'], [0.36, 0.55, 0.55, -0.05, 2.98, -0.72, c, 'cau'], [0.16, 0.32, 0.32, 0.1, 2.98, 0.72, CREAM, 'cau'], [0.16, 0.32, 0.32, 0.1, 2.98, -0.72, CREAM, 'cau'],
    ...eyes(0.82, 2.48, 0.52),
  ],
  ech: (c) => [
    [1.5, 0.95, 1.9, 0.05, 2, 0, c], [1.3, 0.5, 1.66, 0.2, 1.66, 0, CREAM, 'cau'], [0.14, 0.09, 1.1, 0.78, 1.86, 0, INK],
    [0.6, 0.6, 0.6, 0.3, 2.7, 0.55, c, 'cau'], [0.6, 0.6, 0.6, 0.3, 2.7, -0.55, c, 'cau'], [0.2, 0.46, 0.46, 0.52, 2.72, 0.55, '#FFFFFF', 'cau'], [0.2, 0.46, 0.46, 0.52, 2.72, -0.55, '#FFFFFF', 'cau'],
    ...eyes(0.64, 2.7, 0.55, 0.2),
  ],
  rong: (c) => [
    [1.3, 1.15, 1.4, 0, 2.2, 0, c], [0.8, 0.6, 1, 0.85, 1.98, 0, c], [0.1, 0.12, 0.14, 1.26, 2.12, 0.28, INK, 'cau'], [0.1, 0.12, 0.14, 1.26, 2.12, -0.28, INK, 'cau'],
    [0.26, 0.8, 0.26, -0.3, 3.05, 0.42, CREAM, 'cau'], [0.26, 0.8, 0.26, -0.3, 3.05, -0.42, CREAM, 'cau'],
    [0.3, 0.42, 0.24, -0.72, 2.5, 0, CREAM, 'cau'], [0.3, 0.42, 0.24, -0.78, 1.8, 0, CREAM, 'cau'], [0.9, 0.36, 0.4, -1, 0.6, 0, c, 'cau'], [0.6, 0.26, 0.3, -1.6, 0.8, 0, c, 'cau'],
    [0.9, 1.1, 0.3, -0.75, 1.75, 0.85, CREAM, 'cau'], [0.9, 1.1, 0.3, -0.75, 1.75, -0.85, CREAM, 'cau'], ...eyes(0.68, 2.5, 0.42),
  ],
  meo: (c) => [
    [1.35, 1.2, 1.6, 0.05, 2.15, 0, c], [0.5, 0.5, 0.86, 0.66, 1.86, 0, CREAM, 'cau'], [0.16, 0.16, 0.22, 0.9, 2.0, 0, PINK, 'cau'],
    // Ears to a point, and whiskers.
    ...[1, -1].flatMap((s): Box[] => [[0.46, 0.5, 0.56, -0.05, 2.86, 0.52 * s, c, 'cau'], [0.32, 0.44, 0.34, -0.05, 3.16, 0.56 * s, c, 'cau'], [0.16, 0.44, 0.28, 0.13, 2.94, 0.54 * s, PINK, 'cau'], [0.07, 0.07, 0.62, 0.66, 1.98, 0.66 * s, CREAM], [0.07, 0.07, 0.56, 0.62, 1.8, 0.64 * s, CREAM]]),
    [0.36, 0.4, 0.36, -0.75, 0.8, 0, c, 'cau'], [0.3, 0.9, 0.3, -1.0, 1.25, 0, c, 'cau'], [0.34, 0.42, 0.34, -1.0, 1.75, 0, CREAM, 'cau'], ...eyes(0.72, 2.36, 0.44),
  ],
  voi: (c) => [
    [1.5, 1.4, 1.75, 0, 2.25, 0, c],
    // The trunk goes down and then up again.
    [0.6, 0.6, 0.6, 0.82, 2.05, 0, c, 'cau'], [0.5, 0.6, 0.5, 1.06, 1.68, 0, c, 'cau'], [0.44, 0.44, 0.44, 1.28, 1.38, 0, c, 'cau'], [0.4, 0.4, 0.4, 1.56, 1.4, 0, c, 'cau'], [0.3, 0.3, 0.3, 1.72, 1.6, 0, PINK, 'cau'],
    ...[1, -1].flatMap((s): Box[] => [[0.34, 1.3, 1.1, -0.1, 2.35, 1.16 * s, c, 'cau'], [0.2, 0.95, 0.78, 0.06, 2.33, 1.18 * s, PINK, 'cau'], [0.44, 0.2, 0.2, 0.86, 1.62, 0.4 * s, '#FFFFFF', 'cau']]),
    [0.2, 0.5, 0.2, -0.85, 1.1, 0, c, 'cau'], ...eyes(0.74, 2.56, 0.5),
  ],
}
const WIDTH: Record<Animal, number> = { tho: 1.2, gau: 1.6, ech: 1.35, rong: 1.25, meo: 1.15, voi: 1.75 }

/** Body, a foot and a fist; the last two are drawn twice. */
export function animal(kind: Animal, color: string, hat: Hat = 'khong') {
  const w = WIDTH[kind]
  return {
    body: boxes([[1.1, 1.3, w, 0, 1, 0, color], [0.34, 1.0, w * 0.7, 0.52, 0.95, 0, CREAM, 'cau'], ...HEADS[kind](color), ...hatBoxes(kind, hat)], 0.5, 3),
    foot: boxes([[0.8, 0.44, 0.56, 0.12, 0, 0, color]], 0.3, 3),
    fist: boxes([[0.74, 0.74, 0.74, 0, 0, 0, CREAM, 'cau'], [0.46, 0.66, 0.66, -0.3, 0, 0, color, 'cau']], 0.3, 3),
    wide: w,
  }
}

const wave = (i: number) => Math.sin(i * 12.9898) * 43758.5453 % 1
/** The sheet as it is now: straight at first, then with the ragged edge of torn paper. */
export function paper(x: number, z: number, torn: boolean): THREE.ShapeGeometry {
  const s = new THREE.Shape()
  const points: [number, number][] = []
  const side = (ax: number, az: number, bx: number, bz: number, salt: number) => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.45))
    for (let i = 0; i < n; i++) {
      const out = torn && i ? 0.05 + Math.abs(wave(i + salt)) * 0.34 : 0
      const [nx, nz] = [Math.sign(bz - az), -Math.sign(bx - ax)]
      points.push([ax + ((bx - ax) * i) / n + nx * out, az + ((bz - az) * i) / n + nz * out])
    }
  }
  side(-x, -z, x, -z, 1)
  side(x, -z, x, z, 50)
  side(x, z, -x, z, 120)
  side(-x, z, -x, -z, 190)
  points.forEach(([px, pz], i) => (i ? s.lineTo(px, -pz) : s.moveTo(px, -pz)))
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2) as THREE.ShapeGeometry
}

const canvas = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (g) paint(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** A square of a school exercise book, two centimetres wide: one tile of the sheet. */
export function squares(): THREE.Texture {
  const t = canvas(128, 128, (g) => {
    g.fillStyle = '#FFF7E8'
    g.fillRect(0, 0, 128, 128)
    g.strokeStyle = 'rgba(150,170,215,0.3)'
    g.lineWidth = 1.5
    for (let i = 1; i < 4; i++) { g.strokeRect(i * 32, -4, 200, 200); g.strokeRect(-4, i * 32, 200, 200) }
    g.strokeStyle = 'rgba(150,150,215,0.7)'
    g.lineWidth = 3
    g.strokeRect(0, 0, 128, 128)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(0.5, 0.5)
  t.anisotropy = 4
  return t
}

export const ink = () => canvas(256, 256, (g) => {
  g.fillStyle = '#5B86C9'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 46; i++) {
    g.fillStyle = i % 3 ? 'rgba(170,205,240,0.3)' : 'rgba(58,80,150,0.22)'
    g.beginPath()
    g.ellipse(Math.abs(wave(i)) * 256, Math.abs(wave(i + 77)) * 256, 12 + Math.abs(wave(i + 9)) * 30, 4 + Math.abs(wave(i + 31)) * 7, 0.2, 0, 7)
    g.fill()
  }
})

/** The rim of the tray the ink stands in. */
export const rim = () => boxes([
  [TRAY.x * 2 + 1, 0.75, 0.5, 0, 0.37, TRAY.z + 0.25, '#F4D2A8'], [TRAY.x * 2 + 1, 0.75, 0.5, 0, 0.37, -TRAY.z - 0.25, '#F4D2A8'],
  [0.5, 0.75, TRAY.z * 2, TRAY.x + 0.25, 0.37, 0, '#EFC79A'], [0.5, 0.75, TRAY.z * 2, -TRAY.x - 0.25, 0.37, 0, '#EFC79A'],
], 0.22, 3)

/** An emoji on a round white card. */
export const card = (icon: string) => canvas(128, 128, (g) => {
  g.fillStyle = '#FFFFFF'
  g.beginPath()
  g.arc(64, 64, 60, 0, 7)
  g.fill()
  g.lineWidth = 6
  g.strokeStyle = '#7C3AED'
  g.stroke()
  g.font = '72px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#08080E'
  g.fillText(icon, 64, 70)
})

/** A sheet crumpled up: dents all over, each side its own shade. Radius 1. */
export function crumpled(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 2)
  g.deleteAttribute('uv')
  const at = g.getAttribute('position')
  const colors: number[] = []
  // The same corner belongs to several sides and has to move the same way for all of them.
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    const k = 0.93 + 0.1 * wave(Math.round(x * 40) * 7 + Math.round(y * 40) * 13 + Math.round(z * 40) * 29)
    at.setXYZ(i, x * k, y * k, z * k)
  }
  for (let i = 0; i < at.count; i += 3) {
    const shade = 0.88 + 0.12 * Math.abs(wave(i * 3 + 5))
    for (let j = 0; j < 3; j++) colors.push(shade, shade * 0.97, shade * 0.9)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return g
}

/** Pencils laid along the sheet, with a gap for each goal. */
export function fence(x: number, z: number, goal: number): THREE.BufferGeometry {
  const [long, short] = [z, x - goal]
  const out: Box[] = []
  for (const side of [1, -1]) {
    const a = side * (x + 0.45)
    for (const half of [1, -1]) {
      out.push([0.7, 0.7, long - 0.9, a, 0.35, half * (long / 2 + 0.1), half > 0 ? '#F4B63C' : '#4C9BE8'], [0.72, 0.72, 0.8, a, 0.36, half * (long - 0.25), '#F29BAA'], [0.5, 0.5, 0.6, a, 0.35, half * 0.35, '#EBCB9B'])
      const b = side * (z + 0.45)
      const mid = half * (goal + short / 2 + 0.25)
      out.push([short - 0.2, 0.7, 0.7, mid, 0.35, b, half > 0 ? '#5DBB63' : '#E5636A'], [0.5, 0.5, 0.5, half * (goal + 0.15), 0.35, b, '#EBCB9B'])
    }
  }
  return boxes(out, 0.34, 3)
}

/** Drinking straws and a net, open towards the middle of the sheet; stands at the far end (-z). */
export function goalFrame(goal: number, color: string): THREE.BufferGeometry {
  return boxes([[0.35, 3, 0.35, goal, 1.5, 0, color], [0.35, 3, 0.35, -goal, 1.5, 0, color], [goal * 2 + 0.35, 0.35, 0.35, 0, 3, 0, color], [0.2, 0.2, 2.4, goal, 0.1, -1.2, '#FFFFFF'], [0.2, 0.2, 2.4, -goal, 0.1, -1.2, '#FFFFFF'], [goal * 2, 0.2, 0.2, 0, 0.1, -2.4, '#FFFFFF']], 0.18, 3)
}
export const net = () => {
  const t = canvas(32, 32, (g) => {
    g.strokeStyle = 'rgba(255,255,255,0.85)'
    g.lineWidth = 3
    g.strokeRect(0, 0, 32, 32)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
