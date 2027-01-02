// Chiến Tranh Trên Bàn — the soldiers of three ages, each in four movable parts. Hide, bone and flint; then plate, shields
// and plumes; then steel helmets and machines: nobody should have to be told which age an army has reached. Everybody
// looks along +x. Big heads: on a phone it is the head one tells them by.
import type { BufferGeometry } from 'three'
import type { Fighter } from '@/lib/games/ar/war'
import { colorOf } from '@/lib/games/ar/war-room'
import { Clay, type P3 } from './facets'

export type Figure = Fighter | 'mo'
export type Joint = 'body' | 'left' | 'right' | 'arm'
export const JOINTS: readonly Joint[] = ['body', 'left', 'right', 'arm']
/** swing: strikes with the arm; throw: over the shoulder; aim: holds it out; thrust: jabs with it; lob: throws from behind, once per shot; gun: kicks back, once per shot. */
export type Manner = 'swing' | 'throw' | 'aim' | 'thrust' | 'lob' | 'gun'
export interface Model { parts: Record<Joint, BufferGeometry>; /** Where the legs and the arm turn. */ hip: number; stance: number; shoulder: [number, number, number]; size: number; /** Top of the head. */ tall: number; manner: Manner; /** How it holds the arm while nothing is going on. */ rest: number; /** How far the legs swing; 'roll' for wheels. */ gait: number | 'roll' }

/** The colours of one side: cloth, its shade, and the trimmings. */
export interface Dress { cloth: string; dark: string; trim: string }

const SKIN = '#DCA377'
const HAIR = '#3F291D'
const FUR = '#6E4A2C'
const HIDE = '#9A6E42'
const BONE = '#F1E8D2'
const WOOD = '#7A5230'
const FLINT = '#7E8590'
const STEEL = '#C3CBD8'
const IRON = '#69717F'
const SHARP = '#EFF3F9'
const GOLD = '#EDB640'
const GREEN = '#84935A'
const MOSS = '#5F6C42'
const NAVY = '#566787'
const DARK = '#2C313B'
const TAN = '#A89B6C'
const WHITE = '#F3F1EA'

/** What is made inside sits on the neck, and large. */
const head = (c: Clay, make: () => void) => c.group(0, 0.96 * (1 - BIG), 0, make, { size: BIG })
const BIG = 1.24
const clay = (make: (c: Clay) => void) => { const c = new Clay(); make(c); return c.geometry() }
/** What one is holding, along the arm that holds it. */
type Hand = (c: Clay) => void
interface Man { legs: string; boots: string; /** Everything but legs and arm; feet on y = 0, hips at 0.5, shoulders at 0.9. */ body: (c: Clay) => void; sleeve: string; fist: string; hand: Hand; manner?: Manner; rest?: number; tall?: number }

const REST: Record<Manner, number> = { swing: 0.15, throw: 2.05, aim: 1.5, thrust: 2.5, lob: -1.25, gun: 0 }
const SHOULDER: [number, number, number] = [0, 0.88, 0.27]
function man({ legs, boots, body, sleeve, fist, hand, manner = 'swing', rest = REST[manner], tall = 1.75 }: Man): Model {
  const leg = () => clay((c) => c.limb([0, 0.03, 0], [0.02, -0.4, 0], 0.11, 0.08, legs).box(0.25, 0.14, 0.16, boots, 0.04, -0.5, 0, { w2: 0.16 }))
  return {
    parts: {
      body: clay(body),
      left: leg(),
      right: leg(),
      arm: clay((c) => { c.limb([0, 0.03, 0], [0.02, -0.36, 0], 0.09, 0.07, sleeve).box(0.13, 0.13, 0.13, fist, 0.02, -0.46, 0, { bare: true }); hand(c) }),
    },
    hip: 0.5, stance: 0.11, shoulder: SHOULDER, size: 0.84, tall, manner, rest, gait: 0.62,
  }
}
/** The other arm: it stays as it is. */
const still = (c: Clay, to: P3, sleeve: string, fist: string) => c.limb([0, 0.88, -0.25], to, 0.09, 0.07, sleeve).box(0.13, 0.13, 0.13, fist, to[0], to[1] - 0.06, to[2], { bare: true })
const pennant = (c: Clay, x: number, y: number, z: number, long: number, color: string, place = {}) => c.plate([[0, 0], [long, 0.06], [long * 0.76, -0.1], [long, -0.27], [0, -0.22]], 0.03, color, x, y, z, place)

// ── Stone age ─────────────────────────────────────────────────

function savage(c: Clay, d: Dress, crest: 'horns' | 'feathers' | 'mane') {
  c.box(0.24, 0.4, 0.36, SKIN, 0, 0.52, 0, { w2: 0.3, d2: 0.5 })
  c.box(0.36, 0.2, 0.46, HIDE, 0, 0.44, 0, { w2: 0.28, d2: 0.38 })
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; c.limb([Math.cos(a) * 0.16, 0.48, Math.sin(a) * 0.2], [Math.cos(a) * 0.2, 0.28, Math.sin(a) * 0.25], 0.08, 0, FUR, 3, { bare: true }) }
  // War paint across the chest, a pelt in the colour of the side on the back.
  c.box(0.04, 0.09, 0.47, d.cloth, 0.145, 0.7, 0, { bare: true }).box(0.07, 0.52, 0.44, d.cloth, -0.26, 0.4, 0, { w2: 0.1, d2: 0.4, lean: 0.1 })
  for (const z of [-0.14, 0, 0.14]) c.limb([-0.26, 0.42, z], [-0.3, 0.24, z], 0.09, 0, d.dark, 3, { bare: true })
  c.box(0.32, 0.15, 0.24, FUR, 0, 0.84, 0.2, { w2: 0.2, d2: 0.16 }).box(0.3, 0.12, 0.22, FUR, 0, 0.84, -0.2, { w2: 0.18, d2: 0.14 })
  head(c, () => {
    c.box(0.3, 0.32, 0.3, SKIN, 0.03, 0.98, 0, { w2: 0.34, d2: 0.34 }).box(0.17, 0.2, 0.32, HAIR, 0.12, 0.9, 0, { w2: 0.14, d2: 0.35 })
    for (const z of [0.09, -0.09]) c.box(0.03, 0.05, 0.07, WHITE, 0.2, 1.11, z, { bare: true })
    c.box(0.38, 0.1, 0.38, d.cloth, 0.03, 1.21, 0).box(0.04, 0.04, 0.24, HAIR, 0.2, 1.15, 0, { bare: true })
    for (const [x, z, h] of [[-0.02, 0, 0.3], [-0.1, 0.12, 0.26], [-0.1, -0.12, 0.26], [0.1, 0.08, 0.2], [0.1, -0.08, 0.2], [-0.16, 0, 0.18]]) c.limb([x, 1.26, z], [x - 0.1, 1.28 + h, z * 1.9], 0.12, 0, HAIR, 4)
    if (crest === 'horns') for (const s of [1, -1]) c.bend([[0.02, 1.24, 0.17 * s], [0.03, 1.34, 0.34 * s], [0.08, 1.54, 0.38 * s], [0.16, 1.68, 0.3 * s]], 0.085, BONE)
    if (crest === 'feathers') [-0.14, 0, 0.14].forEach((z, i) => c.plate([[-0.05, 0], [0.05, 0], [0.07, 0.34], [0, 0.48], [-0.07, 0.34]], 0.03, i === 1 ? WHITE : d.cloth, -0.1, 1.24, z, { rz: 0.28, rx: z * 2 }))
  })
}
const flint = (c: Clay, x: number, y: number, z: number) => c.limb([x, y, z], [x, y - 0.32, z], 0.1, 0, FLINT)

