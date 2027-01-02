import { botMove, trained } from '@/lib/games/real-action/bots'
import { CUP_GAMES, GAMES, type GameId, SIDED, teamsOf, titlesOf, TOGETHER } from '@/lib/games/real-action/games'
import { lights } from '@/lib/games/real-action/lights'
import { cueOf, judge } from '@/lib/games/real-action/pots'
import { CUP_NEXT_MS, Show } from '@/lib/games/real-action/show'
import { Flick, SWING } from '@/lib/games/real-action/stride'
import { offBy } from '@/lib/games/real-action/tea'
import type { PhoneSays, Wish } from '@/lib/games/real-action/wire'

/** One person who never moves, and a clock moved by hand. */
function alone(...names: string[]) {
  const show = new Show(0, 9)
  let now = 0, n = 0
  const who = names.length ? names : ['an']
  const say = (id: string, more: Partial<PhoneSays> = {}) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: show.phase === 'try' ? 9 : 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
  const wish = (what: Wish) => say(who[0], { wish: { n: ++n, what } })
  const run = (ms: number) => { for (const end = now + ms; now < end;) { now += 50; for (const id of who) say(id, { wish: null }); show.tick(now) } }
  const until = (phase: string) => { for (let i = 0; i < 6000 && show.phase !== phase; i++) run(50); expect(show.phase).toBe(phase) }
  who.forEach((id) => say(id))
  run(100)
  return { show, say, wish, run, until, who, bots: () => show.players.filter((p) => p.bot) }
}

describe('bots', () => {
  it('come and go at the wish of the captain, at most three, and never more than there are seats', () => {
    const e = alone('an', 'bi')
    e.wish({ k: 'bots', n: 9 })
    expect(e.bots()).toHaveLength(2)
    expect(new Set(e.show.players.map((p) => p.face)).size).toBe(4)
    e.wish({ k: 'bots', n: 1 })
    expect(e.bots().map((p) => p.name)).toEqual(['Bông'])
    e.wish({ k: 'bots', n: 0 })
    expect(e.bots()).toHaveLength(0)
  })
  it('make room for people, and do not stay without them', () => {
    const e = alone('an')
    e.wish({ k: 'bots', n: 3 })
    expect(e.say('bi')).toBe(true)
    expect(e.bots()).toHaveLength(2)
    expect(e.show.captain?.id).toBe('an')
    e.say('an', { bye: true }); e.say('bi', { bye: true })
    e.show.tick(200)
    expect(e.show.players).toHaveLength(0)
  })
  it.each(GAMES.map((g) => g.id))('play %s to the end against somebody who does nothing, and win', (game) => {
    const e = alone('an')
    e.wish({ k: 'bots', n: 2 })
    e.wish({ k: 'play', game, size: 0 })
    e.until('board')
    expect(e.show.racers).toHaveLength(3)
    // At the rope everybody has a side, and here it is two against one.
    if (SIDED.includes(game)) expect(e.show.racers.map((p) => p.rank).sort().join()).toMatch(/^1,1,3$|^1,2,2$/)
    else expect(e.show.racers.find((p) => p.id === 'an')?.rank).toBe(TOGETHER.includes(game) ? 1 : 3)
    // The TV keeps the records of people only.
    expect(Object.values(e.show.best).some((b) => b.name !== 'an')).toBe(false)
  })
  it('stay within what people can do, and the better the quicker', () => {
    const mean = (game: GameId, skill: number) => {
      let sum = 0
      for (let luck = 1; luck <= 60; luck++) {
        const scene = { game, size: 1 as const, luck, goal: game === 'quan-giay' ? 32 : game === 'cau-ca' ? 4 : 60, lamps: lights(luck, 1), cue: cueOf(luck, 1, 0), birds: 8, line: 60 }
        let ms: number | null = null, turns = 0
        for (let t = 0; t < 90000 && ms === null; t += 50) ({ ms, turns } = botMove(scene, skill, luck, t))
        sum += game === 'hung-qua' || game === 'mochi-bao' || game === 'nhay-day' ? turns : game === 'go-trong' || game === 'nem-vong' ? -turns : game === 'rot-tra' ? offBy(turns, 60) : game === 'dap-nieu' ? judge(ms, scene.cue).time : ms ?? 90000
      }
      return sum / 60
    }
    // The rope has no time of one's own; see rope.test.ts.
    for (const { id } of GAMES.filter((g) => g.id !== 'keo-co')) expect(mean(id, 0.9)).toBeLessThan(mean(id, 0.1))
    expect(mean('quan-giay', 0.95)).toBeGreaterThan(8000)
    expect(mean('dap-nieu', 0.95)).toBeGreaterThan(220)
  })
  it('learn from losing and go easy after winning', () => {
    expect(trained(0.4, true)).toBeGreaterThan(0.4)
    expect(trained(0.4, false)).toBeLessThan(0.4)
    let s = 0.4
    for (let i = 0; i < 20; i++) s = trained(s, true)
    expect(s).toBeLessThan(1)
  })
})

