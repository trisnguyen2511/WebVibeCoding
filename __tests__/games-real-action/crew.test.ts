import { ASKS, ASKS_EACH, leanTo, Mind, READ_MS, wayOf } from '@/lib/games/real-action/mind'
import { BALL, FIELD, NET, Soccer, SOCCER_LIMIT_MS } from '@/lib/games/real-action/soccer'
import { PICTURES, Sketch, TOUCH, dotsOf } from '@/lib/games/real-action/sketch'
import { Beast, BEAST_LIMIT_MS, turnsOf, type Turn } from '@/lib/games/real-action/beast'
import { Lag, Swings, type Crew, type Hand } from '@/lib/games/real-action/crew'
import { Dragon, DRAGON_LIMIT_MS, type Rower } from '@/lib/games/real-action/dragon'
import { packX } from '@/lib/games/real-action/fruit'
import { isCrew, LONG_TRIP_GAMES, MOST_STARS, starsOf, scoreText, SIDED, TOGETHER, TRIP_GAMES, tripTitle, type GameId, type Size } from '@/lib/games/real-action/games'
import { Keep } from '@/lib/games/real-action/keep'
import { LOOK_MS, Mime, packPick, readPick, SKIP } from '@/lib/games/real-action/mime'
import { BEAD, GONE_MS, HOLE, Platter } from '@/lib/games/real-action/platter'
import { Saw } from '@/lib/games/real-action/saw'
import { JAM_MS, Ship, type Order } from '@/lib/games/real-action/ship'
import { Show } from '@/lib/games/real-action/show'
import { PERFECT, Tower } from '@/lib/games/real-action/tower'
import { packTilt } from '@/lib/games/real-action/sumo'
import { Band, TUNES } from '@/lib/games/real-action/band'
import { BEAM, DARK_MS, GHOST_MS, Ghosts, ROOM } from '@/lib/games/real-action/ghosts'
import { BODY, Maze, PEEP_MS, planOf, stepsTo } from '@/lib/games/real-action/maze'
import { Volley, VOLLEY_LIMIT_MS } from '@/lib/games/real-action/volley'
import { WORDS } from '@/lib/games/real-action/words'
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
    expect([TOGETHER.length, SIDED.length]).toEqual([13, 4])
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

describe('Diễn Đi, Đoán Nào', () => {
  const upTo = (m: Mime, hands: Hand[], from: number, ready: () => boolean) => { let ms = from; for (; ms < from + 90000 && !ready(); ms += 16) m.tick(ms, hands); return ms }
  it('words: all different, and every one says how', () => {
    const all = WORDS.flat()
    expect([new Set(all.map((w) => w.name)).size, all.length]).toEqual([60, 60])
    // The name must not give itself away to somebody alone.
    for (const w of all) expect(w.act.toLowerCase()).not.toContain(w.name.toLowerCase())
  })
  it('one acts, in turn; four different words, and the right one is among them', () => {
    const m = new Mime(3, 1), hands = ['a', 'b', 'c'].map((id) => hand(id)), seen: (string | null)[] = []
    let ms = 0
    for (let n = 0; n < 5; n++) {
      ms = upTo(m, hands, ms, () => m.now?.n === n && !m.shown)
      const r = m.now!
      seen.push(r.actor)
      expect(new Set(r.options.map((o) => o.name)).size).toBe(4)
      expect(r.options[r.answer]).toBe(r.word)
      ms = upTo(m, hands, ms, () => ms >= 0 && m.says(ms).mime!.open || true) + LOOK_MS + 20
      hands.forEach((h) => { h.code = packPick(n, r.answer) })
      m.tick(ms, hands)
      // Who acts does not count as a guess.
      expect([m.taken.size, m.taken.has(r.actor!), m.right]).toEqual([2, false, n + 1])
    }
    expect(seen).toEqual(['a', 'b', 'c', 'a', 'b'])
  })
  it('too early, or for the word before, counts for nothing; a choice stands', () => {
    const m = new Mime(4, 0), a = hand('a'), b = hand('b'), c = hand('c'), hands = [a, b, c]
    const ms = upTo(m, hands, 0, () => !!m.now), r = m.now!
    b.code = packPick(0, r.answer)
    m.tick(ms + 500, hands)
    expect(m.taken.size).toBe(0)
    b.code = packPick(0, (r.answer + 1) % 4)
    m.tick(ms + LOOK_MS + 50, hands)
    b.code = packPick(0, r.answer)
    m.tick(ms + LOOK_MS + 100, hands)
    expect(m.taken.get('b')).toBe((r.answer + 1) % 4)
    c.code = packPick(0, r.answer)
    m.tick(ms + LOOK_MS + 150, hands)
    expect([m.right, m.shown?.share]).toEqual([0.5, 0.5])
    expect(readPick(packPick(7, 3))).toEqual({ n: 7, pick: 3 })
  })
  it('only who acts can ask for another word, and alone one can too', () => {
    const m = new Mime(4, 0), a = hand('a'), b = hand('b'), ms = upTo(m, [a, b], 0, () => !!m.now)
    b.code = packPick(0, SKIP)
    m.tick(ms + 100, [a, b])
    expect(m.shown).toBeNull()
    a.code = packPick(0, SKIP)
    m.tick(ms + 200, [a, b])
    expect([m.shown!.skipped, m.missed]).toEqual([true, 0])
    const one = new Mime(4, 0), me = hand('a'), at = upTo(one, [me], 0, () => !!one.now)
    expect(one.now!.actor).toBeNull()
    me.code = packPick(0, SKIP)
    one.tick(at + 100, [me])
    expect(one.shown!.skipped).toBe(true)
  })
  it('tapping blindly gets one star, and somebody who leaves the stage is replaced', () => {
    for (const size of SIZES) {
      let sum = 0
      for (let seed = 1; seed < 11; seed++) {
        const m = new Mime(seed, size), hands = ['a', 'b', 'c'].map((id) => hand(id))
        run(m, hands, 0, m.ms + 30000, () => hands.forEach((h, i) => { h.code = m.now ? packPick(m.now.n, (i + m.now.n) % 4) : 0 }))
        expect(m.over).toBe(true)
        sum += m.stars
      }
      expect(sum / 10).toBeLessThan(1.5)
    }
    const m = new Mime(5, 1), hands = [hand('a'), hand('b'), hand('c')], ms = upTo(m, hands, 0, () => !!m.now)
    hands[0].here = false
    m.tick(ms + 50, hands)
    expect([m.now!.actor, m.missed]).toEqual(['c', 0])
  })
})

