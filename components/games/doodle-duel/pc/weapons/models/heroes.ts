// Siêu Anh Hùng pack — original designs (no real characters, logos or costume
// colour schemes): a graphite web cartridge, a teal-and-copper palm emitter, a
// stone fist, a jade bracer (the disc and the ring live in shields.ts).
// Worn gauntlets: real hand size, origin on the wrist, +y up the fingers,
// +z out of the back of the hand (towards you), −z the palm side.

import type { V2 } from '../../geo'
import { Kit } from '../kit'
import { HALF_PI, ModelTable, PI, hdr, mat } from './common'

const PALM_Y = 0.058

function webShooter(k: Kit) {
  mat(k, '#334155', 0.5, 0.5).cyl(0.034, 0.033, 0.026, 24, { p: [0, 0.006, 0] }, true)
  mat(k, '#1E293B', 0.5, 0.5).cyl(0.0335, 0.0325, 0.024, 24, { p: [0, 0.006, 0] }, true)
  k.glow('#2DD4BF', 1.6).torus(0.0345, 0.003, 6, 28, PI * 2, { p: [0, 0.006, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#64748B', 0.3, 0.7).box(0.024, 0.03, 0.012, { p: [0, 0.012, -0.034] })
  mat(k, '#475569', 0.35, 0.7).box(0.026, 0.006, 0.014, { p: [0, 0.0, -0.034] })
  mat(k, '#CBD5E1', 0.2, 0.9).cone(0.006, 0.014, 10, { p: [0, 0.032, -0.036] })
  k.glow('#F8FAFC', 1.4).circle(0.006, 12, { p: [0, 0.012, -0.0405], r: [0, PI, 0] })
  for (const sx of [-1, 1]) k.glow('#5EEAD4', 1.2).box(0.002, 0.018, 0.001, { p: [sx * 0.008, 0.012, -0.0405] })
}

function webBlob(k: Kit) {
  k.glow('#F8FAFC', 1.6).ico(0.045, 1, undefined, 0.12, 4)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2
    k.glow('#E2E8F0', 1.2).cyl(0.004, 0.004, 0.11, 4, { p: [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], r: [0, 0, a + HALF_PI] })
  }
  k.paint('#E2E8F0', 'glowLo')
  k.glassy(0.7, () => k.torus(0.08, 0.003, 4, 24))
  k.glassy(0.5, () => k.torus(0.05, 0.0025, 4, 18, PI * 2, { r: [0, 0, 0.5] }))
}

const TRI: V2[] = [0, 1, 2].map((i) => {
  const a = PI / 2 + (i / 3) * PI * 2
  return [Math.cos(a) * 0.016, Math.sin(a) * 0.016]
})

function repulsorGlove(k: Kit) {
  mat(k, '#115E59', 0.4, 0.6).cyl(0.036, 0.034, 0.03, 24, { p: [0, 0.004, 0] }, true)
  mat(k, '#B45309', 0.3, 0.8).torus(0.035, 0.003, 6, 24, PI * 2, { p: [0, 0.02, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#B45309', 0.3, 0.8).torus(0.034, 0.0025, 6, 24, PI * 2, { p: [0, -0.01, 0], r: [HALF_PI, 0, 0] })
  // Back plate: bevelled, with a copper bar and two vents.
  mat(k, '#0D9488', 0.35, 0.55).extrude(
    [
      [-0.025, -0.028],
      [0.025, -0.028],
      [0.028, 0.02],
      [0.018, 0.03],
      [-0.018, 0.03],
      [-0.028, 0.02],
    ],
    0.004,
    { p: [0, PALM_Y, 0.016] },
    [0, 0],
    0.0015
  )
  mat(k, '#D97706', 0.3, 0.8).box(0.032, 0.008, 0.004, { p: [0, PALM_Y + 0.01, 0.021] })
  for (const sx of [-1, 1]) k.glow('#22D3EE', 1).box(0.012, 0.002, 0.002, { p: [sx * 0.01, PALM_Y - 0.012, 0.0205] })
  // Palm emitter.
  mat(k, '#134E4A', 0.3, 0.7).cyl(0.02, 0.02, 0.004, 3, { p: [0, PALM_Y, -0.018], r: [HALF_PI, 0, 0] })
  k.glow('#A5F3FC', 3).shape(TRI, { p: [0, PALM_Y, -0.0205], r: [0, PI, 0] })
}

function repulsorBolt(k: Kit) {
  k.glow('#E0F2FE', 4).capsule(0.05, 0.16, 12, { r: [HALF_PI, 0, 0] })
  k.paint('#22D3EE', 'glow')
  k.glassy(0.45, () => k.capsule(0.085, 0.2, 12, { r: [HALF_PI, 0, 0] }))
  k.paint('#67E8F9', 'glow')
  k.glassy(0.6, () => k.ring(0.09, 0.13, 3, { p: [0, 0, 0.12] }, PI / 2))
}

function rageFist(k: Kit) {
  k.paint('#8A817C', 'rough').ico(0.058, 0, { s: [1.25, 1, 0.95] }, 0.1, 11)
  ;[-0.03, -0.01, 0.01, 0.03].forEach((x, i) => k.paint('#A8A29E', 'rough').ico(0.02, 0, { p: [x * 1.3, 0.04 - Math.abs(x) * 0.3, -0.035], r: [0.3, 0, i * 0.4] }, 0.12, 20 + i))
  // Glowing cracks.
  k.glow('#FDBA74', 2.4).box(0.07, 0.006, 0.004, { p: [0, 0.0, 0.052], r: [0, 0, 0.5] })
  k.glow('#F97316', 2.2).box(0.05, 0.005, 0.004, { p: [0.012, -0.018, 0.05], r: [0, 0, -0.7] })
  k.glow('#F97316', 2.2).box(0.03, 0.004, 0.004, { p: [-0.02, 0.02, 0.05], r: [0, 0, 1.2] })
  k.paint('#44403C', 'rough').cyl(0.04, 0.036, 0.035, 10, { p: [0, -0.075, 0] })
  k.glow('#F97316', 1).torus(0.039, 0.002, 4, 12, PI * 2, { p: [0, -0.06, 0], r: [HALF_PI, 0, 0] })
}

export function rockWave(k: Kit, w = 1) {
  k.paint('#F97316', 'glow')
  k.glassy(0.7, () => k.box(w, 0.08, 0.1, { p: [0, 0.04, 0] }))
  ;[-0.42, -0.2, 0, 0.2, 0.42].forEach((x, i) => {
    k.paint('#57534E', 'rough').pyramid(0.07, 0.3 + (i % 2) * 0.1, 5, { p: [x * w, 0.14 + (i % 2) * 0.05, 0], r: [0, i, 0] })
    k.paint('#78716C', 'rough').ico(0.035, 0, { p: [x * w + 0.06, 0.03, 0.02] }, 0.2, 30 + i)
  })
}

const GEMS = ['#34D399', '#6EE7B7', '#A7F3D0', '#10B981', '#F0FDFA', '#059669']
const GEM_POS = GEMS.map((_, i) => {
  const big = i === 5
  const a = ((i - 2) / 4) * 1.1
  return big ? ([0, PALM_Y - 0.008, 0.026] as const) : ([Math.sin(a) * 0.03, PALM_Y + 0.026 + Math.cos(a) * 0.006, 0.022] as const)
})
const GEM_RGB = GEMS.map((c) => hdr(c, 1))

function sixGem(k: Kit) {
  mat(k, '#065F46', 0.35, 0.45).cyl(0.037, 0.034, 0.04, 24, { p: [0, 0.006, 0] }, true)
  for (const y of [0.026, -0.014]) mat(k, '#D6D3D1', 0.25, 0.85).torus(0.036, 0.0028, 6, 26, PI * 2, { p: [0, y, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#047857', 0.35, 0.4).sphere(0.03, 16, 10, { p: [0, PALM_Y - 0.004, 0.017], s: [1, 1.35, 0.25] })
  mat(k, '#D6D3D1', 0.25, 0.85).torus(0.03, 0.0016, 4, 24, PI * 2, { p: [0, PALM_Y - 0.004, 0.0185], s: [1, 1.35, 1] })
  GEMS.forEach((c, i) => {
    const big = i === 5
    const p = GEM_POS[i]
    mat(k, '#A8A29E', 0.25, 1).cyl(0.0075 * (big ? 1.5 : 1), 0.0075 * (big ? 1.5 : 1), 0.002, 8, { p: [p[0], p[1], p[2] - 0.003], r: [HALF_PI, 0, 0] })
    k.glow(c, 1.4).octa(0.0065, { p: [p[0], p[1], p[2]], s: big ? 1.5 : 1 })
  })
}

export const HEROES: ModelTable = {
  'web-shooter': {
    build: webShooter,
    fly: webBlob,
    motion: (t, v, o) => {
      if (v === 'flying') o.rz = t * 286
    },
  },
  'repulsor-glove': {
    build: repulsorGlove,
    fly: repulsorBolt,
    motion: (t, v, o) => {
      if (v === 'flying') o.rz = t * 458
    },
    fx: (f) => {
      if (f.variant === 'flying') {
        f.glow(0, 0, 0, 0.3, 0.3, 1.6, 2.4)
        return
      }
      const c = f.charge
      const pulse = f.still ? 1 : 1 + Math.sin(f.t * 6) * 0.1
      f.glow(0, PALM_Y, -0.024, (0.03 + c * 0.07) * pulse, 0.4 + c * 1.6, 1.8 + c * 2, 2.4 + c * 2)
      if (c > 0.02) {
        // Triangular shock halo growing with the charge.
        const R = 0.045 * (0.6 + c * 1.1)
        for (let i = 0; i < 3; i++) {
          const a = PI / 2 + (i / 3) * PI * 2
          const b = PI / 2 + ((i + 1) / 3) * PI * 2
          f.line(Math.cos(a) * R, PALM_Y + Math.sin(a) * R, -0.026, Math.cos(b) * R, PALM_Y + Math.sin(b) * R, -0.026, 0.004 + c * 0.004, 0.5 * c + 0.3, 2 * c + 0.5, 2.5 * c + 0.6)
        }
      }
    },
  },
  'rage-fist': {
    build: rageFist,
    fly: (k) => rockWave(k),
    motion: (t, v, o) => {
      if (v === 'flying') o.sy = 0.85 + Math.sin(t * 26) * 0.2
    },
    fx: (f) => {
      if (f.variant === 'flying') {
        for (let i = 0; i < 5; i++) f.glow(((i - 2) / 4) * 0.84, 0.05, 0, 0.16, 2.2, 0.8, 0.15)
        return
      }
      const p = f.still ? 0.5 : 0.5 + Math.sin(f.t * 5) * 0.4
      f.glow(0, 0, 0.055, 0.03 + p * 0.03, 2.4 * p, 0.9 * p, 0.2 * p)
    },
  },
  'six-gem-gauntlet': {
    build: sixGem,
    fx: (f) => {
      const since = f.now - f.snapAt
      const flash = since >= 0 && since < 500 ? 1 - since / 500 : 0
      GEM_POS.forEach((p, i) => {
        const tw = f.still ? 0 : Math.sin(f.t * 3 + i) * 0.35
        const k = 0.6 + tw * 0.5 + flash * 4
        const [r, g, b] = GEM_RGB[i]
        f.glow(p[0], p[1], p[2] + 0.002, (i === 5 ? 0.016 : 0.01) * (1 + flash * 1.5), r * k, g * k, b * k)
      })
      if (flash > 0) f.glow(0, PALM_Y, 0.03, 0.12 * flash, 1.2 * flash, 2.6 * flash, 1.6 * flash)
    },
  },
}
