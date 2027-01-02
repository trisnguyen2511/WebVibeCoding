// Gôn Quanh Phòng — what a hole is built of. In tiles, the green at height 0, the middle of the hole at the origin.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { slopeOf, wedgeOf, type Hole, type Slider } from '@/lib/games/ar/golf'
import { boxes, type Box } from './boxes'

export const WALL = 0.42
const DEEP = 0.3
/** How much of an outer wall tile is wood. */
export const RIM = 0.4
const wave = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
const mix = (a: string, k: number) => `#${new THREE.Color(a).multiplyScalar(k).getHexString()}`

/** A wall across a corner: what one sees of it is the top and the long side. */
function prism(x: number, z: number, [nx, nz]: readonly [number, number], color: string): THREE.BufferGeometry {
  // The solid corner, and the two next to it.
  const corner = [x + (nx > 0 ? 0 : 1), z + (nz > 0 ? 0 : 1)]
  const a = [x + (nx > 0 ? 1 : 0), corner[1]]
  const b = [corner[0], z + (nz > 0 ? 1 : 0)]
  const at = [[corner[0], WALL, corner[1]], [a[0], WALL, a[1]], [b[0], WALL, b[1]], [a[0], WALL, a[1]], [b[0], WALL, b[1]], [a[0], 0, a[1]], [b[0], 0, b[1]]]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3))
  const [top, side] = [new THREE.Color(color).multiplyScalar(1.1), new THREE.Color(color).multiplyScalar(nz > 0 ? 0.95 : 0.78)]
  g.setAttribute('color', new THREE.Float32BufferAttribute(at.flatMap((_, i) => (i < 3 ? top : side).toArray()), 3))
  const flip = nx * nz > 0
  g.setIndex(flip ? [0, 2, 1, 3, 4, 5, 5, 4, 6] : [0, 1, 2, 3, 5, 4, 5, 6, 4])
  return g
}

const GREEN = ['#4FAF57', '#47A350']
export function ground({ rows }: Hole): THREE.BufferGeometry {
  const list: Box[] = []
  const prisms: THREE.BufferGeometry[] = []
  const [ox, oz] = [-rows[0].length / 2, -rows.length / 2]
  rows.forEach((row, j) => Array.from(row).forEach((c, i) => {
    const [x, z] = [ox + i + 0.5, oz + j + 0.5]
    const green = GREEN[(i + j) % 2]
    const floor = (color: string, low = 0) => list.push([1, DEEP - low, 1, x, -DEEP / 2 - low / 2, z, color])
    if (c === ' ') return
    if (c === '#') {
      const wood = ['#C98F55', '#BF8449', '#D09A61'][Math.floor(wave(i * 7 + j * 13) * 3)]
      // Thin where nothing lies behind it: the picture belongs to the green.
      const gone = (di: number, dj: number) => (rows[j + dj]?.[i + di] ?? ' ') === ' '
      const [l, r, t, b] = [gone(-1, 0), gone(1, 0), gone(0, -1), gone(0, 1)]
      const [x0, x1] = l === r ? [0, 1] : [l ? 1 - RIM : 0, r ? RIM : 1]
      const [z0, z1] = t === b ? [0, 1] : [t ? 1 - RIM : 0, b ? RIM : 1]
      list.push([x1 - x0, DEEP + WALL, z1 - z0, ox + i + (x0 + x1) / 2, (WALL - DEEP) / 2, oz + j + (z0 + z1) / 2, wood])
      return
    }
    if (c === 't') {
      list.push([1, DEEP + WALL * 0.6, 1, x, (WALL * 0.6 - DEEP) / 2, z, '#3C8A45'])
      const tall = 0.9 + wave(i * 3 + j) * 0.5
      list.push([0.2, tall, 0.2, x, tall / 2, z, '#7A5330'], [0.86, 0.55, 0.86, x, tall + 0.1, z, '#2F7D3B'], [0.62, 0.45, 0.62, x, tall + 0.5, z, '#3A9147'], [0.3, 0.3, 0.3, x, tall + 0.85, z, '#48A656'])
      return
    }
    if (c === 'w') floor('#1D4FA0', 0.14)
    else if (c === 's') {
      floor((i + j) % 2 ? '#E6CF94' : '#DEC588')
      for (let n = 0; n < 3; n++) list.push([0.09, 0.02, 0.09, x + wave(i * 9 + j * 5 + n) * 0.8 - 0.4, 0.01, z + wave(i * 4 + j * 11 + n) * 0.8 - 0.4, '#C7AB6B'])
    } else if (c === 'i') floor((i + j) % 2 ? '#CFEFFF' : '#BFE6FA')
    else if (slopeOf(c)) floor(mix(green, 1.18))
    else floor(green)
    const wedge = wedgeOf(c)
    if (wedge) prisms.push(prism(ox + i, oz + j, wedge, '#C98F55'))
  }))
  const body = boxes(list)
  if (!prisms.length) return body
  const all = mergeGeometries([body, ...prisms])
  ;[body, ...prisms].forEach((g) => g.dispose())
  return all
}