describe('Phi Thuyền Hô Hào', () => {
  /** Does what it is told after a while. */
  const obey = (h: Hand, o: Order | undefined, ms: number, after: number) => { h.x = 0; if (!o || ms < o.at + after) return; if (o.act === 'trai') h.x = -0.9; else if (o.act === 'phai') h.x = 0.9; else if (ms - h.at > 300) h.at = ms }
  it('an order stands on the phone of somebody else, one each, and never on two', () => {
    for (let seed = 1; seed < 8; seed++) {
      const ship = new Ship(seed, 1), hands = ['a', 'b', 'c'].map((id) => hand(id))
      run(ship, hands, 0, ship.ms + 50, (ms) => {
        hands.forEach((h) => obey(h, ship.orderFor(h.id), ms, 1500))
        const from = ship.orders.map((o) => o.from), to = ship.orders.map((o) => o.to)
        expect([new Set(from).size, new Set(to).size]).toEqual([from.length, to.length])
        for (const o of ship.orders) expect([o.from === o.to, o.from === null]).toEqual([false, false])
      })
      expect([ship.stars, ship.wrong, ship.late, ship.over]).toEqual([3, 0, 0, true])
    }
  })
  it('alone, and for a player without a phone, it stands on the TV', () => {
    const ship = new Ship(2, 0)
    run(ship, [hand('an'), hand('bot-0')], 0, 1700)
    expect(ship.orders.map((o) => o.from)).toEqual([null, null])
    expect(ship.says().orders).toEqual([])
  })
  it('the wrong move jams the lever, and what is done meanwhile does not count', () => {
    let seed = 1
    while ((() => { const s = new Ship(seed, 0); run(s, [hand('an')], 0, 1600); return s.orders[0].act !== 'trai' })()) seed++
    const ship = new Ship(seed, 0), h = hand('an'), at = 1600
    run(ship, [h], 0, at)
    h.at = at
    ship.tick(at, [h])
    expect([ship.wrong, ship.jammed('an', at + 10)]).toEqual([1, true])
    h.x = -0.9
    run(ship, [h], at + 16, at + JAM_MS - 40)
    expect(ship.done).toBe(0)
    run(ship, [h], at + JAM_MS - 40, at + JAM_MS + 700)
    expect(ship.done).toBe(1)
  })
  it('trying everything, or nothing, gets nowhere', () => {
    for (const wild of [true, false]) {
      const ship = new Ship(5, 1), hands = [hand('a'), hand('b')]
      run(ship, hands, 0, ship.ms + 50, (ms) => { if (wild) hands.forEach((h) => { h.x = Math.floor(ms / 600) % 2 ? 0.9 : -0.9; if (ms - h.at > 400) h.at = ms }) })
      expect([ship.stars, ship.cost]).toEqual([1, expect.closeTo(0)])
    }
  })
  it('who leaves takes their orders along', () => {
    const ship = new Ship(3, 0), hands = [hand('a'), hand('b')]
    run(ship, hands, 0, 1700)
    expect(ship.orders).toHaveLength(2)
    hands[1].here = false
    run(ship, hands, 1700, 1740)
    expect(ship.orders.filter((o) => o.to === 'b' || o.from === 'b')).toEqual([])
    run(ship, hands, 1740, 2700)
    expect(ship.orders.map((o) => [o.to, o.from])).toEqual([['a', null]])
  })
})

