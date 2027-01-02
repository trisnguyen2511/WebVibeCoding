import { Clay } from '@/components/games/ar/facets'
import { castle } from '@/components/games/ar/war-forts'
import { beam, BOARD, dusk, half, horizon, mist, terrain } from '@/components/games/ar/war-land'
import { DRESS, figures, JOINTS } from '@/components/games/ar/war-troops'
import { FIGHTERS, known, type Age } from '@/lib/games/ar/war'
import { MAPS } from '@/lib/games/ar/war-maps'

const AGES: Age[] = [0, 1, 2]
const count = (g: { attributes: Record<string, { count: number }> }) => g.attributes.position.count / 3
const sound = (g: { attributes: Record<string, { array: ArrayLike<number> }> }) => ['position', 'normal', 'color', 'hull'].every((n) => Array.from(g.attributes[n].array).every(Number.isFinite))

describe('Clay', () => {
  it('puts a line around a part: the same faces once more, turned inside out', () => {
    const g = new Clay().box(1, 1, 1, '#FF0000').geometry()
    expect(count(g)).toBe(24)
    const hull = Array.from(g.attributes.hull.array)
    expect(hull.slice(0, 36 * 3).every((v) => v === 0)).toBe(true)
    for (let i = 36; i < 72; i++) expect(Math.hypot(hull[i * 3], hull[i * 3 + 1], hull[i * 3 + 2])).toBeCloseTo(1)
  })
  it('leaves the line away where asked, and around what shines', () => {
    expect(count(new Clay().box(1, 1, 1, '#FFFFFF', 0, 0, 0, { bare: true }).geometry())).toBe(12)
    expect(count(new Clay().gem(1, '#FFFFFF', 0, 0, 0, [1, 1, 1], { lamp: true }).geometry())).toBe(20)
  })
  it.each([
    ['box', new Clay().box(1, 1, 1, '#FFFFFF', 0, -0.5, 0, { bare: true })],
    ['post', new Clay().post(0.5, 0.3, 1, 7, '#FFFFFF', 0, -0.5, 0, { bare: true })],
    ['cone', new Clay().post(0.5, 0, 1, 6, '#FFFFFF', 0, -0.4, 0, { bare: true })],
    ['gem', new Clay().gem(1, '#FFFFFF', 0, 0, 0, [1, 1, 1], { bare: true })],
    ['plate', new Clay().plate([[-1, -1], [1, -1], [1, 1], [-1, 1]], 0.4, '#FFFFFF', 0, 0, 0, { bare: true })],
    ['plate drawn the other way round', new Clay().plate([[-1, 1], [1, 1], [1, -1], [-1, -1]], 0.4, '#FFFFFF', 0, 0, 0, { bare: true })],
    ['limb', new Clay().limb([-1, 0, 0], [1, 0, 0], 0.3, 0.2, '#FFFFFF', 5, { bare: true })],
  ])('%s: every face looks outwards', (_, clay) => {
    const { position, normal } = clay.geometry().attributes
    for (let i = 0; i < position.count; i += 3) {
      const mid = [0, 1, 2].map((k) => (position.array[i * 3 + k] + position.array[i * 3 + 3 + k] + position.array[i * 3 + 6 + k]) / 3)
      expect(mid[0] * normal.getX(i) + mid[1] * normal.getY(i) + mid[2] * normal.getZ(i)).toBeGreaterThan(0)
    }
  })
})

describe('soldiers', () => {
  const armies = figures(DRESS[0])
  it.each(AGES)('age %i: everybody who can be bought can be seen', (age) => {
    expect(Object.keys(armies[age]).filter((k) => k !== 'mo').sort()).toEqual(FIGHTERS.filter((k) => known(k, age)).sort())
  })
  it('stays light enough for a phone with both armies out', () => {
    for (const army of armies) for (const [kind, model] of Object.entries(army)) {
      const all = JOINTS.reduce((n, j) => n + count(model.parts[j]), 0)
      expect([kind, all <= (['lon', 'ngua', 'xe'].includes(kind) ? 1700 : 850)]).toEqual([kind, true])
      for (const j of JOINTS) expect(sound(model.parts[j])).toBe(true)
    }
  })
  it('stands on its feet: nothing but a hoof below the ground', () => {
    for (const army of armies) for (const model of Object.values(army)) {
      for (const j of ['body', 'left', 'right'] as const) {
        model.parts[j].computeBoundingBox()
        expect(model.parts[j].boundingBox!.min.y + (j === 'body' ? 0 : model.hip)).toBeGreaterThan(-0.12)
      }
    }
  })
})

describe('castles', () => {
  it.each(AGES)('age %i: falls piece by piece, crossbow and flag coming down with it', (age) => {
    const { shape, chunks, roof, mast, tall } = castle(DRESS[1], age)
    expect(chunks.length).toBeGreaterThan(20)
    expect(chunks[chunks.length - 1].until).toBe(shape.attributes.position.count)
    chunks.slice(1).forEach((c, i) => expect(c.until).toBeGreaterThan(chunks[i].until))
    expect(sound(shape)).toBe(true)
    for (let n = 1; n < chunks.length; n++) {
      expect(roof(n + 1)).toBeGreaterThanOrEqual(roof(n))
      expect(mast(n + 1)[1]).toBeGreaterThanOrEqual(mast(n)[1])
    }
    // Still something to stand on when nearly beaten.
    expect(roof(Math.round(chunks.length * 0.35))).toBeGreaterThan(2)
    expect(mast(chunks.length)[1]).toBeGreaterThan(6)
    expect(mast(chunks.length)[1]).toBeLessThan(tall + 2)
  })
  it('never reaches further onto the field than where the fighting stops', () => {
    for (const age of AGES) {
      const { shape } = castle(DRESS[0], age)
      shape.computeBoundingBox()
      expect(shape.boundingBox!.max.x).toBeLessThan(2.3)
      expect(shape.boundingBox!.max.z).toBeLessThan(6)
    }
  })
})

describe('land', () => {
  it('has a ground for every map in every age, no larger than the board', () => {
    for (const map of MAPS) for (const age of AGES) {
      const { shape, fires } = half(map, age)
      expect(sound(shape)).toBe(true)
      expect(count(shape)).toBeLessThan(5200)
      shape.computeBoundingBox()
      expect(shape.boundingBox!.min.x).toBeGreaterThan(-BOARD.long / 2 - 0.7)
      expect(shape.boundingBox!.max.x).toBeLessThan(0.9)
      for (const [x] of fires) expect(x).toBeLessThan(0)
    }
    for (const map of MAPS) expect(sound(terrain(map, true))).toBe(true)
  })
  it('has something behind it for the night', () => {
    for (const age of AGES) {
      expect(count(horizon(age))).toBeGreaterThan(300)
      for (const g of [dusk(age), mist(age), beam()]) expect(g.attributes.color.itemSize).toBe(4)
    }
  })
})
