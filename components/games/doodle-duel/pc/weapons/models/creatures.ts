// Summons: the held item, its shot and the creature itself. Creatures are
// rigid-part rigs (one skinned draw call each); old scales are kept: held
// models are the creature at ×1.5…1.6, the layer scales the creature.

import { Kit } from '../kit'
import { BonePose, HALF_PI, ModelTable, PI, mat } from './common'
import { pellet } from './attack'

// ── Rồng Giấy ──────────────────────────────────────────────
export function paperDragon(k: Kit) {
  k.bone(0)
  k.group({ p: [0, 0, -0.02] }, () => {
    k.paint('#DC2626', 'satin').pyramid(0.04, 0.09, 4, { r: [-HALF_PI, 0, 0] })
    mat(k, '#991B1B', 0.5).pyramid(0.03, 0.04, 4, { p: [0, -0.016, -0.02], r: [-HALF_PI, 0, 0], s: [1, 1, 0.5] })
    for (const s of [-1, 1]) k.glow('#FDE047', 4).sphere(0.008, 8, 6, { p: [s * 0.02, 0.02, -0.01] })
    for (const s of [-1, 1]) mat(k, '#FBBF24', 0.4, 0.5).pyramid(0.008, 0.05, 4, { p: [s * 0.025, 0.04, 0.03], r: [0.6, 0, s * 0.4] })
    // Whiskers.
    for (const s of [-1, 1])
      k.paint('#FDE68A', 'glowLo').tube(
        [
          [s * 0.012, -0.004, -0.05],
          [s * 0.04, 0.0, -0.07],
          [s * 0.06, 0.012, -0.065],
        ],
        0.0018,
        4
      )
  })
  for (let i = 0; i < 6; i++) {
    k.bone(i + 1)
    const sc = 1 - i * 0.11
    k.paint(i % 2 ? '#FBBF24' : '#DC2626', i % 2 ? 'satin' : 'satin').octa(0.035, { p: [0, 0, 0.05 + i * 0.045], r: [0, PI / 4, 0], s: sc })
    // Gold fin on each fold.
    k.paint('#FDE68A', 'glowLo').pyramid(0.008 * sc, 0.028 * sc, 3, { p: [0, 0.03 * sc, 0.05 + i * 0.045] })
  }
}

const DRAGON = {
  pivots: [[0, 0, 0], ...Array.from({ length: 6 }, (_, i) => [0, 0, 0.05 + i * 0.045])] as [number, number, number][],
  variants: ['held', 'creature'] as const,
  pose(t: number, i: number, o: BonePose) {
    o.r[0] = o.r[1] = o.r[2] = 0
    if (i === 0) {
      o.p[0] = o.p[1] = o.p[2] = 0
      return
    }
    o.p[0] = Math.cos(t * 5 - i * 0.6) * 0.015
    o.p[1] = Math.sin(t * 7 - i * 0.7) * 0.025
    o.p[2] = 0
  },
}

// ── Tổ Ong Bắp Cày ─────────────────────────────────────────
function hive(k: Kit) {
  for (let i = 0; i < 4; i++) {
    const s = 1 - Math.abs(i - 1.3) * 0.18
    mat(k, i % 2 ? '#A16207' : '#CA8A04', 0.9).sphere(0.065, 18, 10, { p: [0, 0.045 - i * 0.03, 0], s: [s, 0.5, s] })
  }
  mat(k, '#713F12', 0.8).cyl(0.006, 0.012, 0.03, 8, { p: [0, 0.075, 0] })
  mat(k, '#1C1917', 0.9).circle(0.018, 14, { p: [0, -0.03, 0.055] })
  mat(k, '#0C0A09', 0.9).cyl(0.017, 0.017, 0.01, 14, { p: [0, -0.03, 0.05], r: [HALF_PI, 0, 0] }, true)
}