describe('Ban Nhạc Mochi', () => {
  /** Everybody plays their notes, `late` after the right moment; `null`: lets it pass. */
  const concert = (b: Band, hands: Hand[], late: (id: string, n: number) => number | null, each?: (ms: number) => void) => {
    for (let ms = 0; !b.over; ms += 16) {
      for (const h of hands) { const q = b.notes.find((a) => a.who.includes(h.id) && !a.got[h.id] && !a.done), off = q ? late(h.id, q.n) : null; if (q && off !== null && ms >= q.due + off && h.at < q.due + off) h.at = q.due + off }
      b.tick(ms, hands)
      each?.(ms)
    }
    return b
  }
  it('every tune ends on a whole bar, and the two of an evening are not the same', () => {
    for (const t of TUNES) expect([t.name, t.notes.reduce((s, [, n]) => s + n, 0) % 4]).toEqual([t.name, 0])
    for (let seed = 0; seed < 40; seed++) { const { tunes } = new Band(seed, 1); expect(tunes[0]).not.toBe(tunes[1]) }
  })
  it('nobody gets two notes too close, all get about as many, and none is lost', () => {
    for (const size of SIZES) for (const n of [1, 2, 3, 4]) {
      const b = new Band(7, size), hands = Array.from({ length: n }, (_, i) => hand(`p${i}`)), mine: Record<string, number[]> = {}, seen = new Set<number>()
      concert(b, hands, () => 60, () => { for (const q of b.notes) if (!seen.has(q.n)) { seen.add(q.n); for (const id of q.who) (mine[id] ??= []).push(q.due) } })
      const counts = Object.values(mine).map((a) => a.length)
      expect(Object.keys(mine)).toHaveLength(n)
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(4)
      for (const dues of Object.values(mine)) dues.slice(1).forEach((d, i) => expect(d - dues[i]).toBeGreaterThanOrEqual(700))
      expect(seen.size).toBe(b.tunes.reduce((s, t) => s + TUNES[t].notes.length, 0))
      expect([b.stars, b.strays]).toEqual([3, 0])
    }
  })
  it('a long note is for everybody', () => { const b = new Band(3, 0), hands = [hand('a'), hand('b')]; let all = 0; concert(b, hands, () => 60, () => { all = Math.max(all, ...b.notes.map((q) => q.who.length)) }); expect(all).toBe(2) })
  it('a TV that is always late is no fault of the band, one who sleeps leaves holes', () => {
    expect(concert(new Band(5, 1), [hand('a'), hand('b')], () => 190).stars).toBe(3)
    const half = concert(new Band(5, 1), [hand('a'), hand('b')], (id) => (id === 'a' ? 60 : null))
    expect([half.missed.every((m) => m.id === 'b'), half.score > 0.35, half.score < 0.65]).toEqual([true, true, true])
  })
  it('sleeping and waving all the time are one star', () => {
    for (const size of SIZES) {
      const wild = new Band(5, size), two = [hand('a'), hand('b')]
      for (let ms = 0; !wild.over; ms += 16) { two.forEach((h, i) => { if (ms - h.at > 350 + i * 20) h.at = ms }); wild.tick(ms, two) }
      expect([wild.stars, concert(new Band(5, size), [hand('a')], () => null).cost === 0]).toEqual([1, true])
    }
  })
  it('somebody leaves: the others get the notes', () => {
    const b = new Band(5, 0), hands = [hand('a'), hand('b')]
    concert(b, hands, () => 60, (ms) => { if (ms > 12000) hands[1].here = false; if (ms > 17000) expect(b.notes.every((q) => !q.who.includes('b'))).toBe(true) })
    expect(b.stars).toBeGreaterThan(1)
  })
})

