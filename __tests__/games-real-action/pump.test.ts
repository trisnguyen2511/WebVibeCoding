import type { Size } from '@/lib/games/real-action/games'
import { AIR_FROM, Balloon, BURST_CM, PUFF_CM, PUMP_LIMIT_MS, rubberOf, shortBy, strain, TIE_MS } from '@/lib/games/real-action/pump'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
const rubber = { burst: 60, warn: 45 }

describe('Bơm Bóng', () => {
  it('grows with every pump, and a hand that rests ties it up', () => {
    const b = new Balloon(rubber)
    for (let n = 1; n <= 10; n++) b.tick(n * 250, n)
    expect(b.cm).toBeCloseTo(AIR_FROM + 10 * PUFF_CM)
    b.tick(2500 + TIE_MS - 50, 10)
    expect(b.ms).toBeNull()
    b.tick(2500 + TIE_MS, 10)
    expect([b.ms, b.burst]).toEqual([2500 + TIE_MS, false])
    // Too late to pump on.
    b.tick(9000, 14)
    expect(b.cm).toBeCloseTo(AIR_FROM + 10 * PUFF_CM)
  })
  it('one pump too many and it bursts', () => {
    const b = new Balloon(rubber)
    let n = 0
    while (b.ms === null) b.tick(n * 200, n++)
    expect(b.burst).toBe(true)
    expect(shortBy(b.cm, rubber.burst)).toBe(BURST_CM)
  })
  it('waits for the first pump, but not for ever; the button ties at once', () => {
    const idle = new Balloon(rubber)
    idle.tick(8000, 0)
    idle.tie(8100)
    expect(idle.ms).toBeNull()
    idle.tick(PUMP_LIMIT_MS, 0)
    expect(idle.ms).toBe(PUMP_LIMIT_MS)
    const quick = new Balloon(rubber)
    quick.tick(300, 3)
    quick.tie(400)
    expect(quick.ms).toBe(400)
  })
  it('always trembles before it bursts, for at least one more pump', () => {
    for (const size of SIZES) for (let seed = 0; seed < 200; seed++) for (const round of [0, 1, 4]) {
      const r = rubberOf(seed, size, round)
      expect(r.burst - r.warn).toBeGreaterThan(PUFF_CM)
      expect(r.warn).toBeGreaterThan(AIR_FROM)
      expect([strain(r.warn - 1, r), strain(r.burst, r)]).toEqual([0, 1])
    }
  })
  it('going by the trembling beats any fixed size', () => {
    for (const size of SIZES) {
      const mean = (stop: (r: { burst: number; warn: number }) => number) => { let sum = 0; for (let seed = 0; seed < 300; seed++) { const r = rubberOf(seed, size, 0); sum += shortBy(stop(r), r.burst) } return sum / 300 }
      const brave = mean((r) => r.warn + PUFF_CM * 1.5)
      for (let fixed = 20; fixed < 95; fixed += 5) expect(brave).toBeLessThan(mean(() => fixed))
    }
  })
  it('closest to bursting wins over all rounds; burst and asleep lose', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ['an', 'bi', 'cu']) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'bom-bong', size: 0 } } })
    for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const { burst } = show.rubber, over = show.phase === 'play' && now - show.startAt > 1000
      say('an', over ? { turns: burst - 20, count: 1, ms: 900 } : {})
      say('bi', over ? { turns: burst - 6, count: 1, ms: 950 } : {})
      say('cu', over ? { turns: burst, count: 2, ms: 800 } : {})
    }
    expect(show.players.map((p) => p.rank)).toEqual([2, 1, 3])
    expect(show.players.map((p) => p.times)).toEqual([[20, 20, 20], [6, 6, 6], [BURST_CM, BURST_CM, BURST_CM]])
    expect(show.players[2].slips).toBe(3)
  })
})
