/** @jest-environment node */
import { ANIMALS, Duel, farOf, GOODS, GROUNDS, IDLE, LIVES, pushOf, seeded, SHEET, STEP, TEAR, WIND, windAt, type Input } from '@/lib/games/ar/duel'
import { DuelBot, SKILLS, skillAt } from '@/lib/games/ar/duel-bot'

const go = (d: Duel, seconds: number, a: Input = IDLE, b: Input = IDLE) => { for (let t = 0; t < seconds; t += STEP) d.step([a, b]) }
const hit = { ...IDLE, hit: true }
/** Two nose to nose in the middle, the first looking at the second. */
function close(hurt = 0) {
  const d = new Duel(['ech', 'ech'], null)
  Object.assign(d.fighters[0], { x: -1.4, z: 0, face: 0 })
  Object.assign(d.fighters[1], { x: 1.4, z: 0, face: Math.PI, hurt })
  return d
}
/** A short tap. */
const tap = (d: Duel) => { go(d, 0.05, hit); go(d, 0.6) }

test('walks where the stick points, and looks there', () => {
  const d = new Duel(['tho', 'gau'], null)
  go(d, 0.5, { ...IDLE, x: 1 }, { ...IDLE, x: 1 })
  expect(d.fighters[0].x).toBeGreaterThan(d.fighters[1].x)
  expect(d.fighters[1].x).toBeGreaterThan(2)
  expect(Math.abs(d.fighters[0].face)).toBeLessThan(0.1)
})

test('a tap hurts and pushes; the more hurt, the further', () => {
  const [a, b] = [close(), close(80)]
  tap(a)
  tap(b)
  expect(a.fighters[1].hurt).toBeGreaterThan(5)
  expect(a.fighters[1].x).toBeGreaterThan(3)
  expect(b.fighters[1].x - 1.4).toBeGreaterThan(3 * (a.fighters[1].x - 1.4))
  expect(farOf(pushOf('ech', 'ech', 80))).toBeGreaterThan(3 * farOf(pushOf('ech', 'ech', 0)))
})

test('gathering strength makes a blow much harder, and slows the walk', () => {
  const [tapped, held] = [close(), close()]
  tap(tapped)
  go(held, 1, hit)
  expect(held.fighters[0].charge).toBe(1)
  go(held, 0.6)
  expect(held.fighters[1].x - 1.4).toBeGreaterThan(1.8 * (tapped.fighters[1].x - 1.4))
  expect(held.fighters[1].hurt).toBeGreaterThan(1.8 * tapped.fighters[1].hurt)
})

test('a cat has its strength together sooner than anybody else', () => {
  const after = (animal: 'tho' | 'meo') => {
    const d = new Duel([animal, 'gau'], seeded(1))
    for (let t = 0; t < 0.5; t += STEP) d.step([{ ...IDLE, hit: true }, IDLE])
    return d.fighters[0].charge
  }
  expect(after('meo')).toBeGreaterThan(after('tho') * 1.5)
})
test('behind the back is out of reach, and a dash slips through a blow', () => {
  const d = close()
  d.fighters[0].face = Math.PI
  tap(d)
  expect(d.fighters[1].hurt).toBe(0)
  const e = close()
  go(e, 0.05, hit)
  go(e, 0.4, IDLE, { x: 0, z: 1, hit: false, dash: true })
  expect(e.fighters[1].hurt).toBe(0)
  expect(e.fighters[1].z).toBeGreaterThan(3)
})

test('over the edge costs a life, comes back fresh, and the last one left wins', () => {
  const d = close()
  for (let life = 1; life <= LIVES; life++) {
    Object.assign(d.fighters[1], { x: SHEET.x - 0.3, z: 0, hurt: 100, safe: 0 })
    Object.assign(d.fighters[0], { x: SHEET.x - 2.6, z: 0, face: 0 })
    tap(d)
    go(d, 1)
    expect(d.fighters[1].lives).toBe(LIVES - life)
    expect(d.fighters[0].out).toBe(life)
    if (life < LIVES) expect(d.fighters[1]).toMatchObject({ hurt: 0, doing: 'free' })
  }
  expect(d.winner).toBe(0)
  expect(d.fighters.map((f) => f.place)).toEqual([1, 2])
})

