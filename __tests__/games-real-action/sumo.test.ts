import { scoreText, type Size } from '@/lib/games/real-action/games'
import { Arena, BALL, botTilt, calmed, DOWN_MS, packTilt, Pitch, readSumo, readTilt, SAFE_MS, sumoMs, sumoScore, type Pilot } from '@/lib/games/real-action/sumo'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
const pilot = (id: string, x = 0, y = 0, more: Partial<Pilot> = {}): Pilot => ({ id, here: true, kid: false, x, y, ...more })
function run(a: Arena, pilots: readonly Pilot[], from: number, to: number) { for (let ms = from; ms <= to; ms += 16) a.tick(ms, pilots) }

describe('Húc Văng', () => {
  it('tilting rolls that way, a still hand stays where it is', () => {
    const a = new Arena(1, 0)
    run(a, [pilot('an', 0, -1), pilot('bi')], 0, 600)
    const [an, bi] = a.balls
    expect(an.y).toBeLessThan(-0.15)
    expect(Math.abs(an.vx)).toBeLessThan(0.01)
    expect([bi.x, bi.y]).toEqual([expect.closeTo(0.55), expect.closeTo(0)])
  })
  it('nobody can go faster by pushing into a corner of the sensor', () => {
    const a = new Arena(1, 0), b = new Arena(1, 0)
    run(a, [pilot('an', 1, 0)], 0, 500)
    run(b, [pilot('an', 1, 1)], 0, 500)
    expect(Math.hypot(b.balls[0].vx, b.balls[0].vy)).toBeCloseTo(a.balls[0].vx)
  })
  it('over the edge is a fall, and one is back with a shield', () => {
    const a = new Arena(1, 0)
    let ms = 0
    for (; !a.balls[0]?.falls && ms < 9000; ms += 16) a.tick(ms, [pilot('an', -1)])
    expect(a.balls[0]).toMatchObject({ falls: 1, knocks: 0 })
    run(a, [pilot('an')], ms, ms + DOWN_MS + 100)
    expect(a.balls[0].out).toBeNull()
    expect(a.balls[0].safe).toBeGreaterThan(ms + SAFE_MS)
    expect(Math.hypot(a.balls[0].x, a.balls[0].y)).toBeLessThan(0.5)
  })
  it('the one who bumped gets the credit, and nobody sticks inside anybody', () => {
    const a = new Arena(1, 2)
    for (let ms = 0; ms < 9000 && !a.ball('bi')?.falls; ms += 16) {
      a.tick(ms, [pilot('an', 1), pilot('bi')])
      const [p, q] = a.balls
      if (p.out === null && q.out === null) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(BALL * 2 - 0.02)
    }
    expect(a.ball('bi')?.falls).toBe(1)
    expect(a.ball('an')?.knocks).toBe(1)
    expect(a.ball('an')?.bumps).toBeLessThan(12)
  })
  it('a child is harder to push', () => {
    const speed = (kid: boolean) => { const a = new Arena(1, 1); for (let ms = 0; ms < 3000 && !a.ball('bi')?.bumps; ms += 16) a.tick(ms, [pilot('an', 1), pilot('bi', 0, 0, { kid })]); return a.ball('bi')?.vx ?? 0 }
    expect(speed(true)).toBeGreaterThan(0)
    expect(speed(true)).toBeLessThan(speed(false) * 0.85)
  })
  it('whoever has gone stays below', () => {
    const a = new Arena(1, 0)
    run(a, [pilot('an', -1), pilot('bi')], 0, 1700)
    expect(a.ball('an')?.out).not.toBeNull()
    run(a, [pilot('an', 0, 0, { here: false }), pilot('bi')], 1700, 9000)
    expect(a.ball('an')?.out).not.toBeNull()
  })
  it('the floor gets smaller, a TV that slept does not run wild', () => {
    for (const size of SIZES) {
      const a = new Arena(1, size)
      expect(a.floor(0)).toBe(1)
      expect(a.floor(sumoMs(size))).toBeLessThan(0.95)
      expect(a.floor(sumoMs(size))).toBeGreaterThan(BALL * 4)
    }
    const a = new Arena(1, 0)
    a.tick(0, [pilot('an', -1)])
    a.tick(30000, [pilot('an', -1)])
    expect(a.balls[0].falls).toBe(0)
  })
  it('bots bump each other off, and a good one falls less', () => {
    for (const size of SIZES) {
      const falls = [0, 0, 0]
      for (let seed = 0; seed < 12; seed++) {
        const a = new Arena(seed, size), skills = [0.9, 0.5, 0.1]
        for (let ms = 0; ms < sumoMs(size); ms += 32) a.tick(ms, skills.map((s, i) => pilot(`bot-${i}`, botTilt(a, `bot-${i}`, s, ms).x, botTilt(a, `bot-${i}`, s, ms).y)))
        a.balls.forEach((b, i) => { falls[i] += b.falls })
      }
      expect(falls[0]).toBeLessThan(falls[2])
      expect(falls[2]).toBeGreaterThan(8)
      expect(falls[2]).toBeLessThan(12 * 14)
    }
  })
  it('falls count first, then whom one threw off', () => {
    expect(sumoScore(1, 9)).toBeLessThan(sumoScore(2, 0) + 1)
    expect(sumoScore(1, 3)).toBeLessThan(sumoScore(1, 2))
    expect(readSumo(sumoScore(3, 2))).toEqual({ falls: 3, knocks: 2 })
    expect([scoreText('huc-vang', sumoScore(0, 0)), scoreText('huc-vang', sumoScore(2, 3))]).toEqual(['không văng lần nào', 'văng 2 lần, húc văng 3'])
  })
  it('the tilt survives the trip, in both directions', () => {
    for (const [x, y] of [[0, 0], [-1, 1], [0.5, -0.25], [1, -1]]) { const r = readTilt(packTilt(x, y)); expect(r.x).toBeCloseTo(x, 1); expect(r.y).toBeCloseTo(y, 1) }
    expect(packTilt(1, 1)).toBeLessThanOrEqual(9898)
    expect(readTilt(packTilt(0, 0))).toEqual({ x: 0, y: 0 })
  })
  it('away from oneself is up the picture, on Android and on an iPhone', () => {
    for (const sign of [1, -1]) {
      const p = new Pitch(), at = (deg: number, t: number) => { const a = (deg * Math.PI) / 180; for (let i = 0; i < 40; i++) p.push({ x: 0, y: sign * 9.8 * Math.sin(a), z: sign * 9.8 * Math.cos(a) }, t + i * 16) }
      at(45, 0)
      p.level()
      expect(p.tilt).toBeCloseTo(0)
      at(15, 1000)
      expect(p.tilt).toBe(-1)
      at(80, 2000)
      expect(p.tilt).toBe(1)
      // Started flat on the table: there still is a way to go in both directions.
      at(2, 3000)
      p.level()
      expect(p.tilt).toBeLessThan(-0.5)
    }
    expect([calmed(0.05), calmed(1), calmed(-1)]).toEqual([0, 1, -1])
  })
  it('alone one gets company, and the evening ends with a rank', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (more: Partial<PhoneSays>) => show.hear({ t: 'phone', id: 'an', name: 'an', step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: packTilt(0, 0), ms: null, wish: null, ...more }, now)
    say({})
    say({ wish: { n: 1, what: { k: 'play', game: 'huc-vang', size: 1 } } })
    expect(show.racers).toHaveLength(3)
    for (let i = 0; i < 9000 && show.phase !== 'board'; i++) { show.tick(now += 20); say({}) }
    expect(show.phase).toBe('board')
    expect(show.racers.every((p) => p.rank > 0 && p.times.length === 1)).toBe(true)
    expect(show.racers.reduce((sum, p) => sum + p.turns, 0)).toBeGreaterThan(0)
  })
})
