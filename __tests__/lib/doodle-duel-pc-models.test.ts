// Every weapon id (base + fusion) has a real 3D model spec in the PlayCanvas renderer.

import { FUSIONS, WEAPONS } from '@/lib/games/doodle-duel/weapons'
import { MODEL_BUILDERS } from '@/components/games/doodle-duel/pc/weapons/models'
import { BonePose, ItemFxCtx, Motion, cellFor } from '@/components/games/doodle-duel/pc/weapons/models/common'
import { Kit, ModelVariant, hexLinear, quadPts, starPts } from '@/components/games/doodle-duel/pc/weapons/kit'
import { builderFor } from '@/components/games/doodle-duel/pc/weapons/stand-ins'

describe('doodle-duel weapon models', () => {
  it('covers every weapon and fusion, and nothing else', () => {
    const ids = [...WEAPONS, ...FUSIONS].map((w) => w.id)
    for (const id of ids) expect(typeof MODEL_BUILDERS[id]?.build).toBe('function')
    for (const id of Object.keys(MODEL_BUILDERS)) expect(ids).toContain(id)
  })
  it('shields are flagged, summons have a creature look', () => {
    for (const w of [...WEAPONS, ...FUSIONS]) {
      const spec = MODEL_BUILDERS[w.id]
      if (w.use === 'shield') expect(spec.shield).toBe(true)
      if (w.use === 'summon') expect(typeof spec.creature).toBe('function')
    }
  })
})

describe('doodle-duel model kit helpers', () => {
  it('hexLinear converts sRGB hex to linear 0..1', () => {
    expect(hexLinear('#000000')).toEqual([0, 0, 0])
    const w = hexLinear('#ffffff')
    for (const c of w) expect(c).toBeCloseTo(1, 5)
    const mid = hexLinear('#808080')
    expect(mid[0]).toBeGreaterThan(0.2)
    expect(mid[0]).toBeLessThan(0.25)
  })
  it('starPts alternates outer / inner radius', () => {
    const pts = starPts(1, 0.5, 5)
    expect(pts.length).toBe(10)
    expect(Math.hypot(pts[0][0], pts[0][1])).toBeCloseTo(1, 5)
    expect(Math.hypot(pts[1][0], pts[1][1])).toBeCloseTo(0.5, 5)
  })
  it('quadPts samples a quadratic curve from p0 to p1', () => {
    const pts = quadPts([0, 0], [1, 2], [2, 0], 8)
    expect(pts.length).toBe(9)
    expect(pts[0]).toEqual([0, 0])
    expect(pts[8][0]).toBeCloseTo(2, 6)
    expect(pts[4][1]).toBeCloseTo(1, 6)
    expect(quadPts([0, 0], [1, 2], [2, 0], 8, true).length).toBe(8)
  })
  it('cellFor picks metal cells for metals and rough cells for matte stuff', () => {
    expect(['metal', 'chrome', 'brushed']).toContain(cellFor(0.3, 1))
    expect(cellFor(0.9, 0)).toBe('rough')
    expect(cellFor(0.1, 0)).toBe('lacquer')
  })
})

describe('doodle-duel weapon models build', () => {
  const variants: ModelVariant[] = ['held', 'ghost', 'flying', 'spark', 'frame', 'creature']
  it('every id × variant builds finite, non-empty geometry with valid indices', () => {
    const problems: string[] = []
    for (const w of [...WEAPONS, ...FUSIONS]) {
      const spec = MODEL_BUILDERS[w.id]
      for (const v of variants) {
        const r = spec.shield ? (w.shield?.radius ?? 0.5) : 1
        const k = new Kit(v, r, v === 'creature' && !!spec.rig)
        builderFor(spec, v)(k)
        const mb = k.opaque
        const bad: string[] = []
        if (mb.vcount === 0) bad.push('empty')
        if (!mb.p.every(Number.isFinite) || !mb.n.every(Number.isFinite)) bad.push('NaN')
        if (mb.idx.some((i) => i >= mb.vcount) || k.glass.idx.some((i) => i >= k.glass.vcount)) bad.push('index')
        problems.push(...bad.map((b) => `${w.id}/${v}: ${b}`))
      }
    }
    expect(problems).toEqual([])
  })
})

describe('doodle-duel weapon model FX and rigs', () => {
  class MockFx implements ItemFxCtx {
    t = 0
    variant: ModelVariant = 'held'
    charge = 0.6
    snapAt = 0
    now = 200
    still = false
    calls = 0
    bad = 0
    private count(...v: number[]) {
      this.calls++
      if (!v.every(Number.isFinite)) this.bad++
    }
    glow(x: number, y: number, z: number, s: number, r: number, g: number, b: number) {
      this.count(x, y, z, s, r, g, b)
    }
    star(x: number, y: number, z: number, s: number, r: number, g: number, b: number) {
      this.count(x, y, z, s, r, g, b)
    }
    line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, r: number, g: number, b: number) {
      this.count(ax, ay, az, bx, by, bz, w, r, g, b)
    }
    puff(x: number, y: number, z: number, s: number, r: number, g: number, b: number) {
      this.count(x, y, z, s, r, g, b)
    }
  }
  it('every FX hook runs on a class-based context (no spread copies) with finite output', () => {
    const variants: ModelVariant[] = ['held', 'ghost', 'flying', 'creature']
    const problems: string[] = []
    for (const w of [...WEAPONS, ...FUSIONS]) {
      const spec = MODEL_BUILDERS[w.id]
      for (const v of variants) {
        const f = new MockFx()
        f.variant = v
        for (const t of [0, 0.37, 1.9]) {
          f.t = t
          try {
            spec.fx?.(f)
            const m: Motion = { rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }
            spec.motion?.(t, v, m)
            if (![m.rx, m.ry, m.rz, m.sx, m.sy, m.sz].every(Number.isFinite)) problems.push(`${w.id}/${v}: NaN motion`)
          } catch (e) {
            problems.push(`${w.id}/${v}: ${(e as Error).message}`)
          }
        }
        if (f.bad) problems.push(`${w.id}/${v}: NaN fx`)
      }
    }
    expect(problems).toEqual([])
  })
  it('rig poses are finite for every bone', () => {
    const out: BonePose = { p: [0, 0, 0], r: [0, 0, 0] }
    for (const spec of Object.values(MODEL_BUILDERS)) {
      if (!spec.rig) continue
      for (let i = 0; i < spec.rig.pivots.length; i++) {
        spec.rig.pose(0.8, i, out)
        expect([...out.p, ...out.r].every(Number.isFinite)).toBe(true)
      }
    }
  })
})
