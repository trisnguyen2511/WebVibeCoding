// Attack items: ported from the old weapon-models.tsx (same sizes and axes, so
// every authored grip still fits), with PBR finishes, emissive accents and a
// few extra details (bevels, fletching, wraps) for the closer camera.

import * as pc from 'playcanvas'
import type { V2, V3 } from '../../geo'
import { Kit, quadPts, starPts } from '../kit'
import { HALF_PI, ModelTable, PI, fuse, hdr, mat } from './common'

// ── shared parts (also used by the fusion items) ─────────────

export function fireball(k: Kit) {
  k.glow('#FFF3B0', 4).ico(0.07, 1)
  k.paint('#FF7A1A', 'glow')
  k.glassy(0.62, () => k.ico(0.105, 1, { r: [0.3, 0.2, 0] }, 0.08, 3))
  k.paint('#FF3D2E', 'glowLo')
  k.glassy(0.3, () => k.ico(0.135, 0, { r: [0.6, 0.3, 0] }, 0.12, 7))
}

export function arrow(k: Kit, head = '#A78BFA') {
  mat(k, '#A16207', 0.55).cyl(0.005, 0.005, 0.42, 8, { r: [HALF_PI, 0, 0] })
  k.glow(head, 2.5).cone(0.016, 0.05, 6, { p: [0, 0, -0.23], r: [-HALF_PI, 0, 0] })
  mat(k, '#D4D4D8', 0.25, 0.9).cyl(0.0075, 0.006, 0.012, 8, { p: [0, 0, -0.2], r: [HALF_PI, 0, 0] })
  for (let i = 0; i < 3; i++) {
    k.paint(i === 0 ? '#F472B6' : '#FAFAFA', 'matte')
    // Swept fletching vanes.
    k.shape(
      [
        [0, 0],
        [0.026, 0.008],
        [0.03, 0.06],
        [0, 0.07],
      ],
      { p: [0, 0, 0.21], r: [-HALF_PI, (i * 2 * PI) / 3, 0] },
      true,
      [0.01, 0.03]
    )
  }
  mat(k, '#FAFAFA', 0.4).cyl(0.007, 0.007, 0.01, 8, { p: [0, 0, 0.212], r: [HALF_PI, 0, 0] })
}

export const BOW_R = 0.22
/** Where the string meets the bow tips, in the bow's own frame (grip at the origin). */
export const BOW_TIPS: V3[] = [
  [0, BOW_R * Math.sin(PI * 0.45), BOW_R * (1 - Math.cos(PI * 0.45))],
  [0, -BOW_R * Math.sin(PI * 0.45), BOW_R * (1 - Math.cos(PI * 0.45))],
]

export function bowFrame(k: Kit) {
  k.group({ p: [0, 0, BOW_R], r: [0, HALF_PI, 0] }, () => {
    // Limbs taper towards the tips: two half arcs, thicker at the grip.
    const limb = (sgn: number) => {
      const path: V3[] = []
      for (let i = 0; i <= 14; i++) {
        const a = sgn * (i / 14) * PI * 0.45
        path.push([Math.cos(a) * BOW_R, Math.sin(a) * BOW_R, 0])
      }
      return path
    }
    mat(k, '#7C2D12', 0.5)
    k.tube(limb(1), (t) => 0.013 * (1 - 0.45 * t), 8)
    k.tube(limb(-1), (t) => 0.013 * (1 - 0.45 * t), 8)
    k.glow('#A78BFA', 2).torus(BOW_R + 0.0105, 0.0032, 5, 28, PI * 0.9, { r: [0, 0, -PI * 0.45] })
    // Horn tips.
    for (const sgn of [1, -1]) {
      const a = sgn * PI * 0.45
      mat(k, '#E7E5E4', 0.35).sphere(0.009, 10, 6, { p: [Math.cos(a) * BOW_R, Math.sin(a) * BOW_R, 0] })
    }
  })
  // Leather grip wrap + gold bands.
  mat(k, '#3B2415', 0.8).cyl(0.0165, 0.0165, 0.07, 12)
  for (const y of [-0.037, 0.037]) mat(k, '#D6A64A', 0.3, 1).cyl(0.018, 0.018, 0.006, 12, { p: [0, y, 0] })
  k.glow('#C4B5FD', 2.4).octa(0.007, { p: [0, 0, -0.017] })
}

