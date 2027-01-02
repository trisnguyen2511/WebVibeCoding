// Gôn Quanh Phòng — what a hole is built of. In tiles, the green at height 0, the middle of the hole at the origin.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { slopeOf, wedgeOf, type Hole, type Slider } from '@/lib/games/ar/golf'
import { boxes, type Box } from './boxes'
import { tone } from './dough'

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
  g.setAttribute('color', new THREE.Float32BufferAttribute(at.flatMap(() => tone(color).toArray()), 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(at.flatMap((_, i) => (i < 3 ? [0, 1, 0] : [nx * Math.SQRT1_2, 0, nz * Math.SQRT1_2])), 3))
  const flip = nx * nz > 0
  g.setIndex(flip ? [0, 2, 1, 3, 4, 5, 5, 4, 6] : [0, 1, 2, 3, 5, 4, 5, 6, 4])
  return g
}

const GREEN = ['#6CC276', '#5BB168']
export function ground({ rows }: Hole): THREE.BufferGeometry {
  const list: Box[] = []
  const prisms: THREE.BufferGeometry[] = []
  const [ox, oz] = [-rows[0].length / 2, -rows.length / 2]
  rows.forEach((row, j) => Array.from(row).forEach((c, i) => {
    const [x, z] = [ox + i + 0.5, oz + j + 0.5]
    const green = GREEN[(i + j) % 2]
    const floor = (color: string, low = 0) => list.push([1.02, DEEP - low, 1.02, x, -DEEP / 2 - low / 2, z, color])
    if (c === ' ') return
    if (c === '#') {
      const wood = ['#FFF3DF', '#FBE6CB', '#FFF8EA'][Math.floor(wave(i * 7 + j * 13) * 3)]
      // Thin where nothing lies behind it: the picture belongs to the green.
      const gone = (di: number, dj: number) => (rows[j + dj]?.[i + di] ?? ' ') === ' '
      const [l, r, t, b] = [gone(-1, 0), gone(1, 0), gone(0, -1), gone(0, 1)]
      const [x0, x1] = l === r ? [0, 1] : [l ? 1 - RIM : 0, r ? RIM : 1]
      const [z0, z1] = t === b ? [0, 1] : [t ? 1 - RIM : 0, b ? RIM : 1]
      list.push([x1 - x0, DEEP + WALL, z1 - z0, ox + i + (x0 + x1) / 2, (WALL - DEEP) / 2, oz + j + (z0 + z1) / 2, wood])
      return
    }
    if (c === 't') {
      list.push([1, DEEP + WALL * 0.6, 1, x, (WALL * 0.6 - DEEP) / 2, z, '#58AE66'])
      const tall = 0.9 + wave(i * 3 + j) * 0.5
      const turn = wave(i + j * 5) * 6
      const puff = (out: number, a: number, y: number, r: number, color: string): Box => [r, r * 0.94, r, x + Math.cos(turn + a) * out, tall + y, z + Math.sin(turn + a) * out, color, 'cau']
      list.push([0.24, tall, 0.24, x, tall / 2, z, '#9A6650', 'tru'], puff(0, 0, 0.22, 0.95, '#4FA860'), puff(0.24, 0, 0.5, 0.62, '#63BC70'), puff(0.24, 2.3, 0.44, 0.56, '#57B166'))
      return
    }
    if (c === 'w') floor('#4F93D6', 0.14)
    else if (c === 's') {
      floor((i + j) % 2 ? '#F5DC94' : '#EFD285')
      for (let n = 0; n < 3; n++) list.push([0.13, 0.06, 0.13, x + wave(i * 9 + j * 5 + n) * 0.8 - 0.4, 0.005, z + wave(i * 4 + j * 11 + n) * 0.8 - 0.4, '#DDB968', 'cau'])
    } else if (c === 'i') floor((i + j) % 2 ? '#CFEFFF' : '#BFE6FA')
    else if (slopeOf(c)) floor(mix(green, 1.18))
    else floor(green)
    const wedge = wedgeOf(c)
    if (wedge) prisms.push(prism(ox + i, oz + j, wedge, '#FFF3DF'))
  }))
  const body = boxes(list, 0.1, 1)
  if (!prisms.length) return body
  const all = mergeGeometries([body, ...prisms])
  ;[body, ...prisms].forEach((g) => g.dispose())
  return all
}

