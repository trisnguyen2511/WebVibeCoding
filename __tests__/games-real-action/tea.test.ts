import { Show } from '@/lib/games/real-action/show'
import { flow, GLASS_ML, lineOf, offBy, Pour, Press, SPILL_ML, STOP_MS, TEA_LIMIT_MS, TEA_ROUNDS, Tilt } from '@/lib/games/real-action/tea'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const G = 9.8
const rad = (d: number) => (d * Math.PI) / 180

describe('Rót Trà', () => {
  it('feels the lean in any direction, from however the phone was held', () => {
    for (const start of [0, 40, 75]) for (const lean of [10, 45, 80]) {
      const sideways = new Tilt(), back = new Tilt()
      const held = { x: 0, y: G * Math.cos(rad(start)), z: G * Math.sin(rad(start)) }
      let t = 1
      for (; t < 500; t += 16) { sideways.push(held, t); back.push(held, t) }
      sideways.level(); back.level()
      expect(sideways.degrees).toBeCloseTo(0, 3)
      for (const end = t + 900; t < end; t += 16) {
        sideways.push({ x: G * Math.sin(rad(lean)), y: held.y * Math.cos(rad(lean)), z: held.z * Math.cos(rad(lean)) }, t)
        back.push({ x: 0, y: G * Math.cos(rad(start + lean)), z: G * Math.sin(rad(start + lean)) }, t)
      }
      expect(sideways.degrees).toBeCloseTo(lean, 0)
      expect(back.degrees).toBeCloseTo(lean, 0)
    }
  })
  it('a hand that trembles does not pour, and leaning further pours faster', () => {
    expect(flow(15, 2)).toBe(0)
    expect(flow(45, 1)).toBeGreaterThan(0)
    expect(flow(80, 1)).toBeGreaterThan(flow(45, 1) * 2)
  })
  it('a glass is done once the pot stays upright; a short pause is none', () => {
    const p = new Pour(0)
    let ms = 0
    const hold = (degrees: number, long: number) => { for (const end = ms + long; ms < end;) p.tick(ms += 50, degrees) }
    hold(0, 3000)
    expect(p.ms).toBeNull()
    hold(70, 1500)
    hold(0, STOP_MS - 300)
    expect(p.ms).toBeNull()
    hold(70, 300)
    const full = p.level
    hold(0, STOP_MS + 100)
    expect(p.ms).not.toBeNull()
    hold(80, 2000)
    expect(p.level).toBe(full)
  })
  it('it runs over at the brim, and nobody pours for ever', () => {
    const p = new Pour(2)
    for (let ms = 0; ms < 6000; ms += 50) p.tick(ms, 90)
    expect(p.level).toBeGreaterThan(100)
    expect(p.ms).not.toBeNull()
    const q = new Pour(0)
    for (let ms = 0; ms <= TEA_LIMIT_MS; ms += 50) q.tick(ms, 0)
    expect(q.ms).toBe(TEA_LIMIT_MS)
  })
  it('counts what is missing and what is too much alike, and spilling on top', () => {
    expect(offBy(50, 60)).toBe(30)
    expect(offBy(70, 60)).toBe(30)
    expect(offBy(104, 90)).toBe(30 + SPILL_ML)
    expect(offBy(0, 60)).toBe((GLASS_ML * 60) / 100)
  })
  it('lines are neither at the bottom nor at the brim', () => {
    for (let seed = 0; seed < 400; seed++) { const l = lineOf(seed, (seed % 3) as 0 | 1 | 2, seed % 5); expect(l).toBeGreaterThanOrEqual(45); expect(l).toBeLessThanOrEqual(90) }
  })
  it('a finger leans the pot slowly, and lets go at once', () => {
    const f = new Press()
    f.press(1000); f.press(1200)
    expect(f.degrees(1000)).toBe(30)
    expect(f.degrees(1400)).toBe(50)
    f.release()
    expect(f.degrees(1500)).toBe(0)
  })
  it('on the TV the least ml off wins the evening', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    say('an', {}); say('bi', {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'rot-tra', size: 0 } } })
    for (let i = 0; i < 4000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const done = show.phase === 'play' && now - show.startAt > 3000
      say('an', done ? { turns: show.line + 2, ms: 3000 } : {})
      say('bi', done ? { turns: show.line - 10, ms: 2000 } : {})
    }
    const [an, bi] = show.players
    expect(an.times).toEqual(Array(TEA_ROUNDS[0]).fill(6))
    expect(bi.times).toEqual(Array(TEA_ROUNDS[0]).fill(30))
    expect([an.rank, bi.rank]).toEqual([1, 2])
    expect(show.says(now).people.map((p) => p.total)).toEqual([18, 90])
    expect(show.best['rot-tra-0']).toEqual({ ms: 18, name: 'an' })
  })
})
