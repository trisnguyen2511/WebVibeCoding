// Shields: authored at their real hit radius `k.r` (metres), facing ±z, then
// delivered at unit radius (the hand / opponent layers scale by the radius).
// `k.ghost` = your own shield in front of your eyes: a solid rim and band, a
// see-through middle, no handle of its own (the hand layer draws the grip).

import type { V2, V3 } from '../../geo'
import { Kit, quadPts, starPts } from '../kit'
import { HALF_PI, ModelTable, PI, hdr, mat } from './common'

/** The solid outer band of a held shield (its middle stays see-through). */
function band(k: Kit, r: number, inner: number, hex: string, cell: 'satin' | 'metal' | 'glowLo' | 'lit' = 'satin', op = 0.88, seg = 48) {
  k.paint(hex, cell)
  k.glassy(op, () => k.ring(r * inner, r, seg))
}

export function starShield(k: Kit) {
  const r = k.r
  const g = k.ghost
  k.paint('#7C3AED', 'glowLo')
  k.glassy(g ? 0.26 : 0.34, () => k.circle(g ? r * 0.8 : r, 40))
  if (g) band(k, r, 0.8, '#6D28D9', 'lit')
  k.glow('#C4B5FD', 2.6).torus(r, r * (g ? 0.075 : 0.06), 8, 56)
  // Inner bevel ring in gold for a crafted edge.
  mat(k, '#D6A64A', 0.3, 1).torus(r * 0.9, r * 0.018, 5, 48, PI * 2, { p: [0, 0, 0.002] })
  k.paint('#FDE68A', 'glow')
  k.glassy(g ? 0.45 : 0.92, () => k.shape(starPts(r * 0.62, r * 0.27), { p: [0, 0, -0.004] }, true, [0, 0]))
  if (!g) k.glow('#FFFFFF', 3).octa(r * 0.06, { p: [0, 0, 0.004], s: [1, 1, 0.4] })
}

export function fryingPan(k: Kit) {
  const r = k.r
  const g = k.ghost
  k.group({ r: [HALF_PI, 0, 0] }, () => {
    mat(k, '#27272A', 0.35, 0.8).cyl(r, r * 0.85, r * 0.22, 40, undefined, true)
    // Rolled lip.
    mat(k, '#3F3F46', 0.3, 0.85).torus(r, r * 0.03, 6, 48, PI * 2, { p: [0, r * 0.11, 0], r: [HALF_PI, 0, 0] })
  })
  if (g) {
    k.group({ p: [0, 0, r * 0.1] }, () => band(k, r * 0.85, 0.8, '#3F3F46', 'metal'))
    k.paint('#52525B', 'chrome')
    k.glassy(0.22, () => k.circle(r * 0.68, 32, { p: [0, 0, r * 0.1] }))
  } else {
    mat(k, '#3F3F46', 0.25, 0.9).circle(r * 0.85, 40, { p: [0, 0, r * 0.1] })
    // Brushed rings on the cooking surface.
    for (const f of [0.3, 0.55]) mat(k, '#52525B', 0.45, 1).ring(r * 0.85 * f, r * 0.85 * f + 0.003, 32, { p: [0, 0, r * 0.1 - 0.001] })
    mat(k, '#18181B', 0.7).box(0.03, r * 1.3, 0.025, { p: [0, -r * 1.55, r * 0.05] })
    mat(k, '#A1A1AA', 0.3, 1).cyl(0.007, 0.007, 0.03, 8, { p: [0, -r * 0.96, r * 0.05], r: [HALF_PI, 0, 0] })
    mat(k, '#27272A', 0.5).torus(0.008, 0.003, 4, 12, PI * 2, { p: [0, -r * 2.17, r * 0.05] })
  }
  k.glow('#FDBA74', 1.6).torus(r * 0.98, 0.006, 6, 48, PI * 2, { p: [0, 0, -r * 0.1] })
}