export function bow(k: Kit) {
  bowFrame(k)
  k.glow('#E9D5FF', 1).tube([BOW_TIPS[0], BOW_TIPS[1]], 0.0014, 4)
}

export function waterGun(k: Kit) {
  mat(k, '#22D3EE', 0.3).box(0.05, 0.06, 0.16)
  mat(k, '#0891B2', 0.35).box(0.052, 0.012, 0.13, { p: [0, -0.024, -0.01] })
  mat(k, '#F97316', 0.3).cyl(0.012, 0.014, 0.1, 12, { p: [0, 0.01, -0.12], r: [HALF_PI, 0, 0] })
  mat(k, '#FDBA74', 0.3).cyl(0.016, 0.016, 0.012, 12, { p: [0, 0.01, -0.165], r: [HALF_PI, 0, 0] })
  // Tank: water inside a clear dome.
  mat(k, '#1D4ED8', 0.2).sphere(0.036, 16, 8, { p: [0, 0.062, 0.01] }, 'bottom')
  k.paint('#93C5FD', 'lacquer')
  k.glassy(0.42, () => k.sphere(0.045, 16, 12, { p: [0, 0.065, 0.01] }))
  mat(k, '#FACC15', 0.4).box(0.04, 0.09, 0.04, { p: [0, -0.06, 0.04], r: [0.35, 0, 0] })
  mat(k, '#CA8A04', 0.5).box(0.006, 0.03, 0.012, { p: [0, -0.04, -0.005], r: [0.2, 0, 0] })
  mat(k, '#F97316', 0.3).cyl(0.006, 0.006, 0.03, 8, { p: [0, 0.1, 0.01] })
  k.glow('#7DD3FC', 2).box(0.051, 0.006, 0.05, { p: [0, 0.018, -0.04] })
}

export function pellet(k: Kit, color: string) {
  k.glow('#FFFFFF', 4).sphere(0.022, 10, 8)
  k.paint(color, 'glow')
  k.glassy(0.75, () => k.sphere(0.045, 12, 10))
}

export function hammer(k: Kit) {
  mat(k, '#78350F', 0.65).cyl(0.014, 0.016, 0.26, 10)
  for (const y of [-0.1, -0.075, -0.05]) mat(k, '#3B2415', 0.8).cyl(0.0165, 0.0165, 0.012, 10, { p: [0, y, 0] })
  mat(k, '#A1A1AA', 0.25, 0.85).box(0.16, 0.085, 0.085, { p: [0, 0.15, 0] })
  // Bevelled striking faces.
  for (const sx of [-1, 1]) mat(k, '#D4D4D8', 0.2, 0.9).cyl(0.04, 0.046, 0.016, 8, { p: [sx * 0.086, 0.15, 0], r: [0, 0, sx * HALF_PI] })
  k.glow('#7DD3FC', 3).box(0.168, 0.02, 0.09, { p: [0, 0.15, 0] })
  k.glow('#E0F2FE', 3).octa(0.012, { p: [0, 0.15, 0.046], s: [1, 1.4, 0.4] })
  k.glow('#7DD3FC', 2).sphere(0.02, 10, 8, { p: [0, -0.14, 0] })
}

export function groundWave(k: Kit, w = 1) {
  k.paint('#7DD3FC', 'glow')
  k.glassy(0.7, () => k.box(w, 0.24, 0.06, { p: [0, 0.12, 0] }))
  for (const x of [-0.35, 0, 0.35]) k.glow('#E0F2FE', 3.5).pyramid(0.05, 0.3, 4, { p: [x * w, 0.25, 0], r: [0, 0, HALF_PI + x] })
  for (const x of [-0.45, -0.18, 0.18, 0.45]) k.glow('#BAE6FD', 2.4).pyramid(0.03, 0.16, 4, { p: [x * w, 0.16, 0.02], r: [0, 0, x * 0.8] })
}

