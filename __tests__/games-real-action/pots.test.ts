import { ASLEEP_MS, BEE_MS, cueOf, EARLY_MS, hanging, HUMAN_MS, judge, POT_MS, POT_ROUNDS } from '@/lib/games/real-action/pots'
import { Flick } from '@/lib/games/real-action/stride'
import type { Size } from '@/lib/games/real-action/games'

describe('what hangs on the rope', () => {
  it.each([0, 1, 2] as Size[])('size %p: the same for everybody, never two things at once', (size) => {
    const waits = new Set<number>()
    for (let seed = 1; seed < 80; seed++) for (let r = 0; r < POT_ROUNDS; r++) {
      const cue = cueOf(seed, size, r)
      expect(cueOf(seed, size, r)).toEqual(cue)
      expect(cue.bees.length).toBeLessThanOrEqual([0, 1, 3][size])
      const all = [...cue.bees, cue.pot]
      all.forEach((at, i) => expect(at).toBeGreaterThanOrEqual(i ? all[i - 1] + BEE_MS + 600 : 700))
      waits.add(Math.round(cue.pot / 200))
    }
    // Nobody can learn the moment by heart.
    expect(waits.size).toBeGreaterThan(8)
  })
  it('judges a blow', () => {
    const cue = { bees: [1000], pot: 3000 }
    expect(hanging(cue, 500)).toBe(null)
    expect(hanging(cue, 1200)?.kind).toBe('bee')
    expect(hanging(cue, 2000)).toBe(null)
    expect(judge(3300, cue)).toEqual({ blow: 'hit', time: 300 })
    expect(judge(1100, cue)).toEqual({ blow: 'bee', time: EARLY_MS })
    expect(judge(2500, cue).blow).toBe('early')
    expect(judge(3000 + HUMAN_MS - 1, cue).blow).toBe('early')
    expect(judge(3000 + POT_MS + 1, cue)).toEqual({ blow: 'asleep', time: ASLEEP_MS })
    expect(judge(null, cue).blow).toBe('asleep')
  })
  it('guessing costs more than sleeping, and sleeping more than any blow', () => {
    expect(EARLY_MS).toBeGreaterThan(ASLEEP_MS)
    expect(ASLEEP_MS).toBeGreaterThanOrEqual(POT_MS)
  })
})

describe('one swing of the arm', () => {
  const swing = (f: Flick, from: number, hard: number) => { let n = 0; for (let t = 0; t < 300; t += 16) if (f.push({ x: 0, y: 9.8 + hard * Math.sin((t / 300) * Math.PI), z: 0 }, from + t)) n++; return n }
  const rest = (f: Flick, from: number, ms: number) => { let n = 0; for (let t = 0; t < ms; t += 16) if (f.push({ x: 0.3 * Math.sin(t), y: 9.8, z: 0 }, from + t)) n++; return n }
  it('counts once, and again after a rest', () => {
    const f = new Flick()
    expect(rest(f, 1, 1000)).toBe(0)
    expect(swing(f, 1010, 30)).toBe(1)
    expect(rest(f, 1320, 1200)).toBe(0)
    expect(swing(f, 2540, 30)).toBe(1)
  })
  it('a small move is none', () => {
    const f = new Flick()
    rest(f, 1, 1000)
    expect(swing(f, 1010, 8)).toBe(0)
  })
})