/** Ô che mưa: eight bulging canopy panels (glowing seams), white ribs, gold tips. */
export function umbrella(k: Kit) {
  const r = k.r
  const g = k.ghost
  const panels = 8
  k.group({ p: [0, 0, -0.02] }, () => {
    // Canopy: apex towards −z (old cone apex), panels bulge between the ribs.
    const h = r * 0.45
    k.paint('#EC4899', 'satin')
    k.glassy(g ? 0.42 : 0.86, () => {
      const seg = 6
      for (let p = 0; p < panels; p++) {
        const a0 = (p / panels) * PI * 2
        const a1 = ((p + 1) / panels) * PI * 2
        k.paint(p % 2 ? '#EC4899' : '#F472B6', 'satin')
        const pts: V3[][] = []
        for (let j = 0; j <= seg; j++) {
          const row: V3[] = []
          const t = j / seg
          for (let i = 0; i <= seg; i++) {
            const u = i / seg
            const a = a0 + (a1 - a0) * u
            const bulge = 1 + 0.06 * Math.sin(u * PI) * Math.sin(t * PI * 0.9)
            const rr = r * t * bulge
            row.push([Math.cos(a) * rr, Math.sin(a) * rr, -h * (1 - t) + h * 0.5 - 0.004 * Math.sin(u * PI) * t])
          }
          pts.push(row)
        }
        // Each panel as small triangle fans of planes (via shape quads).
        for (let j = 0; j < seg; j++)
          for (let i = 0; i < seg; i++) {
            const A = pts[j][i]
            const B = pts[j][i + 1]
            const C = pts[j + 1][i + 1]
            const D = pts[j + 1][i]
            quadAt(k, A, B, C, D)
          }
      }
    })
    if (g) k.group({ p: [0, 0, h * 0.5 - h * 0.05] }, () => band(k, r * 0.98, 0.82, '#DB2777', 'satin', 0.9))
    for (let i = 0; i < panels; i++) {
      const a = (i / panels) * PI * 2
      const tip: V3 = [Math.cos(a) * r, Math.sin(a) * r, h * 0.5]
      mat(k, '#FAFAFA', 0.4).tube([[0, 0, -h * 0.5], tip], 0.0022, 4)
      mat(k, '#D6A64A', 0.3, 1).sphere(0.005, 6, 4, { p: tip })
    }
    mat(k, '#D6A64A', 0.3, 1).sphere(0.008, 8, 6, { p: [0, 0, -h * 0.5 - 0.004] })
  })
  if (!g) {
    mat(k, '#18181B', 0.4).cyl(0.006, 0.006, 0.26, 8, { p: [0, -0.03, 0.12], r: [HALF_PI, 0, 0] })
    mat(k, '#7C2D12', 0.6).torus(0.02, 0.006, 6, 12, PI, { p: [0, -0.05, 0.25], r: [0, HALF_PI, 0] })
  }
  k.glow('#F9A8D4', 2).torus(r, g ? 0.009 : 0.006, 6, 48, PI * 2, { p: [0, 0, -0.02 + r * 0.225] })
}

function quadAt(k: Kit, A: V3, B: V3, C: V3, D: V3) {
  const mb = k.raw()
  const ux = B[0] - A[0]
  const uy = B[1] - A[1]
  const uz = B[2] - A[2]
  const vx = D[0] - A[0]
  const vy = D[1] - A[1]
  const vz = D[2] - A[2]
  let nx = uy * vz - uz * vy
  let ny = uz * vx - ux * vz
  let nz = ux * vy - uy * vx
  const l = Math.hypot(nx, ny, nz) || 1
  nx /= l
  ny /= l
  nz /= l
  const a = mb.v(A[0], A[1], A[2], nx, ny, nz, 0, 0)
  const b = mb.v(B[0], B[1], B[2], nx, ny, nz, 1, 0)
  const c = mb.v(C[0], C[1], C[2], nx, ny, nz, 1, 1)
  const d = mb.v(D[0], D[1], D[2], nx, ny, nz, 0, 1)
  mb.quad(a, b, c, d)
}

export function iceWall(k: Kit) {
  const r = k.r
  const g = k.ghost
  // Faceted crystal pane: a hexagon with a raised centre.
  k.paint('#BAE6FD', 'glowLo')
  k.glassy(g ? 0.22 : 0.5, () => k.circle(r, 6))
  if (g) band(k, r, 0.8, '#7DD3FC', 'glowLo', 0.75, 6)
  else {
    k.paint('#E0F2FE', 'lacquer')
    k.glassy(0.35, () => k.pyramid(r * 0.95, r * 0.18, 6, { r: [HALF_PI, 0, 0], s: [1, 1, 1] }))
  }
  // Cracks: thin glowing slivers from the centre.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.3
    k.paint('#F0F9FF', 'glow')
    k.glassy(g ? 0.4 : 0.9, () =>
      k.shape(
        [
          [0, -0.0015],
          [r * 0.85, -0.0008],
          [r * 0.85, 0.0008],
          [0, 0.0015],
        ],
        { p: [0, 0, 0.003], r: [0, 0, a] },
        true,
        [r * 0.4, 0]
      )
    )
  }
  k.glow('#A5F3FC', 2.4).torus(r, r * 0.05, 6, 6, PI * 2)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2
    k.glow('#E0F2FE', 1.6).pyramid(r * 0.08, r * 0.3, 4, { p: [Math.cos(a) * r, Math.sin(a) * r, 0], r: [0, 0, a] })
  }
}