const stoneAge = (d: Dress): Partial<Record<Figure, Model>> => ({
  mo: man({
    legs: '#6B6152', boots: DARK, sleeve: '#B9AC94', fist: SKIN,
    body: (c) => {
      c.box(0.26, 0.42, 0.38, '#B9AC94', 0, 0.5, 0, { w2: 0.28, d2: 0.44 }).box(0.3, 0.36, 0.2, d.cloth, 0.02, 0.46, 0, { bare: true })
      still(c, [0.16, 0.66, -0.3], '#B9AC94', SKIN)
      head(c, () => c.box(0.3, 0.3, 0.3, SKIN, 0.03, 0.96, 0, { w2: 0.32, d2: 0.32 }).box(0.42, 0.07, 0.42, GOLD, 0.03, 1.2, 0).post(0.2, 0.12, 0.16, 6, GOLD, 0.02, 1.25, 0).box(0.07, 0.1, 0.11, '#FFF2B0', 0.19, 1.27, 0, { lamp: true }))
    },
    hand: (c) => c.limb([-0.1, -0.42, 0], [0.52, -0.42, 0], 0.035, 0.035, WOOD).bend([[0.48, -0.42, 0], [0.5, -0.24, 0], [0.4, -0.08, 0]], 0.06, IRON).bend([[0.48, -0.42, 0], [0.5, -0.6, 0], [0.4, -0.76, 0]], 0.06, IRON),
  }),
  kiem: man({
    legs: SKIN, boots: FUR, sleeve: SKIN, fist: SKIN,
    body: (c) => { savage(c, d, 'horns'); still(c, [0.26, 0.72, -0.34], SKIN, SKIN) },
    hand: (c) => {
      c.limb([-0.1, -0.42, 0], [0.74, -0.42, 0], 0.05, 0.16, WOOD, 6).post(0.16, 0.1, 0.08, 6, FUR, 0.74, -0.42, 0, { rz: -Math.PI / 2 })
      for (const [x, y, z] of [[0.6, 1, 0], [0.6, -1, 0], [0.6, 0, 1], [0.6, 0, -1], [0.42, 0.7, 0.7], [0.42, -0.7, -0.7]] as const) c.limb([x, -0.42 + y * 0.08, z * 0.08], [x, -0.42 + y * 0.26, z * 0.26], 0.05, 0, BONE, 3)
    },
  }),
  cung: man({
    legs: SKIN, boots: FUR, sleeve: SKIN, fist: SKIN, manner: 'throw',
    body: (c) => {
      savage(c, d, 'mane')
      still(c, [0.34, 0.92, -0.32], SKIN, SKIN)
      for (const z of [0.02, 0.14]) c.limb([-0.28, 0.4, z], [-0.36, 1.34, z + 0.06], 0.025, 0.025, WOOD, 3, { bare: true }).limb([-0.36, 1.32, z + 0.06], [-0.38, 1.5, z + 0.07], 0.06, 0, FLINT, 4)
    },
    // Points ahead when the arm is at its highest.
    hand: (c) => c.limb([0.32, 0.0, 0.06], [-0.36, -0.94, 0.06], 0.028, 0.028, WOOD).limb([-0.34, -0.92, 0.06], [-0.54, -1.2, 0.06], 0.08, 0, FLINT),
  }),
  giao: man({
    legs: SKIN, boots: FUR, sleeve: SKIN, fist: SKIN, manner: 'thrust',
    body: (c) => {
      savage(c, d, 'feathers')
      still(c, [0.26, 0.72, -0.3], SKIN, SKIN)
      c.post(0.36, 0.33, 0.08, 7, HIDE, 0.34, 0.7, -0.3, { rz: -Math.PI / 2 }).post(0.22, 0.2, 0.05, 7, d.cloth, 0.41, 0.7, -0.3, { rz: -Math.PI / 2, bare: true }).post(0.09, 0, 0.14, 4, BONE, 0.44, 0.7, -0.3, { rz: -Math.PI / 2 })
    },
    hand: (c) => { c.limb([0.05, 0.5, 0], [0.05, -1.24, 0], 0.035, 0.035, WOOD); flint(c, 0.05, -1.2, 0); c.box(0.1, 0.1, 0.1, d.cloth, 0.05, -1.2, 0) },
  }),
  lon: mammoth(d),
})