export function hornets(k: Kit) {
  for (let i = 0; i < 7; i++) {
    k.bone(i)
    // Striped abdomen, dark thorax, glassy wings (opaque pale), stinger.
    for (let s = 0; s < 3; s++) k.paint(s % 2 ? '#1C1917' : '#FACC15', s % 2 ? 'satin' : 'gloss').sphere(0.0105 - s * 0.0015, 10, 6, { p: [0, 0, 0.004 + s * 0.007], s: [0.85, 0.85, 0.7] })
    mat(k, '#292524', 0.4).sphere(0.0085, 8, 6, { p: [0, 0.001, -0.009] })
    mat(k, '#1C1917', 0.3).sphere(0.006, 8, 6, { p: [0, 0.002, -0.019] })
    for (const sx of [-1, 1]) k.glow('#FEF08A', 4).sphere(0.0022, 4, 3, { p: [sx * 0.0035, 0.004, -0.023] })
    mat(k, '#0C0A09', 0.3).cone(0.002, 0.008, 4, { p: [0, 0, 0.026], r: [HALF_PI, 0, 0] })
    for (const sx of [-1, 1]) k.paint('#E0F2FE', 'lit').sphere(0.012, 8, 4, { p: [sx * 0.011, 0.01, -0.006], r: [0, 0, sx * 0.4], s: [1, 0.12, 0.5] })
  }
}

const HORNETS = {
  pivots: Array.from({ length: 7 }, () => [0, 0, 0]) as [number, number, number][],
  variants: ['creature'] as const,
  pose(t: number, i: number, o: BonePose) {
    o.p[0] = Math.sin(t * (5 + i) + i) * 0.07
    o.p[1] = Math.cos(t * (6 + i * 0.7) + i * 2) * 0.05
    o.p[2] = Math.sin(t * (4 + i * 0.5) + i * 3) * 0.06
    // Face roughly along the velocity (yaw from the x/z derivatives).
    const vx = Math.cos(t * (5 + i) + i) * (5 + i)
    const vz = Math.cos(t * (4 + i * 0.5) + i * 3) * (4 + i * 0.5)
    o.r[0] = 0
    o.r[1] = Math.atan2(-vx, -vz)
    o.r[2] = Math.sin(t * 40 + i) * 0.15
  },
}

