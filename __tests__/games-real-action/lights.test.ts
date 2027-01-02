import { AMBER_MS, distance, FALL_STEPS, GRACE_MS, lightAt, lights, RUN_LIMIT_MS } from '@/lib/games/real-action/lights'
import { Stride, Taps } from '@/lib/games/real-action/stride'
import type { Size } from '@/lib/games/real-action/games'

describe('the lights', () => {
  it.each([0, 1, 2] as Size[])('size %p: always the same for one seed, green first, and a fair warning', (size) => {
    for (let seed = 1; seed < 60; seed++) {
      const list = lights(seed, size)
      expect(lights(seed, size)).toEqual(list)
      expect(list[0]).toEqual({ at: 0, light: 'xanh' })
      list.forEach((c, i) => {
        expect(c.light).toBe((['xanh', 'vang', 'do'] as const)[i % 3])
        const next = list[i + 1]
        if (!next) return
        const long = next.at - c.at
        if (c.light === 'xanh') expect(long).toBeGreaterThanOrEqual(1300)
        if (c.light === 'vang') expect(long).toBe(AMBER_MS)
        if (c.light === 'do') expect(long).toBeGreaterThan(GRACE_MS + 800)
      })
      expect(list[list.length - 1].at).toBeGreaterThan(RUN_LIMIT_MS - 6000)
    }
  })
  it('finds the one in force', () => {
    const list = lights(3, 0)
    expect(lightAt(list, -5)).toBe(list[0])
    expect(lightAt(list, list[1].at - 1)).toBe(list[0])
    expect(lightAt(list, list[1].at)).toBe(list[1])
    expect(lightAt(list, 1e9)).toBe(list[list.length - 1])
  })
  it('being caught costs steps, but nobody ends up behind the start', () => {
    expect(distance(20, 1)).toBe(20 - FALL_STEPS)
    expect(distance(3, 2)).toBe(0)
  })
})

describe('running on the spot', () => {
  const G = 9.81
  /** `perSecond` steps, each a push of `hard` m/s² up and down. */
  const run = (s: Stride, from: number, seconds: number, perSecond: number, hard: number) => {
    for (let t = from; t < from + seconds * 1000; t += 16) {
      const w = Math.sin((t / 1000) * perSecond * 2 * Math.PI)
      s.push({ x: hard * 0.2 * w, y: G + hard * w, z: 0.4 * w }, t)
    }
    return from + seconds * 1000
  }
  it.each([2, 3, 4])('counts %p steps a second about right', (rate) => {
    const s = new Stride()
    run(s, 1, 10, rate, 9)
    // A hard push has a way up and a way down; both feet count.
    expect(s.steps).toBeGreaterThan(rate * 9)
    expect(s.steps).toBeLessThanOrEqual(rate * 21)
    expect(s.moving).toBe(true)
  })
  it('counts an arm that swings hard without ever pausing', () => {
    const s = new Stride()
    for (let t = 1; t < 10000; t += 16) { const a = (t / 1000) * 2 * 2 * Math.PI; s.push({ x: 0.1, y: 7 + 20 * Math.sin(a), z: 6.8 + 20 * Math.cos(a) }, t) }
    expect(s.steps).toBeGreaterThan(34)
    expect(s.steps).toBeLessThan(46)
  })
  it('a hand that trembles is standing still', () => {
    const s = new Stride()
    run(s, 1, 5, 8, 0.7)
    expect(s.steps).toBe(0)
    expect(s.moving).toBe(false)
  })
  it('comes to rest before the forgiven time is over', () => {
    const s = new Stride()
    const t = run(s, 1, 4, 3, 10)
    expect(s.moving).toBe(true)
    for (let at = t; at < t + AMBER_MS + GRACE_MS; at += 16) s.push({ x: 0.1, y: G, z: 0 }, at)
    expect(s.moving).toBe(false)
  })
  it('turning the phone over slowly is not a step', () => {
    const s = new Stride()
    for (let t = 1; t < 6000; t += 16) { const a = (t / 6000) * Math.PI; s.push({ x: G * Math.sin(a), y: G * Math.cos(a), z: 0 }, t) }
    expect(s.steps).toBe(0)
  })
  it('a finger is moving only around a tap', () => {
    const f = new Taps()
    f.tap(1000); f.tap(1020); f.tap(1200)
    expect(f.steps).toBe(2)
    expect(f.moving(1250)).toBe(true)
    expect(f.moving(1400)).toBe(false)
  })
})
