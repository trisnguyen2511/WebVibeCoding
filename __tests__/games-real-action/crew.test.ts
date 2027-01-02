import { Beast, BEAST_LIMIT_MS, turnsOf, type Turn } from '@/lib/games/real-action/beast'
import { Lag, Swings, type Crew, type Hand } from '@/lib/games/real-action/crew'
import { Dragon, DRAGON_LIMIT_MS, type Rower } from '@/lib/games/real-action/dragon'
import { packX } from '@/lib/games/real-action/fruit'
import { isCrew, scoreText, SIDED, TOGETHER, TRIP_GAMES, tripTitle, type GameId, type Size } from '@/lib/games/real-action/games'
import { Keep } from '@/lib/games/real-action/keep'
import { BEAD, GONE_MS, HOLE, Platter } from '@/lib/games/real-action/platter'
import { Saw } from '@/lib/games/real-action/saw'
import { Show } from '@/lib/games/real-action/show'
import { PERFECT, Tower } from '@/lib/games/real-action/tower'
import { packTilt } from '@/lib/games/real-action/sumo'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
const hand = (id = 'an', more: Partial<Hand> = {}): Hand => ({ id, here: true, kid: false, x: 0, at: 0, ...more })
function run(game: Crew, hands: Hand[], from: number, to: number, each?: (ms: number) => void) { for (let ms = from; ms < to && !game.over; ms += 16) { each?.(ms); game.tick(ms, hands) } }

describe('what the crews share', () => {
  it('a swing counts once, and two that are nearly one are one', () => {
    const s = new Swings()
    expect([s.news([hand()]).length, s.news([hand('an', { at: 500 })]).length, s.news([hand('an', { at: 500 })]).length, s.news([hand('an', { at: 600 })]).length, s.news([hand('an', { at: 900 })]).length]).toEqual([0, 1, 0, 0, 1])
  })
  it('learns how late a TV is, and never more than it can be', () => {
    const lag = new Lag()
    for (const late of [150, 160, 900]) lag.add(late)
    expect(lag.ms).toBe(60)
    for (const late of [140, 155]) lag.add(late)
    expect(lag.ms).toBeGreaterThan(130)
    for (let i = 0; i < 7; i++) lag.add(400)
    expect(lag.ms).toBe(240)
  })
  it('four games for everybody, two for two sides', () => {
    expect([TOGETHER.length, SIDED.length]).toEqual([6, 2])
    expect([isCrew('tang-bong'), isCrew('keo-co'), isCrew('dem-chim')]).toEqual([true, true, false])
    expect([scoreText('tang-bong', -12), scoreText('xep-banh', -7), scoreText('danh-quai', 31200), scoreText('danh-quai', BEAST_LIMIT_MS + 3000)]).toEqual(['12 điểm', 'cao 7 tầng', 'hạ quái sau 31.2 giây', 'quái chạy thoát'])
  })
})