function claws(k: Kit) {
  mat(k, '#57534E', 0.9).box(0.1, 0.03, 0.045, { p: [0, 0.02, -0.03] })
  mat(k, '#292524', 0.6, 0.6).box(0.104, 0.008, 0.048, { p: [0, 0.033, -0.03] })
  for (const i of [-1, 0, 1]) {
    // Hooked blade: steel spine with a glowing edge.
    const path: V3[] = []
    for (let s = 0; s <= 8; s++) {
      const t = s / 8
      path.push([i * 0.03 + i * 0.01 * t, 0.035 + t * 0.09, -0.05 - Math.sin(t * 1.5) * 0.045])
    }
    mat(k, '#CBD5E1', 0.15, 0.95).tube(path, (t) => 0.0085 * (1 - 0.85 * t), 6)
    k.glow('#E0F2FE', 1.8).tube(
      path.map((p) => [p[0], p[1] + 0.002, p[2] - 0.003] as V3),
      (t) => 0.003 * (1 - 0.7 * t),
      4
    )
  }
}

function clawWave(k: Kit) {
  k.group({ r: [0, 0, HALF_PI] }, () => {
    for (const i of [-1, 0, 1]) k.glow('#BAE6FD', 3).torus(0.16, 0.012, 6, 18, PI * 0.7, { p: [i * 0.06, 0, 0], r: [HALF_PI, 0, 0] })
    for (const i of [-1, 0, 1]) k.glow('#FFFFFF', 4).torus(0.16, 0.004, 4, 18, PI * 0.7, { p: [i * 0.06, 0.004, 0], r: [HALF_PI, 0, 0] })
  })
}

/** Dép tổ ong: a sculpted sole (blue base, white footbed) with a honeycomb-dotted strap. */
function flipFlop(k: Kit) {
  const outline: V2[] = []
  const N = 28
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    const z = Math.cos(a) * 0.12
    const w = (z < 0 ? 0.046 + 0.008 * Math.cos((z + 0.06) * 18) : 0.038) * (1 - 0.15 * Math.pow(Math.abs(Math.cos(a)), 6))
    outline.push([Math.sin(a) * w * (1 + 0.12 * (z < -0.02 ? 1 : 0)), -z])
  }
  k.group({ r: [0.2, 0, 0] }, () => {
    // Extruded along z → lay flat (outline y = −z of the foot).
    mat(k, '#2563EB', 0.8).extrude(outline, 0.016, { p: [0, -0.008, 0], r: [-HALF_PI, 0, 0] }, [0, 0], 0.002)
    mat(k, '#FAFAFA', 0.9).extrude(
      outline.map(([x, y]) => [x * 0.95, y * 0.975] as V2),
      0.006,
      { p: [0, 0.004, 0], r: [-HALF_PI, 0, 0] },
      [0, 0]
    )
    // Strap: a domed honeycomb band over the toes.
    mat(k, '#1D4ED8', 0.6)
    k.torus(0.04, 0.009, 6, 16, PI, { p: [0, 0.008, -0.03], s: [1, 0.9, 1] })
    for (let i = 0; i < 7; i++) {
      const a = 0.25 + (i / 6) * (PI - 0.5)
      k.paint('#93C5FD', 'satin').sphere(0.004, 6, 4, { p: [Math.cos(a) * 0.04, 0.008 + Math.sin(a) * 0.036, -0.03 + 0.009] })
    }
    mat(k, '#1E3A8A', 0.6).cyl(0.006, 0.008, 0.012, 8, { p: [0, 0.012, -0.075] })
  })
}

function durian(k: Kit) {
  mat(k, '#65A30D', 0.85).sphere(0.085, 18, 12, { s: [1, 1.15, 1] })
  const n = 46
  const up = new pc.Vec3(0, 1, 0)
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const th = i * 2.399963
    const dir = new pc.Vec3(Math.cos(th) * r, y, Math.sin(th) * r)
    const q = new pc.Quat().setFromDirections(up, dir)
    mat(k, i % 3 ? '#4D7C0F' : '#3F6212', 0.85).pyramid(0.012, 0.036, 5, { p: [dir.x * 0.088, dir.y * 0.102, dir.z * 0.088], q })
  }
  mat(k, '#713F12', 0.7).cyl(0.008, 0.01, 0.04, 8, { p: [0, 0.13, 0] })
  mat(k, '#854D0E', 0.7).cyl(0.012, 0.008, 0.008, 8, { p: [0, 0.112, 0] })
}