function mammoth(d: Dress): Model {
  const [dark, light] = ['#6B432A', '#94643E']
  const legs = (s: number) => clay((c) => {
    for (const x of [0.58, -0.56]) {
      c.limb([x, 0.1, 0], [x + 0.04 * s, -0.86, 0], 0.27, 0.2, dark, 6).post(0.25, 0.21, 0.16, 6, '#4A2E1E', x + 0.04 * s, -1.0, 0)
      for (const z of [-0.1, 0.1]) c.box(0.1, 0.1, 0.09, BONE, x + 0.04 * s + 0.2, -1.0, z, { bare: true })
    }
  })
  return {
    parts: {
      body: clay((c) => {
        c.gem(0.86, dark, -0.08, 1.4, 0, [1.18, 0.86, 0.84]).gem(0.62, light, 0.1, 1.84, 0, [1, 0.66, 0.84])
        for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; c.limb([Math.cos(a) * 0.86 - 0.08, 1.3, Math.sin(a) * 0.62], [Math.cos(a) * 0.92 - 0.08, 0.66 + (i % 3) * 0.09, Math.sin(a) * 0.68], 0.24, 0, i % 2 ? dark : light, 4, { bare: i % 2 === 0 }) }
        c.gem(0.54, light, 1.02, 1.74, 0, [0.9, 1.05, 0.95]).box(0.08, 0.1, 0.5, d.cloth, 1.42, 1.9, 0)
        for (const z of [-0.16, 0, 0.16]) c.limb([0.94, 2.16, z], [0.72, 2.56 - Math.abs(z), z * 1.7], 0.17, 0, dark, 4)
        for (const s of [1, -1]) {
          c.bend([[1.26, 1.42, 0.26 * s], [1.64, 1.06, 0.46 * s], [2.06, 1.0, 0.5 * s], [2.4, 1.28, 0.4 * s], [2.5, 1.66, 0.26 * s]], 0.15, BONE, 5)
          c.plate([[0, 0.26], [0.24, 0.1], [0.14, -0.36], [-0.14, -0.3], [-0.18, 0.1]], 0.08, dark, 0.84, 1.74, 0.54 * s, { ry: -0.6 * s })
          c.gem(0.06, '#1A1210', 1.44, 1.72, 0.24 * s, [1, 1, 1], { bare: true })
          c.plate([[-0.48, 0.1], [0.48, 0.1], [0.44, -0.56], [0.22, -0.4], [0, -0.64], [-0.22, -0.4], [-0.44, -0.56]], 0.06, d.cloth, -0.14, 1.94, 0.74 * s)
        }
        // A basket for the one who steers.
        c.box(1.06, 0.12, 1.42, d.cloth, -0.14, 2.0, 0, { w2: 0.92, d2: 1.1 }).box(0.92, 0.08, 0.84, WOOD, -0.14, 2.12, 0)
        for (const [x, z] of [[-0.54, 0.38], [0.26, 0.38], [-0.54, -0.38], [0.26, -0.38]]) c.limb([x, 2.14, z], [x * 1.05, 2.58, z * 1.1], 0.05, 0.03, WOOD)
        for (const z of [0.4, -0.4]) c.limb([-0.56, 2.44, z], [0.28, 2.44, z], 0.035, 0.035, WOOD, 3)
        c.group(-0.12, 1.78, 0, () => savage(c, d, 'feathers'), { size: 0.82 })
        c.limb([-0.56, 2.1, 0], [-0.7, 3.5, 0], 0.045, 0.03, WOOD)
        c.plate([[0, 0], [-0.8, 0.05], [-0.58, -0.24], [-0.8, -0.52], [0, -0.52]], 0.04, d.cloth, -0.68, 3.42, 0)
      }),
      left: legs(1), right: legs(-1),
      arm: clay((c) => c.bend([[0, 0, 0], [0.24, -0.34, 0], [0.28, -0.72, 0], [0.24, -1.02, 0], [0.42, -1.2, 0]], 0.25, dark, 6)),
    },
    hip: 1.0, stance: 0.36, shoulder: [1.38, 1.62, 0], size: 0.74, tall: 3.1, manner: 'swing', rest: REST.swing, gait: 0.2,
  }
}

// ── Middle ages ───────────────────────────────────────────────

function knight(c: Clay, d: Dress, hat: 'plume' | 'brim' | 'hood') {
  const chest = hat === 'hood' ? GREEN : STEEL
  c.box(0.26, 0.42, 0.38, chest, 0, 0.52, 0, { w2: 0.36, d2: 0.54 }).box(0.4, 0.3, 0.48, d.cloth, 0, 0.32, 0, { w2: 0.28, d2: 0.4 })
  c.box(0.03, 0.36, 0.22, d.cloth, 0.16, 0.54, 0, { d2: 0.28, lean: 0.03, bare: true }).box(0.36, 0.06, 0.45, '#4B3524', 0, 0.56, 0, { bare: true })
  for (const s of [1, -1]) if (hat !== 'hood') c.box(0.34, 0.17, 0.22, STEEL, 0, 0.83, 0.28 * s, { w2: 0.16, d2: 0.1 }).box(0.35, 0.04, 0.23, d.trim, 0, 0.82, 0.28 * s, { bare: true })
  if (hat === 'hood') {
    c.post(0.1, 0.12, 0.52, 5, '#4B3524', -0.2, 0.5, 0.1, { rz: 0.25 })
    for (const z of [0.05, 0.12, 0.19]) c.box(0.1, 0.16, 0.03, d.trim, -0.34, 0.98, z, { bare: true })
  }
  head(c, () => {
    if (hat === 'hood') {
      c.box(0.28, 0.3, 0.28, SKIN, 0.06, 0.98, 0).box(0.36, 0.48, 0.44, d.cloth, -0.03, 0.92, 0, { w2: 0.2, d2: 0.22, lean: -0.02 }).box(0.06, 0.22, 0.24, SKIN, 0.16, 1.0, 0, { bare: true })
      for (const z of [0.07, -0.07]) c.box(0.02, 0.06, 0.05, DARK, 0.19, 1.1, z, { bare: true })
      c.limb([-0.08, 1.36, 0], [-0.36, 1.28, 0], 0.13, 0, d.cloth)
      return
    }
    c.post(0.2, 0.22, 0.34, 7, STEEL, 0.02, 0.97, 0).box(0.06, 0.05, 0.3, DARK, 0.2, 1.17, 0, { bare: true }).box(0.05, 0.3, 0.05, d.trim, 0.215, 0.98, 0, { bare: true })
    if (hat === 'brim') c.post(0.38, 0.24, 0.08, 8, STEEL, 0.02, 1.26, 0).post(0.24, 0, 0.2, 8, STEEL, 0.02, 1.33, 0)
    else {
      c.post(0.22, 0.05, 0.16, 7, STEEL, 0.02, 1.31, 0)
      const plume = [0.34, 0.36, 0.3, 0.2]
      plume.forEach((h, i) => c.limb([0.06 - i * 0.07, 1.4 - i * 0.03, 0], [-0.12 - i * 0.14, 1.42 + h - i * 0.07, 0], 0.1, 0.02, d.cloth))
    }
  })
}
function shield(c: Clay, d: Dress, x: number, y: number, z: number) {
  const shape = (k: number): [number, number][] => [[-0.28 * k, 0.32 * k], [0, 0.38 * k], [0.28 * k, 0.32 * k], [0.25 * k, 0], [0, -0.42 * k], [-0.25 * k, 0]]
  const at = { ry: Math.PI / 2 - 0.1 }
  c.plate(shape(1), 0.07, d.trim, x, y, z, at).plate(shape(0.82), 0.11, d.cloth, x, y, z, { ...at, bare: true })
  c.plate([[-0.045, 0.24], [0.045, 0.24], [0.045, -0.24], [-0.045, -0.24]], 0.14, WHITE, x, y, z, { ...at, bare: true }).plate([[-0.16, 0.12], [0.16, 0.12], [0.16, 0.03], [-0.16, 0.03]], 0.14, WHITE, x, y, z, { ...at, bare: true })
}
/** Blade along +x, out of the fist. */
const sword = (c: Clay, d: Dress, y: number) => c.limb([-0.14, y, 0], [0.08, y, 0], 0.035, 0.035, '#4B3524').box(0.06, 0.34, 0.08, d.trim, 0.1, y - 0.17, 0).plate([[0, 0.065], [0.68, 0.05], [0.86, 0], [0.68, -0.05], [0, -0.065]], 0.045, SHARP, 0.12, y, 0)
const spearhead = (c: Clay, y: number, r = 0.085) => c.limb([0.05, y, 0], [0.05, y - 0.34, 0], r, 0, SHARP)

