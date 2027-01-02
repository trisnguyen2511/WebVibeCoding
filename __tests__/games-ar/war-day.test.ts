import { Battle } from '@/lib/games/ar/war'
import { Bot, SKILLS } from '@/lib/games/ar/war-bot'
import { battleOf, callOf, goalText, loadStars, saveStars, streakOf, TWISTS } from '@/lib/games/ar/war-campaign'

const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))

test('the same battle for everybody, another one tomorrow, and no rule twice in ten days from the start of its round', () => {
  expect(battleOf('2027-01-02')).toEqual(battleOf('2027-01-02'))
  const all = days(400).map(battleOf)
  for (let i = 1; i < all.length; i++) expect(all[i].id).not.toBe(all[i - 1].id)
  const first = days(TWISTS.length * 2).findIndex((d) => (Date.parse(d) / 864e5) % TWISTS.length === 0)
  expect(new Set(all.slice(first, first + TWISTS.length).map((m) => m.name)).size).toBe(TWISTS.length)
  expect(new Set(all.map((m) => m.setup.map)).size).toBe(6)
  for (const m of all) expect(goalText(m.goals[0])).not.toBe(goalText(m.goals[1]))
})

test.each(TWISTS.map((t) => [t.name, t] as const))('%s: can be fought to the end, under the same rule for both', (_, t) => {
  let s = 7
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const b = new Battle(rnd, { pay: [1, SKILLS.vua.pay], ...t.setup })
  const bots = [new Bot('vua', 0, rnd), new Bot('vua', 1, rnd)]
  const only = t.setup.only
  expect(only?.[0]).toEqual(only?.[1])
  while (b.winner === null && b.time < 900) {
    bots.forEach((bot) => bot.step(b))
    b.step()
    if (only) for (const u of b.units) expect(only[u.side]).toContain(u.kind)
  }
  expect(b.winner).not.toBeNull()
})

test('its stars are kept, and days in a row are counted apart from the puzzle', () => {
  localStorage.clear()
  const today = new Date(2027, 0, 3, 9)
  saveStars('tran-2027-01-02', 2)
  saveStars('tran-2027-01-03', 1)
  expect(loadStars()['tran-2027-01-02']).toBe(2)
  expect(streakOf(loadStars(), today, 'tran')).toBe(2)
  expect(streakOf(loadStars(), today)).toBe(0)
  expect(callOf(battleOf('2027-01-03'))).toBe('Trận hôm nay')
})
