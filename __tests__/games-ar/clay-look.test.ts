import { boxes, splinter } from '@/components/games/ar/boxes'
import { dough, lightOn, tone } from '@/components/games/ar/dough'
import { clayBox, landing } from '@/components/games/ar/scene'
import { forgetGraphics, setGraphics } from '@/lib/games/ar/graphics'

describe('lumps of clay', () => {
  it.each([[1, undefined], [2, undefined], [3, undefined], [1, 'cau'], [2, 'tru']] as const)('%i steps, %s: closed, looking outwards, as large as asked', (steps, form) => {
    const g = boxes([[2, 1, 3, 5, 6, 7, '#FF0000', form]], 0.2, steps)
    const { position: p, normal } = g.attributes
    const index = Array.from(g.index!.array)
    const at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)]
    let volume = 0
    const edges = new Map<string, number>()
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(index[i + k]))
      const [u, v] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])]
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const mid = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3 - [5, 6, 7][k])
      const out = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2]
      expect(out).toBeGreaterThanOrEqual(-1e-9)
      volume += out / 6
      if (Math.hypot(...n) < 1e-9) continue
      for (const [q, r] of [[a, b], [b, c], [c, a]]) {
        const name = [q, r].map((o) => o.map((x) => Math.round(x * 1e4)).join()).sort().join('|')
        edges.set(name, (edges.get(name) ?? 0) + 1)
      }
    }
    expect(Array.from(edges.values()).every((n) => n === 2)).toBe(true)
    expect(volume).toBeLessThan(6)
    expect(volume).toBeGreaterThan(form ? 1.5 : 5)
    g.computeBoundingBox()
    expect(g.boundingBox!.max.toArray().map((v) => Math.round(v * 1e4) / 1e4)).toEqual([6, 6.5, 8.5])
    for (let i = 0; i < normal.count; i++) expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1)
  })
  it('stays light: a plain box has no more corners than one with hard edges', () => {
    expect(boxes([[1, 1, 1, 0, 0, 0, '#FFFFFF']], 0.1, 1).attributes.position.count).toBe(24)
    expect(splinter().index!.count / 3).toBeLessThan(100)
  })
  it('has neither black nor white, and keeps colours apart', () => {
    expect(tone('#000000').getHexString()).toBe('3a2b33')
    expect(tone('#FFFFFF').getHexString()).toBe('fff6e8')
    expect(tone('#E5484D').r).toBeGreaterThan(tone('#E5484D').g * 2)
  })
})

describe('the block of Xây Nhà', () => {
  const g = clayBox()
  const { position: p, uv } = g.attributes
  const index = Array.from(g.index!.array)
  const at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)]

  it('is closed, fills its cell and looks outwards everywhere', () => {
    const edges = new Map<string, number>()
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(index[i + k]))
      const [u, v] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])]
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      expect(n.reduce((sum, x, k) => sum + x * (a[k] + b[k] + c[k]), 0)).toBeGreaterThan(0)
      const names = [a, b, c].map((q) => q.map((x) => x.toFixed(3)).join())
      for (let k = 0; k < 3; k++) { const e = [names[k], names[(k + 1) % 3]].sort().join('|'); edges.set(e, (edges.get(e) ?? 0) + 1) }
    }
    expect(Array.from(edges.values()).every((n) => n === 2)).toBe(true)
    g.computeBoundingBox()
    expect([...g.boundingBox!.min.toArray(), ...g.boundingBox!.max.toArray()]).toEqual([-0.5, -0.5, -0.5, 0.5, 0.5, 0.5])
  })

  it('has three parts, and its pictures end where it ends', () => {
    expect(g.groups.map((x) => x.materialIndex)).toEqual([0, 1, 2])
    expect(g.groups.reduce((sum, x) => sum + x.count, 0)).toBe(index.length)
    expect(Array.from(uv.array).every((v) => v >= -1e-6 && v <= 1 + 1e-6)).toBe(true)
  })

  it('lands on its full size', () => {
    expect(landing(1)[0]).toBeCloseTo(1)
    expect(landing(1)[1]).toBeCloseTo(1)
    for (let t = 0; t <= 1; t += 0.05) expect(landing(t)[0]).toBeGreaterThan(0.2)
  })
})

test('the light is warm above and dimmer below', () => {
  const sum = (v: readonly number[]) => v[0] + v[1] + v[2]
  expect(sum(lightOn(0, 1, 0))).toBeGreaterThan(sum(lightOn(0, 0, 1)))
  expect(sum(lightOn(0, 0, 1))).toBeGreaterThan(sum(lightOn(0, -1, 0)))
})

test('every pixel gets its own light only with the finest graphics', () => {
  const kind = () => dough().customProgramCacheKey()
  expect(kind()).toBe('dough-quick')
  setGraphics('net')
  expect(kind()).toBe('dough')
  localStorage.clear()
  forgetGraphics()
})
