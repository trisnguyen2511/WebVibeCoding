// Phones that send nonsense, vanish, come back and join in the middle: whatever they do, every game comes to its end
// and every number on the TV is a number.
import { dice } from '@/lib/games/real-action/birds'
import { GAMES, scoreText, type Size } from '@/lib/games/real-action/games'
import { Show, total } from '@/lib/games/real-action/show'
import { MAX_PLAYERS, type PhoneSays } from '@/lib/games/real-action/wire'

const ODD = [0, -5, 1e9, NaN, Infinity, 0.5, 9999, 4980] as const
describe.each(GAMES.map((g) => g.id))('%s', (game) => {
  it.each([0, 1, 2] as const)('ends, whatever the phones say, size %i', (size: Size) => {
    for (let seed = 0; seed < 3; seed++) {
      const rnd = dice(seed * 97 + size * 13 + game.length), show = new Show(0, seed), ids = ['an', 'bi', 'cu', 'do', 'em']
      let now = 0
      const say = (id: string, more: Partial<PhoneSays> = {}) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: rnd() < 0.3, turns: 0, shaky: rnd() < 0.1, count: 0, ms: null, wish: null, ...more }, now)
      const odd = () => { const pick = ODD[Math.floor(rnd() * ODD.length)]; return rnd() < 0.5 ? pick : rnd() * 120 }
      for (const id of ids.slice(0, 1 + seed)) say(id)
      say('an', { wish: { n: 1, what: { k: 'play', game, size } } })
      expect(show.phase).not.toBe('lobby')
      const asleep: Record<string, number> = {}
      for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
        show.tick(now += 40 + (rnd() < 0.002 ? 4000 : 0))
        // Everybody has shown the move after a while, or one would wait for ever.
        if (show.phase === 'try' && i === 200) say('an', { wish: { n: 2, what: { k: 'now' } } })
        for (const id of ids) {
          if (rnd() < 0.003) asleep[id] = now + rnd() * 9000
          if (rnd() < 0.0004 && id !== 'an') say(id, { bye: true })
          if (id !== 'an' && now < (asleep[id] ?? 0)) continue
          if (id !== 'an' && !show.players.some((p) => p.id === id) && rnd() > 0.002) continue
          say(id, { turns: odd(), count: odd(), ms: rnd() < 0.002 ? odd() : null, step: rnd() < 0.05 ? 'old' : show.step })
        }
        if (i % 50) continue
        for (const p of show.players) for (const v of [p.turns, p.shown, p.slide, p.rise, p.speed, p.count, p.points, p.rank]) expect(Number.isFinite(v)).toBe(true)
        expect(JSON.stringify(show.says(now))).not.toContain('NaN')
      }
      expect(show.phase).toBe('board')
      for (const p of show.racers) {
        expect(p.rank).toBeGreaterThan(0)
        // Somebody may have left since, so not the number of those who are still there.
        expect(p.rank).toBeLessThanOrEqual(MAX_PLAYERS)
        if (p.times.length) expect(scoreText(game, total(p))).not.toMatch(/NaN|Infinity|undefined/)
      }
    }
  })
})