function laserGlasses(k: Kit) {
  for (const s of [-1, 1]) {
    mat(k, '#18181B', 0.3, 0.6).torus(0.032, 0.008, 8, 24, Math.PI * 2, { p: [s * 0.045, 0, 0] })
    k.glow('#F43F5E', 3).circle(0.03, 24, { p: [s * 0.045, 0, 0] })
    k.glow('#FFE4E6', 4).circle(0.009, 10, { p: [s * 0.052, 0.009, 0.002] })
    // Hinged arms folded back.
    mat(k, '#27272A', 0.35, 0.6).box(0.008, 0.008, 0.07, { p: [s * 0.077, 0.004, 0.035], r: [0, -s * 0.12, 0] })
  }
  mat(k, '#18181B', 0.4, 0.5).box(0.03, 0.008, 0.008)
  mat(k, '#3F3F46', 0.3, 0.8).box(0.16, 0.006, 0.01, { p: [0, 0.028, 0] })
}

function chicken(k: Kit) {
  mat(k, '#FAFAFA', 0.85).sphere(0.07, 18, 12, { s: [1, 0.9, 1.2] })
  mat(k, '#FAFAFA', 0.85).sphere(0.04, 14, 10, { p: [0, 0.07, -0.05] })
  mat(k, '#DC2626', 0.5)
  for (let i = 0; i < 3; i++) k.sphere(0.014, 8, 6, { p: [0, 0.108 + (i === 1 ? 0.006 : 0), -0.064 + i * 0.016], s: [0.45, 1, 1] })
  mat(k, '#DC2626', 0.5).sphere(0.01, 8, 6, { p: [0, 0.052, -0.088], s: [0.6, 1.3, 0.6] })
  mat(k, '#F59E0B', 0.4).cone(0.012, 0.03, 8, { p: [0, 0.07, -0.095], r: [-HALF_PI, 0, 0] })
  for (const s of [-1, 1]) mat(k, '#09090B', 0.2).sphere(0.0065, 8, 6, { p: [s * 0.017, 0.082, -0.08] })
  for (const s of [-1, 1]) mat(k, '#E4E4E7', 0.9).sphere(0.04, 12, 8, { p: [s * 0.07, 0.01, 0.01], r: [0, 0, s * 0.6], s: [0.3, 1, 1.2] })
  // Tail feathers and legs.
  for (let i = -1; i <= 1; i++) mat(k, '#F4F4F5', 0.85).sphere(0.03, 10, 6, { p: [i * 0.012, 0.05, 0.085], r: [-0.8, 0, i * 0.4], s: [0.35, 1.2, 0.6] })
  for (const s of [-1, 1]) mat(k, '#F59E0B', 0.5).cyl(0.0045, 0.0045, 0.04, 6, { p: [s * 0.022, -0.075, 0] })
}

function coconut(k: Kit) {
  mat(k, '#78350F', 0.95).sphere(0.085, 20, 16, { s: [1, 0.92, 1] })
  for (let i = 0; i < 14; i++) mat(k, i % 2 ? '#A16207' : '#92400E', 1).torus(0.084, 0.0028, 4, 20, 1.6, { p: [0, 0.01 * (i % 3), 0], r: [0, (i * PI) / 7, 0.4 + (i % 3) * 0.3] })
  ;[-0.022, 0.022, 0].forEach((x, i) => mat(k, '#1C1917', 0.9).sphere(0.011, 8, 6, { p: [x, i === 2 ? -0.02 : 0.015, 0.079] }))
}

export function snowball(k: Kit) {
  k.paint('#F8FAFC', 'lit').ico(0.072, 1, undefined, 0.07, 5)
  for (let i = 0; i < 4; i++) k.paint('#E0F2FE', 'lit').ico(0.03, 0, { p: [Math.cos(i * 1.7) * 0.055, Math.sin(i * 2.3) * 0.05, Math.sin(i * 1.7) * 0.055] }, 0.1, i + 2)
  k.paint('#A5F3FC', 'glowLo')
  k.glassy(0.16, () => k.ico(0.1, 1))
}

