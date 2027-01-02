/** @jest-environment jsdom */
import { dayCourse } from '@/lib/games/ar/golf-day'
import { solid, type Hole } from '@/lib/games/ar/golf'
import { loadBest, openHole, saveBest } from '@/lib/games/ar/golf-round'
import { solve } from '@/lib/games/ar/golf-solve'

const day = (n: number) => `ngay-${new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10)}`
const holes = (id: string): readonly Hole[] => dayCourse(id)?.holes ?? []

test('the same three holes on every phone, others tomorrow', () => {
  const first = JSON.stringify(holes(day(4)))
  jest.isolateModules(() => {
    const other = require('@/lib/games/ar/golf-day') as typeof import('@/lib/games/ar/golf-day')
    expect(JSON.stringify(other.dayCourse(day(4))?.holes)).toBe(first)
  })
  expect(JSON.stringify(holes(day(5)).map((h) => h.rows))).not.toBe(JSON.stringify(holes(day(4)).map((h) => h.rows)))
  expect(holes(day(4))).toHaveLength(3)
  expect(dayCourse('vuon')).toBeNull()
  expect(dayCourse('ngay-<b>')).toBeNull()
})

test('a year of them is well made', () => {
  for (let n = 0; n < 366; n++) for (const h of holes(day(n))) {
    const cells = h.rows.join('')
    expect(new Set(h.rows.map((r) => r.length)).size).toBe(1)
    for (const c of ['T', 'H']) expect(cells.split(c)).toHaveLength(2)
    expect(cells.split('1').length).toBe(cells.split('2').length)
    expect(h.rows.every((r) => solid(r[0]) && solid(r[r.length - 1]))).toBe(true)
    expect(h.par).toBeGreaterThanOrEqual(2)
    expect(h.par).toBeLessThanOrEqual(5)
    for (const m of h.movers ?? []) for (const [x, z] of m.kind === 'bar' ? [m.at] : [m.from, m.to]) expect(h.rows[Math.floor(z)]?.[Math.floor(x)]).toBeDefined()
  }
})

test('all of them can be played, and near par', () => {
  for (let n = 1; n < 12; n++) for (const h of holes(day(n))) {
    const way = solve(h, 5, 24)
    expect([h.id, !!way && way.length <= h.par + 1]).toEqual([h.id, true])
  }
})

test('the best strokes of today are kept, those of yesterday are not', () => {
  saveBest('v1', 2)
  const [old, now] = [holes(day(7)), holes(day(8))]
  saveBest(old[0].id, 3)
  saveBest(now[0].id, 4)
  saveBest(now[1].id, 2)
  expect(loadBest()).toEqual({ v1: 2, [now[0].id]: 4, [now[1].id]: 2 })
  expect(openHole(now, 2, {})).toBe(true)
})