export function banhChung(k: Kit) {
  const r = k.r
  const g = k.ghost
  const side = r * 1.55
  const d = side * 0.38
  const cake = () => {
    mat(k, '#15803D', 0.75).box(side, side, d)
    mat(k, '#22C55E', 0.8).plane(side * 0.82, side * 0.82, { p: [0, 0, d / 2 + 0.001] })
    // Leaf veins on the face.
    for (let i = -2; i <= 2; i++) mat(k, '#166534', 0.8).box(side * 0.8, 0.0015, 0.001, { p: [0, i * side * 0.15, d / 2 + 0.0015], r: [0, 0, 0.6] })
  }
  if (g) {
    k.paint('#15803D', 'matte')
    k.glassy(0.45, () => k.box(side, side, d))
  } else cake()
  for (const o of [-0.22, 0.22]) {
    mat(k, '#FDE68A', 0.6).box(side * 0.05, side * 1.02, side * 0.4, { p: [side * o, 0, 0] })
    mat(k, '#FDE68A', 0.6).box(side * 1.02, side * 0.05, side * 0.4, { p: [0, side * o, 0] })
  }
  // Bamboo knot on top.
  mat(k, '#CA8A04', 0.6).torus(0.012, 0.004, 5, 12, PI * 2, { p: [side * 0.22, side * 0.22, d / 2 + 0.008] })
  k.glow('#4ADE80', 1.8).torus(side * 0.72, 0.006, 4, 4, PI * 2, { p: [0, 0, -side * 0.21], r: [0, 0, PI / 4] })
}

export function palmFan(k: Kit) {
  const r = k.r
  const g = k.ghost
  // Areca-sheath fan: a cupped leaf blade with ribs.
  k.group({ s: [1, 1.15, 1] }, () => {
    k.paint('#D6B98C', 'rough')
    k.glassy(g ? 0.6 : 0.95, () => k.circle(r, 32))
    if (g) band(k, r, 0.82, '#B08A57', 'satin')
  })
  if (!g) {
    // Fibre streaks on the face.
    for (let i = 0; i < 9; i++) mat(k, '#C4A472', 0.95).box(0.002, r * 2, 0.001, { p: [(i - 4) * r * 0.2, 0, 0.0015], s: [1, Math.sqrt(Math.max(0.05, 1 - Math.pow((i - 4) / 4.6, 2))), 1] })
  }
  for (const a of [-0.6, -0.3, 0, 0.3, 0.6]) mat(k, '#A16207', 0.6).box(0.004, r * 1.7, 0.002, { p: [Math.sin(a) * r * 0.45, -Math.cos(a) * r * 0.1, 0.003], r: [0, 0, a] })
  if (!g) {
    mat(k, '#78350F', 0.6).cyl(0.009, 0.011, r * 0.8, 8, { p: [0, -r * 1.2, 0] })
    mat(k, '#D6A64A', 0.3, 1).cyl(0.0115, 0.0115, 0.008, 8, { p: [0, -r * 0.84, 0] })
  }
  k.group({ s: [1, g ? 1.15 : 1, 1] }, () => k.glow('#FDE68A', 1.8).torus(r, g ? 0.008 : 0.005, 6, 48))
}

export function magicMirror(k: Kit) {
  const r = k.r
  const g = k.ghost
  k.group({ s: [1, 1.25, 1] }, () => {
    k.paint('#E0F2FE', 'glowLo')
    if (g) k.glassy(0.35, () => k.circle(r, 40))
    else k.paint('#E0F2FE', 'chrome').circle(r, 40).glow('#7DD3FC', 0.9).ring(r * 0.86, r * 0.99, 40, { p: [0, 0, 0.001] })
    mat(k, '#E5E7EB', 0.2, 1).torus(r, r * (g ? 0.11 : 0.09), 10, 56)
    // Filigree beads round the frame.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2
      mat(k, '#D6A64A', 0.25, 1).sphere(r * 0.035, 6, 4, { p: [Math.cos(a) * r, Math.sin(a) * r, r * 0.08] })
    }
    k.glow('#F0ABFC', 3).octa(r * 0.16, { p: [0, r * 1.05, 0] })
    k.paint('#FFFFFF', 'glowLo')
    k.glassy(0.6, () => k.plane(r * 0.12, r * 0.6, { p: [-r * 0.35, r * 0.35, 0.003], r: [0, 0, 0.7] }))
  })
}