/** Grass around the hole, over the sheet, which would only look odd sticking out. In tiles. */
export function lawn(wide: number, long: number): THREE.BufferGeometry {
  const list: Box[] = [[wide, 0.06, long, 0, 0.03, 0, '#2C6B3A']]
  for (let i = 0; i < 60; i++) {
    const [x, z, s] = [(wave(i) - 0.5) * (wide - 0.6), (wave(i + 99) - 0.5) * (long - 0.6), 0.25 + wave(i + 7) * 0.5]
    list.push([s, 0.02, s, x, 0.065, z, i % 6 ? (i % 2 ? '#34773F' : '#286234') : ['#F4D06F', '#F4F1E8', '#F9A8D4'][i % 3]])
    if (i % 6 === 0) { list[list.length - 1][0] = list[list.length - 1][2] = 0.14 }
  }
  return boxes(list)
}

export const pole = () => boxes([[0.06, 2.1, 0.06, 0, 1.05, 0, '#F4F1E8'], [0.08, 0.1, 0.08, 0, 2.12, 0, '#F59E0B']])
export const cloth = (color: string) => boxes([[0.75, 0.44, 0.04, 0.4, 1.82, 0, color], [0.22, 0.28, 0.045, 0.86, 1.82, 0, color]])
export const peg = () => {
  const g = mergeGeometries([[0.34, 0.5, 0.25, '#E5484D'], [0.345, 0.12, 0.3, '#FFFFFF'], [0.26, 0.06, 0.53, '#FFD6D6']].map(([r, h, y, color]) => {
    const part = new THREE.CylinderGeometry(r as number, r as number, h as number, 14).translate(0, y as number, 0).toNonIndexed()
    const c = new THREE.Color(color as string)
    const n = part.getAttribute('normal')
    part.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n.count }, (_, i) => { const k = 0.78 + 0.28 * Math.max(0, n.getY(i)) + 0.12 * n.getX(i); return [c.r * k, c.g * k, c.b * k] }).flat(), 3))
    part.deleteAttribute('uv')
    part.deleteAttribute('normal')
    return part
  }))
  return g
}
/** Red and white, like a barrier, on a post. */
export function sail(long: number): THREE.BufferGeometry {
  const n = Math.max(2, Math.round(long * 2 / 0.4))
  const w = (long * 2) / n
  return boxes([...Array.from({ length: n }, (_, i): Box => [w, 0.32, 0.32, -long + w * (i + 0.5), 0.22, 0, i % 2 ? '#FFFFFF' : '#E5484D']), [0.5, 0.62, 0.5, 0, 0.32, 0, '#7C5A3A'], [0.3, 0.2, 0.3, 0, 0.72, 0, '#F59E0B']])
}
/** A little lorry full of hay. */
export function crate({ size: [w, d] }: Slider): THREE.BufferGeometry {
  return boxes([[w * 2, 0.42, d * 2, 0, 0.3, 0, '#7C3AED'], [w * 2 - 0.16, 0.16, d * 2 - 0.1, 0, 0.56, 0, '#F4D06F'], [w * 2 + 0.02, 0.1, d * 2 + 0.02, 0, 0.14, 0, '#3B2470'], [0.14, 0.14, d * 2 + 0.06, -w * 0.6, 0.09, 0, '#22222C'], [0.14, 0.14, d * 2 + 0.06, w * 0.6, 0.09, 0, '#22222C']])
}
/** White, with patches in the player's colour so that one sees it roll. Radius 1. */
export function golfBall(color: string): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 3)
  const [white, patch] = [new THREE.Color('#FFFFFF'), new THREE.Color(color)]
  const at = g.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < at.count; i += 3) {
    const y = (at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3
    const c = Math.abs(y) < 0.24 ? patch : white
    const k = 0.9 + 0.1 * wave(i)
    for (let j = 0; j < 3; j++) colors.push(c.r * k, c.g * k, c.b * k)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return g
}

const tile = (w: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = c.height = w
  const g = c.getContext('2d')
  if (g) paint(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
/** Arrows that run down the hill. */
export const arrows = () => tile(64, (g) => {
  g.strokeStyle = 'rgba(255,255,255,0.6)'
  g.lineWidth = 7
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(16, 22)
  g.lineTo(32, 40)
  g.lineTo(48, 22)
  g.stroke()
})
export const ripples = () => tile(64, (g) => {
  g.fillStyle = 'rgba(58,134,230,0.82)'
  g.fillRect(0, 0, 64, 64)
  g.strokeStyle = 'rgba(206,232,255,0.8)'
  g.lineWidth = 3
  for (const [x, y, w] of [[6, 14, 20], [36, 30, 22], [12, 50, 24]]) {
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + w / 4, y - 5, x + w / 2, y)
    g.quadraticCurveTo(x + w * 0.75, y + 5, x + w, y)
    g.stroke()
  }
})
