/** @jest-environment node */
import { Battle, homeOf, MAX_ARMY, SPEC, STEP, WAVES, type Fighter } from '@/lib/games/ar/war'
import { SURVIVAL } from '@/lib/games/ar/war-campaign'
import { CARD, CARDS, deal, dealsAt, DEEP, GIFT, harder, type Card, type Hand } from '@/lib/games/ar/war-cards'
import { fromWire, loadTaste, toWire, War } from '@/lib/games/ar/war-room'

const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const run = (b: Battle, seconds: number) => { for (let i = 0; i < seconds / STEP; i++) b.step() }
const fight = () => new Battle(rng(7), SURVIVAL.setup)
/** With these cards in hand from the start, and no waves. */
const quiet = (hand: Hand, more = {}) => {
  const b = new Battle(rng(7), { mode: 'tru', last: 1e6, ...more })
  b.camps[0].hand = hand
  return b
}

describe('thẻ thưởng', () => {
  it('đợt 1 rồi cách một đợt lại có ba thẻ khác nhau; trận đứng chờ tới khi chọn', () => {
    expect([1, 2, 3, 4, 5].map(dealsAt)).toEqual([true, false, true, false, true])
    const b = fight()
    run(b, WAVES.first + 1)
    expect(new Set(b.offer).size).toBe(3)
    const { time } = b
    run(b, 5)
    expect(b.time).toBe(time)
    const [card] = b.offer!
    const other = CARDS.find((c) => !b.offer!.includes(c))!
    expect(b.command(0, { c: 'order', to: 'cong' })).toBe(false)
    expect(b.command(0, { c: 'pick', card: other })).toBe(false)
    expect(b.command(1, { c: 'pick', card })).toBe(false)
    expect(b.command(0, { c: 'pick', card })).toBe(true)
    expect(b.camps[0].hand).toEqual({ [card]: 1 })
    expect(b.command(0, { c: 'pick', card })).toBe(false)
    run(b, 1)
    expect(b.time).toBeGreaterThan(time)
  })

  it('thẻ đã lấy đủ thì không chìa ra nữa, hết thẻ thì thôi', () => {
    const full = Object.fromEntries(CARDS.slice(2).map((c) => [c, DEEP])) as Hand
    expect(deal(full, rng(3)).sort()).toEqual(CARDS.slice(0, 2).slice().sort())
    expect(deal(Object.fromEntries(CARDS.map((c) => [c, DEEP])) as Hand, rng(3))).toEqual([])
    for (const c of CARDS) expect(CARD[c].text.length).toBeLessThan(70)
  })

  it('đánh mạnh hơn đúng loại lính, chịu đòn tốt hơn, đánh gần thì hồi máu', () => {
    expect(harder({ ten: 2 }, 'cung')).toBeCloseTo(1 + 2 * GIFT.hit.ten)
    expect(harder({ ten: 2 }, 'kiem')).toBe(1)
    const duel = (hand: Hand, kind: Fighter = 'kiem') => {
      const b = quiet(hand)
      const [me, foe] = [b.add(0, kind, 0, 0, { stays: true }), b.add(1, 'kiem', 0.6, 0, { stays: true })]
      me.hp = 60
      run(b, 2)
      return { me: me.hp, foe: foe.hp }
    }
    const plain = duel({})
    expect(duel({ luoi: 1 }).foe).toBeLessThan(plain.foe)
    expect(duel({ khien: 1 }).me).toBeGreaterThan(plain.me)
    expect(duel({ mau: 1 }).me).toBeGreaterThan(plain.me)
    expect(duel({ ten: 3 })).toEqual(plain)
  })

  it('vàng, lính ra lò, nỏ, vá thành', () => {
    expect(quiet({ mach: 1 }).income(0)).toBeCloseTo(quiet({}).income(0) * (1 + GIFT.mach))
    const trains = (hand: Hand) => {
      const b = quiet(hand)
      b.command(0, { c: 'buy', what: 'kiem' })
      while (!b.army(0)) b.step()
      return b.time
    }
    expect(trains({ trong: 2 })).toBeLessThan(trains({}) * 0.65)
    const loads = (hand: Hand) => { const b = quiet(hand); b.command(0, { c: 'fire', x: 0, z: 0 }); return b.camps[0].reload }
    expect(loads({ no: 1 })).toBeCloseTo(loads({}) / (1 + GIFT.no))
    const pick = (card: Card) => {
      const b = quiet({})
      b.camps[0].hp = b.whole[0] / 2
      b.offer = [card]
      b.command(0, { c: 'pick', card })
      return b.camps[0]
    }
    expect(pick('tui').gold).toBe(pick('no').gold + GIFT.tui.gold)
    expect(pick('tuong').hp).toBeCloseTo(pick('no').hp * (1 + 2 * GIFT.tuong.now))
  })

  it('tuyệt chiêu rơi nhiều hơn, lính ngã thì đá rơi trả đũa', () => {
    const rain = (hand: Hand) => { const b = quiet(hand); b.camps[0].merit = 500; b.command(0, { c: 'power', x: 0, z: 0 }); return b.shots.length }
    expect(rain({ troi: 2 })).toBe(Math.round(rain({}) * (1 + 2 * GIFT.troi)))
    const falls = (hand: Hand) => {
      const b = quiet(hand)
      const [me, foe] = [b.add(0, 'kiem', 0, 0, { stays: true }), b.add(1, 'lon', 1, 0, { stays: true })]
      me.hp = 1
      while (b.units.includes(me)) b.step()
      run(b, 1)
      return foe.hp
    }
    expect(falls({ thu: 1 })).toBeLessThan(falls({}))
  })

  it('tân binh tới mỗi đợt nhưng không quá số lính tối đa; địch về sau dai hơn', () => {
    const b = fight()
    b.camps[0].hand = { tan: 2 }
    run(b, WAVES.first + 0.2)
    expect(b.army(0)).toBe(2)
    const crowd = fight()
    crowd.camps[0].hand = { tan: 3 }
    for (let i = 0; i < MAX_ARMY; i++) crowd.add(0, 'kiem', homeOf(0), 0)
    run(crowd, WAVES.first + 0.2)
    expect(crowd.army(0)).toBe(MAX_ARMY)
    const late = fight()
    late.wave = 11
    late.time = WAVES.first + WAVES.every * 11
    late.step()
    const [foe] = late.units.filter((u) => u.side === 1)
    expect(foe.full).toBeCloseTo(SPEC[foe.age][foe.kind].hp * (1 + (12 - WAVES.tough.from) * WAVES.tough.more))
  })

  it('màn hình thấy thẻ, trận với bạn bè thì không có', () => {
    const w = new War(loadTaste())
    expect(w.snap.offer).toBeUndefined()
    w.choose(SURVIVAL)
    expect([w.snap.offer, w.snap.hand]).toEqual([null, {}])
    expect(fromWire(toWire(w.snap))).not.toBeNull()
    w.close()
  })
})
