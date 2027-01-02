// Chiến Tranh Trên Bàn — whatever is neither a soldier nor a castle: what flies, what burns, and what stands at the mines.
import { WALL, type Age } from '@/lib/games/ar/war'
import { Clay } from './facets'
import type { Dress } from './war-troops'

const WOOD = '#7A5230'
const IRON = '#69717F'
const SHARP = '#EFF3F9'
const DARK = '#2C313B'
const GOLD = '#F5BC3A'
const made = (make: (c: Clay) => void) => { const c = new Clay(); make(c); return c.geometry() }

/** Everything that flies points along +x. */
export const arrow = () => made((c) => c.limb([-0.34, 0, 0], [0.3, 0, 0], 0.03, 0.03, WOOD, 3).limb([0.28, 0, 0], [0.48, 0, 0], 0.07, 0, SHARP).plate([[-0.36, 0.09], [-0.16, 0], [-0.36, -0.09]], 0.02, '#FFFFFF', 0, 0, 0, { bare: true }))
export const bolt = () => made((c) => c.limb([-0.5, 0, 0], [0.5, 0, 0], 0.07, 0.07, WOOD).limb([0.46, 0, 0], [0.86, 0, 0], 0.17, 0, SHARP).plate([[-0.56, 0.2], [-0.2, 0], [-0.56, -0.2]], 0.05, '#F2E6C8').plate([[-0.56, 0.2], [-0.2, 0], [-0.56, -0.2]], 0.05, '#F2E6C8', 0, 0, 0, { rx: Math.PI / 2 }))
export const rock = () => made((c) => c.gem(0.27, '#8B8379', 0, 0, 0, [1.1, 1, 0.95]))
/** The same, out of a burning mountain. */
export const ember = () => made((c) => { c.gem(0.34, '#5A4038', 0, 0, 0, [1.1, 1, 0.95]); for (const [x, y, z] of [[0.26, 0.1, 0.16], [0.22, -0.16, -0.14], [0.05, 0.27, -0.12], [0, -0.2, 0.24], [-0.1, 0.16, 0.24]]) c.gem(0.13, '#FF8A2E', x, y, z, [1, 1, 1], { lamp: true }) })
export const shell = () => made((c) => { c.limb([-0.26, 0, 0], [0.2, 0, 0], 0.12, 0.13, DARK, 6).limb([0.18, 0, 0], [0.44, 0, 0], 0.13, 0, GOLD, 6); for (const rx of [0, Math.PI / 2]) c.plate([[-0.34, 0.2], [-0.06, 0], [-0.34, -0.2]], 0.04, '#E8412C', 0, 0, 0, { rx }) })
export const plane = (d: Dress) => made((c) => {
  c.limb([-1.2, 0, 0], [0.9, 0.02, 0], 0.26, 0.28, '#B9C2D0', 6).limb([0.88, 0.02, 0], [1.9, -0.06, 0], 0.28, 0, '#98A3B5', 6).gem(0.28, '#8BE0FA', 0.66, 0.24, 0, [1.5, 0.7, 0.7], { lamp: true })
  for (const s of [1, -1]) {
    c.plate([[0.5, 0.1], [-0.3, 1.7], [-0.8, 1.7], [-0.7, 0.1]].map(([x, y]) => [x, y * s] as const), 0.08, '#98A3B5', 0, 0, 0, { rx: Math.PI / 2 }).plate([[-0.14, 1.36], [-0.3, 1.72], [-0.82, 1.72], [-0.79, 1.36]].map(([x, y]) => [x, y * s] as const), 0.11, d.cloth, 0, 0, 0, { rx: Math.PI / 2, bare: true })
    c.plate([[-0.8, 0.1], [-1.2, 0.8], [-1.5, 0.8], [-1.35, 0.1]].map(([x, y]) => [x, y * s] as const), 0.07, d.cloth, 0, 0.06, 0, { rx: Math.PI / 2 }).plate([[-0.6, 0.1], [-1.15, 0.8], [-1.45, 0.8], [-1.3, 0.1]], 0.07, d.cloth, 0, 0.1, 0.16 * s, { rx: 0.25 * s })
    c.limb([-1.2, 0, 0.13 * s], [-1.34, 0, 0.13 * s], 0.13, 0.1, '#FFB34A', 6, { lamp: true }).limb([-0.1, -0.16, 0.7 * s], [0.4, -0.16, 0.7 * s], 0.07, 0.04, DARK, 5)
  }
})