describe('Tâng Bóng', () => {
  it('goes to somebody else with every blow, and alone to oneself', () => {
    const keep = new Keep(3, 0), crew = [hand('an'), hand('bi')]
    let was = ''
    run(keep, crew, 0, 30000, (ms) => { const b = keep.balls[0]; if (b && b.burst === null && ms >= b.due && b.to !== was) { was = b.to; crew.forEach((h) => { if (h.id === b.to) h.at = ms }) } })
    expect(keep.hits).toBeGreaterThan(10)
    expect(keep.drops).toBe(0)
    expect(keep.stars).toBe(3)
    const alone = new Keep(3, 0), one = [hand()]
    run(alone, one, 0, 20000, (ms) => { const b = alone.balls[0]; if (b && ms >= b.due && ms - one[0].at > 600) one[0].at = ms })
    expect(alone.hits).toBeGreaterThan(4)
  })
  it('a wild swing misses and tires the arm; waving all the time is no use', () => {
    const keep = new Keep(5, 0), crew = [hand()]
    run(keep, crew, 0, 40, undefined)
    const { due } = keep.balls[0]
    run(keep, crew, 48, due - 600)
    crew[0].at = due - 620
    run(keep, crew, due - 600, due - 200)
    expect(keep.last?.wild).toBe(true)
    crew[0].at = due - 200
    run(keep, crew, due - 200, due)
    expect(keep.hits).toBe(0)
    const wave = new Keep(5, 1), arm = [hand()]
    run(wave, arm, 0, wave.ms + 100, (ms) => { if (ms - arm[0].at >= 350) arm[0].at = ms })
    expect([wave.hits, wave.stars]).toEqual([0, 1])
  })
  it('bursts when nobody comes, once; whoever has gone is not to blame', () => {
    const keep = new Keep(1, 0), crew = [hand()]
    run(keep, crew, 0, 6000)
    expect([keep.hits, keep.drops]).toEqual([0, 1])
    const gone = new Keep(1, 0), two = [hand('an'), hand('bi')]
    run(gone, two, 0, 2000)
    two.forEach((h) => { if (h.id === gone.balls[0].to) h.here = false })
    gone.tick(2016, two)
    expect(two.find((h) => h.id === gone.balls[0].to)?.here).toBe(true)
  })
  it('two balloons keep apart', () => {
    for (let seed = 0; seed < 20; seed++) {
      const keep = new Keep(seed, 2), crew = [hand('an')], done = new Set<number>()
      run(keep, crew, 0, keep.ms, (ms) => {
        const next = keep.balls.filter((b) => b.burst === null).sort((a, b) => a.due - b.due)[0]
        if (next && ms >= next.due && !done.has(next.n)) { done.add(next.n); crew[0].at = ms }
        const [a, b] = keep.balls
        if (a && b && a.burst === null && b.burst === null) expect(Math.abs(a.due - b.due)).toBeGreaterThan(400)
      })
      expect(keep.hits).toBeGreaterThan(15)
    }
  })
})

describe('Đánh Quái', () => {
  /** Plays like a clock; `off`: how late each of them strikes. */
  const fight = (beast: Beast, crew: Hand[], off: readonly number[], dodge = true) => run(beast, crew, 0, BEAST_LIMIT_MS + 2000, (ms) => {
    const t = beast.turn(ms)
    crew.forEach((h, i) => { h.x = dodge && t && t.act !== 'dap' ? (t.act === 'trai' ? -0.8 : 0.8) : 0; if (t?.act === 'dap' && ms >= t.at + off[i]) h.at = Math.max(h.at, t.at + off[i]) })
  })
  it('begins with a blow, never three swipes in a row', () => {
    for (const size of SIZES) for (let seed = 0; seed < 40; seed++) {
      const all = turnsOf(seed, size), soft = (t: Turn) => t.act !== 'dap'
      expect(all[0].act).toBe('dap')
      for (let i = 2; i < all.length; i++) expect(soft(all[i]) && soft(all[i - 1]) && soft(all[i - 2])).toBe(false)
    }
  })
  it('all together hurts twice as much, however many they are', () => {
    const four = new Beast(2, 0), loose = new Beast(2, 0), one = new Beast(2, 0), ids = ['an', 'bi', 'cu', 'do']
    fight(four, ids.map((id) => hand(id)), [0, 40, 80, 120])
    fight(loose, ids.map((id) => hand(id)), [-200, 0, 150, 250])
    fight(one, [hand()], [30])
    expect(four.beaten).toBe(one.beaten)
    expect(four.stars).toBe(3)
    expect(loose.cost).toBeGreaterThan(four.cost)
  })
  it('whoever does not dodge is dizzy, and the next blow does not count', () => {
    const beast = new Beast(2, 1), crew = [hand()]
    fight(beast, crew, [0], false)
    expect(beast.hurts).toBeGreaterThan(0)
    const good = new Beast(2, 1)
    fight(good, [hand()], [0])
    expect(good.hurts).toBe(0)
    expect(good.cost).toBeLessThan(beast.cost)
  })
  it('gets away from people who do nothing', () => {
    const beast = new Beast(1, 0)
    run(beast, [hand()], 0, BEAST_LIMIT_MS + 1000)
    expect([beast.over, beast.beaten, beast.stars]).toEqual([true, null, 1])
    expect(scoreText('danh-quai', beast.cost)).toBe('quái chạy thoát')
  })
})

