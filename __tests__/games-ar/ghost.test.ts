import { BEAM, GHOSTS, HEARTS, Hunt, KINDS, off, starsOf, STEP, type Ghost, type Input, type Night } from '@/lib/games/ar/ghost'
import { DEAL, deal, GEARS, mostOf } from '@/lib/games/ar/ghost-gear'
import { loadBook, loadRecord, loadStars, nextNight, NIGHTS, noteDown, openNight, saveRecord, saveStars } from '@/lib/games/ar/ghost-nights'
import { Player, playNight, seeded, SKILLS } from '../helpers/ghost-player'

const night = (...waves: Night['waves'][number][]): Night => ({ id: 'x', name: '', text: '', waves, spread: 60, calm: 1 })
const still = (on = false): Input => ({ p: [0, 1.4, 0], d: [0, 0, -1], on })
const run = (h: Hunt, seconds: number, input: Input[] | ((h: Hunt) => Input[])) => {
  const seen: Hunt['events'] = []
  for (let t = 0; t < seconds && !h.over; t += STEP) {
    h.step(typeof input === 'function' ? input(h) : input)
    seen.push(...h.events.splice(0))
  }
  return seen
}
/** A hunter who never misses. */
const at = (g: { x: number; y: number; z: number } | undefined, on = true): Input => {
  if (!g) return still()
  const d = [g.x, g.y - 1.4, g.z]
  const n = Math.hypot(...d)
  return { p: [0, 1.4, 0], d: [d[0] / n, d[1] / n, d[2] / n], on }
}
const until = (h: Hunt, input: Input[], ok: (h: Hunt) => boolean) => { for (let i = 0; i < 6000 && !ok(h); i++) { h.step(input); h.events.splice(0) } }
const only = (h: Hunt): Ghost => h.ghosts[0]