test('nobody walks over the edge, but a dash may go too far, and a torn strip takes along who stands on it', () => {
  const right = { ...IDLE, x: 1 }
  const d = new Duel(['tho', 'gau'], null)
  go(d, 3, right)
  expect(d.fighters[0]).toMatchObject({ doing: 'free', x: SHEET.x })
  go(d, 0.3, { ...right, dash: true })
  expect(d.fighters[0].doing).toBe('fall')
  const e = new Duel(['tho', 'gau'], null)
  e.time = TEAR.first - 0.01
  e.fighters[0].x = SHEET.x - 0.2
  go(e, 0.05)
  expect(e.fighters[0].doing).toBe('fall')
})

test('whoever has just come back cannot be hit', () => {
  const d = close(50)
  d.fighters[1].safe = 1
  tap(d)
  expect(d.fighters[1].hurt).toBe(50)
})

test('the sheet is torn smaller and smaller, but never to nothing', () => {
  const d = new Duel(['tho', 'gau'], null)
  go(d, TEAR.first + 0.1)
  expect(d.half().x).toBeCloseTo(SHEET.x - TEAR.x)
  expect(d.events.some((e) => e.what === 'tear')).toBe(true)
  go(d, TEAR.every * 12)
  expect(d.half()).toEqual({ x: TEAR.leastX, z: TEAR.leastZ })
})

test('things: glue holds, a rubber hits harder once, tape heals, a fan blows everybody away', () => {
  const give = (d: Duel, what: keyof typeof GOODS) => { d.things = [{ id: 99, what, x: d.fighters[0].x, z: 0, at: d.time - 1 }]; go(d, STEP) }
  const plain = close(); tap(plain)
  const moved = plain.fighters[1].x - 1.4
  const rubber = close(); give(rubber, 'tay'); tap(rubber)
  expect(rubber.fighters[1].x - 1.4).toBeGreaterThan(moved * 1.8)
  expect(rubber.fighters[0].has).toBeNull()
  const glue = close(); glue.fighters[1].has = 'keo'; glue.fighters[1].left = 5; tap(glue)
  expect(glue.fighters[1].x - 1.4).toBeLessThan(moved * 0.5)
  const tape = close(); tape.fighters[0].hurt = 60; give(tape, 'bang')
  expect(tape.fighters[0].hurt).toBe(20)
  const fan = close(); give(fan, 'quat'); go(fan, 0.5)
  expect(fan.fighters[1].x).toBeGreaterThan(5)
})

test('goes on the same way from what was saved', () => {
  const d = new Duel(['tho', 'gau'], seeded(3))
  const bots = [0, 1].map((i) => new DuelBot(i, 'vua', seeded(i + 1)))
  for (let i = 0; i < 400; i++) d.step(bots.map((b) => b.steer(d, STEP)))
  const copy = new Duel(['tho', 'gau'], null)
  copy.load(JSON.parse(JSON.stringify(d.save())))
  const inputs = [{ x: 1, z: 0, hit: true, dash: false }, { x: 0, z: 1, hit: false, dash: false }]
  for (let i = 0; i < 60; i++) { d.step(inputs); copy.step(inputs) }
  expect(copy.fighters).toEqual(d.fighters)
})

test('a fight between machines always ends, for any animals', () => {
  for (let s = 0; s < 12; s++) {
    const r = seeded(s)
    const d = new Duel(ANIMALS.slice(0, 2 + (s % 3)), r)
    const bots = d.fighters.map((f) => new DuelBot(f.id, 'vua', r))
    while (d.winner === null && d.time < 240) d.step(bots.map((b) => b.steer(d, STEP)))
    expect(d.winner).not.toBeNull()
    expect(d.time).toBeGreaterThan(8)
  }
})