describe('Xếp Bánh', () => {
  /** Lets go `off` cakes beside the middle; the phone is `late` ms late. */
  const build = (tower: Tower, off: (n: number) => number, to = 76000, late = 60) => {
    const crew = [hand('an'), hand('bi')]
    let from = -1
    run(tower, crew, 0, to, (ms) => {
      if (!tower.hanging(ms) || tower.from === from || ms < tower.from + 300) return
      const a = tower.swing(ms - late) - tower.x - off(tower.height), b = tower.swing(ms - late - 16) - tower.x - off(tower.height)
      if (a * b > 0) return
      from = tower.from
      crew.forEach((h) => { if (h.id === tower.turn) h.at = ms })
    })
    return tower
  }
  it('in the middle nothing breaks off; beside it the tower gets thinner', () => {
    const good = build(new Tower(0), () => 0, 20000), poor = build(new Tower(0), () => 0.25, 20000)
    expect(good.height).toBeGreaterThan(5)
    expect([good.w, good.lives]).toEqual([1, 4])
    expect(good.tiers.every((t) => t.perfect)).toBe(true)
    expect(poor.w).toBeLessThan(0.8)
    expect(good.tiers.slice(0, 4).map((t) => t.by)).toEqual(['an', 'bi', 'an', 'bi'])
  })
  it('beside the tower costs a life, and the last one ends it', () => {
    const tower = build(new Tower(1), () => 1.12)
    expect([tower.over, tower.height, tower.lives]).toEqual([true, 0, 0])
    expect(tower.stars).toBe(1)
  })
  it('a cake grows again after two that fit', () => {
    const tower = build(new Tower(0), (n) => (n === 0 ? 0.3 : 0), 26000)
    expect(tower.tiers[0].w).toBeLessThan(0.75)
    expect(tower.w).toBeGreaterThan(tower.tiers[0].w)
    expect(PERFECT).toBeLessThan(0.2)
  })
  it('does not wait for ever', () => {
    const tower = new Tower(0), crew = [hand('an'), hand('bi')]
    run(tower, crew, 0, 9000)
    expect(tower.turn).toBe('bi')
    run(tower, crew, 9000, 90000)
    expect([tower.over, tower.height]).toEqual([true, 0])
  })
})

describe('Kéo Cưa', () => {
  /** Whoever is to pull does so `late` after the beat. */
  const pull = (saw: Saw, hands: Hand[], late: number) => (ms: number) => hands.forEach((h) => { if (saw.sideOf(h.id) === saw.now.side && ms >= saw.now.at + late && h.at < saw.now.at - 200) h.at = ms })
  it('two sides in turn, always quicker, three stars', () => {
    for (const size of SIZES) {
      const saw = new Saw(size), hands = [hand('an'), hand('bi')], first = saw.now.gap
      run(saw, hands, 0, saw.ms + 50, pull(saw, hands, 30))
      expect([saw.sideOf('an'), saw.sideOf('bi'), saw.jams, saw.stars, saw.over]).toEqual([0, 1, 0, 3, true])
      expect(saw.now.gap).toBeLessThan(first)
    }
  })
  it('alone a Mochi sits at the other end, and four are two and two', () => {
    const saw = new Saw(0), one = [hand('an')]
    run(saw, one, 0, 12000, pull(saw, one, 30))
    expect([saw.lent(0, one), saw.lent(1, one), saw.jams]).toEqual([false, true, 0])
    // It does not do the work alone.
    const idle = new Saw(0)
    run(idle, [hand('an')], 0, idle.ms + 50)
    expect(idle.logs).toBeLessThan(0.1)
    const four = ['a', 'b', 'c', 'd'].map((id) => hand(id)), big = new Saw(0)
    big.tick(0, four)
    expect(four.map((h) => big.sideOf(h.id))).toEqual([0, 1, 0, 1])
  })
  it('nobody pulls, or one waves all the time: no log comes off', () => {
    for (const every of [Infinity, 380]) {
      const saw = new Saw(1), hands = [hand('an'), hand('bi')]
      run(saw, hands, 0, saw.ms + 50, (ms) => hands.forEach((h) => { if (ms - h.at > every) h.at = ms }))
      expect([saw.stars, Math.floor(saw.logs)]).toEqual([1, 0])
    }
  })
  it('a jam ends the row and the beat begins slower', () => {
    const saw = new Saw(1), hands = [hand('an'), hand('bi')]
    run(saw, hands, 0, 15000, pull(saw, hands, 30))
    const row = saw.row, gap = saw.now.gap
    expect(row).toBeGreaterThan(8)
    run(saw, hands, 15000, 18000)
    expect([saw.row, saw.longest >= row, saw.now.gap > gap]).toEqual([0, true, true])
  })
})

