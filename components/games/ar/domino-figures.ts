// Domino Quanh Phòng — the pieces. One unit tall, standing on the floor, looking along z.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { THICK, WIDE } from '@/lib/games/ar/domino'
import { boxes, type Box } from './boxes'
import { tone } from './dough'

/** One colour all over. */
function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const plain = g.index ? g.toNonIndexed() : g
  if (plain !== g) g.dispose()
  plain.deleteAttribute('uv')
  const n = plain.getAttribute('normal')
  const { r, g: green, b } = tone(color)
  const out = Array.from({ length: n.count }, () => [r, green, b]).flat()
  plain.setAttribute('color', new THREE.Float32BufferAttribute(out, 3))
  return plain
}
function whole(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return g
}

/** With softened edges, its foot at 0. Lit as it falls, coloured one by one. */
export function domino(): THREE.BufferGeometry {
  const r = 0.12
  const [w, h] = [WIDE / 2 - 0.035, 1 - 0.07]
  const s = new THREE.Shape()
  s.moveTo(-w + r, 0.035)
  s.lineTo(w - r, 0.035)
  s.quadraticCurveTo(w, 0.035, w, r + 0.035)
  s.lineTo(w, h - r)
  s.quadraticCurveTo(w, h, w - r, h)
  s.lineTo(-w + r, h)
  s.quadraticCurveTo(-w, h, -w, h - r)
  s.lineTo(-w, r + 0.035)
  s.quadraticCurveTo(-w, 0.035, -w + r, 0.035)
  const g = new THREE.ExtrudeGeometry(s, { depth: THICK - 0.07, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 2, curveSegments: 3 })
  g.translate(0, 0, -THICK / 2 + 0.035)
  g.deleteAttribute('uv')
  return g
}

const turned = (points: readonly (readonly [number, number])[], n = 24) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n)

export const ball = () => {
  const g = new THREE.SphereGeometry(0.3, 24, 16).toNonIndexed()
  g.deleteAttribute('uv')
  const at = g.getAttribute('position')
  const out: number[] = []
  const [a, b] = [tone('#EE6A62'), tone('#FFFFFF')]
  for (let i = 0; i < at.count; i += 3) {
    const mid = [0, 1, 2].map((k) => (at.getComponent(i, k) + at.getComponent(i + 1, k) + at.getComponent(i + 2, k)) / 3)
    const c = Math.floor(((Math.atan2(mid[2], mid[0]) + Math.PI) / (2 * Math.PI)) * 6) % 2 ? a : b
    for (let k = 0; k < 3; k++) out.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(out, 3))
  return g
}
/** On a little stand. */
export const bell = () => whole([
  paint(turned([[0.3, 0], [0.32, 0.05], [0.26, 0.16], [0.22, 0.34], [0.14, 0.46], [0, 0.5]]), '#F5B82E'),
  paint(new THREE.SphereGeometry(0.06, 10, 8).translate(0, 0.54, 0), '#FFE08A'),
  paint(turned([[0.325, 0.045], [0.345, 0.07], [0.3, 0.1]]), '#D9961A'),
])
export const cannon = () => whole([
  paint(turned([[0.1, 0], [0.13, 0.02], [0.3, 0.62], [0.27, 0.62], [0.1, 0.1]]), '#8B5CF6'),
  paint(turned([[0.305, 0.56], [0.325, 0.6], [0.305, 0.64]]), '#F59E0B'),
  paint(new THREE.SphereGeometry(0.24, 10, 6).scale(1, 0.3, 1).translate(0, 0.6, 0), '#F4F1EA'),
])
export const vase = () => whole([
  paint(turned([[0, 0], [0.16, 0], [0.27, 0.18], [0.25, 0.34], [0.11, 0.48], [0.15, 0.56], [0.12, 0.56]]), '#7DB4E6'),
  paint(turned([[0.272, 0.2], [0.276, 0.25], [0.262, 0.3]]), '#FFFFFF'),
  paint(new THREE.BoxGeometry(0.03, 0.36, 0.03).translate(0, 0.7, 0), '#3E8E41'),
  paint(new THREE.BoxGeometry(0.03, 0.26, 0.03).translate(0.09, 0.66, 0.03), '#3E8E41'),
  paint(new THREE.SphereGeometry(0.1, 8, 6).translate(0, 0.9, 0), '#F472B6'),
  paint(new THREE.SphereGeometry(0.075, 8, 6).translate(0.1, 0.8, 0.04), '#F5A93B'),
])
export const wall = (w: number, d: number) => {
  // Bricks of toy wood, so that its length can be read.
  const list: Box[] = []
  const along = w >= d
  const n = Math.max(1, Math.round((along ? w : d) / 0.9))
  for (let i = 0; i < n; i++) {
    const at = ((i + 0.5) / n - 0.5) * (along ? w : d)
    const long = (along ? w : d) / n - 0.03
    list.push([along ? long : w, 1.15, along ? d : long, along ? at : 0, 0.575, along ? 0 : at, i % 2 ? '#F4D2A8' : '#EFC28E'])
  }
  return boxes(list, 0.1, 2)
}
