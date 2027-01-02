import { dailyPuzzle } from '@/lib/games/ar/domino-daily'
import { Yard } from '@/lib/games/ar/domino-yard'

const day = (n: number) => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10)

test('a year of puzzles: each can be done for three stars, and they are not all alike', () => {
  const [bells, vases, used] = [new Set<number>(), new Set<number>(), [] as number[]]
  for (let n = 0; n < 365; n++) {
    const level = dailyPuzzle(day(n))
    if (!level) throw new Error(`nothing for ${day(n)}`)
    expect(level.par[0]).toBeLessThan(level.par[1])
    expect(level.par[1]).toBeLessThan(level.stock)
    const y = new Yard(level)
    y.showWay()
    y.shownHow = false
    y.push()
    for (let i = 0; i < 2000 && y.stage === 'run'; i++) y.advance(1 / 30)
    expect([day(n), y.result?.stars]).toEqual([day(n), 3])
    bells.add(y.result!.bells)
    vases.add(level.things.filter((t) => t.kind === 'binh').length)
    used.push(y.used)
  }
  expect(Array.from(bells).sort()).toEqual([1, 2, 3])
  expect(vases.size).toBeGreaterThan(3)
  expect(Math.max(...used)).toBeLessThan(70)
  expect(Math.min(...used)).toBeGreaterThan(8)
})

test('the same day, the same puzzle', () => {
  const a = dailyPuzzle(day(3))
  dailyPuzzle(day(4))
  expect(dailyPuzzle(day(3))).toEqual(a)
  expect(dailyPuzzle(day(4))).not.toEqual(a)
})