/** Grass around the hole, over the sheet, which would only look odd sticking out. In tiles. */
export function lawn(wide: number, long: number): THREE.BufferGeometry {
  const list: Box[] = [[wide, 0.06, long, 0, 0.03, 0, '#4C9F5C', 'tam']]
  for (let i = 0; i < 60; i++) {
    const [x, z, s] = [(wave(i) - 0.5) * (wide - 1), (wave(i + 99) - 0.5) * (long - 1), 0.25 + wave(i + 7) * 0.5]
    if (i % 6) list.push([s, 0.05, s, x, 0.055, z, i % 2 ? '#58AE66' : '#459655', 'tru'])
    else for (const [a, b] of [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]]) list.push([0.13, 0.09, 0.13, x + a, 0.09, z + b, ['#F4C95F', '#FFFFFF', '#F58FC0'][(i / 6) % 3], 'cau'])
  }
  return boxes(list, 0.1, 1)
}

export const pole = () => boxes([[0.09, 2.1, 0.09, 0, 1.05, 0, '#FFFFFF', 'tru'], [0.18, 0.18, 0.18, 0, 2.12, 0, '#F5A93B', 'cau']])
export const cloth = (color: string) => boxes([[0.78, 0.46, 0.09, 0.42, 1.82, 0, color], [0.34, 0.3, 0.085, 0.84, 1.82, 0, color]])
export const peg = () => boxes([[0.74, 0.5, 0.74, 0, 0.25, 0, '#EE6A62', 'tru'], [0.76, 0.14, 0.76, 0, 0.3, 0, '#FFFFFF', 'tru'], [0.56, 0.2, 0.56, 0, 0.5, 0, '#FFC9C2', 'cau']], 0.12, 3)
/** Red and white, like a barrier, on a post. */
export function sail(long: number): THREE.BufferGeometry {
  const n = Math.max(2, Math.round(long * 2 / 0.4))
  const w = (long * 2) / n
  return boxes([...Array.from({ length: n }, (_, i): Box => [w, 0.32, 0.32, -long + w * (i + 0.5), 0.22, 0, i % 2 ? '#FFFFFF' : '#E5484D']), [0.56, 0.62, 0.56, 0, 0.32, 0, '#9A6650', 'tru'], [0.36, 0.3, 0.36, 0, 0.68, 0, '#F5A93B', 'cau']])
}
/** A little lorry full of hay. */
export function crate({ size: [w, d] }: Slider): THREE.BufferGeometry {
  return boxes([[w * 2, 0.42, d * 2, 0, 0.3, 0, '#8B5CF6'], [w * 2 - 0.16, 0.16, d * 2 - 0.1, 0, 0.56, 0, '#F4D06F'], [w * 2 + 0.02, 0.1, d * 2 + 0.02, 0, 0.14, 0, '#5B3FA8'], [0.14, 0.14, d * 2 + 0.06, -w * 0.6, 0.09, 0, '#22222C'], [0.14, 0.14, d * 2 + 0.06, w * 0.6, 0.09, 0, '#22222C']])
}
/** White, with patches in the player's colour so that one sees it roll. Radius 1. */
export function golfBall(color: string): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 3)
  const [white, patch] = [new THREE.Color('#FFFBF2'), tone(color)]
  const at = g.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < at.count; i += 3) {
    const y = (at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3
    const c = Math.abs(y) < 0.24 ? patch : white
    for (let j = 0; j < 3; j++) colors.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.deleteAttribute('uv')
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
  g.fillStyle = 'rgba(122,186,232,0.82)'
  g.fillRect(0, 0, 64, 64)
  g.strokeStyle = 'rgba(255,250,240,0.8)'
  g.lineWidth = 3
  for (const [x, y, w] of [[6, 14, 20], [36, 30, 22], [12, 50, 24]]) {
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + w / 4, y - 5, x + w / 2, y)
    g.quadraticCurveTo(x + w * 0.75, y + 5, x + w, y)
    g.stroke()
  }
})