describe('for fun and out', () => {
  it('an animal jumps once per wish between games, not during one, and not for what was before', () => {
    const e = alone('an'), an = e.show.players[0]
    e.say('an', { hops: 0 })
    expect(an.hopAt).toBe(0)
    e.say('an', { hops: 1 })
    const first = an.hopAt
    expect(first).toBeGreaterThan(0)
    e.run(300)
    e.say('an', { hops: 1 })
    expect(an.hopAt).toBe(first)
    e.wish({ k: 'play', game: 'den-do', size: 0 })
    e.say('an', { hops: 2 })
    expect(an.hopAt).toBe(first)
    const late = alone('an')
    late.say('bi', { hops: 7 })
    expect(late.show.players[1].hopAt).toBe(0)
  })
  it('the captain can stop a game in the middle', () => {
    const e = alone('an', 'bi')
    e.wish({ k: 'play', game: 'den-do', size: 2 })
    e.until('play')
    e.run(2000)
    e.wish({ k: 'menu' })
    expect(e.show.phase).toBe('lobby')
    expect(e.show.players.map((p) => p.points)).toEqual([0, 0])
  })
})

describe('the cup', () => {
  it('has a title for everybody, from what they were best at', () => {
    const games = ['dem-chim', 'rot-tra', 'cau-ca', 'keo-co'] as const
    expect(titlesOf(games, [{ 'dem-chim': 1, 'rot-tra': 1, 'cau-ca': 1, 'keo-co': 1 }, { 'dem-chim': 3, 'rot-tra': 2, 'cau-ca': 3, 'keo-co': 2 }, { 'dem-chim': 2, 'rot-tra': 3, 'cau-ca': 2, 'keo-co': 3 }]))
      .toEqual(['Mắt đại bàng', 'Nghệ nhân trà', 'Cần thủ số một'])
    // Came for the last game, and somebody else was better at that.
    expect(titlesOf(games, [{ 'keo-co': 1 }, { 'keo-co': 2 }])).toEqual(['Lực sĩ kéo co', ''])
  })
  it('draws some games, goes on by itself, and names a winner by the points of the cup', () => {
    const e = alone('an', 'bi')
    e.wish({ k: 'cup', size: 0 })
    const played: GameId[] = []
    for (let i = 0; i < CUP_GAMES; i++) {
      played.push(e.show.game)
      e.until('board')
      expect(e.show.cup?.final).toBe(false)
      e.run(CUP_NEXT_MS + 100)
    }
    expect(new Set(played).size).toBe(CUP_GAMES)
    expect([e.show.phase, e.show.cup?.final]).toEqual(['board', true])
    const top = Math.max(...e.show.racers.map((p) => p.cup))
    for (const p of e.show.racers) expect(p.rank === 1).toBe(p.cup === top)
    const titles = e.show.racers.map((p) => p.title)
    expect(titles.every(Boolean) && new Set(titles).size === titles.length).toBe(true)
    e.run(60000)
    expect(e.show.cup?.final).toBe(true)
    e.wish({ k: 'menu' })
    expect(e.show.cup).toBeNull()
    // The next cup starts with what has not been played yet.
    e.wish({ k: 'cup', size: 0 })
    expect(e.show.cup?.games.slice(0, GAMES.length - CUP_GAMES).some((g) => played.includes(g))).toBe(false)
  })
  it('deals two fair teams: children apart, bots apart', () => {
    for (let i = 0; i < 40; i++) {
      const at = () => Math.random(), who = [{ kid: true, bot: false, at: at() }, { kid: false, bot: true, at: at() }, { kid: true, bot: false, at: at() }, { kid: false, bot: false, at: at() }]
      const t = teamsOf(who)
      expect(t.filter((x) => x === 0)).toHaveLength(2)
      expect(t[0]).not.toBe(t[2])
      const all = teamsOf(who.map((w) => ({ ...w, kid: false })))
      expect(all.filter((x) => x === 0)).toHaveLength(2)
    }
    const drawn = new Set(Array.from({ length: 60 }, () => teamsOf([1, 2, 3, 4].map(() => ({ kid: false, bot: false, at: Math.random() }))).map((t, _, l) => (t === l[0] ? 1 : 0)).join('')))
    expect(drawn.size).toBe(3)
  })
  it('two against two: bots fill up, the last game counts double, and a team wins together', () => {
    const e = alone('an', 'bi')
    e.wish({ k: 'cup', size: 0, teams: true })
    expect(e.bots()).toHaveLength(2)
    expect(e.show.players.filter((p) => p.team === 0)).toHaveLength(2)
    let before = [0, 0]
    for (let i = 0; i < CUP_GAMES; i++) {
      if (e.show.game === 'keo-co') for (const p of e.show.racers) expect(p.side).toBe(p.team)
      e.until('board')
      const teams = [...e.show.cup?.teams ?? []], won = teams[0] + teams[1] - before[0] - before[1]
      expect(won).toBe(e.show.racers.reduce((n, p) => n + p.won, 0))
      if (i === CUP_GAMES - 1) for (const p of e.show.racers) expect(p.won % 2).toBe(0)
      before = teams
      e.run(CUP_NEXT_MS + 100)
    }
    const { teams } = e.show.cup ?? {}
    expect(teams).toEqual(before)
    for (const p of e.show.racers) expect(p.rank === 1).toBe(teams?.[p.team ?? 0] === Math.max(...before))
    e.wish({ k: 'again' })
    expect(e.show.cup?.teams).toEqual([0, 0])
    e.wish({ k: 'menu' })
    expect(e.show.players.every((p) => p.team === null)).toBe(true)
  })
  it('somebody who leaves a team is replaced, and somebody asleep keeps the place', () => {
    const e = alone('an', 'bi')
    e.wish({ k: 'cup', size: 0, teams: true })
    e.until('board')
    const bi = e.show.players.find((p) => p.id === 'bi'), team = bi?.team
    // Bi goes home: the phone says so.
    e.who.pop()
    e.say('bi', { bye: true })
    e.run(CUP_NEXT_MS + 100)
    expect(e.show.racers).toHaveLength(4)
    for (const t of [0, 1]) expect(e.show.racers.filter((p) => p.team === t)).toHaveLength(2)
    expect(e.bots().some((p) => p.team === team)).toBe(true)
    // One screen is dark when the next one starts.
    const f = alone('an', 'bi')
    f.who.pop()
    f.run(7000)
    f.wish({ k: 'cup', size: 0, teams: true })
    expect(f.show.cup?.teams).toEqual([0, 0])
    expect(f.show.racers).toHaveLength(3)
    for (const t of [0, 1]) expect(f.show.players.filter((p) => p.team === t)).toHaveLength(2)
  })
  it('whoever only held the other end of the rope goes home afterwards', () => {
    const e = alone('an')
    e.wish({ k: 'play', game: 'keo-co', size: 0 })
    expect(e.bots()).toHaveLength(1)
    e.until('board')
    e.wish({ k: 'menu' })
    expect(e.bots()).toHaveLength(0)
  })
  it('brings two bots for somebody who is alone, and the captain can hurry it on', () => {
    const e = alone('an')
    e.wish({ k: 'cup', size: 1 })
    expect(e.bots()).toHaveLength(2)
    e.until('board')
    const first = e.show.game
    e.wish({ k: 'again' })
    expect(e.show.phase).not.toBe('board')
    expect(e.show.game).not.toBe(first)
  })
})

