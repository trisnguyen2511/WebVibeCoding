// Xây Nhà Quanh Mình — the small things that fill one block's place without being a block: a table, a pot of flowers, a cake.
// Each is a list of lumps (see `boxes`), one block wide, standing on y = 0. They look the same from all four sides, so
// nothing has to be remembered about which way they face.
import * as THREE from 'three'
import { kind, type BlockId } from '@/lib/games/ar/world'
import { boxes, type Box } from './boxes'
import { lightOn, tone } from './dough'

const WOOD = '#E9B268'
const DEEP = '#C98F4E'
const POT = '#E8765E'
/** The same lump on all four sides. */
const four = (w: number, h: number, d: number, out: number, y: number, color: string, form?: Box[7]): Box[] => [[out, 0], [0, out], [-out, 0], [0, -out]].map(([x, z]) => [w, h, d, x, y, z, color, form])
const corners = (w: number, h: number, out: number, y: number, color: string, form?: Box[7]): Box[] => [[-out, -out], [out, -out], [-out, out], [out, out]].map(([x, z]) => [w, h, w, x, y, z, color, form])
/** A little tree in a pot, in blossom. */
const blossom = (petal: string, heart: string): Box[] => [
  [0.56, 0.1, 0.56, 0, 0.05, 0, '#C9604A', 'tru'], [0.6, 0.24, 0.6, 0, 0.2, 0, POT, 'tru'], [0.5, 0.06, 0.5, 0, 0.33, 0, '#8A5A44', 'tru'],
  [0.1, 0.3, 0.1, 0, 0.48, 0, '#8A5A44'], [0.34, 0.07, 0.07, 0, 0.6, 0, '#8A5A44'], [0.07, 0.07, 0.34, 0, 0.6, 0, '#8A5A44'],
  ...corners(0.3, 0.26, 0.17, 0.68, petal, 'cau'), [0.36, 0.32, 0.36, 0, 0.83, 0, petal, 'cau'],
  ...four(0.16, 0.15, 0.16, 0.31, 0.62, heart, 'cau'),
]
export const THINGS: Partial<Record<BlockId, readonly Box[]>> = {
  // As high as a block, so that a cake stands on it and does not float.
  table: [[0.5, 0.09, 0.5, 0, 0.045, 0, DEEP, 'tru'], [0.18, 0.82, 0.18, 0, 0.47, 0, DEEP, 'tru'], [0.98, 0.14, 0.98, 0, 0.93, 0, WOOD, 'tru']],
  stool: [...corners(0.12, 0.34, 0.2, 0.17, DEEP, 'tru'), [0.66, 0.1, 0.66, 0, 0.36, 0, WOOD, 'tru'], [0.64, 0.2, 0.64, 0, 0.48, 0, '#EE6A62', 'vien']],
  slab: [[1, 0.5, 1, 0, 0.25, 0, '#F0BE70']],
  pillar: [[0.92, 0.14, 0.92, 0, 0.07, 0, '#E9DCC8', 'tam'], [0.62, 0.8, 0.62, 0, 0.5, 0, '#FBF2E4', 'tru'], [0.92, 0.14, 0.92, 0, 0.93, 0, '#E9DCC8', 'tam']],
  flowers: [
    [0.5, 0.1, 0.5, 0, 0.05, 0, '#3F7FB8', 'tru'], [0.56, 0.24, 0.56, 0, 0.2, 0, '#6C9BEA', 'tru'], [0.5, 0.2, 0.5, 0, 0.38, 0, '#64B973', 'cau'],
    ...four(0.05, 0.22, 0.05, 0.16, 0.52, '#4E9E62'), ...four(0.24, 0.2, 0.24, 0.18, 0.66, '#F6A6C0', 'cau'), ...four(0.1, 0.08, 0.1, 0.19, 0.76, '#FFD257', 'cau'), [0.28, 0.24, 0.28, 0, 0.78, 0, '#FBF2E4', 'cau'], [0.12, 0.08, 0.12, 0, 0.9, 0, '#FFD257', 'cau'],
  ],
  mai: blossom('#FFD24A', '#FFE78A'),
  dao: blossom('#F79AB4', '#FFD3DF'),
  gift: [[0.72, 0.5, 0.72, 0, 0.25, 0, '#E5484D'], [0.8, 0.16, 0.8, 0, 0.56, 0, '#F06A62'], ...[-1, 1].flatMap((s): Box[] => [[0.14, 0.64, 0.03, 0, 0.32, 0.4 * s, '#FFD257'], [0.03, 0.64, 0.14, 0.4 * s, 0.32, 0, '#FFD257']]), [0.14, 0.03, 0.8, 0, 0.645, 0, '#FFD257'], [0.8, 0.03, 0.14, 0, 0.645, 0, '#FFD257'], ...four(0.26, 0.16, 0.26, 0.13, 0.73, '#FFD257', 'cau'), [0.14, 0.14, 0.14, 0, 0.76, 0, '#F2B53C', 'cau']],
  cake: [
    [0.9, 0.05, 0.9, 0, 0.025, 0, '#CFEAF6', 'tru'], [0.78, 0.26, 0.78, 0, 0.18, 0, '#F9D9B0', 'tru'], [0.82, 0.12, 0.82, 0, 0.33, 0, '#FFF6EA', 'tru'], [0.5, 0.2, 0.5, 0, 0.48, 0, '#F7A8BE', 'tru'], [0.54, 0.09, 0.54, 0, 0.6, 0, '#FFF6EA', 'tru'],
    ...four(0.13, 0.13, 0.13, 0.33, 0.43, '#EE5A5A', 'cau'), ...corners(0.1, 0.1, 0.22, 0.42, '#EE5A5A', 'cau'), [0.06, 0.2, 0.06, 0, 0.73, 0, '#6C9BEA', 'tru'], [0.09, 0.13, 0.09, 0, 0.88, 0, '#FFC94A', 'vien'],
  ],
  candle: [[0.56, 0.07, 0.56, 0, 0.035, 0, '#C98F4E', 'tru'], [0.3, 0.44, 0.3, 0, 0.27, 0, '#FFF3DC', 'tru'], [0.1, 0.12, 0.1, 0.15, 0.4, 0.04, '#FFF9EC', 'vien'], [0.03, 0.08, 0.03, 0, 0.52, 0, '#5A3A33'], [0.15, 0.25, 0.15, 0, 0.66, 0, '#FFB03A', 'vien'], [0.08, 0.13, 0.08, 0, 0.64, 0, '#FFF3B0', 'vien']],
  mushroom: [[0.3, 0.46, 0.3, 0, 0.23, 0, '#FBEBD3', 'vien'], [0.82, 0.14, 0.82, 0, 0.42, 0, '#F3D8BC', 'tru'], [0.86, 0.5, 0.86, 0, 0.57, 0, '#EE6A62', 'cau'], ...four(0.17, 0.15, 0.17, 0.29, 0.69, '#FFF6EA', 'cau'), [0.2, 0.1, 0.2, 0, 0.8, 0, '#FFF6EA', 'cau']],
}
export const thingOf = new Map(Object.entries(THINGS).map(([id, list]) => [kind(id as BlockId), list as readonly Box[]]))

