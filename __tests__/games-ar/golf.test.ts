import { BALL, MOST, placeOf, preview, Roll, starsFor, STEP, type Hole } from '@/lib/games/ar/golf'
import { COURSES, HOLES } from '@/lib/games/ar/golf-holes'
import { loadBest, loadTaste, openHole, Round, saveBest, saveTaste, signed, starsOf, verdict } from '@/lib/games/ar/golf-round'
import { solve } from '@/lib/games/ar/golf-solve'

const UP = -Math.PI / 2
const lane = (rows: string[], more: Partial<Hole> = {}): Hole => ({ id: 'x', name: 'x', text: 'x', par: 2, rows, ...more })
const LONG = ['#####', '#.H.#', ...Array.from({ length: 12 }, () => '#...#'), '#.T.#', '#####']
const run = (r: Roll) => { for (let i = 0; i < 3000 && r.moving; i++) r.step(); return r }

describe('the ball', () => {
  test('rolls further the harder it is struck, and stops', () => {
    const gone = [0.2, 0.4, 0.6].map((p) => { const r = new Roll(lane(LONG)); r.hit(UP, p); run(r); expect(r.moving).toBe(false); return r.tee[1] - r.ball.z })
    expect(gone[0]).toBeGreaterThan(0.5)
    expect(gone[1]).toBeGreaterThan(2 * gone[0])
    expect(gone[2]).toBeGreaterThan(1.5 * gone[1])
  })
  test('drops into the cup at a fair pace, but jumps over it when far too fast', () => {
    const near = lane(['#####', '#...#', '#...#', '#.H.#', '#.T.#', '#####'])
    const soft = new Roll(near)
    soft.hit(UP, 0.3)
    run(soft)
    expect(soft.done).toBe(true)
    const wild = new Roll(near)
    wild.hit(UP, 1)
    for (let i = 0; i < 24; i++) wild.step()
    expect(wild.done).toBe(false)
    expect(wild.ball.z).toBeLessThan(3)
  })
  test('comes off a wall the way a mirror would send it, and a corner wall turns it round the bend', () => {
    const r = new Roll(lane(['#########', '#.......#', '#.......#', '#T.....H#', '#########']))
    r.hit(-Math.PI / 4, 0.7)
    for (let i = 0; i < 60; i++) r.step()
    expect(r.ball.vx).toBeGreaterThan(1)
    expect(r.ball.vz).toBeGreaterThan(1)
    const bend = new Roll(lane(['#####', '#a..#', '#.###', '#.# H', '#T#  ', '###  ']))
    bend.hit(UP, 0.7)
    for (let i = 0; i < 70; i++) bend.step()
    expect(bend.ball.vx).toBeGreaterThan(1)
    expect(Math.abs(bend.ball.vz)).toBeLessThan(0.5)
  })
  test('sand holds it, ice does not', () => {
    const far = (c: string) => { const r = new Roll(lane(LONG.map((row, i) => (i > 1 && i < 14 ? row.replace(/\./g, c) : row)))); r.hit(UP, 0.45); run(r); return r.tee[1] - r.ball.z }
    expect(far('s')).toBeLessThan(0.5 * far('.'))
    expect(far('i')).toBeGreaterThan(1.3 * far('.'))
  })
  test('rolls back down a hill it does not get over', () => {
    const r = new Roll(lane(['###', '#H#', '#.#', '#v#', '#v#', '#v#', '#v#', '#.#', '#T#', '###']))
    r.hit(UP, 0.4)
    run(r)
    expect(r.ball.z).toBeGreaterThan(6.9)
    expect(r.done).toBe(false)
  })
  test('water sends it back to where it was struck from', () => {
    const r = new Roll(lane(['#####', '#.H.#', '#www#', '#www#', '#.T.#', '#####']))
    r.hit(UP, 0.3)
    run(r)
    expect(r.happened).toContain('water')
    expect([r.ball.x, r.ball.z]).toEqual([...r.tee])
  })
  test('comes out of the other end of a tunnel, still rolling', () => {
    const r = new Roll(lane(['#####', '#.H.#', '#.2.#', '#####', '#.1.#', '#...#', '#.T.#', '#####']))
    r.hit(UP, 0.5)
    run(r)
    expect(r.done).toBe(true)
  })
  test('something that moves knocks a ball that lies in its way, and never swallows it', () => {
    const r = new Roll(lane(['#######', '#..H..#', '#.....#', '#..T..#', '#######'], { movers: [{ kind: 'bar', at: [3.5, 2.5], long: 1.4, every: 2 }] }), 0, [3.5, 3.2])
    for (let i = 0; i < 400; i++) r.step()
    expect(Math.hypot(r.ball.x - 3.5, r.ball.z - 3.2)).toBeGreaterThan(0.3)
    expect(r.tile(r.ball.x, r.ball.z)).not.toBe('#')
  })
  test('the dots show where it goes', () => {
    const dots = preview(lane(LONG), [2.5, 14.5], UP, 0.5)
    expect(dots.length).toBeGreaterThan(5)
    expect(dots.every(([x]) => Math.abs(x - 2.5) < 0.01)).toBe(true)
  })
})