describe('sheets that join in', () => {
  const alone = (ground: 'thuong' | 'dau' | 'gio' | 'mua') => { const d = new Duel(['tho', 'tho'], seeded(1), 'danh', ground); Object.assign(d.fighters[0], { x: 0, z: 0 }); Object.assign(d.fighters[1], { x: 9, z: -13 }); return d }
  const stand = { x: 0, z: 0, hit: false, dash: false }
  test('on oil one goes on sliding, and is knocked further', () => {
    const [dry, oil] = (['thuong', 'dau'] as const).map((g) => {
      const d = alone(g)
      for (let i = 0; i < 40; i++) d.step([{ ...stand, x: 1 }, stand])
      const from = d.fighters[0].x
      for (let i = 0; i < 60; i++) d.step([stand, stand])
      return d.fighters[0].x - from
    })
    expect(oil).toBeGreaterThan(dry * 2)
  })
  test('the wind carries who stands still, turns round, and leaves a pause; it never blows one over the edge', () => {
    const d = alone('gio')
    for (let t = 0; t < WIND.every; t += STEP) d.step([stand, stand])
    expect(d.fighters[0].x).toBeGreaterThan(8)
    expect(windAt('gio', 0.5)).toEqual({ x: 0, z: 0 })
    expect(windAt('gio', 5).x).toBe(1)
    expect(windAt('gio', 5 + 2 * WIND.every).x).toBe(-1)
    expect(windAt('thuong', 5)).toEqual({ x: 0, z: 0 })
    for (let t = 0; t < 20; t += STEP) d.step([stand, stand])
    expect(d.fighters.map((f) => f.lives)).toEqual([LIVES, LIVES])
  })
  test('in the rain there is always something about', () => {
    const d = alone('mua')
    for (let t = 0; t < 14; t += STEP) d.step([stand, stand])
    expect(d.things.length).toBeGreaterThan(2)
  })
  test('a fight between machines ends on every sheet, and not by walking off it', () => {
    for (const ground of GROUNDS) {
      let [outs, by] = [0, 0]
      for (let s = 0; s < 8; s++) {
        const r = seeded(s + 9)
        const d = new Duel([ANIMALS[s % 4], ANIMALS[(s + 1) % 4]], r, 'danh', ground)
        const bots = d.fighters.map((f) => new DuelBot(f.id, 'vua', r))
        while (d.winner === null && d.time < 240) d.step(bots.map((b) => b.steer(d, STEP)))
        expect(d.winner).not.toBeNull()
        outs += d.fighters.reduce((n, f) => n + LIVES - f.lives, 0)
        by += d.fighters.reduce((n, f) => n + f.out, 0)
      }
      expect(by / outs).toBeGreaterThan(0.7)
    }
  })
})

test('a level between two others is between them', () => {
  expect(skillAt(0)).toEqual(SKILLS.de)
  expect(skillAt(2).think).toBeCloseTo(SKILLS.kho.think)
  expect(skillAt(0.5).edge).toBeCloseTo((SKILLS.de.edge + SKILLS.vua.edge) / 2)
  expect(skillAt(-0.5).dodge).toBeGreaterThanOrEqual(0)
})

test('the harder machine wins most fights', () => {
  let won = 0
  for (let s = 0; s < 20; s++) {
    const r = seeded(s + 50)
    const d = new Duel(['ech', 'ech'], r)
    const bots = [new DuelBot(0, 'kho', r), new DuelBot(1, 'de', r)]
    while (d.winner === null && d.time < 240) d.step(bots.map((b) => b.steer(d, STEP)))
    if (d.winner === 0) won++
  }
  expect(won).toBeGreaterThan(16)
})