function kite(k: Kit) {
  // Diamond sail in two triangles each side, red and yellow like a Vietnamese kite.
  const sail: V2[] = [
    [0, 0.124],
    [0.092, 0],
    [0, -0.124],
    [-0.092, 0],
  ]
  mat(k, '#DC2626', 0.7).shape(sail)
  mat(k, '#FACC15', 0.7).shape(
    sail.map(([x, y]) => [x * 0.5, y * 0.5] as V2),
    { p: [0, 0, 0.002] }
  )
  k.glow('#FDE68A', 1.2).shape(
    sail.map(([x, y]) => [x * 0.16, y * 0.16] as V2),
    { p: [0, 0, 0.003] }
  )
  mat(k, '#A16207', 0.6).box(0.004, 0.25, 0.004)
  mat(k, '#A16207', 0.6).box(0.18, 0.004, 0.004)
  mat(k, '#D6D3D1', 0.4).cyl(0.007, 0.007, 0.09, 8, { p: [0, 0.06, 0.01], r: [0, 0, HALF_PI] })
  // Tail ribbon (gentle S curve).
  for (let i = 0; i < 6; i++) mat(k, i % 2 ? '#FACC15' : '#DC2626', 0.7).plane(0.02, 0.02, { p: [Math.sin(i * 0.9) * 0.006 * i, -0.13 - i * 0.035, 0], r: [0, 0, PI / 4] })
  mat(k, '#78350F', 0.6).tube(
    Array.from({ length: 7 }, (_, i) => [Math.sin(i * 0.9) * 0.006 * i, -0.124 - i * 0.035, 0] as V3),
    0.0012,
    4
  )
}

export function firework(k: Kit) {
  mat(k, '#DC2626', 0.5).cyl(0.022, 0.022, 0.16, 14, { r: [HALF_PI, 0, 0] })
  for (const z of [-0.04, 0.03]) k.glow('#FBBF24', 1.2).cyl(0.0235, 0.0235, 0.012, 14, { p: [0, 0, z], r: [HALF_PI, 0, 0] })
  k.glow('#FDE68A', 1.4).box(0.003, 0.03, 0.002, { p: [0, 0.0225, -0.005] })
  mat(k, '#FBBF24', 0.3, 0.6).cone(0.026, 0.05, 14, { p: [0, 0, -0.105], r: [-HALF_PI, 0, 0] })
  mat(k, '#F5F5F4', 0.6).cyl(0.016, 0.022, 0.006, 12, { p: [0, 0, 0.082], r: [HALF_PI, 0, 0] })
  mat(k, '#44403C', 0.8).tube(
    [
      [0, 0, 0.085],
      [0.004, 0.004, 0.092],
      [0, 0.002, 0.097],
    ],
    0.002,
    4
  )
  k.glow('#FFF3B0', 4).sphere(0.008, 8, 6, { p: [0, 0.002, 0.098] })
}

export function spark(k: Kit) {
  k.glow('#FFF3B0', 4).octa(0.03)
  k.paint('#F472B6', 'glow')
  k.glassy(0.5, () => k.sphere(0.05, 10, 8))
}

function nonLa(k: Kit) {
  k.group({ r: [HALF_PI, 0, 0] }, () => {
    const from = k.mark
    mat(k, '#E7D39B', 0.85).cone(0.13, 0.08, 32, undefined, true)
    k.occlude(from, (p) => 0.75 + 0.25 * Math.min(1, Math.abs(p[2]) * 30))
    // Straw ribs from the tip and the rings.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2
      mat(k, '#C9A86A', 0.85).tube(
        [
          [0, 0.04, 0],
          [Math.cos(a) * 0.13, -0.04, Math.sin(a) * 0.13],
        ],
        0.0013,
        3
      )
    }
    ;[0.012, -0.018].forEach((y, i) => mat(k, '#B45309', 0.7).torus(0.13 * (0.5 - y / 0.08) * (i ? 1 : 0.68), 0.002, 4, 32, PI * 2, { p: [0, y, 0], r: [HALF_PI, 0, 0] }))
    k.glow('#FDE68A', 1.4).torus(0.13, 0.004, 6, 40, PI * 2, { p: [0, -0.04, 0], r: [HALF_PI, 0, 0] })
  })
}