describe('Bắt Ma', () => {
  /** So many torches follow the first ghost of that kind. */
  const hunt = (g: Ghosts, n: number, until: number, kind?: 'be' | 'to') => {
    const hands = Array.from({ length: n }, (_, i) => hand(`p${i}`, { x: 0, y: 0 }))
    for (let ms = 0; ms < until && !g.over; ms += 16) {
      const q = g.ghosts.find((a) => !kind || a.kind === kind)
      if (q) for (const h of hands) { h.x = q.x / ROOM.x; h.y = q.y / ROOM.y }
      g.tick(ms, hands)
    }
    return g
  }
  const first = (n: number) => { const g = new Ghosts(5, 0), hands = Array.from({ length: n }, (_, i) => hand(`p${i}`, { x: 0, y: 0 })); for (let ms = 0; ms < 20000; ms += 16) { const q = g.ghosts[0]; if (q) for (const h of hands) { h.x = q.x / ROOM.x; h.y = q.y / ROOM.y } g.tick(ms, hands); if (g.caught) return ms } return Infinity }
  it('two lights on one catch it much quicker', () => {
    expect(first(1)).toBeLessThan(4500)
    expect(first(1) - first(2)).toBeGreaterThan(500)
  })
  it('the big one is not impressed by one torch, two get it, and it counts three', () => {
    const catchBig = (n: number) => {
      const g = new Ghosts(5, 0), hands = [hand('a'), hand('b')]
      g.tick(0, hands)
      for (let ms = 0; ms < 2500; ms += 16) g.tick(ms, hands)
      g.ghosts = [{ n: 99, kind: 'to', x: 0, y: 0, born: 0, hold: 0, lit: 0, turn: 0 }]
      const before = g.points
      for (let ms = 2500; ms < 7000 && g.ghosts.some((q) => q.n === 99); ms += 16) { const q = g.ghosts.find((a) => a.n === 99); if (q) hands.forEach((h, i) => { h.x = i < n ? q.x / ROOM.x : Math.sign(-q.x || 1); h.y = i < n ? q.y / ROOM.y : Math.sign(-q.y || 1) }); g.tick(ms, hands) }
      return g.ghosts.some((q) => q.n === 99) ? 0 : g.points - before
    }
    expect([catchBig(1), catchBig(2)]).toEqual([0, 3])
  })
  it('alone there are no big ones', () => { const g = new Ghosts(5, 1); let big = 0; const me = [hand('an')]; for (let ms = 0; ms < 30000; ms += 16) { const q = g.ghosts[0]; if (q) { me[0].x = q.x / ROOM.x; me[0].y = q.y / ROOM.y } g.tick(ms, me); big += g.ghosts.filter((a) => a.kind === 'to').length } expect([big, g.points > 5]).toEqual([0, true]) })
  it('they stay in the attic', () => { const g = new Ghosts(9, 1), hands = [hand('a'), hand('b')]; for (let ms = 0; ms < GHOST_MS; ms += 16) { hands[0].x = Math.sin(ms / 700); hands[1].x = Math.cos(ms / 900); g.tick(ms, hands); for (const q of g.ghosts) expect([Math.abs(q.x) < ROOM.x - 0.1, Math.abs(q.y) < ROOM.y - 0.1]).toEqual([true, true]) } })
  it('a bat that wakes puts out every torch for a while', () => {
    const g = new Ghosts(4, 2), hands = [hand('a'), hand('b')]
    let woke = 0
    for (let ms = 0; ms < 12000 && !woke; ms += 16) { const b = g.bats[0]; if (b) { hands[0].x = b.x / ROOM.x; hands[0].y = b.y / ROOM.y } g.tick(ms, hands); if (g.frights) woke = ms }
    expect(woke).toBeGreaterThan(0)
    expect([g.dark(woke + 100), g.dark(woke + DARK_MS + 50)]).toEqual([true, false])
    for (let ms = woke + 16; ms < woke + 400; ms += 16) { const q = g.ghosts[0]; hands.forEach((h) => { h.x = q.x / ROOM.x; h.y = q.y / ROOM.y }); g.tick(ms, hands) }
    expect(g.ghosts.every((q) => !q.lit)).toBe(true)
  })
  it('a torch that lies still, or waves about, is one star; hunting is three', () => {
    for (const size of SIZES) {
      const lazy = new Ghosts(6, size), wild = new Ghosts(6, size), two = [hand('a'), hand('b')]
      for (let ms = 0; ms < GHOST_MS + 50; ms += 16) lazy.tick(ms, [hand('a'), hand('b')])
      for (let ms = 0; ms < GHOST_MS + 50; ms += 16) { two.forEach((h, i) => { h.x = Math.sin(ms / 900 + i); h.y = Math.sin(ms / 400 + i) }); wild.tick(ms, two) }
      expect([lazy.over, lazy.stars, wild.stars, hunt(new Ghosts(6, size), 2, GHOST_MS + 50).stars]).toEqual([true, 1, 1, 3])
    }
    expect(BEAM).toBeLessThan(ROOM.y / 2)
  })
})

