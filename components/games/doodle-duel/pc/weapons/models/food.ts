// Food (eat-to-heal items): held only. Steam and bubbles are FX puffs.

import type { V2 } from '../../geo'
import { Kit } from '../kit'
import { HALF_PI, ModelTable, PI, hdr, mat, steam } from './common'

function liXi(k: Kit) {
  // Envelope with a slight pillow (two thin boxes) and an embossed gold seal.
  mat(k, '#DC2626', 0.45).box(0.085, 0.13, 0.008)
  mat(k, '#EF4444', 0.4).box(0.079, 0.124, 0.0095)
  mat(k, '#B91C1C', 0.4).circle(0.05, 3, { p: [0, 0.042, 0.0052], r: [0, 0, PI] }, PI / 2)
  k.glow('#FDE047', 1.4).ring(0.044, 0.05, 3, { p: [0, 0.042, 0.0056], r: [0, 0, PI] }, PI / 2)
  mat(k, '#FACC15', 0.25, 0.7).cyl(0.018, 0.018, 0.003, 24, { p: [0, 0.012, 0.007], r: [HALF_PI, 0, 0] })
  mat(k, '#CA8A04', 0.3, 1).torus(0.015, 0.0012, 4, 24, PI * 2, { p: [0, 0.012, 0.0087] })
  mat(k, '#B91C1C', 0.5).plane(0.007, 0.007, { p: [0, 0.012, 0.0088] })
  for (const sx of [-1, 1]) k.glow('#FDE047', 1.2).circle(0.008, 5, { p: [sx * 0.025, -0.04, 0.0052] }, PI / 2)
  // Gold border print on the front.
  for (const sy of [-1, 1]) k.glow('#FDE047', 0.8).box(0.07, 0.0016, 0.001, { p: [0, sy * 0.058, 0.0052] })
}

function banhMi(k: Kit) {
  k.group({ r: [0, 0.3, HALF_PI] }, () => {
    const from = k.mark
    mat(k, '#D97706', 0.8).capsule(0.035, 0.2, 14, { s: [1, 1, 0.75] })
    // Golden crust: darker towards the top.
    k.occlude(from, (p, n) => 0.78 + 0.22 * Math.max(0, -n[0]))
    mat(k, '#B45309', 0.7).capsule(0.0352, 0.19, 14, { p: [0.004, 0, 0], s: [0.6, 1, 0.76] })
    for (const y of [-0.06, 0, 0.06]) mat(k, '#FDE68A', 0.7).box(0.008, 0.035, 0.004, { p: [0.02, y, 0.022], r: [0, 0, 0.5] })
    // Filling: herbs, pork, chilli peeking out of the split.
    mat(k, '#16A34A', 0.6).capsule(0.02, 0.18, 8, { p: [-0.03, 0, 0], s: [0.4, 1, 0.6] })
    mat(k, '#BE123C', 0.5).capsule(0.012, 0.15, 8, { p: [-0.034, 0, 0.006], s: [0.5, 1, 0.8] })
    for (const y of [-0.05, 0.02, 0.07]) mat(k, '#DC2626', 0.35).capsule(0.004, 0.02, 6, { p: [-0.037, y, 0.012], r: [0, 0, 0.8] })
  })
}