const middleAges = (d: Dress): Partial<Record<Figure, Model>> => ({
  kiem: man({
    legs: IRON, boots: '#454D59', sleeve: IRON, fist: STEEL, tall: 2,
    body: (c) => { knight(c, d, 'plume'); c.box(0.05, 0.78, 0.6, d.cloth, -0.42, 0.14, 0, { d2: 0.36, lean: 0.24 }); still(c, [0.28, 0.76, -0.3], IRON, STEEL); shield(c, d, 0.4, 0.74, -0.28) },
    hand: (c) => sword(c, d, -0.42),
  }),
  cung: man({
    legs: MOSS, boots: '#4B3524', sleeve: GREEN, fist: SKIN, manner: 'aim',
    body: (c) => {
      knight(c, d, 'hood')
      still(c, [0.46, 0.9, -0.2], GREEN, SKIN)
      c.bend([[0.52, 0.88, -0.2], [0.48, 1.16, -0.2], [0.34, 1.42, -0.2]], 0.045, WOOD).bend([[0.52, 0.88, -0.2], [0.48, 0.6, -0.2], [0.34, 0.34, -0.2]], 0.045, WOOD)
      c.limb([0.34, 1.4, -0.2], [0.16, 0.88, -0.2], 0.01, 0.01, WHITE, 3, { bare: true }).limb([0.34, 0.36, -0.2], [0.16, 0.88, -0.2], 0.01, 0.01, WHITE, 3, { bare: true })
      c.limb([0.14, 0.88, -0.2], [0.78, 0.88, -0.2], 0.018, 0.018, WOOD, 3, { bare: true }).limb([0.76, 0.88, -0.2], [0.92, 0.88, -0.2], 0.05, 0, SHARP)
    },
    hand: () => {},
  }),
  giao: man({
    legs: IRON, boots: '#454D59', sleeve: IRON, fist: STEEL, manner: 'thrust',
    body: (c) => { knight(c, d, 'brim'); still(c, [0.22, 0.66, -0.28], IRON, STEEL) },
    hand: (c) => { c.limb([0.05, 0.6, 0], [0.05, -1.6, 0], 0.035, 0.03, WOOD); spearhead(c, -1.56); pennant(c, 0.08, -1.46, 0, 0.46, d.cloth, { rz: 0.12 }) },
  }),
  ngua: rider(d),
  lon: giant(d),
  xe: trebuchet(d),
})

function rider(d: Dress): Model {
  const coat = '#7A4C2F'
  const mane = '#2A1A12'
  const legs = (s: number) => clay((c) => {
    for (const [x, k] of [[0.42, 0.12 * s], [-0.46, -0.1 * s]]) c.limb([x, 0.12, 0], [x + k * 0.5 + 0.06, -0.36, 0], 0.13, 0.075, coat).limb([x + k * 0.5 + 0.06, -0.34, 0], [x + k, -0.74, 0], 0.075, 0.055, coat).box(0.15, 0.12, 0.12, mane, x + k + 0.02, -0.84, 0, { bare: true })
  })
  return {
    parts: {
      body: clay((c) => {
        c.box(1.1, 0.46, 0.38, coat, 0, 0.76, 0, { w2: 1.16, d2: 0.42 }).limb([0.44, 1.06, 0], [0.8, 1.62, 0], 0.25, 0.16, coat, 5)
        c.box(0.28, 0.56, 0.24, STEEL, 0.78, 1.72, 0, { w2: 0.2, d2: 0.18, rz: -2.0 })
        for (const s of [1, -1]) c.limb([0.74, 1.7, 0.08 * s], [0.7, 1.92, 0.1 * s], 0.05, 0, coat, 3)
        for (let i = 0; i < 4; i++) c.limb([0.42 + i * 0.1, 1.26 + i * 0.14, 0], [0.16 + i * 0.1, 1.44 + i * 0.14, 0], 0.11, 0, mane)
        c.bend([[-0.56, 1.12, 0], [-0.92, 1.08, 0], [-1.1, 0.66, 0]], 0.14, mane)
        // The coat of the horse is what one sees from afar.
        c.box(1.26, 0.56, 0.58, d.cloth, -0.05, 0.7, 0, { w2: 1.0, d2: 0.46 }).box(1.28, 0.06, 0.6, d.trim, -0.05, 0.69, 0, { bare: true })
        c.group(-0.08, 0.68, 0, () => {
          knight(c, d, 'plume')
          for (const s of [1, -1]) c.limb([0.04, 0.54, 0.2 * s], [0.28, 0.24, 0.32 * s], 0.11, 0.09, IRON).limb([0.28, 0.26, 0.32 * s], [0.18, -0.06, 0.32 * s], 0.09, 0.08, STEEL)
          still(c, [0.26, 0.7, -0.24], IRON, STEEL)
          c.box(0.05, 0.72, 0.6, d.cloth, -0.5, 0.24, 0, { d2: 0.36, lean: 0.32 })
        })
      }),
      left: legs(1), right: legs(-1),
      arm: clay((c) => {
        c.limb([0, 0.03, 0], [0.02, -0.36, 0], 0.09, 0.08, IRON).limb([0.06, 0.62, 0], [0.06, -1.9, 0], 0.07, 0.03, BONE, 6).post(0.07, 0.17, 0.12, 6, STEEL, 0.06, -0.62, 0)
        c.limb([0.06, -1.88, 0], [0.06, -2.14, 0], 0.07, 0, SHARP)
        pennant(c, 0.1, -1.72, 0, 0.5, d.cloth, { rz: 0.12 })
      }),
    },
    hip: 0.84, stance: 0.14, shoulder: [-0.08, 1.56, 0.28], size: 0.84, tall: 2.3, manner: 'thrust', rest: 2.35, gait: 0.5,
  }
}