/** Turns on its own axis, aims along +x. */
export const crossbow = (d: Dress, age: Age) => made((c) => {
  if (age === 2) {
    c.post(0.44, 0.36, 0.3, 7, DARK).box(1.0, 0.56, 0.8, '#84935A', 0, 0.28, 0, { w2: 0.7, d2: 0.56 }).box(0.3, 0.57, 0.82, d.cloth, -0.1, 0.28, 0, { w2: 0.24, d2: 0.58, bare: true })
    for (const z of [0.17, -0.17]) c.limb([0.3, 0.56, z], [1.5, 0.62, z], 0.1, 0.08, DARK, 6).limb([1.4, 0.615, z], [1.66, 0.63, z], 0.13, 0.13, DARK, 6)
    return
  }
  const [stock, bow] = age ? [WOOD, IRON] : ['#875C36', '#F1E8D2']
  c.post(0.34, 0.14, 0.42, 5, stock).box(1.7, 0.16, 0.22, stock, 0.1, 0.42, 0).box(0.3, 0.18, 0.3, d.cloth, -0.6, 0.41, 0)
  for (const s of [1, -1]) c.bend([[0.7, 0.56, 0], [0.6, 0.58, 0.55 * s], [0.34, 0.6, 0.95 * s], [0.02, 0.6, 1.2 * s]], 0.1, bow).limb([0.02, 0.6, 1.16 * s], [-0.4, 0.58, 0], 0.016, 0.016, '#FFFFFF', 3, { bare: true })
  c.limb([-0.4, 0.62, 0], [0.96, 0.62, 0], 0.045, 0.045, WOOD).limb([0.94, 0.62, 0], [1.24, 0.62, 0], 0.12, 0, SHARP)
})

/** Turns around its pole. */
export const flag = (d: Dress) => made((c) => c.limb([0, -0.1, 0], [0, 2.3, 0], 0.06, 0.045, WOOD).gem(0.1, GOLD, 0, 2.34, 0).plate([[0, 0], [1.5, -0.1], [1.16, -0.46], [1.5, -0.86], [0, -0.86]], 0.05, d.cloth, 0, 2.2, 0, { ry: -Math.PI / 2 }))
/** At every mine out in the field; the cloth rises with whoever takes it. */
export const pole = () => made((c) => c.post(0.36, 0.28, 0.16, 6, '#8B8379').limb([0, 0.1, 0], [0, 2.5, 0], 0.06, 0.05, WOOD).gem(0.12, GOLD, 0, 2.56, 0))
export const cloth = (color: string) => made((c) => c.plate([[0, 0.3], [1.1, 0.24], [0.84, 0], [1.1, -0.32], [0, -0.3]], 0.05, color, 0, 0, 0, { ry: -Math.PI / 2 }))

/** Beside the field, on side 0; mirrored for side 1. */
export const MINE: [number, number] = [-(WALL - 1.3), 3.85]
export const GATE: [number, number] = [-WALL, 0.4]
/** A hole in a heap of rock with gold sticking out, the hole towards -z. */
export const mine = () => made((c) => {
  c.gem(0.52, '#7B746C', -0.42, 0.28, 0.2, [1, 1, 0.8]).gem(0.56, '#8B8379', 0.46, 0.3, 0.24, [1, 1, 0.8], { ry: 1.4 }).gem(0.5, '#9C9387', 0.02, 0.74, 0.28, [1.2, 0.7, 0.8], { ry: 2.2 })
  c.box(0.52, 0.6, 0.5, '#1B1524', 0.02, 0, -0.06, { w2: 0.44 }).box(0.1, 0.68, 0.12, WOOD, -0.27, 0, -0.34).box(0.1, 0.68, 0.12, WOOD, 0.31, 0, -0.34).box(0.78, 0.12, 0.14, WOOD, 0.02, 0.66, -0.34)
  for (const [x, y, z, r] of [[-0.62, 0.52, -0.12, 0.15], [0.72, 0.5, -0.06, 0.17], [0.2, 1.02, 0.02, 0.15], [-0.3, 0.94, 0.06, 0.11], [0.56, 0.12, -0.34, 0.13], [-0.52, 0.1, -0.3, 0.12]]) c.gem(r, GOLD, x, y, z, [0.8, 1.2, 0.8], { ry: x * 5 })
})

/** One step tall, standing on its foot. */
export const flame = () => made((c) => {
  c.post(0.26, 0, 0.95, 5, '#FF7326', 0, 0, 0, { lamp: true }).limb([0.14, 0, 0.1], [0.3, 0.62, 0.14], 0.14, 0, '#FF8F2E', 4, { lamp: true }).limb([-0.14, 0, -0.08], [-0.28, 0.55, -0.16], 0.14, 0, '#FF8F2E', 4, { lamp: true })
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.5; c.limb([Math.cos(a) * 0.17, 0.0, Math.sin(a) * 0.17], [Math.cos(a) * 0.14, 0.44, Math.sin(a) * 0.14], 0.11, 0, '#FFD65A', 4, { lamp: true }) }
})
/** Smoke, dust, and the ball of an explosion: takes any colour. */
export const puff = () => made((c) => c.gem(1, '#FFFFFF'))
export const chip = () => made((c) => c.box(1, 1, 1, '#FFFFFF', 0, -0.5, 0, { w2: 0.7, d2: 0.8, bare: true }))