describe('the holes', () => {
  test('twenty-four of them, each its own name, whole rows, one tee and one cup', () => {
    expect(HOLES).toHaveLength(24)
    expect(new Set(HOLES.map((h) => h.id)).size).toBe(24)
    expect(COURSES.flatMap((c) => c.holes)).toEqual(HOLES)
    for (const h of HOLES) for (const c of 'TH') expect(h.rows.join('').split(c)).toHaveLength(2)
  })
  test.each(HOLES.map((h) => [h.name, h] as const))('%s can be done in par', (_, h) => {
    expect(solve(h, h.par, 48)).not.toBeNull()
  }, 20000)
  test.each(HOLES.map((h) => [h.name, h] as const))('%s keeps the ball inside, whatever one does', (_, h) => {
    let time = 0
    for (let i = 0; i < 60; i++) {
      const r = new Roll(h, time)
      r.hit(i * 1.7, 1)
      for (let n = 0; n < 2000 && r.moving; n++) {
        r.step()
        if (r.tile(r.ball.x, r.ball.z) === ' ' || r.tile(r.ball.x, r.ball.z) === '#') throw new Error(`out at ${r.ball.x.toFixed(2)}, ${r.ball.z.toFixed(2)} after ${i * 1.7}`)
      }
      expect(r.moving).toBe(false)
      time = r.time
    }
    expect(BALL).toBeLessThan(0.5)
  })
  test('what slides goes from one end to the other', () => {
    const m = { kind: 'box', from: [1, 2], to: [5, 2], size: [1, 1], every: 4 } as const
    expect(placeOf(m, 0)).toMatchObject({ x: 1, z: 2 })
    expect(placeOf(m, 2).x).toBeCloseTo(5)
    expect(placeOf(m, 1).vx).toBeCloseTo((placeOf(m, 1 + STEP).x - placeOf(m, 1 - STEP).x) / (2 * STEP), 2)
  })
})

describe('a round', () => {
  const short = [lane(['###', '#H#', '#.#', '#T#', '###'], { id: 'a' }), lane(['###', '#H#', '#.#', '#.#', '#T#', '###'], { id: 'b' })]
  const settle = (r: Round) => { for (let i = 0; i < 300 && r.stage === 'roll'; i++) r.advance(0.05) }
  test('counts strokes, hands the phone on, and ends with the fewest strokes ahead', () => {
    const r = new Round(short, ['Tí', 'Sửu'])
    expect(r.stage).toBe('pass')
    for (const lazy of [0, 2, 0, 1]) {
      r.ready()
      for (let i = 0; i < lazy; i++) { r.hit(-UP, 0.1); settle(r); expect(r.stage).toBe('aim') }
      r.hit(UP, 0.45)
      settle(r)
      expect(r.stage).toBe('done')
      r.next()
    }
    expect(r.stage).toBe('end')
    expect(r.players.map((p) => r.total(p))).toEqual([2, 5])
    expect(r.table[0].name).toBe('Tí')
    expect(signed(r.against(r.players[1]))).toBe('+1')
  })
  test('after the most strokes one goes on without the cup, and water costs a stroke', () => {
    const r = new Round(short, ['Bạn'])
    for (let i = 0; i < MOST; i++) { expect(r.stage).toBe('aim'); r.hit(-UP, 0.05); settle(r) }
    expect(r).toMatchObject({ stage: 'done', made: false, strokes: MOST })
    r.again()
    expect(r).toMatchObject({ stage: 'aim', strokes: 0 })
    const wet = new Round([lane(['#####', '#.H.#', '#www#', '#.T.#', '#####'])], ['Bạn'])
    wet.hit(UP, 0.3)
    settle(wet)
    expect(wet).toMatchObject({ stage: 'aim', strokes: 2 })
    expect(wet.hear()).toContain('water')
  })
  test.each(HOLES.map((h) => [h.name, h] as const))('the machine can show how %s is done, and it counts for nothing', (_, h) => {
    const r = new Round([h], ['Bạn'])
    const way = solve(h, h.par, 48)
    r.demo(way ?? [])
    expect(r.planned).not.toBeNull()
    const heard: string[] = []
    for (let i = 0; i < 2000 && r.stage === 'demo'; i++) { r.advance(1 / 60); heard.push(...r.hear()) }
    expect(heard).toContain('cup')
    expect(r).toMatchObject({ stage: 'aim', strokes: 0 })
    expect(r.player.scores).toEqual([])
  }, 20000)
  test('stars, words, and what opens next', () => {
    expect([1, 2, 3, MOST].map((n) => starsFor(n, 2))).toEqual([3, 2, 1, 0])
    expect([verdict(1, 3), verdict(3, 3), verdict(5, 3), verdict(MOST, 3, false)]).toEqual(['Một gậy vào lỗ!', 'Đúng chuẩn', 'Hơn chuẩn 2 gậy', 'Hết gậy'])
    localStorage.clear()
    const { holes } = COURSES[0]
    expect(openHole(holes, 1, loadBest())).toBe(false)
    expect(saveBest(holes[0].id, 4)).toBe(true)
    expect(saveBest(holes[0].id, 5)).toBe(false)
    expect(saveBest(holes[0].id, 1)).toBe(true)
    expect(openHole(holes, 1, loadBest())).toBe(true)
    expect(starsOf(holes[0], loadBest())).toBe(3)
    saveTaste({ size: 'phong', names: ['Tí', 'Sửu', 'Dần'] })
    expect(loadTaste()).toEqual({ size: 'phong', names: ['Tí', 'Sửu', 'Dần'] })
    localStorage.setItem('wv-ar-gon', '{"size":"x","names":[1]}')
    expect(loadTaste()).toEqual({ size: 'ban', names: ['', ''] })
  })
})