function mamTom(k: Kit) {
  mat(k, '#7E22CE', 0.35).sphere(0.07, 20, 14)
  mat(k, '#D6A64A', 0.3, 1).torus(0.066, 0.004, 6, 32, PI * 2, { p: [0, 0.018, 0], r: [HALF_PI, 0, 0] })
  k.paint('#FEF3C7', 'satin').cyl(0.03, 0.03, 0.026, 16, { p: [0, -0.005, 0.064], r: [HALF_PI, 0, 0], s: [1, 0.15, 0.9] })
  mat(k, '#3B0764', 0.5).cyl(0.03, 0.035, 0.03, 14, { p: [0, 0.07, 0] })
  mat(k, '#A16207', 0.7).torus(0.033, 0.004, 5, 20, PI * 2, { p: [0, 0.075, 0], r: [HALF_PI, 0, 0] })
  mat(k, '#44403C', 0.8).tube(
    [
      [0, 0.085, 0],
      [0.004, 0.093, 0.002],
      [0, 0.1, 0],
    ],
    0.0022,
    4
  )
}

export function waterBalloon(k: Kit) {
  // Water inside a thin, glossy rubber skin.
  k.paint('#0369A1', 'gloss').sphere(0.062, 22, 16, { p: [0, -0.006, 0] })
  k.paint('#38BDF8', 'lacquer')
  k.glassy(0.62, () => k.sphere(0.075, 24, 18))
  mat(k, '#0EA5E9', 0.4).cone(0.014, 0.025, 8, { p: [0, -0.085, 0] })
  mat(k, '#0284C7', 0.4).torus(0.006, 0.003, 4, 10, PI * 2, { p: [0, -0.098, 0], r: [HALF_PI, 0, 0] })
  k.glow('#FFFFFF', 1.5).sphere(0.012, 8, 6, { p: [-0.025, 0.03, 0.06], s: [1, 1.5, 0.5] })
}

function slingshotFork(k: Kit) {
  mat(k, '#92400E', 0.8).cyl(0.012, 0.014, 0.11, 10, { p: [0, -0.06, 0] })
  mat(k, '#3A2A22', 0.6).cyl(0.0145, 0.0145, 0.05, 10, { p: [0, -0.07, 0] })
  for (const s of [-1, 1]) {
    mat(k, '#A16207', 0.8).cyl(0.01, 0.012, 0.075, 10, { p: [s * 0.028, 0.025, 0], r: [0, 0, -s * 0.5] })
    mat(k, '#78350F', 0.7).sphere(0.0105, 8, 6, { p: [s * 0.046, 0.058, 0] })
  }
  mat(k, '#78350F', 0.8).sphere(0.013, 10, 8, { p: [0, -0.005, 0] })
}

/** Ná thun frame alone (while pulling), with the same scale as the old fork. */
export const SLING_SCALE = 1.1
export const SLING_TIPS: V3[] = [
  [-0.05 * SLING_SCALE, 0.058 * SLING_SCALE, 0],
  [0.05 * SLING_SCALE, 0.058 * SLING_SCALE, 0],
]

function slingshot(k: Kit) {
  k.group({ p: [0, 0.07, 0], s: 1.8 }, () => {
    slingshotFork(k)
    mat(k, '#DC2626', 0.5).tube(
      [
        [-0.05, 0.058, 0],
        [-0.02, 0.055, 0.008],
        [0.02, 0.055, 0.008],
        [0.05, 0.058, 0],
      ],
      0.0028,
      5
    )
    mat(k, '#3A2A22', 0.6).sphere(0.012, 10, 6, { p: [0, 0.055, 0.01], s: [1.4, 0.8, 0.6] })
    mat(k, '#A8A29E', 0.9).ico(0.009, 0, { p: [0, 0.056, 0.015] }, 0.1, 4)
  })
}

function pebble(k: Kit) {
  k.paint('#A8A29E', 'rough').ico(0.035, 0, { s: [1, 0.8, 0.9] }, 0.12, 9)
  k.glow('#FDE047', 1).ico(0.012, 0, { p: [0.012, 0.01, 0.022] })
}

/** Kẹo gậy: a red-and-white striped candy cane, glossy. */
function candyCane(k: Kit) {
  k.group({ r: [HALF_PI, 0, 0] }, () => {
    const path: V3[] = []
    for (let i = 0; i <= 10; i++) path.push([0, -0.1 + i * 0.021, 0])
    for (let i = 1; i <= 10; i++) {
      const a = (i / 10) * PI
      path.push([0.035 - Math.cos(a) * 0.035, 0.11 + Math.sin(a) * 0.035, 0])
    }
    for (let i = 0; i < path.length - 1; i++) {
      k.paint(i % 2 ? '#FAFAFA' : '#DC2626', 'lacquer').tube([path[i], path[i + 1]], 0.0142, 12)
      k.sphere(0.0142, 12, 6, { p: path[i + 1] })
    }
    mat(k, '#DC2626', 0.1).sphere(0.0142, 12, 6, { p: path[0] })
  })
}