export function magnet(k: Kit, field = true) {
  const r = k.r
  k.group({ p: [0, k.ghost ? r * 0.8 : 0, 0] }, () => {
    mat(k, '#DC2626', 0.35, 0.3).torus(r, r * 0.26, 12, 32, PI, { r: [0, 0, PI] })
    for (const s of [-1, 1]) {
      mat(k, '#DC2626', 0.35, 0.3).cyl(r * 0.26, r * 0.26, r * 0.6, 18, { p: [s * r, r * 0.3, 0] })
      mat(k, '#E5E7EB', 0.2, 1).cyl(r * 0.26, r * 0.26, r * 0.26, 18, { p: [s * r, r * 0.72, 0] })
      mat(k, '#F8FAFC', 0.1, 1).torus(r * 0.26, r * 0.012, 4, 18, PI * 2, { p: [s * r, r * 0.59, 0], r: [HALF_PI, 0, 0] })
    }
    // Pole labels: a light bar on one, a dark one on the other.
    k.glow('#FECACA', 1).box(r * 0.2, r * 0.04, 0.002, { p: [-r, r * 0.3, r * 0.262] })
    if (field) {
      k.paint('#F87171', 'glow')
      k.glassy(k.ghost ? 0.25 : 0.6, () => k.torus(r * 1.35, r * 0.03, 6, 40, PI * 2, { p: [0, r * 0.45, 0] }))
    }
  })
}

/** Khiên Bay Hồi Lực: a graphite throwing disc with a glowing rim and three amber blades. */
export function boomerangShield(k: Kit, r = k.r) {
  const g = k.ghost
  const blade: V2[] = [...quadPts([0, r * 0.1], [r * 0.38, r * 0.3], [r * 0.2, r * 0.72], 8), ...quadPts([r * 0.2, r * 0.72], [r * 0.12, r * 0.38], [-r * 0.08, r * 0.14], 8, true)]
  if (g) {
    k.paint('#1F2937', 'metal')
    k.glassy(0.3, () => k.circle(r * 0.78, 40))
    band(k, r, 0.78, '#374151', 'metal', 0.9)
  } else {
    // A shallow dish, not a flat card.
    k.group({ r: [HALF_PI, 0, 0] }, () => mat(k, '#1F2937', 0.35, 0.6).sphere(r, 40, 10, { s: [1, 0.12, 1] }, 'top'))
    mat(k, '#111827', 0.4, 0.6).ring(r * 0.5, r * 0.52, 40, { p: [0, 0, r * 0.12 * 0.86 + 0.001] })
  }
  k.glow('#38BDF8', 2.2).torus(r, r * 0.07, 8, 56)
  const z = g ? 0.004 : r * 0.12 * 0.75 + 0.002
  for (let i = 0; i < 3; i++) {
    k.paint('#FBBF24', 'glow')
    if (g) k.glassy(0.55, () => k.shape(blade, { p: [0, 0, z], r: [0, 0, (i * PI * 2) / 3] }, true, [r * 0.12, r * 0.35]))
    else k.shape(blade, { p: [0, 0, z], r: [0, 0, (i * PI * 2) / 3] }, true, [r * 0.12, r * 0.35])
  }
  mat(k, '#E5E7EB', 0.2, 0.9).cyl(r * 0.12, r * 0.12, 0.006, 20, { p: [0, 0, z + 0.003], r: [HALF_PI, 0, 0] })
}

/** Vòng Cổng Không Gian: a dark well inside a cyan ring (the swirl and sparks are FX). */
export function portalRing(k: Kit) {
  const r = k.r
  k.paint('#1E1B4B', 'glowLo')
  k.glassy(k.ghost ? 0.32 : 0.72, () => k.circle(r * 0.95, 40))
  k.glow('#22D3EE', 3).torus(r, r * 0.055, 8, 56)
  mat(k, '#0F172A', 0.3, 0.9).torus(r * 1.0, r * 0.075, 6, 56, PI * 2, { p: [0, 0, -0.004] })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4
    mat(k, '#94A3B8', 0.25, 1).box(r * 0.12, r * 0.05, r * 0.08, { p: [Math.cos(a) * r, Math.sin(a) * r, 0], r: [0, 0, a] })
  }
}

