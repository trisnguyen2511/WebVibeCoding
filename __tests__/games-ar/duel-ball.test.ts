/** @jest-environment node */
import { ANIMALS, BALL, Duel, GAME, IDLE, seeded, SHEET, STEP, teamOf, type Animal, type Input } from '@/lib/games/ar/duel'
import { DuelBot } from '@/lib/games/ar/duel-bot'

const go = (d: Duel, seconds: number, a: Input = IDLE, b: Input = IDLE) => { for (let t = 0; t < seconds; t += STEP) d.step([a, b]) }
const match = () => new Duel(['tho', 'tho'], null, 'bong')

test('a blow sends the ball the way one looks, a gathered one further', () => {
  const far = (hold: number) => {
    const d = match()
    d.fighters[1].x = 9
    Object.assign(d.fighters[0], { x: 0, z: 9, face: -Math.PI / 2 })
    d.ball = { x: 0, z: 6.5, vx: 0, vz: 0 }
    go(d, hold, { ...IDLE, hit: true })
    go(d, 0.4)
    return -d.ball.vz
  }
  expect(far(0.05)).toBeGreaterThan(8)
  expect(far(1)).toBeGreaterThan(1.5 * far(0.05))
})

test('a goal counts for the other end, then everybody is back in place', () => {
  const d = match()
  d.ball = { x: 1, z: -SHEET.z + 2, vx: 0, vz: -30 }
  go(d, 0.3)
  expect(d.score).toEqual([1, 0])
  expect(d.events.map((e) => e.what)).toContain('goal')
  go(d, 0.5)
  expect(d.score).toEqual([1, 0])
  go(d, GAME.pause)
  expect(d.ball).toMatchObject({ x: 0, z: 0 })
  expect(d.fighters[0]).toMatchObject({ x: 0, z: 6 })
})

test('beside the goal it bounces, and never stays by the fence', () => {
  const d = match()
  Object.assign(d.fighters[0], { x: -9, z: 13 })
  Object.assign(d.fighters[1], { x: -9, z: 9 })
  d.ball = { x: SHEET.x - 2, z: -SHEET.z + 2, vx: 20, vz: -20 }
  go(d, 4)
  expect(d.score).toEqual([0, 0])
  expect(Math.abs(d.ball!.x)).toBeLessThan(SHEET.x - BALL.size - 1)
  expect(Math.abs(d.ball!.z)).toBeLessThan(SHEET.z - BALL.size - 1)
})

test('nobody falls off, nobody hits a mate, and nothing is torn', () => {
  const d = new Duel(['ech', 'ech', 'ech', 'ech'], null, 'bong')
  Object.assign(d.fighters[0], { x: 0, z: 9, face: 0 })
  Object.assign(d.fighters[2], { x: 2.6, z: 9 })
  for (let i = 0; i < 40; i++) d.step([{ ...IDLE, hit: i < 4 }])
  expect(d.fighters[2].hurt).toBe(0)
  for (let i = 0; i < 60 * 60; i++) d.step([{ x: 1, z: 0, hit: false, dash: i % 70 < 5 }])
  expect(d.fighters[0].doing).not.toBe('fall')
  expect(d.fighters[0].x).toBeLessThanOrEqual(SHEET.x)
  expect(d.tears).toBe(0)
})

test('five goals win for the whole team; level at the end, the next goal decides; not for ever', () => {
  const d = new Duel(['tho', 'gau', 'ech', 'rong'], null, 'bong')
  d.score = [0, GAME.goals - 1]
  d.ball = { x: 0, z: SHEET.z - 1, vx: 0, vz: 30 }
  d.step([])
  go(d, 0.2)
  expect([0, 1, 2, 3].map((i) => d.wins(i))).toEqual([false, true, false, true])
  const e = match()
  e.time = GAME.lasts + 1
  go(e, 1)
  expect(e.winner).toBeNull()
  e.time = GAME.most
  e.step([])
  expect(e.winner).toBe('draw')
})

function play(levels: number[], seed: number, animals: readonly Animal[] = ANIMALS) {
  const rnd = seeded(seed)
  const d = new Duel(levels.map((_, i) => animals[(i + seed) % animals.length]), rnd, 'bong')
  const bots = levels.map((l, i) => new DuelBot(i, l, rnd))
  while (d.winner === null) d.step(bots.map((b) => b.steer(d, STEP)))
  return d
}
test('machines score, and the better ones win', () => {
  const games = Array.from({ length: 16 }, (_, i) => (i % 2 ? play([2, 0], i) : play([0, 2], i)))
  const strong = games.filter((d, i) => d.wins(i % 2 ? 0 : 1)).length
  expect(strong).toBeGreaterThanOrEqual(12)
  expect(games.every((d) => d.score[0] + d.score[1] > 0)).toBe(true)
  const both = play([1, 1, 1, 1], 3)
  expect(both.winner).not.toBeNull()
  expect(teamOf(2)).toBe(0)
})
if (process.env.LOOK) test('numbers', () => {
  const say: string[] = []
  for (const [name, l] of Object.entries({ 'de-de': [0, 0], 'vua-vua': [1, 1], 'kho-kho': [2, 2], 'vua-de': [1, 0], 'kho-vua': [2, 1], 'vua 2-2': [1, 1, 1, 1] })) {
    const g = Array.from({ length: 30 }, (_, i) => play(l, i + 50))
    say.push(`${name}: team 0 wins ${g.filter((d) => d.winner === 0).length}, 1 wins ${g.filter((d) => d.winner === 1).length}, draw ${g.filter((d) => d.winner === 'draw').length}; ${(g.reduce((n, d) => n + d.time, 0) / 30).toFixed(0)} s; goals ${(g.reduce((n, d) => n + d.score[0] + d.score[1], 0) / 30).toFixed(1)}`)
  }
  for (const a of ANIMALS) for (const b of ANIMALS) if (a < b) {
    const g = Array.from({ length: 24 }, (_, i) => play([1, 1], i * 2, i % 2 ? [a, b] : [a, b]))
    say.push(`${a} - ${b}: ${g.filter((d) => d.winner === 0).length} - ${g.filter((d) => d.winner === 1).length}`)
  }
  process.stdout.write(say.join('\n'))
})