describe('Mê Cung Tối', () => {
  it('tells nobody the way before it is known who has the lamp', () => {
    const maze = new Maze(3, 0), crew = [hand('an'), hand('bi')]
    expect(maze.says().maze).toBe(null)
    maze.tick(0, crew)
    expect(maze.says().maze?.driver).toBe(maze.driver)
  })
  it('every maze has a way out around the pits, from every cell a way, and the same seed is the same maze', () => {
    for (const size of SIZES) for (let seed = 0; seed < 120; seed++) {
      const p = planOf(seed, size), far = stepsTo(p, p.exit)
      expect(far[p.from]).toBeGreaterThan(3)
      expect(far[p.from]).toBeLessThan(99)
      expect(p.pits.includes(p.exit) || p.pits.includes(p.from)).toBe(false)
      expect(far.every((n, c) => n < 99 || p.pits.includes(c) || p.pits.length > 0)).toBe(true)
      expect(planOf(seed, size)).toEqual(p)
    }
  })
  it('nobody walks through a wall, however they steer', () => {
    for (let seed = 0; seed < 12; seed++) {
      const m = new Maze(seed, 0), hands = [hand('an', { x: 0, y: 0 }), hand('bi', { x: 0, y: 0 })]
      let { x, y, n } = m
      for (let ms = 0; ms < 20000; ms += 16) {
        const a = Math.sin(ms * 0.0007 * (seed + 1)) * 9
        for (const h of hands) { h.x = Math.cos(a); h.y = Math.sin(a) }
        const { open, w } = m.plan
        m.tick(ms, hands)
        if (m.n === n) {
          const from = Math.floor(x) + Math.floor(y) * w, dx = Math.floor(m.x) - Math.floor(x), dy = Math.floor(m.y) - Math.floor(y)
          if (dx) expect(open[from] & (dx > 0 ? 1 : 4)).toBeTruthy()
          if (dy) expect(open[from] & (dy > 0 ? 2 : 8)).toBeTruthy()
        }
        ({ x, y, n } = m)
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(BODY * 0.39)
      }
    }
  })
  it('only the one with the lamp steers, and the lamp goes round', () => {
    const m = new Maze(3, 0), hands = [hand('an'), hand('bi')]
    m.tick(0, hands)
    expect(m.driver).toBe('an')
    hands[1].x = hands[1].y = 1
    const { x, y } = m
    run(m, hands, 16, 3000)
    expect([m.x, m.y]).toEqual([x, y])
    hands[1].x = hands[1].y = 0
    const drive = (until: number) => { for (let ms = 3000; ms < until && m.found < 1; ms += 16) { Object.assign(hands[0], { x: m.bot('an', 1).x, y: m.bot('an', 1).y }); m.tick(ms, hands) } }
    drive(60000)
    expect(m.found).toBe(1)
    run(m, hands, (m.foundAt ?? 0) + 16, (m.foundAt ?? 0) + 2000)
    expect([m.driver, m.n]).toEqual(['bi', 1])
  })
  it('the map goes to the phones when there is somebody to tell the way, and alone one sees it first', () => {
    const two = new Maze(3, 1), one = new Maze(3, 1)
    two.tick(1000, [hand('an'), hand('bi')])
    one.tick(1000, [hand('an'), hand('bot-0')])
    expect([two.says().maze?.driver, two.lit(1000), one.says().maze, one.lit(1000), one.lit(PEEP_MS + 2000), one.driver]).toEqual(['an', false, null, true, false, 'an'])
  })
  it('a pit sends back to the start', () => {
    const seed = Array.from({ length: 200 }, (_, n) => n).find((n) => { const p = planOf(n, 2); return p.pits.some((c) => stepsTo({ ...p, pits: [] }, c)[p.from] < 99) }) as number
    const m = new Maze(seed, 2), hands = [hand('an'), hand('bi')]
    m.tick(0, hands)
    const pit = m.plan.pits[0], home = [m.x, m.y]
    m.x = (pit % m.plan.w) + 0.5; m.y = Math.floor(pit / m.plan.w) + 0.5
    run(m, hands, 1000, 1100)
    expect(m.falls).toBe(1)
    run(m, hands, 1100, 2300)
    expect([m.x, m.y, m.falls]).toEqual([...home, 1])
  })
  it('standing still is one star', () => {
    for (const size of SIZES) { const m = new Maze(8, size); run(m, [hand('an'), hand('bi')], 0, 130000); expect([m.over, m.stars, m.found]).toEqual([true, 1, 0]) }
  })
})