export function starLantern(k: Kit, s = 1) {
  k.group({ s }, () => {
    k.paint('#F0442C', 'glowLo').extrude(starPts(0.075, 0.034), 0.024, undefined, [0, 0], 0.007)
    mat(k, '#FDE68A', 0.4).tube(
      [...starPts(0.077, 0.036), starPts(0.077, 0.036)[0]].map(([x, y]) => [x, y, 0.02] as V3),
      0.0018,
      4
    )
    k.glow('#FDE68A', 4).sphere(0.016, 10, 8, { p: [0, 0, 0.022] })
    for (const sx of [-1, 1]) {
      k.glow('#FACC15', 1.4).cone(0.008, 0.035, 8, { p: [sx * 0.045, -0.075, 0] })
      mat(k, '#B45309', 0.5).sphere(0.005, 6, 4, { p: [sx * 0.045, -0.056, 0] })
    }
    mat(k, '#A16207', 0.8).cyl(0.004, 0.004, 0.11, 6, { p: [0, -0.1, 0.03], r: [0.5, 0, 0] })
  })
}

export const ATTACK: ModelTable = {
  fireball: {
    build: fireball,
    motion: (t, _v, o) => {
      o.ry = t * 230
    },
    fx: (f) => {
      const fl = f.still ? 1 : 0.85 + Math.sin(f.now * 0.03) * 0.15
      f.glow(0, 0, 0, 0.2 * fl, 2.6, 1.1, 0.25)
      if (f.still) return
      for (let i = 0; i < 4; i++) {
        const u = (f.t * 2.2 + i / 4) % 1
        f.glow(Math.sin(i * 2.4) * 0.04, 0.05 + u * 0.1, Math.cos(i * 2.4) * 0.04, 0.05 * (1 - u), 2.4 * (1 - u), 0.9 * (1 - u), 0.15)
      }
    },
  },
  dart: {
    build(k) {
      mat(k, '#D4D4D8', 0.2, 0.9).cone(0.012, 0.06, 10, { p: [0, 0, -0.105], r: [-HALF_PI, 0, 0] })
      mat(k, '#A1A1AA', 0.25, 0.9).cyl(0.014, 0.012, 0.03, 10, { p: [0, 0, -0.065], r: [HALF_PI, 0, 0] })
      for (const z of [-0.045, -0.035, -0.025]) mat(k, '#71717A', 0.3, 0.9).torus(0.0135, 0.0018, 4, 14, PI * 2, { p: [0, 0, z] })
      mat(k, '#EF4444', 0.35).cyl(0.012, 0.009, 0.12, 10, { p: [0, 0, 0.01], r: [HALF_PI, 0, 0] })
      for (let i = 0; i < 4; i++) k.glow('#FDE047', 1.4).shape(
        [
          [0, 0.006],
          [0.03, 0.012],
          [0.026, 0.045],
          [0, 0.05],
        ],
        { p: [0, 0, 0.11], r: [-HALF_PI, (i * PI) / 2, 0] },
        true,
        [0.01, 0.025]
      )
    },
  },
  bow: {
    build: bow,
    frame: bowFrame,
    fly: (k) => arrow(k),
    fx: (f) => {
      if (f.variant === 'flying') f.glow(0, 0, -0.23, 0.05, 1.2, 0.9, 2.4)
    },
  },
  'water-gun': {
    build: waterGun,
    fly: (k) => pellet(k, '#38BDF8'),
  },
  'thunder-hammer': {
    build: hammer,
    fly: (k) => groundWave(k),
    motion: (t, v, o) => {
      if (v === 'flying') o.sy = 0.8 + Math.sin(t * 30) * 0.25
    },
    fx: (f) => {
      if (f.variant !== 'flying') {
        f.glow(0, 0.15, 0, 0.09, 0.6, 1.6, 2.6)
        if (!f.still && Math.sin(f.now * 0.013) > 0.6) f.line(-0.07, 0.19, 0.04, 0.05, 0.24, 0.02, 0.004, 1.5, 2.4, 3)
      } else {
        for (let i = 0; i < 5; i++) {
          const x = (i / 4 - 0.5) * 0.9
          f.glow(x, 0.08, 0, 0.18, 0.5, 1.3, 2.2)
        }
      }
    },
  },
  claws: {
    build: claws,
    fly: clawWave,
  },
  'flip-flop': { build: flipFlop },
  durian: { build: durian },
  'laser-glasses': {
    build: laserGlasses,
    fx: (f) => {
      const p = f.still ? 1 : 0.8 + Math.sin(f.now * 0.02) * 0.2
      for (const s of [-1, 1]) f.glow(s * 0.045, 0, 0, 0.05 * p, 2.4, 0.3, 0.5)
    },
  },
  fireworks: {
    build: firework,
    spark,
    fx: (f) => {
      if (f.variant !== 'spark') fuse(f, 0, 0.002, 0.1, 1)
      else f.glow(0, 0, 0, 0.12, 2.6, 1.2, 1.6)
    },
  },
  'non-la': { build: nonLa },
  'mam-tom': {
    build: mamTom,
    fx: (f) => {
      fuse(f, 0, 0.1, 0, 0.8)
      if (f.still) return
      for (let i = 0; i < 4; i++) {
        const a = f.t * 1.5 + i * 1.6
        f.puff(Math.cos(a) * 0.085, 0.02 + (i % 2) * 0.03 + Math.sin(f.t * 2 + i) * 0.01, Math.sin(a) * 0.085, 0.035, 0.45, 0.62, 0.12)
      }
    },
  },
  chicken: {
    build: chicken,
    motion: (t, _v, o) => {
      o.rz = Math.sin(t * 18) * 8.6
    },
  },
  'water-balloon': {
    build: waterBalloon,
    motion: (t, _v, o) => {
      const s = t * 7
      o.sx = 1 + Math.sin(s) * 0.06
      o.sy = 1.04 - Math.sin(s) * 0.06
      o.sz = 1 + Math.cos(s) * 0.05
    },
  },
  coconut: {
    build: coconut,
    motion: (t, v, o) => {
      if (v === 'flying') o.rx = t * 290
    },
  },
  kite: {
    build: kite,
    motion: (t, _v, o) => {
      o.rz = Math.sin(t * 2.2) * 6
    },
  },
  snowball: {
    build: snowball,
    motion: (t, v, o) => {
      if (v === 'flying') o.rx = t * 340
    },
    fx: (f) => {
      if (f.variant === 'flying' || f.still) return
      for (let i = 0; i < 3; i++) {
        const a = f.t * 1.4 + i * 2.1
        f.star(Math.cos(a) * 0.09, Math.sin(f.t * 2 + i) * 0.04, Math.sin(a) * 0.09, 0.012, 1.2, 1.6, 2.2)
      }
    },
  },
  'keo-gay': {
    build: candyCane,
    fx: (f) => {
      if (f.still) return
      const u = (f.t * 0.7) % 1
      f.star(0.012, 0.004 + (u - 0.5) * 0.18, 0.016, 0.014 * Math.sin(u * PI), 2.4, 2.4, 2.4)
    },
  },
  'den-ong-sao': {
    build: (k) => starLantern(k),
    motion: (t, v, o) => {
      o.ry = Math.sin(t * 2.2) * (v === 'flying' ? 34 : 10)
    },
    fx: (f) => {
      const fl = f.still ? 1 : 0.85 + Math.sin(f.now * 0.025) * 0.1 + Math.sin(f.now * 0.061) * 0.05
      const [r, g, b] = hdr('#FB923C', 2.2)
      f.glow(0, 0, 0.02, 0.13 * fl, r, g, b)
    },
  },
  slingshot: {
    build: slingshot,
    frame: (k) => k.group({ s: SLING_SCALE }, () => slingshotFork(k)),
    fly: pebble,
  },
}

/** Ice arrow head: a frosted crystal tip. */
export function iceTip(k: Kit) {
  k.paint('#E0F2FE', 'glowLo').ico(0.02, 0, { p: [0, 0, -0.245], s: [0.8, 0.8, 1.6] })
}

export const SHAPES = { quadPts }
