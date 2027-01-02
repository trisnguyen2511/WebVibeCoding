import { DAY_STARS, dayOf, JOBS, jobsOf, mark, onJob, today } from '@/lib/games/ar/daily'
import { allStars } from '@/lib/games/ar/progress'
import { arGames } from '@/lib/games/ar/registry'

const day = (n: number) => new Date(2027, 0, n, 9)
const all = (at: Date) => jobsOf(dayOf(at)).forEach((j) => mark(j.deed, j.need, at))
beforeEach(() => localStorage.clear())

test('three a day, each in another game, the same all day, and every job has its turn', () => {
  const seen = new Set<string>()
  for (let n = 1; n <= 120; n++) {
    const jobs = jobsOf(dayOf(day(n)))
    expect(new Set(jobs.map((j) => j.slug)).size).toBe(3)
    expect(jobsOf(dayOf(day(n)))).toEqual(jobs)
    jobs.forEach((j) => seen.add(j.id))
  }
  expect(seen.size).toBe(JOBS.length)
  JOBS.forEach((j) => expect(arGames.some((g) => g.slug === j.slug)).toBe(true))
})

test('counting up, and saying so once', () => {
  const said: string[] = []
  const off = onJob((s) => said.push(s))
  const [job] = [...jobsOf(dayOf(day(3)))].sort((a, b) => b.need - a.need)
  mark(job.deed, job.need - 1, day(3))
  expect(said).toEqual([])
  mark(job.deed, 1, day(3))
  mark(job.deed, 5, day(3))
  expect(said).toEqual(['Xong nhiệm vụ hôm nay (1/3)'])
  expect(today(day(3))).toMatchObject({ done: 1, row: 0, days: 0 })
  all(day(3))
  expect(said.at(-1)).toBe(`Xong cả ba nhiệm vụ hôm nay! +${DAY_STARS} sao`)
  expect(today(day(3))).toMatchObject({ done: 3, row: 1, days: 1 })
  off()
})

test('a row of days grows, waits a day, and breaks', () => {
  all(day(3))
  all(day(4))
  all(day(4))
  expect(today(day(4))).toMatchObject({ row: 2, days: 2 })
  // The next morning: nothing done yet, the row still stands.
  expect(today(day(5))).toMatchObject({ done: 0, row: 2 })
  expect(today(day(6)).row).toBe(0)
  all(day(6))
  expect(today(day(6))).toMatchObject({ row: 1, days: 3 })
  expect(allStars()).toBe(3 * DAY_STARS)
})

test('from one month and year to the next', () => {
  all(new Date(2026, 11, 31, 23))
  all(new Date(2027, 0, 1, 1))
  expect(today(new Date(2027, 0, 1, 2)).row).toBe(2)
})

test('spoilt storage is as good as none', () => {
  for (const bad of ['x', 'null', '[]', '{"got":5,"row":"a"}', `{"day":"${dayOf(day(3))}","got":{"do":"y"}}`]) {
    localStorage.setItem('wv-ar-ngay', bad)
    expect(today(day(3))).toMatchObject({ done: 0, row: 0, days: 0 })
  }
})