describe('Bóng Chuyền', () => {
  it('the first ball comes to the sides in turns, whoever scores', () => {
    const game = new Volley(5, 0), crew = [{ ...hand('an'), side: 0 as const }, { ...hand('bi'), side: 1 as const }], to: string[] = []
    let n = -1
    for (let ms = 0; !game.over; ms += 20) { game.tick(ms, crew); if (game.ball && game.ball.n !== n) { n = game.ball.n; to.push(game.ball.to) } }
    expect(to.length).toBeGreaterThan(3)
    expect(to.every((id, i) => !i || id !== to[i - 1])).toBe(true)
  })
  const four = (): Rower[] => ['a', 'b', 'c', 'd'].map((id, i) => ({ ...hand(id), side: (i % 2) as 0 | 1 }))
  /** Everybody swings `late` after the right moment; `null`: not at all. */
  const play = (v: Volley, crew: Rower[], late: (r: Rower) => number | null, until = VOLLEY_LIMIT_MS + 100, each?: (ms: number) => void) => {
    for (let ms = 0; ms < until && !v.over; ms += 16) {
      const b = v.ball, r = crew.find((q) => q.id === b?.to), off = r ? late(r) : null
      if (b && r && off !== null && ms >= b.due + off && r.at < b.due + off - 1) r.at = b.due + off
      v.tick(ms, crew)
      each?.(ms)
    }
  }
  it('one digs, the mate smashes, and over the net it goes', () => {
    const v = new Volley(3, 0), crew = four(), seen: { side: number; touch: number; to: string; from: string | null }[] = []
    play(v, crew, () => 40, 15000, () => { const b = v.ball; if (b && seen[seen.length - 1]?.to !== b.to) seen.push({ side: b.side, touch: b.touch, to: b.to, from: b.from }) })
    expect(seen.length).toBeGreaterThan(5)
    seen.slice(1).forEach((b, i) => {
      const before = seen[i]
      expect([b.side === before.side, b.touch, b.from]).toEqual([before.touch === 1, before.touch === 1 ? 2 : 1, before.to])
      if (b.touch === 2) expect(b.to).not.toBe(before.to)
    })
  })
  it('two good touches come back quicker than two late ones', () => {
    const flight = (late: number) => { const v = new Volley(3, 0); let t = 0; play(v, four(), () => late, 12000, () => { if (v.ball && v.ball.from !== null && v.ball.touch === 1 && !t) t = v.ball.due - v.ball.start }); return t }
    expect(flight(40)).toBeLessThan(flight(260) * 0.8)
  })
  it('who never swings loses, who waves all the time as well, and nobody swinging ends too', () => {
    for (const size of SIZES) {
      const v = new Volley(5, size)
      play(v, four(), (r) => (r.side ? 40 : null))
      expect([v.lead > 0, v.points[1]]).toEqual([true, v.goal])
      const w = new Volley(5, size), crew = four()
      for (let ms = 0; !w.over; ms += 16) { const b = w.ball; for (const r of crew) { if (!r.side) { if (ms - r.at > 300) r.at = ms } else if (b?.to === r.id && ms >= b.due + 40 && r.at < b.due) r.at = ms } w.tick(ms, crew) }
      expect(w.lead).toBeGreaterThan(0)
      const quiet = new Volley(5, size)
      play(quiet, four(), () => null)
      expect(quiet.over).toBe(true)
    }
  })
  it('alone on a side one does both, and a side that left loses without hanging', () => {
    const v = new Volley(4, 0), two = four().slice(0, 2)
    play(v, two, () => 40, 9000)
    expect(v.rally + v.longest).toBeGreaterThan(1)
    const w = new Volley(4, 0), crew = four().slice(0, 2)
    crew[1].here = false
    play(w, crew, () => 40)
    expect(w.points[0]).toBe(w.goal)
  })
  it('a long rally gets harder, so that there is a winner', () => {
    const v = new Volley(6, 1)
    play(v, four(), (r) => 40 + (r.id.charCodeAt(0) % 2 ? 1 : -1) * 130)
    expect(v.points[0] + v.points[1]).toBeGreaterThan(0)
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
    let now = 0, swung = 0, picked = 0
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
      const code = 'code' in q ? q.code : undefined
      if (code) picked = code
      say({ count: game === 'dien-xem' ? picked : game === 'nghieng-mam' ? packTilt(q.x, ('y' in q && q.y) || 0) : packX(q.x), turns: swung / 1000 })
    }
    return show
  }
  it.each(['tang-bong', 'danh-quai', 'xep-banh', 'keo-cua', 'nghieng-mam', 'phi-thuyen', 'dien-xem'] as const)('%s: everybody gets the same, the record is of people only', (game) => {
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
      const say = (id: string, more: Partial<PhoneSays> = {}) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: show.game === 'hop-y' ? packTilt(0, 0) : packX(0), ms: null, wish: null, ...more }, now)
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
  describe('Đá Bóng', () => {
    const man = (id: string, side: 0 | 1) => ({ id, side, here: true, kid: false, x: 0, y: 0, at: 0 })
    const match = (sides: (0 | 1)[], skills: number[], seed: number, size: Size = 0) => {
      const game = new Soccer(seed, size), crew = sides.map((side, i) => man(`p${i}`, side))
      let ms = 0, lost = false
      for (; !game.over; ms += 16) {
        crew.forEach((h, i) => Object.assign(h, skills[i] < 0 ? { x: 0, y: 0 } : game.run(h.id, skills[i], ms)))
        game.tick(ms, crew)
        lost ||= !(Math.abs(game.ball.x) <= FIELD.x + NET + 0.01 && Math.abs(game.ball.y) <= FIELD.y) || game.runners.some((r) => !(Math.abs(r.x) <= FIELD.x + 0.1 && Math.abs(r.y) <= FIELD.y + 0.1))
      }
      return { game, ms, lost }
    }
    it('running into the ball kicks it, quicker for who runs quicker', () => {
      const speed = (x: number) => { const game = new Soccer(2, 0), crew = [man('an', 0), man('bi', 1)]; game.tick(0, crew); game.ball = { x: 0, y: 0, vx: 0, vy: 0 }; crew[0].x = x; let top = 0; for (let ms = 0; ms < 2600; ms += 16) { game.tick(ms, crew); top = Math.max(top, game.ball.vx) } return [top, game.kicks > 0] as const }
      const [slow, hit] = speed(0.5), [fast] = speed(1)
      expect(hit).toBe(true)
      expect(fast).toBeGreaterThan(slow * 1.2)
    })
    it('a ball over the line is a goal for the side that shoots there, and everybody starts again', () => {
      const game = new Soccer(2, 0), crew = [man('an', 0), man('bi', 1)]
      let ms = 0
      for (; ms < 1000; ms += 16) game.tick(ms, crew)
      Object.assign(game.ball, { x: FIELD.x - BALL, y: 0, vx: 2, vy: 0 })
      for (; !game.goal; ms += 16) game.tick(ms, crew)
      expect([game.points, game.goal]).toEqual([[1, 0], expect.objectContaining({ side: 0, id: null })])
      for (; game.goal; ms += 16) game.tick(ms, crew)
      expect(Math.abs(game.ball.x)).toBeLessThan(0.05)
      // Beside the goal it bounces off.
      Object.assign(game.ball, { x: -FIELD.x + BALL * 2, y: game.posts + 0.12, vx: -2, vy: 0 })
      for (let i = 0; i < 20; i++) game.tick(ms += 16, crew)
      expect([game.goal, game.points]).toEqual([null, [1, 0]])
      expect(game.ball.vx).toBeGreaterThan(0)
    })
    it('the ball and the runners stay on the field, in every size, until somebody has won', () => {
      let goals = 0
      for (const size of [0, 1, 2] as const) for (const sides of [[0, 1], [0, 1, 0], [0, 1, 0, 1]] as (0 | 1)[][]) {
        const { game, ms, lost } = match(sides, [0.9, 0.5, 0.7, 0.6], 11 + size, size)
        goals += game.points[0] + game.points[1]
        expect([size, sides.length, lost]).toEqual([size, sides.length, false])
        expect(ms).toBeLessThan(SOCCER_LIMIT_MS + 4000)
      }
      expect(goals).toBeGreaterThan(18)
    })
    it('who plays wins against who does not, on either side; nobody playing is a draw', () => {
      for (const seed of [1, 2, 3]) expect([match([0, 1], [0.6, -1], seed).game.lead < 0, match([0, 1], [-1, 0.6], seed).game.lead > 0, match([0, 1], [-1, -1], seed).game.lead]).toEqual([true, true, 0])
    })
  })
  describe('Tâm Đầu Ý Hợp', () => {
    const hand = (id: string, way: number) => ({ id, here: true, kid: false, at: 0, ...leanTo(way) })
    /** Every question: these ways at the first go, those at the second. */
    const go = (n: number, take: (game: Mind, i: number, again: boolean) => number, size: Size = 1) => {
      const game = new Mind(4, size), hands = Array.from({ length: n }, (_, i) => hand(`p${i}`, -1))
      let ms = 0
      for (; !game.over; ms += 40) { const { now } = game; if (now) hands.forEach((h, i) => Object.assign(h, leanTo(take(game, i, now.again)))); game.tick(ms, hands) }
      return { game, ms }
    }
    it('a lean counts for one side, and holding the phone flat for none', () => {
      expect([0, 1, 2, 3].map((w) => { const { x, y } = leanTo(w); return wayOf(x, y) })).toEqual([0, 1, 2, 3])
      expect([wayOf(0.3, -0.3), wayOf(0.6, 0.7), wayOf(0, 0)]).toEqual([-1, 2, -1])
    })
    it('all of one mind at once: two hearts for every question, and no waiting for the clock', () => {
      for (const n of [2, 3, 4]) { const { game, ms } = go(n, (g) => g.now?.fame[0] ?? -1); expect([game.hearts, game.same, game.stars]).toEqual([ASKS_EACH * 2, ASKS_EACH, 3]); expect(ms).toBeLessThan(60000) }
    })
    it('not the same: once more with only what was taken, for one heart', () => {
      const game = new Mind(4, 1), hands = [hand('an', 1), hand('bi', 3)]
      let ms = 0
      for (; !game.shown; ms += 40) game.tick(ms, hands)
      expect([game.shown.how, game.hearts]).toEqual(['no', 0])
      for (; !game.now?.again; ms += 40) game.tick(ms, hands)
      expect(game.now.left).toEqual([1, 3])
      Object.assign(hands[0], leanTo(0))
      for (let i = 0; i < 40; i++) game.tick(ms += 40, hands)
      expect(game.picks.has('an')).toBe(false)
      Object.assign(hands[0], leanTo(3))
      for (; !game.shown; ms += 40) game.tick(ms, hands)
      expect([game.shown.how, game.hearts]).toEqual(['all', 1])
    })
    it('never of one mind, or nobody there: one star, and it comes to its end', () => {
      const apart = go(2, (g, i, again) => (again ? g.now?.left[i] : i) ?? -1)
      expect([apart.game.hearts, apart.game.stars]).toEqual([0, 1])
      const none = go(2, () => -1)
      expect(none.game.hearts).toBe(0)
      expect(none.ms).toBeLessThan(125000)
    })
    it('three of four at the second go is worth something, two of three is not', () => {
      expect(go(4, (g, i, again) => (again ? g.now?.left[i ? 0 : 1] : i % 2) ?? -1).game.hearts).toBe(ASKS_EACH)
      expect(go(3, (g, i, again) => (again ? g.now?.left[i ? 0 : 1] : i % 2) ?? -1).game.hearts).toBe(0)
    })
    it('the phones are not told what the others take, and alone a Mochi looks at what it wants', () => {
      const game = new Mind(4, 1), hands = [hand('an', 0), hand('bi', 2)]
      for (let ms = 0; ms < READ_MS + 1600; ms += 40) game.tick(ms, hands)
      expect(game.picks.size).toBe(2)
      expect(JSON.stringify(game.says())).not.toMatch(/"(an|bi)"/)
      const { game: alone } = go(1, (g) => g.wants('khach'))
      expect([alone.guest, alone.same, alone.stars]).toEqual([true, ASKS_EACH, 3])
    })
    it('enough questions of each kind, four different things in each, short enough for a card', () => {
      for (const all of ASKS) {
        expect(all.length).toBeGreaterThanOrEqual(ASKS_EACH + 2)
        for (const { ask, of } of all) expect([ask, of.length, new Set(of.map((t) => t.name)).size, of.every((t) => t.icon && t.name && t.name.length <= 19), ask.length < 32]).toEqual([ask, 4, 4, true, true])
      }
      // A TV of 2019 has no pictures for the newest signs, only an empty box.
      expect(ASKS.flat().flatMap((a) => a.of.map((t) => t.icon)).concat(WORDS.flat().map((w) => w.icon)).filter((icon) => { const c = icon.codePointAt(0) ?? 0; return c >= 0x1fa70 || (c >= 0x1f7e0 && c <= 0x1f7eb) || (c >= 0x1f9c3 && c <= 0x1f9cf) })).toEqual([])
      expect(new Set(ASKS.flat().map((a) => a.ask)).size).toBe(ASKS.flat().length)
    })
  })
  describe('Bút Chung', () => {
    const hand = (id: string, x: number, y: number) => ({ id, here: true, kid: false, code: 0, x, y, at: 0 })
    const drawAll = (ids: string[], seed: number, size: Size, hold: string[] = []) => {
      const game = new Sketch(seed, size), hands = ids.map((id) => hand(id, 0, 0))
      for (let ms = 0; !game.over; ms += 33) { for (const h of hands) if (!hold.includes(h.id)) Object.assign(h, game.bot(h.id, 1, ms), { id: h.id }); game.tick(ms, hands) }
      return game
    }
    it('one steers left and right, the other up and down, and the other way round for the next picture', () => {
      const game = new Sketch(3, 0), hands = [hand('an', 1, 1), hand('bi', 0, 0)], { x, y } = game
      for (let ms = 0; ms < 1400; ms += 20) game.tick(ms, hands)
      expect(game.flat).toEqual(['an'])
      expect(game.up).toEqual(['bi'])
      expect(game.x).toBeGreaterThan(x + 0.1)
      expect(Math.abs(game.y - y)).toBeLessThan(0.16)
      const seen = new Set<string>(), whole = new Sketch(3, 0), both = [hand('an', 0, 0), hand('bi', 0, 0)]
      for (let ms = 0; !whole.over; ms += 33) { const to = whole.bot('an', 1, ms); both.forEach((h) => Object.assign(h, { x: to.x, y: to.y })); whole.tick(ms, both); seen.add(whole.flat.join()) }
      expect(Array.from(seen).sort()).toEqual(['an', 'bi'])
    })
    it('alone steers both ways', () => {
      const game = new Sketch(3, 0)
      game.tick(0, [hand('an', 0, 0)])
      expect([game.flat, game.up]).toEqual([['an'], ['an']])
    })
    it('a crew that draws gets three stars, and nobody can do it without the other', () => {
      for (const size of [0, 1, 2] as const) for (const ids of [['an'], ['an', 'bi'], ['an', 'bi', 'cu', 'du']]) expect([size, ids.length, drawAll(ids, 5, size).stars]).toEqual([size, ids.length, 3])
      expect(drawAll(['an', 'bi'], 5, 0, ['bi']).stars).toBe(1)
      expect(drawAll(['an', 'bi'], 5, 0, ['an', 'bi']).cost).toBe(0)
    })
    it('every picture fits the sheet and its dots can be told apart', () => {
      for (const { name, line } of PICTURES) {
        const dots = dotsOf(line)
        expect([name, dots.every((d) => Math.abs(d.x) <= 1.05 && Math.abs(d.y) <= 0.8)]).toEqual([name, true])
        expect(dots.length).toBeGreaterThan(30)
        expect(dots.length).toBeLessThan(60)
      }
      expect(TOUCH).toBeLessThan(0.2)
    })
  })
  it('the book keeps the most stars of every team game and size, and says what was added', () => {
    const show = play('tang-bong', 0)
    expect(show.says(0).book).toEqual(show.book)
    show.book = {}
    const settle = (stars: 1 | 2 | 3, cost = -5) => { Object.defineProperty(show.keep as Keep, 'stars', { value: stars, configurable: true }); Object.defineProperty(show.keep as Keep, 'cost', { value: cost, configurable: true }); (show as unknown as { settle: (r: unknown[], n: number[], s: () => number) => void }).settle(show.racers, show.racers.map(() => 1), () => cost); return [show.gained, show.book['tang-bong-0']] }
    expect(settle(2)).toEqual([2, 2])
    expect(settle(1)).toEqual([0, 2])
    expect(settle(3)).toEqual([1, 3])
    // Nobody did anything: that is no star for the book.
    show.book = {}
    expect(settle(1, 0)).toEqual([0, undefined])
    expect([starsOf({ 'tang-bong-0': 3, 'tang-bong-2': 1, 'bat-ma-1': 2 }), starsOf({ 'tang-bong-0': 3, 'bat-ma-1': 2 }, ['bat-ma']), MOST_STARS]).toEqual([6, 2, TOGETHER.length * 9])
  })
  it('the long trip has more games, no game twice, and once more is as long again', () => {
    const show = new Show(0, 9), say = (wish: unknown, n: number) => show.hear({ t: 'phone', id: 'an', name: 'an', step: show.step, ready: false, turns: 0, shaky: false, count: 0, ms: null, wish: { n, what: wish } } as never, 0)
    show.hear({ t: 'phone', id: 'an', name: 'an', step: show.step, ready: false, turns: 0, shaky: false, count: 0, ms: null, wish: null }, 0)
    say({ k: 'cup', size: 0, trip: true, long: true }, 1)
    expect([show.cup?.games.length, new Set(show.cup?.games).size, show.cup?.trip]).toEqual([LONG_TRIP_GAMES, LONG_TRIP_GAMES, 0])
  })
  it('the boats: a friend comes along for who is alone, and the quicker boat wins', () => {
    const show = play('thuyen-rong', 0), me = show.racers.find((p) => p.id === 'an')
    expect(show.racers).toHaveLength(2)
    expect(me?.rank).toBe(1)
    expect(me?.ms).toBeGreaterThan(10000)
  })
})