/** Centred like a block, with its light painted on: it can take a block's place in every mesh. */
export function thingShape(list: readonly Box[]): THREE.BufferGeometry {
  const g = boxes(list, 0.07, 1).translate(0, -0.5, 0)
  const [up, hue] = [g.getAttribute('normal'), g.getAttribute('color')]
  for (let i = 0; i < hue.count; i++) {
    const k = lightOn(up.getX(i), up.getY(i), up.getZ(i))
    hue.setXYZ(i, hue.getX(i) * k[0], hue.getY(i) * k[1], hue.getZ(i) * k[2])
  }
  g.deleteAttribute('normal')
  g.addGroup(0, g.getIndex()?.count ?? 0, 0)
  return g
}

/** From the slanted picture of a house (see `HousePicture`): a point in blocks, x and z from the middle of the cell. */
type Flat = (at: readonly number[]) => readonly [number, number]
/** Draws the thing the way it looks from the front corner. `flat` says where a point goes, `k` how many pixels a unit is. */
export function paintThing(g: CanvasRenderingContext2D, list: readonly Box[], flat: Flat, k: number) {
  const shade = (color: string, dark: number) => { const c = tone(color).clone().multiplyScalar(1 - dark); return `#${c.getHexString()}` }
  const shape = (points: (readonly number[])[], fill: string) => {
    g.fillStyle = fill
    g.beginPath()
    points.forEach((p) => g.lineTo(...(flat(p) as [number, number])))
    g.closePath()
    g.fill()
  }
  for (const [w, h, d, x, y, z, color, form] of list) {
    const [cx, cy] = flat([x, y, z])
    const wide = (w / 2) * 1.414 * k
    const deep = (w / 2) * 0.707 * k
    if (form === 'cau') {
      const tall = Math.hypot((w / 2) * 0.6, (h / 2) * 1.15) * k
      const soft = g.createRadialGradient(cx - wide * 0.3, cy - tall * 0.4, 0, cx, cy, Math.max(wide, tall))
      soft.addColorStop(0, shade(color, 0))
      soft.addColorStop(1, shade(color, 0.28))
      g.fillStyle = soft
      g.beginPath(); g.ellipse(cx, cy, wide * 0.86, tall, 0, 0, 7); g.fill()
    } else if (form) {
      const [[, top], [, low]] = [flat([x, y + h / 2, z]), flat([x, y - h / 2, z])]
      const side = g.createLinearGradient(cx - wide, 0, cx + wide, 0)
      side.addColorStop(0, shade(color, 0.16))
      side.addColorStop(1, shade(color, 0.42))
      g.fillStyle = side
      g.beginPath(); g.ellipse(cx, low, wide, deep, 0, 0, Math.PI); g.lineTo(cx - wide, top); g.ellipse(cx, top, wide, deep, 0, Math.PI, 0, true); g.closePath(); g.fill()
      g.fillStyle = shade(color, 0)
      g.beginPath(); g.ellipse(cx, top, wide, deep, 0, 0, 7); g.fill()
    } else {
      const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2]
      shape([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], shade(color, 0.2))
      shape([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], shade(color, 0.4))
      shape([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], shade(color, 0))
    }
  }
}