const SWIRL: [number, string][] = [
  [0.35, '#67E8F9'],
  [0.6, '#E879F9'],
  [0.82, '#67E8F9'],
]
const SWIRL_RGB = SWIRL.map(([k, c]) => [k, ...hdr(c, 2.4)] as [number, number, number, number])

export const SHIELDS: ModelTable = {
  'star-shield': { build: starShield, shield: true },
  'frying-pan': { build: fryingPan, shield: true },
  'magic-mirror': {
    build: magicMirror,
    shield: true,
    fx: (f) => {
      if (f.still) return
      // A glint sweeping across the glass.
      const u = (f.t * 0.45) % 1
      if (u < 0.5) f.star(-0.7 + u * 2.8, 0.5 - u * 1.6, 0.01, 0.14 * Math.sin(u * 2 * PI), 2.6, 2.6, 3)
    },
  },
  umbrella: { build: umbrella, shield: true },
  magnet: {
    build: (k) => magnet(k),
    shield: true,
    fx: (f) => {
      if (f.still) return
      const y = f.variant === 'ghost' ? 0.8 : 0
      for (let i = 0; i < 3; i++) {
        const a = f.t * 2 + (i * PI * 2) / 3
        f.star(Math.cos(a) * 1.35, y + 0.45 + Math.sin(a) * 1.35, 0, 0.08, 2.4, 0.5, 0.5)
      }
    },
  },
  'palm-fan': { build: palmFan, shield: true },
  'ice-wall': {
    build: iceWall,
    shield: true,
    fx: (f) => {
      if (f.still) return
      for (let i = 0; i < 3; i++) {
        const u = (f.t * 0.6 + i / 3) % 1
        const a = i * 2.1 + Math.floor(f.t * 0.6 + i / 3) * 1.3
        f.star(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.02, 0.1 * Math.sin(u * PI), 1.6, 2.2, 2.8)
      }
    },
  },
  'banh-chung': { build: banhChung, shield: true },
  'boomerang-shield': {
    build: (k) => boomerangShield(k),
    fly: (k) => boomerangShield(k, 0.2),
    shield: true,
    motion: (t, v, o) => {
      if (v === 'flying') o.rz = t * 802
    },
    fx: (f) => {
      if (f.variant !== 'flying') return
      // Glowing arc trailing the spinning rim.
      const s = 0.2
      for (let i = 0; i < 8; i++) {
        const a0 = -i * 0.22
        const a1 = a0 - 0.22
        const k = 1 - i / 8
        f.line(Math.cos(a0) * s, Math.sin(a0) * s, 0, Math.cos(a1) * s, Math.sin(a1) * s, 0, 0.012 * k, 0.4 * k, 1.6 * k, 2.6 * k)
      }
    },
  },
  'portal-ring': {
    build: portalRing,
    shield: true,
    fx: (f) => {
      // Unit radius: three swirling arcs and ten sparks orbiting the rim.
      const sw = f.still ? 0 : -f.t * 2.4
      const op = f.variant === 'ghost' ? 0.6 : 1
      SWIRL_RGB.forEach(([k, r, g, b], i) => {
        const n = 9
        const a0 = sw + i * 1.3
        for (let j = 0; j < n; j++) {
          const p = a0 + (j / n) * PI * 1.3
          const q = a0 + ((j + 1) / n) * PI * 1.3
          const fade = (0.35 + 0.65 * (j / n)) * op
          f.line(Math.cos(p) * k, Math.sin(p) * k, 0.004, Math.cos(q) * k, Math.sin(q) * k, 0.004, 0.022, r * fade, g * fade, b * fade)
        }
      })
      const sp = f.still ? 0 : f.t * 4
      for (let i = 0; i < 10; i++) {
        const a = sp + (i / 10) * PI * 2
        if (i % 2) f.star(Math.cos(a) * 1.06, Math.sin(a) * 1.06, 0, 0.09, 2.6, 1.2, 2.8)
        else f.star(Math.cos(a) * 1.06, Math.sin(a) * 1.06, 0, 0.09, 2.6, 2.6, 2.6)
      }
    },
  },
}