describe('Nghiêng Mâm', () => {
  it('goes where all lean on the average', () => {
    const roll = (...xs: number[]) => { const p = new Platter(4, 0), hands = xs.map((x, i) => hand(`p${i}`, { x, y: 0 })); p.holes = []; run(p, hands, 0, 700); return p.bead.x }
    expect(roll(1, 1)).toBeGreaterThan(0.1)
    expect(Math.abs(roll(1, -1))).toBeLessThan(0.001)
    expect(roll(1, 0)).toBeLessThan(roll(1, 1))
  })
  it('the rim holds it, without one it drops and comes back in the middle', () => {
    const kept = new Platter(4, 0), lost = new Platter(4, 2), hands = [hand('an', { x: 1, y: 0 })]
    kept.holes = []; lost.holes = []
    run(kept, hands, 0, 6000)
    expect([kept.falls, kept.bead.x]).toEqual([0, expect.closeTo(1 - BEAD, 1)])
    let at = 0
    run(lost, hands, 0, 6000, (ms) => { if (lost.gone !== null && !at) at = ms })
    expect(lost.falls).toBeGreaterThan(0)
    const again = new Platter(4, 2); again.holes = []
    run(again, hands, 0, at + GONE_MS + 60)
    expect([again.gone, Math.hypot(again.bead.x, again.bead.y) < 0.1]).toEqual([null, true])
  })
  it('sweets never lie in a hole, and a hole never starts in the middle', () => {
    for (const size of SIZES) for (let seed = 1; seed < 12; seed++) {
      const p = new Platter(seed, size), hands = [hand('an')]
      run(p, hands, 0, p.ms + 50, () => { for (const s of p.sweets) for (const h of p.holes) expect(Math.hypot(s.x - h.x, s.y - h.y)).toBeGreaterThan(HOLE * 0.8) })
      expect([p.falls, p.over]).toEqual([0, true])
    }
  })
  it('who knows how gets three stars, who whirls about gets one', () => {
    for (const size of SIZES) {
      const good = new Platter(7, size), hands = [hand('an')], wild = new Platter(7, size), mad = [hand('bi')]
      run(good, hands, 0, good.ms + 50, (ms) => Object.assign(hands[0], good.bot('an', 1, ms), { at: 0 }))
      run(wild, mad, 0, wild.ms + 50, (ms) => { mad[0].x = Math.sin(ms / 500); mad[0].y = Math.cos(ms / 410) })
      expect([good.stars, wild.stars]).toEqual([3, 1])
    }
  })
})

describe('Đua Thuyền Rồng', () => {
  const rower = (id: string, side: 0 | 1, more: Partial<Rower> = {}): Rower => ({ ...hand(id), side, ...more })
  /** Everybody strokes every `every` ms, `off` beside the beat. */
  const race = (crew: readonly { side: 0 | 1; every: number; off: number }[], size: Size = 0) => {
    const d = new Dragon(size), all = crew.map(({ side }, i) => rower(`p${i}`, side))
    for (let ms = 0; ms < DRAGON_LIMIT_MS + 1000 && !d.over; ms += 16) { crew.forEach(({ every, off }, i) => { const n = Math.floor((ms - off) / every); if (n > 0) all[i].at = n * every + off }); d.tick(ms, all) }
    return d
  }
  it('together beats one after the other', () => {
    const d = race([{ side: 0, every: 800, off: 0 }, { side: 0, every: 800, off: 60 }, { side: 1, every: 800, off: 0 }, { side: 1, every: 800, off: 400 }])
    expect(d.boats[0].ms).not.toBeNull()
    expect(d.boats[1].m).toBeLessThan(d.boats[0].m * 0.7)
  })
  it('hurrying is no use', () => {
    expect(race([{ side: 0, every: 800, off: 0 }, { side: 1, every: 400, off: 0 }]).lead).toBeLessThan(0)
  })
  it('one alone can keep up with two', () => {
    expect(Math.abs(race([{ side: 0, every: 800, off: 0 }, { side: 1, every: 800, off: 0 }, { side: 1, every: 800, off: 50 }]).lead)).toBeLessThan(0.15)
  })
  it('ends even if nobody rows', () => {
    const d = race([])
    expect([d.over, d.lead]).toEqual([true, 0])
  })
})