function milkTea(k: Kit) {
  k.paint('#FAFAFA', 'lacquer')
  k.glassy(0.42, () => k.cyl(0.045, 0.036, 0.13, 24, undefined, true))
  const from = k.mark
  mat(k, '#C08457', 0.5).cyl(0.042, 0.034, 0.1, 24, { p: [0, -0.01, 0] })
  k.occlude(from, (p) => 0.75 + 0.25 * Math.min(1, (p[1] + 0.06) * 10))
  for (let i = 0; i < 11; i++) mat(k, '#1C1917', 0.25).sphere(0.0085, 8, 6, { p: [Math.cos(i * 2.3) * 0.026, -0.05 + (i % 3) * 0.01, Math.sin(i * 2.3) * 0.026] })
  // Sealed lid with a printed band.
  mat(k, '#F4F4F5', 0.3).cyl(0.047, 0.046, 0.006, 24, { p: [0, 0.066, 0] })
  k.glow('#A78BFA', 0.8).circle(0.044, 24, { p: [0, 0.0695, 0], r: [-HALF_PI, 0, 0] })
  k.glow('#F472B6', 1.4).cyl(0.007, 0.007, 0.13, 8, { p: [0.012, 0.1, 0], r: [0, 0, -0.15] })
  mat(k, '#7C3AED', 0.5).box(0.0935, 0.022, 0.0935, { p: [0, 0.02, 0], s: [0.96, 1, 0.96] })
}