function giant(d: Dress): Model {
  const skin = '#8BA15F'
  const leg = (s: number) => clay((c) => c.limb([0, 0.08, 0], [0.08, -0.48, 0.05 * s], 0.28, 0.23, skin, 6).limb([0.08, -0.42, 0.05 * s], [0, -0.9, 0.06 * s], 0.25, 0.21, IRON, 6).gem(0.17, STEEL, 0.24, -0.44, 0.05 * s).box(0.54, 0.24, 0.36, IRON, 0.1, -1.0, 0.06 * s, { w2: 0.32, d2: 0.3 }))
  return {
    parts: {
      body: clay((c) => {
        c.box(0.64, 0.42, 0.9, skin, 0, 0.9, 0, { w2: 0.74, d2: 1.0 }).box(0.72, 0.6, 0.98, STEEL, 0, 1.28, 0, { w2: 0.84, d2: 1.2 }).box(0.78, 0.12, 1.04, '#4B3524', 0, 1.2, 0)
        c.plate([[-0.28, 0], [0.28, 0], [0.24, -0.62], [0, -0.8], [-0.24, -0.62]], 0.07, d.cloth, 0.42, 1.22, 0, { ry: Math.PI / 2 }).gem(0.15, GOLD, 0.44, 1.26, 0, [0.5, 1, 1]).plate([[0, 0.22], [0.22, 0], [0, -0.24], [-0.22, 0]], 0.08, d.trim, 0.44, 1.6, 0, { ry: Math.PI / 2 })
        for (const s of [1, -1]) {
          c.box(0.68, 0.36, 0.52, d.cloth, 0, 1.76, 0.68 * s, { w2: 0.32, d2: 0.2 }).box(0.7, 0.08, 0.54, d.trim, 0, 1.73, 0.68 * s)
          for (const x of [-0.2, 0, 0.2]) c.limb([x, 2.0, 0.7 * s], [x * 1.3, 2.4, 0.9 * s], 0.1, 0, SHARP)
        }
        c.box(0.05, 1.42, 1.16, d.cloth, -0.76, 0.4, 0, { d2: 0.86, lean: 0.34 })
        c.box(0.4, 0.4, 0.42, skin, 0.12, 1.84, 0, { w2: 0.44, d2: 0.46 }).post(0.34, 0.24, 0.22, 7, STEEL, 0.1, 2.18, 0).post(0.24, 0, 0.18, 7, STEEL, 0.1, 2.4, 0).box(0.07, 0.3, 0.08, STEEL, 0.38, 1.94, 0)
        for (const s of [1, -1]) {
          c.box(0.05, 0.07, 0.1, '#FFE36B', 0.345, 2.06, 0.12 * s, { lamp: true }).limb([0.34, 1.9, 0.12 * s], [0.4, 2.06, 0.14 * s], 0.05, 0, BONE, 3)
          c.bend([[0.1, 2.28, 0.28 * s], [0.12, 2.36, 0.58 * s], [0.16, 2.62, 0.7 * s], [0.24, 2.9, 0.6 * s]], 0.13, BONE, 5)
        }
        c.limb([0, 1.74, -0.68], [0.22, 1.3, -0.94], 0.21, 0.18, skin, 6).limb([0.22, 1.32, -0.94], [0.6, 1.3, -0.74], 0.21, 0.19, IRON, 6).gem(0.21, skin, 0.66, 1.3, -0.72)
      }),
      left: leg(1), right: leg(-1),
      arm: clay((c) => {
        c.limb([0, 0.06, 0], [0.02, -0.5, 0.1], 0.21, 0.18, skin, 6).limb([0.02, -0.46, 0.1], [0.06, -0.94, 0.06], 0.21, 0.19, IRON, 6).gem(0.2, skin, 0.08, -1.0, 0.06)
        c.limb([-0.3, -1.0, 0.06], [1.0, -1.0, 0.06], 0.08, 0.08, WOOD, 6).gem(0.36, IRON, 1.12, -1.0, 0.06)
        for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.6, 0.5], [0.6, -0.6, -0.5], [-0.5, 0.6, -0.6], [-0.5, -0.6, 0.6]]) c.limb([1.12 + x * 0.28, -1.0 + y * 0.28, 0.06 + z * 0.28], [1.12 + x * 0.64, -1.0 + y * 0.64, 0.06 + z * 0.64], 0.1, 0, SHARP)
      }),
    },
    hip: 1.0, stance: 0.34, shoulder: [0, 1.74, 0.7], size: 0.88, tall: 2.95, manner: 'swing', rest: 0.5, gait: 0.45,
  }
}