describe('on the TV', () => {
  const play = (game: GameId, bots: number) => {
    const show = new Show(0, 5)
    let now = 0, swung = 0
    const say = (more: Partial<PhoneSays> = {}) => show.hear({ t: 'phone', id: 'an', name: 'an', step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: packX(0), ms: null, wish: null, ...more }, now)
    say()
    if (bots) { say({ wish: { n: 1, what: { k: 'bots', n: bots } } }); show.tick(now += 20) }
    say({ wish: { n: 2, what: { k: 'play', game, size: 0 } } })
    for (let i = 0; i < 12000 && show.phase !== 'board'; i++) {
      show.tick(now += 20)
      const ms = now - show.startAt, { crew, dragon } = show
      if (show.phase !== 'play') { swung = 0; say(); continue }
      const q = crew && game !== 'danh-quai' ? crew.bot('an', 1, ms) : crew ? crew.bot('bot-9', 1, ms) : { x: 0, swing: !!dragon && Math.floor(ms / 800) * 800 > swung }
      if (q.swing && ms - swung > 300) swung = ms
      say({ count: game === 'nghieng-mam' ? packTilt(q.x, ('y' in q && q.y) || 0) : packX(q.x), turns: swung / 1000 })
    }
    return show
  }
  it.each(['tang-bong', 'danh-quai', 'xep-banh', 'keo-cua', 'nghieng-mam'] as const)('%s: everybody gets the same, the record is of people only', (game) => {
    const alone = play(game, 0), mixed = play(game, 2)
    for (const show of [alone, mixed]) {
      expect(show.phase).toBe('board')
      expect(show.racers.every((p) => p.rank === 1 && p.won === show.stars)).toBe(true)
    }
    expect(alone.stars).toBe(3)
    expect(Object.values(alone.best).map((b) => b.name)).toEqual(['cả đội'])
    expect(Object.values(mixed.best)).toHaveLength(0)
  })
  it('Hành trình đồng đội: all games for everybody, stars out of twelve, alone too, and then once more', () => {
    for (const ids of [['an'], ['an', 'bi']]) {
      const show = new Show(0, 9)
      let now = 0
      const say = (id: string, more: Partial<PhoneSays> = {}) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: packX(0), ms: null, wish: null, ...more }, now)
      const go = (until: () => boolean) => { for (let i = 0; i < 90000 && !until(); i++) { show.tick(now += 20); ids.forEach((id) => say(id)) } }
      ids.forEach((id) => say(id))
      say('an', { wish: { n: 1, what: { k: 'cup', size: 0, trip: true, teams: true } } })
      expect([show.cup?.games.length, new Set(show.cup?.games).size, show.cup?.games.every((id) => TOGETHER.includes(id))]).toEqual([4, 4, true])
      expect([show.cup?.teams, show.players.some((p) => p.bot), show.double]).toEqual([null, false, false])
      let sum = 0
      for (let g = 0; g < TRIP_GAMES; g++) {
        go(() => show.phase === 'board' && show.cup?.at === g)
        sum += show.stars
        expect(show.cup?.trip).toBe(sum)
        expect(show.racers.every((p) => p.rank === 1)).toBe(true)
        if (g === TRIP_GAMES - 1) expect(show.double).toBe(false)
      }
      go(() => !!show.cup?.final)
      expect(show.says(now).cup).toMatchObject({ final: true, trip: sum, of: TRIP_GAMES })
      // Nobody did anything: a crew can only be merry, and there is nothing to remember.
      expect(Object.keys(show.best).filter((k) => !k.startsWith('cheo-thuyen'))).toEqual([])
      expect(show.racers.map((p) => p.title)).toEqual(ids.map(() => 'Đội vui vẻ'))
      say('an', { wish: { n: 2, what: { k: 'again' } } })
      expect([show.cup?.final, show.cup?.trip]).toEqual([false, 0])
    }
    expect([tripTitle(12, 4), tripTitle(8, 4), tripTitle(4, 4)]).toEqual(['Đội huyền thoại', 'Đội ăn ý', 'Đội vui vẻ'])
  })
  it('the boats: a friend comes along for who is alone, and the quicker boat wins', () => {
    const show = play('thuyen-rong', 0), me = show.racers.find((p) => p.id === 'an')
    expect(show.racers).toHaveLength(2)
    expect(me?.rank).toBe(1)
    expect(me?.ms).toBeGreaterThan(10000)
  })
})
