import { BRUSHES, EMPTY, fromCode, LONG, loadOwn, MILLS, MOST_OWN, ownCourse, paint, parOf, saveOwn, toCode, toHole, unpack, wellMade, WIDE, type Own } from '@/lib/games/ar/golf-own'
import { Roll } from '@/lib/games/ar/golf'
import { solve } from '@/lib/games/ar/golf-solve'

const own = (cells: string): Own => ({ id: 'own-1', name: 'Thử', cells, par: 3 })
const how = (cells: string, c: string) => cells.split(c).length - 1

test('an empty field can be played, and every brush leaves something that can', () => {
  expect(wellMade(EMPTY)).toBe(true)
  for (const b of BRUSHES) {
    let cells = EMPTY
    for (let i = 0; i < WIDE * LONG; i += 3) cells = paint(cells, i, b.id)
    expect(wellMade(cells)).toBe(true)
    expect(() => new Roll(toHole(own(cells)))).not.toThrow()
  }
})

test('the tee and the cup move, and nothing is painted over them', () => {
  const t = EMPTY.indexOf('T')
  expect(paint(EMPTY, t, 'tuong')).toBe(EMPTY)
  expect(paint(EMPTY, t, 'lo')).toBe(EMPTY)
  const moved = paint(EMPTY, 0, 'bong')
  expect(moved[0]).toBe('T')
  expect(how(moved, 'T')).toBe(1)
})

test('touching a corner or a slope again turns it, drawing on over it does not', () => {
  let cells = paint(EMPTY, 0, 'goc')
  const seen = [cells[0]]
  for (let i = 0; i < 4; i++) { cells = paint(cells, 0, 'goc'); seen.push(cells[0]) }
  expect(seen).toEqual(['a', 'b', 'd', 'c', 'a'])
  expect(paint(cells, 0, 'goc', false)).toBe(cells)
})

test('two ends of a tunnel and a few mills at the most; one end alone is only grass', () => {
  let cells = paint(EMPTY, 0, 'ham')
  expect(toHole(own(cells)).rows.join('')).not.toContain('1')
  cells = paint(cells, 1, 'ham')
  cells = paint(cells, 2, 'ham')
  expect([cells[0], cells[1], cells[2]]).toEqual(['.', '1', '2'])
  for (let i = 10; i < 20; i++) cells = paint(cells, i, 'coi')
  expect(how(cells, 'M')).toBe(MILLS)
  expect(toHole(own(cells)).movers).toHaveLength(MILLS)
})

test('a link carries the whole hole, and a broken one nothing', () => {
  let cells = EMPTY
  BRUSHES.forEach((b, i) => { cells = paint(cells, i * 2, b.id) })
  const code = toCode({ name: 'Dốc ~ cao', cells })
  expect(code).toMatch(/^[\w%.-]+~[A-T\d]+$/)
  expect(fromCode(code)).toEqual({ name: 'Dốc cao', cells })
  expect(fromCode(new URLSearchParams(`san=${code}`).get('san'))).toEqual({ name: 'Dốc cao', cells })
  for (const bad of [null, '', 'x', 'x~', 'x~A5', 'x~A99A99', `${code}~x`, 'x~<script>', code.replace(/~.*/, '~A77')]) expect(fromCode(bad)).toBeNull()
})

test('the machine finds the way in, or says there is none', () => {
  expect(solve(toHole(own(EMPTY)), 5)).toHaveLength(1)
  const shut = Array.from({ length: WIDE }, (_, x) => WIDE * 5 + x).reduce((c, i) => paint(c, i, 'tuong'), EMPTY)
  expect(solve(toHole(own(shut)), 5)).toBeNull()
  const wet = Array.from({ length: WIDE }, (_, x) => WIDE * 5 + x).reduce((c, i) => paint(c, i, 'nuoc'), EMPTY)
  expect(solve(toHole(own(wet)), 2)).toBeNull()
  expect([1, 2, 9].map(parOf)).toEqual([2, 3, 5])
})

test('what the machine found goes in when played', () => {
  let cells = EMPTY
  for (let x = 1; x < WIDE; x++) cells = paint(cells, WIDE * 5 + x, 'tuong')
  cells = paint(cells, WIDE * 3 + 2, 'coi')
  const hole = toHole(own(cells))
  const way = solve(hole, 5)
  const r = new Roll(hole)
  for (const [angle, power, wait] of way ?? []) {
    for (let t = 0; t < wait - 1e-6; t += 1 / 120) r.step()
    r.hit(angle, power)
    while (r.moving) r.step()
  }
  expect(r.done).toBe(true)
})

test('kept on the phone, and what is not a hole is thrown out', () => {
  localStorage.clear()
  expect(loadOwn()).toEqual([])
  const list = Array.from({ length: MOST_OWN + 2 }, (_, i) => ({ ...own(EMPTY), id: `own-${i}` }))
  expect(saveOwn(list)).toBe(true)
  expect(loadOwn()).toHaveLength(MOST_OWN)
  localStorage.setItem('wv-ar-gon-san', JSON.stringify([null, 3, { id: 'v1', cells: EMPTY }, { id: 'own-a', cells: 'x' }, { id: 'own-b', cells: EMPTY, par: 99 }]))
  expect(loadOwn()).toEqual([{ id: 'own-b', name: 'Lỗ của tôi', cells: EMPTY, par: 5 }])
})

test('whatever a hole is called, it travels there and back unchanged', () => {
  for (const name of ['Lỗ ~ 1', 'Lỗ~', '~', 'a'.repeat(17) + ' bcdefghijklmnop', 'abcdefghijklmnopqrst uvw xyz 12345']) {
    const pack = ownCourse([{ id: 'own-1', name, cells: EMPTY, par: 3 }]).pack
    expect(unpack(pack)?.pack).toEqual(pack)
  }
})

test('a field full of rubber pegs does not shoot the ball through the wall', () => {
  for (let s = 0; s < 60; s++) {
    let a = s * 7919 + 1
    const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647 }
    const dense = 0.15 + rnd() * 0.7
    const r = new Roll(toHole(own(Array.from(EMPTY).map((c) => (c !== 'T' && c !== 'H' && rnd() < dense ? 'o' : c)).join(''))))
    for (let k = 0; k < 4; k++) {
      r.hit(rnd() * 6.28, 1)
      for (let i = 0; i < 60 * 120 && r.moving; i++) {
        r.step()
        if (r.ball.x < 0.9 || r.ball.z < 0.9 || r.ball.x > WIDE + 1.1 || r.ball.z > LONG + 1.1) throw new Error(`out at ${r.ball.x}, ${r.ball.z}`)
      }
      expect(r.moving).toBe(false)
    }
  }
})