function cocoa(k: Kit) {
  const from = k.mark
  mat(k, '#B91C1C', 0.35).cyl(0.048, 0.042, 0.1, 24)
  k.occlude(from, (p) => 0.8 + 0.2 * Math.min(1, (p[1] + 0.05) * 10))
  mat(k, '#991B1B', 0.35).torus(0.047, 0.003, 6, 24, PI * 2, { p: [0, 0.05, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#5C2E14', 0.25).circle(0.044, 24, { p: [0, 0.046, 0], r: [-HALF_PI, 0, 0] })
  mat(k, '#FAFAFA', 0.85).box(0.022, 0.016, 0.022, { p: [0.012, 0.052, -0.01], r: [0.1, 0.4, 0] })
  mat(k, '#FBCFE8', 0.85).box(0.018, 0.014, 0.018, { p: [-0.014, 0.05, 0.008], r: [0, -0.3, 0.1] })
  mat(k, '#B91C1C', 0.35).torus(0.024, 0.007, 8, 16, PI, { p: [0.055, 0, 0], r: [0, 0, -HALF_PI] })
  k.glow('#FDE68A', 1.2).torus(0.0485, 0.004, 6, 28, PI * 2, { p: [0, 0.02, 0], r: [HALF_PI, 0, 0] })
}

function phoBo(k: Kit) {
  // Porcelain bowl with a blue rim band, broth, noodles, beef and herbs.
  k.paint('#FAFAFA', 'gloss').sphere(0.08, 28, 10, undefined, 'bottom')
  mat(k, '#F4F4F5', 0.3).cyl(0.032, 0.03, 0.012, 20, { p: [0, -0.082, 0] })
  k.glow('#38BDF8', 1.2).torus(0.08, 0.005, 6, 36, PI * 2, { p: [0, -0.001, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#2563EB', 0.3).torus(0.079, 0.0025, 4, 36, PI * 2, { p: [0, -0.02, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#B45309', 0.15).circle(0.075, 28, { p: [0, -0.004, 0], r: [-HALF_PI, 0, 0] })
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05
    mat(k, '#FEF3C7', 0.5).torus(0.02 + (i % 3) * 0.008, 0.0022, 4, 12, PI * 1.2, { p: [Math.cos(a) * 0.02, -0.002, Math.sin(a) * 0.02], r: [HALF_PI, 0, a] })
  }
  ;[0, 1, 2].forEach((i) => mat(k, i === 1 ? '#7F1D1D' : '#9F1239', 0.6).box(0.035, 0.003, 0.022, { p: [Math.cos(i * 2.1) * 0.035, 0.0, Math.sin(i * 2.1) * 0.035], r: [0, i, 0] }))
  for (let i = 0; i < 4; i++) mat(k, '#16A34A', 0.6).box(0.012, 0.002, 0.02, { p: [Math.cos(i * 1.6 + 0.6) * 0.045, 0.002, Math.sin(i * 1.6 + 0.6) * 0.045], r: [0, i * 0.9, 0] })
  mat(k, '#84CC16', 0.5).cyl(0.004, 0.004, 0.003, 8, { p: [0.01, 0.002, -0.02] })
  // Chopsticks resting on the rim.
  for (const s of [-1, 1]) mat(k, '#A16207', 0.5).cyl(0.0025, 0.0035, 0.2, 6, { p: [0.03 + s * 0.006, 0.006, 0.01], r: [0, 0.3, HALF_PI - 0.12] })
}

export function lauThai(k: Kit) {
  const from = k.mark
  mat(k, '#78350F', 0.7).cyl(0.085, 0.07, 0.07, 28, undefined, true)
  k.occlude(from, (p) => 0.7 + 0.3 * Math.min(1, (p[1] + 0.035) * 14))
  mat(k, '#78350F', 0.7).circle(0.07, 24, { p: [0, -0.035, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#92400E', 0.6).torus(0.085, 0.005, 6, 32, PI * 2, { p: [0, 0.035, 0], r: [HALF_PI, 0, 0] })
  k.glow('#EF4444', 0.9).circle(0.08, 28, { p: [0, 0.025, 0], r: [-HALF_PI, 0, 0] })
  ;[0, 1, 2].forEach((i) => mat(k, i === 1 ? '#16A34A' : '#DC2626', 0.4).capsule(0.007, 0.03, 8, { p: [Math.cos(i * 2.2) * 0.04, 0.03, Math.sin(i * 2.2) * 0.04], r: [0, i, HALF_PI] }))
  // Shrimp, lemongrass, kaffir leaf.
  mat(k, '#FB923C', 0.4).torus(0.012, 0.005, 6, 12, PI * 1.3, { p: [-0.02, 0.028, 0.03], r: [HALF_PI, 0, 0.5] })
  mat(k, '#BEF264', 0.6).cyl(0.004, 0.004, 0.05, 6, { p: [0.03, 0.03, -0.02], r: [0, 0.7, HALF_PI] })
  mat(k, '#15803D', 0.6).sphere(0.012, 8, 4, { p: [0.0, 0.027, -0.04], s: [1, 0.15, 0.6] })
  for (const s of [-1, 1]) mat(k, '#451A03', 0.6).torus(0.014, 0.004, 6, 12, PI * 2, { p: [s * 0.092, 0.015, 0], r: [0, 0, HALF_PI] })
}

const STEAM = hdr('#F5F5F4', 0.5)
const BUBBLE = hdr('#FECACA', 0.7)

export const FOOD: ModelTable = {
  'li-xi': {
    build: liXi,
    motion: (t, _v, o) => {
      o.rz = Math.sin(t * 3) * 6.9
    },
    fx: (f) => {
      if (f.still) return
      for (let i = 0; i < 2; i++) {
        const u = (f.t * 0.8 + i / 2) % 1
        f.star((i ? 1 : -1) * 0.05, -0.04 + u * 0.12, 0.012, 0.012 * Math.sin(u * PI), 2.6, 2.1, 0.6)
      }
    },
  },
  'banh-mi': { build: banhMi },
  'milk-tea': { build: milkTea },
  cocoa: {
    build: cocoa,
    fx: (f) => steam(f, 0, 0.06, 0, 0.09, 3, 0.02, STEAM, 1.66),
  },
  'pho-bo': {
    build: phoBo,
    fx: (f) => steam(f, 0, 0.02, 0, 0.13, 4, 0.03, STEAM, 1.66, 0.025),
  },
  'lau-thai': {
    build: lauThai,
    fx: (f) => {
      steam(f, 0, 0.04, 0, 0.12, 3, 0.03, STEAM, 1.8, 0.03)
      if (f.still) return
      for (let i = 0; i < 4; i++) {
        const u = (f.t * 0.9 + i / 4) % 1
        f.glow(Math.cos(i * 1.7) * 0.03, 0.03 + u * 0.02, Math.sin(i * 1.7) * 0.03, 0.012 * (1 - u), BUBBLE[0], BUBBLE[1], BUBBLE[2])
      }
    },
  },
}

export type { V2 }