describe('the move is shown once', () => {
  it('the second time the game starts at once, until somebody new comes', () => {
    const e = alone('an')
    const play: Wish = { k: 'play', game: 'dap-nieu', size: 0 }
    e.wish(play)
    expect(e.show.phase).toBe('try')
    e.until('board')
    e.wish({ k: 'again' })
    expect(e.show.phase).toBe('count')
    e.until('board')
    e.say('bi')
    e.wish({ k: 'again' })
    expect(e.show.phase).toBe('try')
  })
})

describe('an arm shows how hard it swings', () => {
  const G = 9.8
  const swing = (f: Flick, from: number, hard: number) => { let n = 0; for (let t = 0; t < 900; t += 16) if (f.push({ x: 0, y: G + (t < 300 ? hard * Math.sin((t / 300) * Math.PI) : 0), z: 0 }, from + t)) n++; return n }
  const taught = (...hard: number[]) => { const f = new Flick(); f.learn(true); f.push({ x: 0, y: G, z: 0 }, 1); hard.forEach((h, i) => swing(f, 20 + i * 900, h)); f.learn(false); return f }
  it('a gentle one is heard afterwards, a strong one has to be strong again', () => {
    const child = taught(13, 14)
    expect(child.needs).toBeLessThan(SWING)
    expect(swing(child, 9000, 13)).toBe(1)
    const grown = taught(40, 45, 38)
    expect(grown.needs).toBeGreaterThan(SWING)
    expect(swing(grown, 9000, 14)).toBe(0)
  })
  it('without any practice it stays as it was', () => expect(taught().needs).toBe(SWING))
})