function trebuchet(d: Dress): Model {
  const wheel = () => clay((c) => {
    c.post(0.4, 0.4, 0.12, 9, '#5A3E26', 0, 0, -0.06, { rx: Math.PI / 2 }).post(0.27, 0.27, 0.15, 9, HIDE, 0, 0, -0.075, { rx: Math.PI / 2, bare: true }).post(0.1, 0.1, 0.22, 6, IRON, 0, 0, -0.11, { rx: Math.PI / 2, bare: true })
    for (let i = 0; i < 3; i++) c.box(0.72, 0.07, 0.16, '#5A3E26', 0, 0, 0, { rz: i * 1.05, bare: true })
  })
  return {
    parts: {
      body: clay((c) => {
        for (const z of [0.44, -0.44]) c.box(2.0, 0.16, 0.14, WOOD, 0, 0.34, z).limb([-0.66, 0.46, z], [0, 1.62, z * 0.75], 0.1, 0.08, WOOD).limb([0.66, 0.46, z], [0, 1.62, z * 0.75], 0.1, 0.08, WOOD).limb([-0.34, 1.0, z * 0.9], [0.34, 1.0, z * 0.9], 0.05, 0.05, WOOD)
        for (const x of [0.86, -0.86]) c.box(0.16, 0.14, 1.0, '#5A3E26', x, 0.36, 0)
        c.limb([0, 1.56, -0.5], [0, 1.56, 0.5], 0.08, 0.08, IRON, 6).box(0.7, 0.34, 0.05, d.cloth, 0.3, 0.44, 0.54).box(0.7, 0.34, 0.05, d.cloth, 0.3, 0.44, -0.54)
        c.limb([-0.86, 0.5, 0], [-0.86, 1.9, 0], 0.04, 0.03, WOOD)
        pennant(c, -0.86, 1.88, 0, -0.56, d.cloth)
      }),
      left: wheel(), right: wheel(),
      arm: clay((c) => {
        c.limb([0, 0.5, 0], [0, -1.55, 0], 0.11, 0.06, '#8C6239').box(0.5, 0.42, 0.5, IRON, 0, 0.32, 0, { w2: 0.58, d2: 0.58 }).box(0.6, 0.09, 0.6, d.cloth, 0, 0.5, 0)
        c.box(0.16, 0.14, 0.34, '#5A3E26', 0.06, -1.62, 0).gem(0.17, FLINT, 0.18, -1.52, 0)
      }),
    },
    hip: 0.4, stance: 0.62, shoulder: [0, 1.58, 0], size: 0.86, tall: 2.2, manner: 'lob', rest: REST.lob, gait: 'roll',
  }
}

// ── Modern times ──────────────────────────────────────────────

function trooper(c: Clay, d: Dress, [suit, vest]: readonly [string, string], more: 'visor' | 'plain' | 'cross') {
  c.box(0.26, 0.42, 0.38, suit, 0, 0.52, 0, { w2: 0.3, d2: 0.5 }).box(0.34, 0.33, 0.43, vest, 0, 0.56, 0, { w2: 0.36, d2: 0.5 }).box(0.37, 0.06, 0.46, DARK, 0, 0.52, 0, { bare: true })
  for (const z of [-0.14, 0, 0.14]) c.box(0.08, 0.13, 0.11, more === 'cross' ? WHITE : TAN, 0.19, 0.6, z, { bare: true })
  c.box(0.22, 0.4, 0.38, d.cloth, -0.27, 0.54, 0, { w2: 0.19, d2: 0.33 }).box(0.15, 0.13, 0.44, more === 'cross' ? WHITE : TAN, -0.27, 0.94, 0)
  if (more === 'cross') c.box(0.03, 0.26, 0.09, WHITE, -0.385, 0.6, 0, { bare: true }).box(0.03, 0.09, 0.26, WHITE, -0.385, 0.685, 0, { bare: true })
  else c.box(0.03, 0.05, 0.36, DARK, -0.38, 0.72, 0, { bare: true })
  for (const s of [1, -1]) c.box(0.2, 0.18, 0.15, d.cloth, 0, 0.76, 0.29 * s, { w2: 0.17, d2: 0.12 })
  head(c, () => {
    c.box(0.28, 0.28, 0.28, SKIN, 0.02, 0.98, 0)
    // A helmet with room to spare, a band around it.
    c.box(0.5, 0.25, 0.48, more === 'cross' ? WHITE : vest, 0, 1.18, 0, { w2: 0.32, d2: 0.32 }).box(0.51, 0.1, 0.49, d.cloth, 0, 1.19, 0, { w2: 0.45, d2: 0.43, bare: true }).box(0.12, 0.04, 0.34, more === 'cross' ? WHITE : vest, 0.28, 1.17, 0)
    if (more === 'visor') c.box(0.07, 0.13, 0.28, '#8BEBFA', 0.145, 1.03, 0, { lamp: true }).box(0.16, 0.08, 0.12, DARK, 0.18, 1.32, 0)
    else c.box(0.04, 0.05, 0.26, DARK, 0.15, 1.1, 0, { bare: true })
  })
}
/** Two hands on it: they turn together, as both shoulders are on one line. The barrel runs along the arm, a little above it once it is level. */
function rifle(c: Clay, sleeve: string, long: number) {
  c.limb([0, 0.02, -0.5], [0.06, -0.5, -0.12], 0.085, 0.07, sleeve)
  c.box(0.13, 0.62 * long, 0.09, DARK, 0.12, -0.3 - 0.62 * long, -0.06).limb([0.15, -0.8, -0.06], [0.15, -0.92 - 0.34 * long, -0.06], 0.035, 0.03, DARK, 5)
  c.box(0.2, 0.1, 0.07, DARK, -0.02, -0.56, -0.06, { bare: true }).box(0.07, 0.24, 0.07, IRON, 0.23, -0.72, -0.06).box(0.1, 0.24, 0.07, DARK, 0.1, -0.34, -0.06)
}
const SUIT = { visor: [NAVY, '#414F6B'], plain: [GREEN, MOSS], cross: ['#DCD9CE', '#C9C5B6'] } as const