describe('ghost hunt', () => {
  test('ghosts come one wave after the other, near enough and never in one’s face', () => {
    const h = new Hunt(night(['thuong', 'thuong'], ['nhanh']), 1, 3)
    expect(h.ghosts).toHaveLength(0)
    const e = run(h, 3, [still()])
    expect(e.filter((x) => x.what === 'wave').map((x) => x.n)).toEqual([1])
    expect(h.ghosts).toHaveLength(2)
    for (const g of h.ghosts) expect(Math.hypot(g.x, g.y - 1.4, g.z)).toBeGreaterThan(0.9)
  })

  test('held in the beam it is caught, and a second one soon after counts double', () => {
    const h = new Hunt(night(['nhat', 'nhat']), 1, 5)
    const e = run(h, 30, (o) => [at(o.ghosts.find((g) => g.doing !== 'in'))])
    const caught = e.filter((x) => x.what === 'caught')
    expect(caught.map((x) => x.n)).toEqual([2, 4])
    expect(h.over).toBe('win')
    expect(h.score).toBe(6)
  })

  test('pointing beside it does nothing; let go, and it gets its strength back', () => {
    const h = new Hunt(night(['nhanh']), 1, 5)
    until(h, [still()], (o) => only(o)?.doing === 'roam')
    for (let i = 0; i < 20; i++) { const a = at(only(h)); h.step([{ ...a, d: [-a.d[0], a.d[1], -a.d[2]] }]) }
    expect(only(h).hp).toBe(1)
    for (let i = 0; i < 20; i++) h.step([at(only(h))])
    expect(only(h).doing).toBe('held')
    const hurt = only(h).hp
    expect(hurt).toBeLessThan(0.8)
    for (let i = 0; i < 40; i++) h.step([at(only(h), false)])
    expect(only(h).hp).toBe(hurt)
    for (let i = 0; i < 200; i++) h.step([at(only(h), false)])
    expect(only(h).hp).toBe(1)
  })

  test('once caught in the beam it may stray further from the middle', () => {
    const h = new Hunt(night(['giap']), 1, 5)
    until(h, [still()], (o) => only(o)?.doing === 'roam')
    const beside = (degrees: number): Input => {
      const a = at(only(h))
      const r = (degrees * Math.PI) / 180
      return { ...a, d: [a.d[0] * Math.cos(r) - a.d[2] * Math.sin(r), a.d[1], a.d[0] * Math.sin(r) + a.d[2] * Math.cos(r)] }
    }
    h.step([beside(14.5)])
    expect(only(h).doing).not.toBe('held')
    h.step([at(only(h))])
    h.step([beside(14.5)])
    expect(only(h).doing).toBe('held')
  })

  test('the machine gets too hot and has to cool down before it works again', () => {
    const h = new Hunt(night(['chua']), 1, 1)
    const e = run(h, BEAM.heat + 0.1, [still(true)])
    expect(e.some((x) => x.what === 'jam')).toBe(true)
    expect(h.hunters[0]).toMatchObject({ jam: true, on: false })
    run(h, BEAM.cool * (1 - BEAM.again) + 0.1, [still(true)])
    expect(h.hunters[0].on).toBe(true)
  })

  test('slime is announced first, takes a heart when it hits, and then leaves a moment of peace', () => {
    const h = new Hunt(night(['chua']), 1, 2)
    let charged = 0
    const e = run(h, 60, (o) => { if (only(o)?.doing === 'charge') charged += STEP; return [still()] })
    expect(charged).toBeGreaterThan(1)
    const hurt = e.filter((x) => x.what === 'hurt')
    expect(hurt.map((x) => x.n)).toEqual([2, 1, 0])
    expect(h.over).toBe('lose')
    expect(starsOf(h)).toBe(0)
  })

  test('slime misses who steps aside, and can be sucked away', () => {
    const fly = (input: (h: Hunt) => Input) => {
      const h = new Hunt(night(['giap']), 1, 2)
      until(h, [still()], (o) => o.slimes.length > 0)
      const e = run(h, 3.5, (o) => [input(o)])
      return e.map((x) => x.what)
    }
    expect(fly(() => still())).toContain('hurt')
    expect(fly(() => ({ ...still(), p: [0.6, 1.4, 0.3] }))).not.toContain('hurt')
    const shot = fly((o) => at(o.slimes[0]))
    expect(shot).toContain('pop')
    expect(shot).not.toContain('hurt')
  })

  test('a shy one hides when stared at, a golden one leaves', () => {
    const h = new Hunt(night(['nhat']), 1, 4)
    expect(run(h, 8, (o) => [at(only(o), false)]).some((x) => x.what === 'hide')).toBe(true)
    const g = new Hunt(night(['vang']), 1, 4)
    expect(run(g, 20, [still()]).some((x) => x.what === 'away')).toBe(true)
    expect(g.over).toBe('win')
  })

  test('two beams are faster than one; with friends ghosts are tougher; the last one standing plays on', () => {
    const long = (n: number, sucking: number) => {
      const h = new Hunt(night(['giap']), n, 6)
      run(h, 40, (o) => Array.from({ length: n }, (_, i) => at(o.ghosts.find((g) => g.doing !== 'in'), i < sucking)))
      return h.time
    }
    expect(long(2, 2)).toBeLessThan(long(2, 1))
    expect(long(1, 1)).toBeLessThan(long(2, 1))
    const h = new Hunt(night(['chua']), 2, 6)
    h.hunters[0].hearts = 0
    run(h, 2, [still(), still()])
    expect(h.over).toBeNull()
  })

  test('a friend who walked out with hearts left does not keep the night going', () => {
    const h = new Hunt(night(['chua']), 2, 6)
    h.step([still()])
    expect(h.over).toBeNull()
    h.hunters[0].hearts = 0
    h.step([still()])
    expect(h.over).toBe('lose')
  })

  test('the same night with the same hunter goes the same way', () => {
    const go = () => { const { h } = playNight(NIGHTS[6], SKILLS.quen, 9); return [h.time, h.score, h.hunters[0].hearts] }
    expect(go()).toEqual(go())
  })

  test('a gummy one comes apart in two, and the night waits for both', () => {
    const h = new Hunt(night(['deo']), 1, 3)
    const caught: string[] = []
    let most = 0
    const p = new Player(SKILLS.gioi, seeded(4))
    for (let t = 0; t < 90 && !h.over; t += STEP) {
      h.step([p.act(h)])
      most = Math.max(most, h.left)
      for (const e of h.events.splice(0)) if (e.what === 'caught') caught.push(e.kind ?? '')
    }
    expect(most).toBe(2)
    expect(caught).toEqual(['deo', 'con', 'con'])
    expect(h.over).toBe('win')
  })
  test('a ninja goes round to the back of whoever looks at it, but not as fast as one can turn', () => {
    const h = new Hunt(night(['ninja']), 1, 8)
    const look: Input = { p: [0, 1.4, 0], d: [0, 0, -1], on: false }
    let seen = 0
    for (let t = 0; t < 20; t += STEP) {
      h.step([look])
      const [g] = h.ghosts
      if (t > 8 && g && off(look, g.x, g.y, g.z) < 0.7) seen += STEP
    }
    expect(seen).toBeLessThan(1)
    // Following it with the phone at the pace of an arm.
    const p = new Player(SKILLS.moi, seeded(2))
    for (let t = 0; t < 60 && !h.over; t += STEP) h.step([p.act(h)])
    expect(h.over).toBe('win')
  })
  test('every kind is met before the last night, and every kind can be told from its numbers', () => {
    expect(new Set([...NIGHTS.slice(0, 14).flatMap((n) => n.waves.flat()), 'con'])).toEqual(new Set(GHOSTS))
    for (const k of GHOSTS) expect(KINDS[k].hp * 1).toBeLessThan(BEAM.heat * 4)
  })

  test('used to it, one wins nearly every night; the last is hard for beginners', () => {
    const wins = (i: number, skill: keyof typeof SKILLS) => Array.from({ length: 10 }, (_, s) => playNight(NIGHTS[i], SKILLS[skill], s + 1).h.over === 'win').filter(Boolean).length
    NIGHTS.forEach((_, i) => expect(wins(i, 'quen')).toBeGreaterThanOrEqual(8))
    for (const i of [0, 1, 2]) expect(wins(i, 'moi')).toBe(10)
    expect(wins(9, 'moi')).toBeLessThan(8)
  }, 30000)

  test('the night without end does end, and further for who plays better', () => {
    const far = (skill: keyof typeof SKILLS) => { let n = 0; for (let s = 1; s <= 4; s++) n += playNight(null, SKILLS[skill], s, 1, 900).h.wave; return n / 4 }
    expect(far('moi')).toBeLessThan(far('gioi'))
    expect(playNight(null, SKILLS.moi, 1).h.over).toBe('lose')
  }, 30000)
})

