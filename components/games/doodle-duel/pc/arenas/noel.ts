// "Đêm Noel" — a snowy Christmas night in a pine clearing: soft drifts of
// snow, a big decorated tree off to the left (baubles, tinsel lights, a
// glowing star) and a smaller one on the right, wrapped gifts, two snowmen
// with scarves and hats, a log cabin with warm windows behind the opponent,
// old street lamps, festoon lights across the lane and snow-capped pines
// fading into the night. Snowfall comes from the arena's ambient motes.

import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import type { PcContext } from '../types'
import { ArenaBuildOpts, ArenaSet, Kit, aoNear, festoon, ground, hdr, lin, pine, ridges } from './kit'

export function buildNoel(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'noel', 53)
  const R = k.R
  const backZ = Math.max(opts.endZ + 6, -14)
  const lanterns: V3[] = []

  // ── snow ground with drifts ──
  const gb = new MeshBuilder()
  const drift = (x: number, z: number) => smooth(2.6, 7, Math.abs(x)) * (0.35 + 0.25 * Math.sin(z * 0.6 + x)) + Math.sin(x * 1.3 + z * 0.9) * 0.03 + smooth(backZ - 1, backZ - 8, z) * 0.4
  ground(gb, -30, 30, -50, 4, 0.6, 2, (x, z) => aoNear(x, z, -3.4, backZ + 0.4, 2.2, 0.75) * aoNear(x, z, 0, backZ - 3, 3, 0.7), [0.92, 0.95, 1, 1], drift)
  k.add('snow', gb, k.pbr('snow', opts.tex.snow, { fallback: ctx.tex.floor, tiling: 1, bumpiness: 0.8 }), { shadows: false, tangents: true })

  const pb = new MeshBuilder()
  const needles = new MeshBuilder()
  const snowCaps = new MeshBuilder()
  const glow = new MeshBuilder()
  const lamps = new MeshBuilder()

  // ── Christmas trees ──
  const xmas = (x: number, z: number, s: number) => {
    pb.pal = PAL.white
    pb.color = lin('#5b3b22')
    pb.setTransform([x, 0, z])
    pb.cylinder(0.3 * s, 0.36 * s, 1.1 * s, { seg: 10 })
    for (let kk = 0; kk < 4; kk++) {
      const r = (2.5 - kk * 0.55) * s
      const y = (1.0 + kk * 1.25) * s
      const ph = R() * 6
      needles.color = kk % 2 ? lin('#3a9a5c') : lin('#46ad68')
      needles.setTransform([x, y, z])
      needles.lathe(
        [
          [r * 0.25, 0],
          [r, 0.15 * s],
          [r * 0.55, 1.05 * s],
          [0.02, 2.1 * s],
        ],
        { seg: 16, tile: 0.8, wobble: (a, t) => 1 + 0.1 * Math.sin(a * 9 + ph) * (1 - t) }
      )
      snowCaps.color = [1, 1, 1, 1]
      snowCaps.setTransform([x, y + 0.75 * s, z])
      snowCaps.lathe(
        [
          [r * 0.66, 0],
          [r * 0.4, 0.28 * s],
          [0.02, 0.62 * s],
        ],
        { seg: 16, wobble: (a) => 1 + 0.14 * Math.sin(a * 6 + ph) }
      )
      // baubles around the tier's lower edge
      const n = Math.round(10 - kk * 2)
      for (let b = 0; b < n; b++) {
        const a = (b / n) * Math.PI * 2 + kk
        pb.pal = PAL.gold
        pb.color = lin(['#dc2626', '#facc15', '#2563eb', '#e5e7eb', '#a855f7'][(b + kk) % 5])
        pb.setTransform([x + Math.cos(a) * r * 0.82, y + 0.28 * s, z + Math.sin(a) * r * 0.82])
        pb.sphere(0.1 * s, { seg: 8, rings: 6 })
      }
      // spiral of tiny lights
      for (let b = 0; b < 14; b++) {
        const t = b / 14
        const a = t * Math.PI * 2 + kk * 1.3
        const rr = lerp(r * 0.85, r * 0.5, t)
        glow.color = hdr(['#ffd9a0', '#ff8a8a', '#a5f3fc', '#fde68a'][b % 4], 3)
        glow.setTransform([x + Math.cos(a) * rr, y + 0.2 * s + t * 0.9 * s, z + Math.sin(a) * rr])
        glow.sphere(0.035 * s, { seg: 5, rings: 3 })
      }
    }
    // star
    lamps.color = hdr('#ffd54a', 4)
    lamps.setTransform([x, (1.0 + 4 * 1.25 + 0.55) * s, z], [0, 0, 0], [1, 1.2, 0.45])
    lamps.sphere(0.36 * s, { seg: 5, rings: 2 })
    lanterns.push([x, (6.3) * s, z])
  }
  xmas(-3.3, backZ + 0.4, 0.95)
  xmas(3.6, backZ - 1.5, 0.62)

  // ── gifts ──
  const gift = (x: number, z: number, s: number, col: string, ribbon: string, rot: number) => {
    pb.pal = PAL.item
    pb.color = lin(col)
    pb.setTransform([x, s / 2, z], [0, rot, 0])
    pb.box(s, s, s)
    pb.pal = PAL.gold
    pb.color = lin(ribbon)
    pb.box(s * 1.02, s * 1.02, s * 0.16)
    pb.box(s * 0.16, s * 1.02, s * 1.02)
    pb.setTransform([x, s * 1.06, z], [0, rot, 0], [1, 0.6, 1])
    pb.sphere(s * 0.13, { seg: 6, rings: 4 })
  }
  gift(-1.6, backZ + 1.5, 0.55, '#dc2626', '#facc15', 17)
  gift(-1.0, backZ + 1.9, 0.4, '#2563eb', '#f8fafc', -23)
  gift(2.2, backZ + 1.3, 0.5, '#16a34a', '#ef4444', 46)
  gift(2.7, backZ + 1.8, 0.34, '#a855f7', '#fde68a', 6)
  gift(-2.2, backZ + 2.3, 0.3, '#f8fafc', '#dc2626', 30)

  // ── snowmen ──
  const snowman = (x: number, z: number, rot: number) => {
    snowCaps.color = [1, 1, 1, 1]
    for (const [y, r] of [
      [0.42, 0.5],
      [1.1, 0.36],
      [1.62, 0.26],
    ]) {
      snowCaps.setTransform([x, y, z])
      snowCaps.sphere(r, { seg: 14, rings: 10 })
    }
    const a = (rot * Math.PI) / 180
    const fx = Math.sin(a)
    const fz = Math.cos(a)
    pb.pal = PAL.item
    pb.color = lin('#f97316')
    pb.setTransform([x + fx * 0.3, 1.62, z + fz * 0.3], [90, rot, 0])
    pb.cylinder(0.045, 0.002, 0.28, { seg: 8 })
    pb.color = lin('#0f172a')
    for (const s of [-1, 1]) {
      pb.setTransform([x + fx * 0.23 + Math.cos(a) * s * 0.1, 1.72, z + fz * 0.23 - Math.sin(a) * s * 0.1])
      pb.sphere(0.035, { seg: 6, rings: 4 })
    }
    for (const y of [1.0, 1.15, 1.3]) {
      pb.setTransform([x + fx * 0.35, y, z + fz * 0.35])
      pb.sphere(0.035, { seg: 6, rings: 4 })
    }
    pb.setTransform([x, 1.84, z])
    pb.cylinder(0.32, 0.32, 0.04, { seg: 14, capTop: true, capBottom: true })
    pb.setTransform([x, 1.86, z])
    pb.cylinder(0.2, 0.2, 0.34, { seg: 14, capTop: true })
    pb.color = lin('#dc2626')
    pb.setTransform([x, 1.4, z])
    pb.lathe(
      [
        [0.27, -0.06],
        [0.33, 0],
        [0.27, 0.06],
      ],
      { seg: 16 }
    )
    pb.setTransform([x + Math.cos(a) * 0.22, 1.2, z - Math.sin(a) * 0.22], [0, rot, 8])
    pb.box(0.1, 0.36, 0.04)
    // stick arms
    pb.pal = PAL.white
    pb.color = lin('#4a3526')
    for (const s of [-1, 1]) {
      pb.identity()
      pb.tube(
        [
          [x + Math.cos(a) * s * 0.3, 1.15, z - Math.sin(a) * s * 0.3],
          [x + Math.cos(a) * s * 0.65, 1.38, z - Math.sin(a) * s * 0.65],
          [x + Math.cos(a) * s * 0.8, 1.55, z - Math.sin(a) * s * 0.8],
        ],
        0.018,
        { seg: 4 }
      )
    }
  }
  snowman(-2.6, -7.2, 30)
  snowman(2.4, -4.4, -35)

  // ── log cabin behind the opponent ──
  const cz = backZ - 3.4
  pb.pal = PAL.white
  for (let i = 0; i < 9; i++) {
    pb.color = lin(i % 2 ? '#6b4428' : '#7a4e2f')
    pb.setTransform([0, 0.18 + i * 0.33, cz], [0, 0, 90])
    pb.cylinder(0.17, 0.17, 5.4, { seg: 8 })
    for (const s of [-1, 1]) {
      pb.setTransform([s * 2.6, 0.18 + i * 0.33, cz - 1.5], [90, 0, 0])
      pb.cylinder(0.17, 0.17, 3.4, { seg: 8 })
    }
  }
  pb.color = lin('#3b2414')
  pb.setTransform([0, 3.1, cz - 1.5])
  pb.box(5.4, 0.08, 3.2)
  snowCaps.color = [0.95, 0.97, 1, 1]
  for (const s of [-1, 1]) {
    snowCaps.identity()
    snowCaps.grid(2, 2, (u, v) => [lerp(-3.2, 3.2, u), lerp(3.15, 4.7, v), cz - 1.5 + s * lerp(2.1, 0, v)], { flip: s < 0, us: 3, vs: 1 })
  }
  pb.color = lin('#4a2e18')
  pb.setTransform([1.6, 4.4, cz - 2])
  pb.box(0.5, 1.4, 0.5)
  // windows + door glow
  for (const x of [-1.5, 1.4]) {
    lamps.color = hdr('#ffb45a', 2.2)
    lamps.setTransform([x, 1.55, cz + 0.17])
    lamps.box(0.8, 0.7, 0.02)
    pb.color = lin('#3b2414')
    pb.setTransform([x, 1.55, cz + 0.19])
    pb.box(0.06, 0.74, 0.03)
    pb.setTransform([x, 1.55, cz + 0.19])
    pb.box(0.84, 0.06, 0.03)
    // wreath-ish green ring
    lanterns.push([x, 1.3, cz + 0.8])
  }
  pb.color = lin('#7f1d1d')
  pb.setTransform([0, 1.0, cz + 0.18])
  pb.box(0.9, 1.9, 0.04)
  pb.color = lin('#14532d')
  pb.setTransform([0, 1.6, cz + 0.22], [90, 0, 0])
  pb.lathe(
    [
      [0.16, -0.04],
      [0.22, 0],
      [0.16, 0.04],
    ],
    { seg: 14 }
  )

  // ── street lamps ──
  for (const [x, z] of [
    [-2.4, -3],
    [2.6, -9.5],
  ]) {
    pb.pal = PAL.iron
    pb.color = lin('#2a2a30')
    pb.setTransform([x, 0, z])
    pb.cylinder(0.06, 0.05, 3.1, { seg: 8 })
    pb.setTransform([x, 3.1, z])
    pb.cylinder(0.18, 0.12, 0.08, { seg: 8, capTop: true })
    pb.setTransform([x, 3.55, z])
    pb.cylinder(0.04, 0.2, 0.18, { seg: 8, capTop: true })
    lamps.color = hdr('#ffcf8a', 3)
    lamps.setTransform([x, 3.3, z])
    lamps.cylinder(0.12, 0.15, 0.36, { seg: 8, capTop: true, capBottom: true })
    lanterns.push([x, 3.3, z])
  }

  // ── festoons ──
  const bulbs = [hdr('#ef4444', 3), hdr('#facc15', 3), hdr('#22c55e', 3), hdr('#60a5fa', 3)]
  festoon(pb, glow, [-2.4, 3.2, -3], [2.6, 3.2, -9.5], 0.6, bulbs, 0.4)
  festoon(pb, glow, [-3.6, 3.7, -5.5], [3.6, 3.7, -6], 0.7, [hdr('#facc15', 3), hdr('#ef4444', 3), hdr('#f8fafc', 3)], 0.42)

  // ── snowy pines ──
  for (let i = 0; i < (k.low ? 18 : 28); i++) {
    const side = i % 2 ? 1 : -1
    let x: number
    let z: number
    if (i < 14) {
      z = 1 - Math.floor(i / 2) * 2.1 - R()
      x = side * (4.6 + R() * 3 + Math.max(0, -z - 8) * 0.3)
    } else {
      x = (R() - 0.5) * 40
      z = backZ - 6 - R() * 24
      if (Math.abs(x) < 4) x += side * 4
    }
    const h = 5 + R() * 4
    const from = needles.vcount
    pine(pb, needles, R, x, z, h, lin('#3b7a55'), snowCaps)
    for (let v = from; v < needles.vcount; v++) needles.p[v * 3 + 1] += drift(x, z) - 0.1
  }

  // far snowy ridges under the moon
  const hb = new MeshBuilder()
  ridges(hb, [
    [200, 60, lin('#5d6b8a'), 2],
    [120, 34, lin('#3e4b66'), 0.7],
  ], -6)
  k.add('ridges', hb, k.props('ridges', 0), { shadows: false, receive: false })

  k.add('props', pb, k.props('props'))
  k.add('needles', needles, k.pbr('needles-tree', ctx.tex.grass, { tiling: 1, bumpiness: 0.8 }))
  k.add('snowcaps', snowCaps, k.pbr('snowcaps', opts.tex.snow, { fallback: ctx.tex.floor, tiling: 1.5, bumpiness: 0.6 }))
  k.add('lamps', lamps, k.glow('lamps', true, 0.8, { fog: true }), { shadows: false })
  const twinkle = k.glow('twinkle', false, 1, { fog: true })
  k.add('twinkle', glow, twinkle, { shadows: false })
  k.pools(lanterns.map(([x, , z]) => ({ x, z, r: 1.6 })), [1, 0.7, 0.4], 0.45)
  k.pointLight([-3.3, 3, backZ + 1.6], [1, 0.75, 0.45], 7, 1.8)
  k.pointLight([2.6, 3.2, -9.5], [1, 0.75, 0.45], 6, 1.4)

  let t = 0
  return {
    root: k.root,
    lanterns,
    setLanternGlow: (v) => k.setLanternGlow(v),
    update(dt, wind, reduced) {
      t += dt
      k.update(dt, wind, reduced)
      if (!reduced) {
        twinkle.emissiveIntensity = 0.8 + 0.25 * Math.sin(t * 3.1) + 0.15 * Math.sin(t * 7.3)
        twinkle.update()
      }
    },
    destroy: () => k.destroy(),
  }
}
