import { botMove } from '@/lib/games/real-action/bots'
import { HANG_MS, packWalk, readWalk, Walker, WIRE_LIMIT_MS, WIRE_M, windOf } from '@/lib/games/real-action/balance'
import type { Size } from '@/lib/games/real-action/games'

const SIZES: readonly Size[] = [0, 1, 2]
/** Somebody who sees the lean a moment late and holds against it `gain` times as far. */
function cross(w: Walker, size: Size, gain: number, late = 260) {
  const seen: number[] = []
  let ms = 0
  for (; ms < WIRE_LIMIT_MS && w.metres < WIRE_M[size]; ms += 65) { seen.push(w.tilt); w.tick(ms, -gain * (seen[seen.length - 1 - Math.round(late / 65)] ?? 0)) }
  return ms
}

describe('Đi Dây', () => {
  it('whoever holds against it gets across, whoever lets go falls and falls', () => {
    for (const size of SIZES) for (let seed = 0; seed < 12; seed++) {
      const good = new Walker(seed, size), time = cross(good, size, 1.5)
      expect(good.falls).toBeLessThan(3)
      expect(time).toBeLessThan(45000)
      const lazy = new Walker(seed, size)
      expect(cross(lazy, size, 0)).toBeGreaterThan(time)
      expect(lazy.falls).toBeGreaterThan(1)
      // Leaning the same way as it falls is no help either.
      expect(cross(new Walker(seed, size), size, -1)).toBeGreaterThan(time)
    }
  })
  it('hangs for a while after a fall, goes no further meanwhile, and begins upright again', () => {
    const w = new Walker(1, 1)
    let ms = 0
    while (!w.tick(ms, 1)) ms += 20
    const { metres } = w
    expect([w.falls, w.hangs(ms), w.tilt]).toEqual([1, true, 0])
    w.tick(ms + HANG_MS - 50, 1)
    w.tick(ms + HANG_MS - 30, 1)
    expect(w.metres).toBe(metres)
    for (let t = ms + HANG_MS - 30; t < ms + HANG_MS + 400; t += 60) w.tick(t, 0)
    expect(w.metres).toBeGreaterThan(metres)
    expect(w.falls).toBe(1)
  })
  it('does not depend on how often the phone asks', () => {
    const a = new Walker(3, 1), b = new Walker(3, 1)
    for (let t = 0; t <= 3000; t += 20) a.tick(t, 0.1)
    for (let t = 0; t <= 3000; t += 100) b.tick(t, 0.1)
    expect(b.tilt).toBeCloseTo(a.tilt, 5)
    expect(b.metres).toBeCloseTo(a.metres, 5)
  })
  it('the same wind for everybody, and never stronger than the pole', () => {
    for (const size of SIZES) for (let seed = 0; seed < 30; seed++) { const one = windOf(seed, size), two = windOf(seed, size); for (let t = 0; t < 30000; t += 700) { expect(one(t)).toBe(two(t)); expect(Math.abs(one(t))).toBeLessThan(1) } }
  })
  it('a child falls less', () => {
    const falls = (ease: number) => { let n = 0; for (let seed = 0; seed < 20; seed++) { const w = new Walker(seed, 2, ease); cross(w, 2, 0.7, 320); n += w.falls } return n }
    expect(falls(0.65)).toBeLessThan(falls(1) / 2)
  })
  it('a reloaded phone goes on where it was', () => {
    const w = new Walker(3, 1, 1, 12, 2, 20000)
    w.tick(20060, 0)
    expect(w.falls).toBe(2)
    expect(w.metres).toBeGreaterThan(12)
    expect(w.metres).toBeLessThan(12.2)
  })
  it('the lean survives the journey', () => {
    for (const falls of [0, 3]) for (const tilt of [-1, -0.4, 0, 0.7, 1]) { const got = readWalk(packWalk({ falls, hangs: false, tilt })); expect([got.falls, got.hangs]).toEqual([falls, false]); expect(got.tilt).toBeCloseTo(tilt, 1) }
    expect(readWalk(packWalk({ falls: 4, hangs: true, tilt: 0.9 }))).toEqual({ falls: 4, hangs: true, tilt: 0 })
  })
  it('a better bot is across sooner', () => {
    const time = (skill: number) => { let sum = 0; for (let luck = 0; luck < 30; luck++) for (let t = 0; t < WIRE_LIMIT_MS; t += 250) { if (botMove({ game: 'di-day', size: 1, luck, goal: WIRE_M[1], lamps: [], cue: { bees: [], pot: 0 }, birds: 0, line: 0 }, skill, luck, t).ms !== null) break; sum += 250 } return sum / 30 }
    expect(time(0.9)).toBeLessThan(time(0.5))
    expect(time(0.5)).toBeLessThan(time(0.1))
  })
})
