import { Stride, SOFT_PUSH } from '@/lib/games/real-action/stride'

/** Steps a second that are counted for a phone shaken `f` times a second. */
function counted(f: number, peak: number, hard?: number) {
  const s = new Stride(hard)
  for (let t = 0, ph = 0; t < 20000; t += 1000 / 60) { ph += (2 * Math.PI * f * (1 + 0.08 * Math.sin(t / 700))) / 60; s.push({ x: 0.3, y: 9.8 + peak * (Math.sin(ph) + 0.3 * Math.sin(3 * ph + 0.7)), z: 0.4 }, t) }
  return s.steps / 20
}

describe('how often an arm shakes', () => {
  it('whoever shakes faster never gets less', () => {
    for (const [peak, hard] of [[9, undefined], [20, undefined], [6, SOFT_PUSH]] as const) {
      let most = 0
      for (const f of [1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6]) { const n = counted(f, peak, hard); expect(n).toBeGreaterThan(most - 0.35); most = Math.max(most, n) }
      // It used to fall from five to three here.
      expect(counted(3.5, peak, hard)).toBeGreaterThan(5.2)
    }
  })
  it('there and back is two, as it always was, and never more than six', () => {
    expect(counted(1, 12)).toBeCloseTo(2, 0)
    expect(counted(2, 12)).toBeCloseTo(4, 0)
    expect(counted(6, 20)).toBeLessThanOrEqual(6.1)
  })
})