describe('what the phone remembers', () => {
  beforeEach(() => localStorage.clear())
  test('stars only go up, and open the next night', () => {
    expect(openNight(1, loadStars())).toBe(false)
    saveStars('d1', 2)
    saveStars('d1', 1)
    expect(loadStars()).toEqual({ d1: 2 })
    expect(openNight(1, loadStars())).toBe(true)
    expect(nextNight(loadStars()).id).toBe('d2')
    localStorage.setItem('wv-ar-san-ma-sao', '{"d1":9,"no":1}')
    expect(loadStars()).toEqual({})
    localStorage.setItem('wv-ar-san-ma-sao', 'no')
    expect(loadStars()).toEqual({})
  })
  test('the record and the book', () => {
    expect(saveRecord(5)).toBe(true)
    expect(saveRecord(4)).toBe(false)
    expect(loadRecord()).toBe(5)
    noteDown(['thuong', 'thuong', 'chua'])
    noteDown(['chua'])
    expect(loadBook()).toEqual({ thuong: 2, chua: 2 })
  })
})
describe('things to keep in the night without end', () => {
  const quiet = () => { const h = new Hunt(null, 1, 3); h.ghosts = []; return h }
  /** Right after a third wave has been caught. */
  const offered = (people = 1) => {
    const h = people > 1 ? new Hunt(null, people, 3) : quiet()
    h.wave = 3
    const inputs = Array.from({ length: people }, () => still())
    for (let i = 0; i < 200 && !h.presents.length; i++) h.step(inputs)
    return h
  }
  test('after three waves three things float before the hunter, and no ghost comes meanwhile', () => {
    const h = offered()
    expect(h.presents).toHaveLength(DEAL.show)
    expect(new Set(h.presents.map((o) => o.gear)).size).toBe(DEAL.show)
    expect(h.presents.every((o) => off(still(), o.x, o.y, o.z) < 0.6)).toBe(true)
    for (let i = 0; i < 120; i++) h.step([still()])
    expect(h.ghosts).toHaveLength(0)
    expect(h.wave).toBe(3)
  })
  test('sucking one in keeps it, the others go and the next wave comes', () => {
    const h = offered()
    const o = h.presents[0]
    for (let i = 0; i < 90 && h.presents.length; i++) h.step([at(o)])
    expect(h.bag).toEqual({ [o.gear]: 1 })
    expect(h.presents).toHaveLength(0)
    expect(h.events.some((e) => e.what === 'got' && GEARS[e.n] === o.gear)).toBe(true)
    for (let i = 0; i < 200; i++) h.step([still()])
    expect(h.wave).toBe(4)
  })
  test('nobody wants one: they leave, and the night goes on', () => {
    const h = offered()
    for (let t = 0; t < DEAL.stays + 3; t += STEP) h.step([still()])
    expect(h.bag).toEqual({})
    expect(h.wave).toBe(4)
  })
  test('none in the ten nights', () => {
    const h = new Hunt(NIGHTS[9], 1, 3)
    h.wave = 3
    for (let i = 0; i < 200; i++) h.step([still()])
    expect(h.presents).toHaveLength(0)
  })
  test('the coat takes one ball of slime, then it hurts again', () => {
    const h = quiet()
    h.hunters[0].coat = 1
    const ball = () => h.slimes.push({ id: 99, x: 0, y: 1.4, z: -0.1, vx: 0, vy: 0, vz: 0, left: 1, hp: 1 })
    ball()
    h.step([still()])
    expect(h.hunters[0]).toMatchObject({ hearts: HEARTS, coat: 0 })
    for (let i = 0; i < 80; i++) h.step([still()])
    ball()
    h.step([still()])
    expect(h.hunters[0].hearts).toBe(HEARTS - 1)
  })
  test('a heart lifts up a friend who is down, but not one who has left', () => {
    const h = offered(3)
    h.hunters[1].hearts = 0
    h.leave(2)
    h.presents[0].gear = 'tim'
    h.presents[0].hp = 0.001
    h.step([at(h.presents[0]), still(), still()])
    expect(h.hunters.map((o) => o.hearts)).toEqual([HEARTS, 1, 0])
  })
  test('the deal: never the same twice, none that is full, a heart only for who needs one', () => {
    const full = Object.fromEntries(GEARS.map((g) => [g, mostOf(g)]))
    expect(deal(full, false, Math.random)).toEqual([])
    expect(deal(full, true, Math.random)).toEqual(['tim'])
    for (let i = 0; i < 50; i++) expect(deal({}, false, Math.random)).not.toContain('tim')
  })
  test('even all of it does not make the night last for ever', () => {
    let waves = 0
    for (let i = 1; i <= 4; i++) { const { h } = playNight(null, SKILLS.quen, i, 1, 1500); expect(h.over).toBe('lose'); waves += h.wave }
    expect(waves / 4).toBeGreaterThan(10)
  }, 30000)
})
test('the angle to a spot', () => {
  expect(off(still(), 0, 1.4, -2)).toBeCloseTo(0)
  expect(off(still(), 2, 1.4, 0)).toBeCloseTo(Math.PI / 2)
  expect(HEARTS).toBe(3)
})