const modern = (d: Dress): Partial<Record<Figure, Model>> => ({
  kiem: man({
    legs: NAVY, boots: DARK, sleeve: NAVY, fist: DARK, manner: 'thrust', rest: 1.05,
    body: (c) => trooper(c, d, SUIT.visor, 'visor'),
    hand: (c) => rifle(c, NAVY, 0.9),
  }),
  cung: man({
    legs: GREEN, boots: DARK, sleeve: GREEN, fist: DARK, manner: 'thrust', rest: 1.05,
    body: (c) => trooper(c, d, SUIT.plain, 'plain'),
    hand: (c) => { rifle(c, GREEN, 1.4); c.limb([0.1, -1.04, -0.06], [-0.2, -1.1, 0.06], 0.02, 0.02, DARK, 3).limb([0.1, -1.04, -0.06], [-0.2, -1.1, -0.18], 0.02, 0.02, DARK, 3) },
  }),
  giao: man({
    legs: GREEN, boots: DARK, sleeve: GREEN, fist: DARK, manner: 'thrust', rest: 1.75,
    body: (c) => trooper(c, d, SUIT.plain, 'plain'),
    hand: (c) => {
      c.limb([0, 0.02, -0.5], [0.06, -0.5, -0.1], 0.085, 0.07, GREEN).limb([0.26, 0.5, -0.02], [0.26, -0.84, -0.02], 0.12, 0.11, '#5E6B43', 7).post(0.12, 0.18, 0.16, 7, DARK, 0.26, 0.46, -0.02)
      c.limb([0.26, -0.8, -0.02], [0.26, -0.98, -0.02], 0.17, 0.17, d.cloth, 7).limb([0.26, -0.96, -0.02], [0.26, -1.3, -0.02], 0.16, 0, SHARP, 7).box(0.16, 0.09, 0.09, DARK, 0.42, -0.3, -0.02)
    },
  }),
  ngua: biker(d),
  lon: robot(d),
  xe: tank(d),
  y: man({
    legs: '#C9C5B6', boots: DARK, sleeve: '#DCD9CE', fist: SKIN,
    body: (c) => { trooper(c, d, SUIT.cross, 'cross'); still(c, [0.2, 0.62, -0.32], '#DCD9CE', SKIN) },
    hand: (c) => c.box(0.34, 0.26, 0.16, d.cloth, 0.06, -0.74, 0).box(0.18, 0.06, 0.18, WHITE, 0.06, -0.64, 0, { bare: true }).box(0.06, 0.18, 0.18, WHITE, 0.06, -0.7, 0, { bare: true }),
  }),
})

function biker(d: Dress): Model {
  const leg = () => clay((c) => c.limb([-0.06, 0, 0], [0.3, -0.08, 0.04], 0.12, 0.1, NAVY).limb([0.28, -0.06, 0.04], [0.2, -0.46, 0.04], 0.1, 0.08, NAVY).box(0.26, 0.12, 0.13, DARK, 0.24, -0.56, 0.04))
  return {
    parts: {
      body: clay((c) => {
        for (const x of [0.72, -0.68]) c.post(0.38, 0.38, 0.2, 9, DARK, x, 0.38, -0.1, { rx: Math.PI / 2 }).post(0.2, 0.2, 0.23, 7, STEEL, x, 0.38, -0.115, { rx: Math.PI / 2, bare: true })
        c.limb([0.72, 0.4, 0.16], [0.44, 1.1, 0.14], 0.045, 0.045, STEEL).limb([0.72, 0.4, -0.16], [0.44, 1.1, -0.14], 0.045, 0.045, STEEL).limb([0.42, 1.1, -0.36], [0.42, 1.1, 0.36], 0.04, 0.04, DARK)
        c.box(0.94, 0.28, 0.26, d.cloth, 0.04, 0.62, 0, { w2: 0.7, lean: 0.08 }).box(0.5, 0.26, 0.24, IRON, 0.02, 0.34, 0).box(0.7, 0.1, 0.3, DARK, -0.42, 0.82, 0, { w2: 0.6 }).limb([-0.1, 0.34, 0.2], [-0.95, 0.46, 0.2], 0.06, 0.08, STEEL, 5)
        c.box(0.16, 0.18, 0.18, '#FFF2B0', 0.58, 0.94, 0, { lamp: true }).plate([[0, 0], [0.22, -0.02], [0.1, 0.3], [0, 0.34]], 0.3, '#9CCFE0', 0.46, 1.06, 0)
        c.group(-0.22, 0.42, 0, () => { trooper(c, d, SUIT.visor, 'visor'); still(c, [0.5, 0.74, -0.32], NAVY, DARK) })
      }),
      left: leg(), right: leg(),
      arm: clay((c) => c.limb([0, 0.03, 0], [0.02, -0.36, 0], 0.09, 0.07, NAVY).box(0.5, 0.14, 0.1, DARK, 0.2, -0.5, 0).limb([0.42, -0.42, 0], [0.74, -0.42, 0], 0.045, 0.04, IRON, 5).box(0.1, 0.2, 0.08, DARK, 0.2, -0.68, 0)),
    },
    hip: 0.94, stance: 0.18, shoulder: [-0.22, 1.3, 0.27], size: 0.84, tall: 2.0, manner: 'swing', rest: 0.15, gait: 0,
  }
}

