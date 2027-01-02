import { botMove } from '@/lib/games/real-action/bots'
import type { Size } from '@/lib/games/real-action/games'
import { bestKey } from '@/lib/games/real-action/games'
import { Show } from '@/lib/games/real-action/show'
import { Flat, packTray, readTray, Shaky, TRAY_STEPS, Waiter } from '@/lib/games/real-action/tray'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const G = 9.8
/** Three steps a second, leaning as `slope` says. */
function walk(w: Waiter, until: number, slope: (ms: number) => number, from = 0) {
  for (let ms = from; ms <= until; ms += 50) w.tick(ms, Math.floor(ms / 333), slope(ms))
  return w
}

describe('Bưng Phở', () => {
  it('a level tray walks, a leaning one spills', () => {
    const good = walk(new Waiter(1), 10000, () => 10)
    expect([good.steps, good.spills]).toEqual([30, 0])
    const bad = walk(new Waiter(1), 10000, () => 40)
    // Never level again: no second bowl, and no step either.
    expect([bad.spills, bad.waiting]).toEqual([1, true])
    expect(bad.steps).toBeLessThan(4)
  })
  it('one jerk is forgiven, and nobody spills before they have begun', () => {
    expect(walk(new Waiter(2), 8000, (ms) => (ms % 1000 < 60 ? 60 : 8)).spills).toBe(0)
    expect(walk(new Waiter(2), 600, () => 60).spills).toBe(0)
  })
  it('steps while waiting for the next bowl do not count, and then it goes on', () => {
    const w = walk(new Waiter(0), 12000, (ms) => (ms > 3000 && ms < 3500 ? 50 : 5))
    expect([w.spills, w.waiting]).toEqual([1, false])
    expect(w.steps).toBeGreaterThan(36 - 7)
    expect(w.steps).toBeLessThan(36 - 2)
  })
  it('a fuller bowl forgives less', () => {
    const spills = ([0, 1, 2] as Size[]).map((size) => walk(new Waiter(size), 3000, () => 20).spills)
    expect(spills).toEqual([0, 0, 1])
  })
  it('goes on from where a reloaded phone was', () => {
    const w = new Waiter(0, 1, 12, 2, 9000)
    // Still held upright, to read it.
    for (let ms = 9050; ms < 9600; ms += 50) w.tick(ms, 0, 60)
    w.tick(9650, 2, 3)
    expect([w.steps, w.spills, w.waiting]).toEqual([14, 2, false])
  })
  it('the tray survives the journey', () => {
    for (const waiting of [false, true]) for (const spills of [0, 3]) for (const lean of [0, 0.5, 1.5]) {
      const got = readTray(packTray({ spills, waiting, lean }))
      expect([got.spills, got.waiting]).toEqual([spills, waiting])
      expect(got.lean).toBeCloseTo(lean, 1)
    }
    expect(readTray(packTray({ spills: 1, waiting: false, lean: 9 })).spills).toBe(1)
  })
  it('flat is flat, on every phone, and steps do not shake it', () => {
    for (const sign of [1, -1]) {
      const f = new Flat()
      let most = 0
      for (let t = 1; t < 4000; t += 16) {
        // Up and down with each step, and to and fro a little.
        f.push({ x: 2 * Math.sin(t / 80), y: 0, z: sign * (G + 5 * Math.sin(t / 53)) }, t)
        if (t > 1000) most = Math.max(most, f.degrees)
      }
      expect(most).toBeLessThan(8)
      for (let t = 4001; t < 6000; t += 16) f.push({ x: 0, y: G * Math.sin(0.7), z: sign * G * Math.cos(0.7) }, t)
      expect(f.degrees).toBeCloseTo(40, 0)
    }
  })
  it('a finger in a hurry spills, one that takes its time does not', () => {
    const tapping = (gap: number) => { const s = new Shaky(); for (let t = 0; t < 5000; t += gap) s.tap(t); return s.degrees(5000) }
    expect(tapping(250)).toBeLessThan(17)
    expect(tapping(90)).toBeGreaterThan(27)
  })
  it('first at the table wins, and the time is the record', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ['an', 'bi']) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'bung-pho', size: 0 } } })
    for (let i = 0; i < 3000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const s = (now - show.startAt) / 1000, n = Math.min(30, Math.floor(s * 3)), m = Math.min(30, Math.floor(s * 2))
      say('an', show.phase === 'play' ? { turns: n, count: packTray({ spills: 0, waiting: false, lean: 0.4 }), ms: n >= 30 ? 10000 : null } : {})
      say('bi', show.phase === 'play' ? { turns: m, count: packTray({ spills: 2, waiting: true, lean: 0.4 }) } : {})
    }
    expect(show.players.map((p) => p.rank)).toEqual([1, 2])
    expect(readTray(show.players[1].count).spills).toBe(2)
    expect(show.best[bestKey('bung-pho', 0)]).toEqual({ ms: 10000, name: 'an' })
  })
  it('a better bot is there sooner', () => {
    const took = (skill: number) => { let sum = 0; for (let luck = 0; luck < 30; luck++) { let t = 0; while (t < 90000 && botMove({ game: 'bung-pho', size: 1, luck, goal: TRAY_STEPS[1], lamps: [], cue: { bees: [], pot: 0 }, birds: 0, line: 0 }, skill, luck, t).ms === null) t += 100; sum += t } return sum / 30000 }
    const [a, b, c] = [0.95, 0.5, 0.05].map(took)
    expect(a).toBeLessThan(b)
    expect(b).toBeLessThan(c)
    expect(c).toBeLessThan(60)
  })
})
