import { Angler, castOf, FISH_GOAL, fishOf, floatAt, LOST_MS, windowOf, type Line } from '@/lib/games/real-action/fishing'
import type { Size } from '@/lib/games/real-action/games'

/** Somebody who strikes when `when` says so and winds `rate` turns a second while there is a fish. */
function fish(size: Size, when: (line: Line, since: number) => boolean, rate = 2.5, seed = 4) {
  const a = new Angler(seed, size), seen: Line[] = []
  let swings = 0, turns = 0, since = 0
  for (let ms = 0; ms < 120000 && a.ms === null; ms += 50) {
    const before = a.line
    if (when(a.line, ms - since)) swings++
    if (a.line === 'reel') turns += rate * 0.05
    a.tick(ms, swings, turns)
    if (a.line !== before) { since = ms; seen.push(a.line) }
  }
  return { a, seen }
}
const quick = (line: Line, since: number) => line === 'bite' && since >= 250

describe('Câu Cá', () => {
  it.each([0, 1, 2] as const)('size %p: who strikes at the bite and winds gets every fish', (size) => {
    const { a, seen } = fish(size, quick)
    expect(a.caught).toBe(FISH_GOAL[size])
    expect(a.ms).toBeGreaterThan(8000)
    expect(a.ms).toBeLessThan(60000)
    expect(seen).not.toContain('early')
    expect(seen).not.toContain('gone')
  })
  it('striking all the time catches nothing', () => {
    let n = 0
    const { a, seen } = fish(2, () => n++ % 8 === 0)
    expect(a.caught).toBeLessThan(FISH_GOAL[2])
    expect(seen).toContain('early')
  })
  it('a nibble is no bite, and who sleeps loses the fish but gets the same one again', () => {
    const { a, seen } = fish(1, () => false)
    expect(a.caught).toBe(0)
    expect(seen.filter((l) => l === 'gone').length).toBeGreaterThan(5)
    const b = new Angler(4, 1)
    b.tick(0, 0, 0)
    b.tick(700, 1, 0)
    expect(b.line).toBe('early')
    b.tick(700 + LOST_MS, 1, 0)
    expect(b.line).toBe('wait')
  })
  it('the swing that is left over from winding does not frighten the next fish', () => {
    const a = new Angler(4, 0)
    a.tick(0, 0, 0)
    a.tick(300, 1, 0)
    expect(a.line).toBe('wait')
  })
  it('progress only goes forward, and is whole only when the fish is up', () => {
    const a = new Angler(4, 0), { bite } = castOf(4, 0, 0, 0)
    a.tick(bite + 100, 1, 0)
    expect(a.line).toBe('reel')
    a.tick(bite + 200, 1, 1)
    const part = a.done
    expect(part).toBeGreaterThan(0)
    a.tick(bite + 300, 1, 0.5)
    expect(a.done).toBe(part)
    a.tick(bite + 400, 1, fishOf(4, 0, 0).turns)
    expect([a.done, a.line]).toEqual([1, 'land'])
  })
  it('nibbles end well before the bite, for many seeds', () => {
    for (let seed = 1; seed < 300; seed++) for (const size of [0, 1, 2] as const) {
      const cast = castOf(seed, size, seed % 5, seed % 3)
      for (const n of cast.nibbles) expect(n + 380).toBeLessThan(cast.bite - 300)
      expect(floatAt(cast, cast.bite)).toBe('bite')
      expect(windowOf(size)).toBeGreaterThan(900)
    }
  })
})