function robot(d: Dress): Model {
  const shell = '#DEE4EC'
  const mid = '#97A2B3'
  const leg = (s: number) => clay((c) => {
    c.limb([0, 0.04, 0], [0.28, -0.46, 0.06 * s], 0.18, 0.15, DARK, 6).box(0.36, 0.5, 0.32, shell, 0.28, -0.52, 0.06 * s, { w2: 0.28, d2: 0.26, rz: 0.5 }).limb([0.26, -0.44, 0.06 * s], [-0.06, -0.96, 0.06 * s], 0.14, 0.13, DARK, 6)
    c.box(0.32, 0.46, 0.34, mid, 0.0, -0.98, 0.06 * s, { w2: 0.38, d2: 0.36, rz: -0.45 }).gem(0.15, d.cloth, 0.32, -0.46, 0.06 * s).box(0.78, 0.24, 0.44, DARK, 0.02, -1.26, 0.06 * s, { w2: 0.36, d2: 0.32 }).box(0.22, 0.09, 0.46, d.cloth, 0.32, -1.24, 0.06 * s, { bare: true })
  })
  return {
    parts: {
      body: clay((c) => {
        c.box(0.54, 0.26, 0.64, DARK, 0, 1.18, 0, { w2: 0.48, d2: 0.54 }).box(0.64, 0.5, 0.7, shell, 0.02, 1.4, 0, { w2: 1.04, d2: 1.14 }).box(1.04, 0.4, 1.14, mid, 0.02, 1.9, 0, { w2: 0.68, d2: 0.84 })
        c.box(0.3, 0.34, 0.54, d.cloth, 0.44, 1.54, 0, { w2: 0.14, d2: 0.4, lean: 0.1 }).box(0.26, 0.2, 0.48, '#FFD257', 0.44, 2.0, 0, { w2: 0.16, d2: 0.36, lean: -0.12, lamp: true }).box(0.54, 0.07, 0.22, d.cloth, -0.08, 2.3, 0).limb([-0.3, 2.28, 0.26], [-0.36, 3.0, 0.3], 0.025, 0.02, DARK, 3).gem(0.07, '#FF5A45', -0.36, 3.02, 0.3, [1, 1, 1], { lamp: true })
        for (const s of [1, -1]) {
          c.box(0.78, 0.48, 0.54, d.cloth, -0.08, 1.94, 0.84 * s, { w2: 0.64, d2: 0.44 }).box(0.8, 0.1, 0.56, shell, -0.08, 1.89, 0.84 * s)
          for (const [y, z] of [[2.1, 0.11], [2.1, -0.11], [2.29, 0.1], [2.29, -0.1]]) c.post(0.08, 0.03, 0.12, 5, '#FFB347', 0.25, y, 0.84 * s + z, { rz: -Math.PI / 2, lamp: true })
        }
        c.limb([0, 1.9, -0.84], [0.06, 1.42, -0.92], 0.15, 0.13, DARK, 6).box(0.54, 0.38, 0.42, mid, 0.28, 1.2, -0.92, { w2: 0.44, d2: 0.34 }).limb([0.46, 1.38, -0.92], [1.06, 1.38, -0.92], 0.16, 0.14, DARK, 7).limb([1.02, 1.38, -0.92], [1.2, 1.38, -0.92], 0.2, 0.2, d.cloth, 7)
      }),
      left: leg(1), right: leg(-1),
      // Six barrels along the arm.
      arm: clay((c) => {
        c.limb([0, 0.04, 0], [0.02, -0.44, 0.06], 0.16, 0.14, DARK, 6).box(0.42, 0.5, 0.44, mid, 0.02, -0.86, 0.06, { w2: 0.36, d2: 0.38 })
        for (let i = 0; i < 5; i++) { const a = i * 1.257; c.limb([0.02 + Math.cos(a) * 0.11, -0.8, 0.06 + Math.sin(a) * 0.11], [0.02 + Math.cos(a) * 0.11, -1.5, 0.06 + Math.sin(a) * 0.11], 0.045, 0.045, DARK) }
        c.post(0.19, 0.19, 0.12, 7, d.cloth, 0.02, -1.3, 0.06)
      }),
    },
    hip: 1.26, stance: 0.36, shoulder: [0, 1.9, 0.84], size: 0.84, tall: 2.95, manner: 'thrust', rest: 0.95, gait: 0.36,
  }
}

function tank(d: Dress): Model {
  const track = () => clay((c) => {
    c.plate([[-1.12, -0.04], [-0.92, -0.24], [0.88, -0.24], [1.18, 0.02], [1.08, 0.24], [-1.08, 0.24]], 0.36, DARK)
    for (const x of [-0.78, -0.39, 0, 0.39, 0.78]) c.post(0.17, 0.17, 0.42, 7, '#566070', x, -0.05, -0.21, { rx: Math.PI / 2, bare: true })
    c.box(2.3, 0.1, 0.42, MOSS, 0, 0.26, 0)
  })
  return {
    parts: {
      body: clay((c) => {
        c.plate([[-1.08, 0.24], [0.94, 0.24], [1.34, 0.48], [0.84, 0.8], [-1.12, 0.8]], 0.96, GREEN).box(0.46, 0.05, 0.98, d.cloth, -0.5, 0.79, 0, { bare: true }).box(0.3, 0.26, 0.86, TAN, -1.14, 0.62, 0)
        for (const z of [0.32, -0.32]) c.box(0.08, 0.12, 0.16, '#FFF2B0', 1.16, 0.56, z, { lamp: true })
      }),
      left: track(), right: track(),
      arm: clay((c) => {
        c.box(1.16, 0.42, 1.06, GREEN, -0.1, -0.06, 0, { w2: 0.8, d2: 0.74, lean: -0.06 }).box(0.48, 0.43, 1.08, d.cloth, -0.3, -0.06, 0, { w2: 0.34, d2: 0.76, lean: -0.05, bare: true }).box(0.3, 0.26, 0.42, MOSS, 0.42, 0.02, 0, { w2: 0.24, d2: 0.34 })
        c.limb([0.5, 0.15, 0], [1.85, 0.19, 0], 0.1, 0.08, MOSS, 7).limb([1.8, 0.19, 0], [2.04, 0.2, 0], 0.14, 0.14, DARK, 7)
        c.post(0.21, 0.19, 0.12, 7, MOSS, -0.28, 0.36, 0.14).limb([-0.28, 0.56, 0.14], [0.36, 0.6, 0.14], 0.04, 0.035, DARK).box(0.24, 0.14, 0.12, DARK, -0.28, 0.48, 0.14).limb([-0.58, 0.3, -0.3], [-0.72, 1.3, -0.34], 0.02, 0.02, DARK, 3)
        c.plate([[0, 0], [-0.44, 0.02], [-0.44, -0.26], [0, -0.26]], 0.03, d.cloth, -0.7, 1.28, -0.34)
      }),
    },
    hip: 0.25, stance: 0.62, shoulder: [0, 0.84, 0], size: 0.84, tall: 1.5, manner: 'gun', rest: REST.gun, gait: 0,
  }
}

/** Red against blue, as bright as they come: by night it is the cloth one tells them by. */
export const DRESS: readonly [Dress, Dress] = [{ cloth: colorOf(0), dark: '#A8281B', trim: '#F4C04A' }, { cloth: colorOf(1), dark: '#2459B5', trim: '#F4C04A' }]

/** What each age brings; anything missing looks as it did in the first age that has it. */
export const figures = (d: Dress) => [stoneAge(d), middleAges(d), modern(d)] as const