// ── Mèo Thần Tài ───────────────────────────────────────────
export function luckyCat(k: Kit) {
  k.bone(0)
  const white = () => k.paint('#FAFAFA', 'gloss')
  white().sphere(0.045, 18, 12, { p: [0, -0.02, 0], s: [1, 1.05, 0.85] })
  white().sphere(0.035, 18, 12, { p: [0, 0.045, 0] })
  for (const sx of [-1, 1]) {
    white().pyramid(0.012, 0.022, 4, { p: [sx * 0.022, 0.078, 0], r: [0, 0, sx * -0.3] })
    mat(k, '#FDA4AF', 0.6).pyramid(0.007, 0.014, 4, { p: [sx * 0.022, 0.076, 0.004], r: [0, 0, sx * -0.3] })
    mat(k, '#18181B', 0.4).torus(0.006, 0.0018, 4, 8, PI, { p: [sx * 0.013, 0.05, 0.033], r: [0, 0, PI] })
    mat(k, '#FDA4AF', 0.6).sphere(0.006, 8, 6, { p: [sx * 0.022, 0.036, 0.028], s: [1, 0.7, 0.4] })
    // Whiskers.
    for (const dy of [-0.003, 0.003]) mat(k, '#A1A1AA', 0.5).box(0.018, 0.0008, 0.0008, { p: [sx * 0.034, 0.039 + dy, 0.024], r: [0, sx * 0.3, sx * dy * 30] })
    // Little feet.
    white().sphere(0.012, 8, 6, { p: [sx * 0.022, -0.064, 0.016], s: [1, 0.6, 1.3] })
  }
  mat(k, '#F43F5E', 0.4).sphere(0.0035, 6, 6, { p: [0, 0.04, 0.035] })
  mat(k, '#DC2626', 0.5).torus(0.03, 0.005, 6, 22, PI * 2, { p: [0, 0.014, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#FACC15', 0.2, 0.8).sphere(0.009, 10, 8, { p: [0, 0.006, 0.032] })
  mat(k, '#78350F', 0.5).box(0.012, 0.0015, 0.002, { p: [0, 0.004, 0.041] })
  // Gold koban coin held in front.
  mat(k, '#FACC15', 0.25, 0.8).cyl(0.017, 0.017, 0.004, 18, { p: [0.018, -0.03, 0.038], r: [HALF_PI, 0, 0.2], s: [0.75, 1, 1] })
  k.glow('#FDE68A', 1.2).box(0.012, 0.0014, 0.001, { p: [0.018, -0.03, 0.041], r: [0, 0, 0.2] })
  // Tail curled at the back.
  white().torus(0.02, 0.006, 6, 12, PI * 1.2, { p: [0.02, -0.04, -0.035], r: [0, HALF_PI, 0] })
  k.bone(1)
  white().capsule(0.009, 0.03, 8, { p: [-0.035, 0.05, 0.01] })
  mat(k, '#FDA4AF', 0.6).sphere(0.004, 6, 4, { p: [-0.035, 0.069, 0.018] })
}

const CAT = {
  pivots: [
    [0, 0, 0],
    [-0.035, 0.03, 0.01],
  ] as [number, number, number][],
  variants: ['held', 'creature', 'flying'] as const,
  pose(t: number, i: number, o: BonePose) {
    o.p[0] = o.p[1] = o.p[2] = 0
    o.r[0] = i === 1 ? -0.4 + Math.sin(t * 7) * 0.6 : 0
    o.r[1] = o.r[2] = 0
  },
}

// ── Thỏ Ngọc ───────────────────────────────────────────────
export function moonCake(k: Kit, s = 1) {
  k.group({ s }, () => {
    mat(k, '#B45309', 0.7).cyl(0.04, 0.04, 0.024, 20, { r: [HALF_PI, 0, 0] })
    // Fluted edge.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2
      mat(k, '#B45309', 0.7).sphere(0.008, 6, 4, { p: [Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0], s: [1, 1, 1.4] })
    }
    mat(k, '#D97706', 0.6).torus(0.026, 0.004, 6, 18, PI * 2, { p: [0, 0, 0.0125] })
    k.glow('#FDE68A', 1.2).circle(0.011, 12, { p: [0, 0, 0.013] })
    for (let i = 0; i < 4; i++) mat(k, '#D97706', 0.6).box(0.014, 0.003, 0.002, { p: [0, 0, 0.013], r: [0, 0, (i * PI) / 4] })
  })
}

export function moonRabbit(k: Kit) {
  k.bone(0)
  const jade = () => k.paint('#F0FDF4', 'lit')
  jade().sphere(0.042, 18, 12, { p: [0, -0.02, 0], s: [1, 1.1, 0.9] })
  jade().sphere(0.032, 18, 12, { p: [0, 0.042, 0.004] })
  jade().sphere(0.012, 8, 6, { p: [0, -0.045, -0.035] })
  for (const sx of [-1, 1]) {
    mat(k, '#E11D48', 0.3).sphere(0.0045, 8, 6, { p: [sx * 0.012, 0.048, 0.03] })
    k.glow('#FFFFFF', 1).sphere(0.0013, 4, 3, { p: [sx * 0.0128, 0.0495, 0.0343] })
    jade().sphere(0.01, 8, 6, { p: [sx * 0.022, -0.06, 0.016], s: [1, 0.6, 1.4] })
  }
  mat(k, '#FDA4AF', 0.6).sphere(0.004, 6, 6, { p: [0, 0.038, 0.034] })
  k.group({ p: [0, -0.02, 0.04] }, () => moonCake(k, 0.7))
  k.bone(1)
  for (const sx of [-1, 1]) {
    k.group({ p: [sx * 0.014, 0.1, 0], r: [0, 0, sx * -0.18] }, () => {
      jade().capsule(0.009, 0.05, 8)
      mat(k, '#FDA4AF', 0.6).capsule(0.009, 0.05, 8, { p: [0, 0, 0.006], s: [0.55, 0.85, 0.5] })
    })
  }
}

const RABBIT = {
  pivots: [
    [0, 0, 0],
    [0, 0.07, 0],
  ] as [number, number, number][],
  variants: ['held', 'creature'] as const,
  pose(t: number, i: number, o: BonePose) {
    o.p[0] = o.p[1] = o.p[2] = 0
    o.r[0] = o.r[1] = 0
    o.r[2] = i === 1 ? Math.sin(t * 5) * 0.12 : 0
  },
}

// ── Ông Già Noel ───────────────────────────────────────────
export function giftBox(k: Kit, s = 1) {
  k.group({ s }, () => {
    mat(k, '#16A34A', 0.5).box(0.06, 0.05, 0.06)
    k.glow('#FACC15', 0.8).box(0.064, 0.054, 0.014)
    k.glow('#FACC15', 0.8).box(0.014, 0.054, 0.064)
    for (const sx of [-1, 1]) k.glow('#FDE047', 1.2).torus(0.01, 0.003, 4, 10, PI * 2, { p: [sx * 0.009, 0.031, 0], r: [0, HALF_PI, sx * 0.5] })
  })
}

export function santa(k: Kit) {
  k.bone(0)
  mat(k, '#DC2626', 0.6).sphere(0.046, 18, 12, { p: [0, -0.02, 0], s: [1, 1.05, 0.9] })
  mat(k, '#FAFAFA', 0.9).box(0.012, 0.09, 0.004, { p: [0, -0.02, 0.041], s: [1, 1, 1] })
  mat(k, '#18181B', 0.5).torus(0.044, 0.007, 6, 22, PI * 2, { p: [0, -0.02, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#FACC15', 0.25, 1).box(0.014, 0.012, 0.004, { p: [0, -0.02, 0.046] })
  mat(k, '#FCD9B6', 0.6).sphere(0.03, 16, 10, { p: [0, 0.045, 0] })
  mat(k, '#FAFAFA', 0.9).cone(0.03, 0.05, 14, { p: [0, 0.028, 0.02], r: [PI - 0.35, 0, 0] })
  mat(k, '#FAFAFA', 0.9).capsule(0.004, 0.012, 6, { p: [0, 0.038, 0.03], r: [0, 0, HALF_PI] })
  mat(k, '#DC2626', 0.6).cone(0.03, 0.055, 14, { p: [0, 0.082, -0.004], r: [-0.25, 0, 0] })
  mat(k, '#FAFAFA', 0.9).torus(0.03, 0.007, 6, 18, PI * 2, { p: [0, 0.065, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#FAFAFA', 0.9).sphere(0.009, 8, 6, { p: [0, 0.11, -0.016] })
  for (const s of [-1, 1]) mat(k, '#18181B', 0.3).sphere(0.0035, 6, 6, { p: [s * 0.01, 0.05, 0.027] })
  mat(k, '#F87171', 0.6).sphere(0.0045, 6, 6, { p: [0, 0.044, 0.03] })
  for (const s of [-1, 1]) mat(k, '#18181B', 0.6).sphere(0.012, 8, 6, { p: [s * 0.02, -0.066, 0.01], s: [1, 0.6, 1.4] })
  k.group({ p: [-0.05, -0.03, 0.02] }, () => giftBox(k, 0.7))
  k.bone(1)
  mat(k, '#DC2626', 0.6).capsule(0.009, 0.03, 8, { p: [0.058, 0.012, 0] })
  mat(k, '#FAFAFA', 0.9).sphere(0.009, 8, 6, { p: [0.058, 0.035, 0] })
}

const SANTA = {
  pivots: [
    [0, 0, 0],
    [0.04, 0, 0],
  ] as [number, number, number][],
  variants: ['held', 'creature'] as const,
  pose(t: number, i: number, o: BonePose) {
    o.p[0] = o.p[1] = o.p[2] = 0
    o.r[0] = o.r[1] = 0
    o.r[2] = i === 1 ? -0.6 + Math.sin(t * 6) * 0.5 : 0
  },
}

export const CREATURE_RIGS = { DRAGON, HORNETS, CAT, RABBIT, SANTA }

export const CREATURES: ModelTable = {
  'paper-dragon': {
    build: paperDragon,
    creature: paperDragon,
    fly: (k) => pellet(k, '#FB923C'),
    rig: { ...DRAGON, variants: [...DRAGON.variants] },
  },
  hornets: {
    build: hive,
    creature: hornets,
    fly: (k) => pellet(k, '#FACC15'),
    rig: { ...HORNETS, variants: [...HORNETS.variants] },
  },
  'lucky-cat': {
    build: luckyCat,
    creature: luckyCat,
    fly: luckyCat,
    scale: { held: 1.6, flying: 1.6 },
    rig: { ...CAT, variants: [...CAT.variants] },
    fx: (f) => {
      const [x, y, z] = [0, 0, 0]
      if (f.variant === 'creature' || f.variant === 'held' || f.variant === 'flying') f.glow(x, y, z, 0.09, 0.35, 0.3, 0.05)
    },
  },
  'tho-ngoc': {
    build: moonRabbit,
    creature: moonRabbit,
    fly: (k) => moonCake(k, 1.4),
    scale: { held: 1.5 },
    rig: { ...RABBIT, variants: [...RABBIT.variants] },
    fx: (f) => {
      if (f.variant !== 'flying') f.glow(0, 0.01, 0, 0.08, 0.2, 0.4, 0.25)
    },
  },
  'ong-gia-noel': {
    build: santa,
    creature: santa,
    fly: (k) => giftBox(k, 1.4),
    scale: { held: 1.5 },
    rig: { ...SANTA, variants: [...SANTA.variants] },
  },
}
