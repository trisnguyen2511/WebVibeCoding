/** @jest-environment node */
import { aimAt, Battle, BOLT, CASTLE_HP, FIGHTERS, MAX_ARMY, MAX_MINERS, SPECS, STEP, WALL, WIDE, type Fighter, type Side } from '@/lib/games/ar/war'
import { Bot, LEVELS, SKILLS, type Level } from '@/lib/games/ar/war-bot'

const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const run = (b: Battle, seconds: number) => { for (let i = 0; i < seconds / STEP; i++) b.step() }
const put = (b: Battle, side: Side, kind: Fighter, x: number, z = 0) => {
  const u = { id: 9000 + b.units.length, side, kind, x, z, hp: SPECS[kind].hp, lane: z, wait: 0, doing: 'walk' as const }
  b.units.push(u)
  return u
}

describe('luật trận đấu', () => {
  it('mua thì trừ vàng, chờ rồi lính mới ra; thiếu vàng thì không mua được', () => {
    const b = new Battle(rng(1))
    expect(b.command(0, { c: 'buy', what: 'lon' })).toBe(false)
    expect(b.command(0, { c: 'buy', what: 'kiem' })).toBe(true)
    expect(b.camps[0].gold).toBe(100)
    expect(b.units).toHaveLength(0)
    run(b, SPECS.kiem.train + 0.2)
    expect(b.units).toHaveLength(1)
    expect(b.camps[1].gold).toBeGreaterThan(150)
  })

  it('thợ mỏ làm vàng về nhanh hơn, mỗi người một đắt, và có giới hạn', () => {
    const b = new Battle(rng(1))
    b.camps[0].gold = 1e5
    const first = b.price(0, 'mo')
    for (let i = 0; i < 400; i++) { b.command(0, { c: 'buy', what: i % 2 ? 'mo' : 'kiem' }); run(b, 0.5) }
    expect(b.camps[0].miners).toBe(MAX_MINERS)
    expect(b.army(0)).toBeLessThanOrEqual(MAX_ARMY)
    expect(b.price(0, 'mo')).toBeGreaterThan(first)
    const [g0, g1] = b.camps.map((c) => c.gold)
    run(b, 10)
    expect(b.camps[0].gold - g0).toBeGreaterThan((b.camps[1].gold - g1) * 2)
  })

  it('lệnh: thủ đứng sát thành, giữ đứng giữa sân nhà, tấn công thì phá thành', () => {
    for (const side of [0, 1] as const) {
      const b = new Battle(rng(3))
      const u = put(b, side, 'kiem', side ? WALL : -WALL)
      const toward = side ? -1 : 1
      b.command(side, { c: 'order', to: 'thu' })
      run(b, 10)
      expect(Math.abs(u.x - toward * -6.6)).toBeLessThan(0.4)
      expect(u.doing).toBe('stand')
      b.command(side, { c: 'order', to: 'giu' })
      run(b, 10)
      expect(Math.abs(u.x - toward * -1.6)).toBeLessThan(0.4)
      b.command(side, { c: 'order', to: 'cong' })
      run(b, 15)
      expect(b.camps[1 - side].hp).toBeLessThan(CASTLE_HP)
      expect(b.camps[side].hp).toBe(CASTLE_HP)
    }
  })

  it('nỏ: trúng người đang chạy, chờ nạp lại, không bắn tới thành địch', () => {
    const b = new Battle(rng(4))
    const u = put(b, 1, 'kiem', 3)
    b.command(1, { c: 'order', to: 'cong' })
    expect(b.command(0, { c: 'fire', x: 0, z: 0, id: u.id })).toBe(true)
    expect(b.command(0, { c: 'fire', x: 0, z: 0 })).toBe(false)
    run(b, 1.2)
    expect(u.hp).toBe(SPECS.kiem.hp - BOLT.hit)
    run(b, BOLT.every)
    expect(b.command(0, { c: 'fire', x: 8, z: 0 })).toBe(false)
  })

  it('không ai ra khỏi sân, không ai đứng chồng lên nhau', () => {
    const b = new Battle(rng(5))
    for (let i = 0; i < 12; i++) { put(b, 0, FIGHTERS[i % 3], -3); put(b, 1, FIGHTERS[i % 3], 3) }
    run(b, 6)
    for (const u of b.units) { expect(Math.abs(u.x)).toBeLessThanOrEqual(WALL); expect(Math.abs(u.z)).toBeLessThanOrEqual(WIDE) }
  })
})

describe('cân bằng', () => {
  /** What is left of equal gold on both sides, -1..1. */
  const duel = (a: Fighter, c: Fighter) => {
    let sum = 0
    for (let s = 1; s <= 5; s++) {
      const b = new Battle(rng(s * 77))
      for (const camp of b.camps) { camp.order = 'cong'; camp.hp = 1e6 }
      for (const [k, side] of [[a, 0], [c, 1]] as const) for (let i = 0; i < Math.round(900 / SPECS[k].cost); i++) put(b, side, k, (side ? 1 : -1) * (4 + Math.floor(i / 5) * 0.6), (i % 5) * 0.7 - 1.4)
      for (let i = 0; i < 2400 && b.army(0) && b.army(1); i++) b.step()
      sum += b.units.reduce((n, u) => n + ((u.side ? -1 : 1) * SPECS[u.kind].cost * u.hp) / SPECS[u.kind].hp, 0) / 900
    }
    return sum / 5
  }
  it('cùng số vàng: kiếm thắng cung, cung thắng khổng lồ, khổng lồ thắng kiếm', () => {
    expect(duel('kiem', 'cung')).toBeGreaterThan(0.15)
    expect(duel('cung', 'lon')).toBeGreaterThan(0.1)
    expect(duel('lon', 'kiem')).toBeGreaterThan(0.15)
  })

  const match = (a: Level, c: Level, seed: number) => {
    const r = rng(seed * 131 + 7)
    const b = new Battle(r, [SKILLS[a].pay, SKILLS[c].pay])
    const bots = [new Bot(a, 0, r), new Bot(c, 1, r)]
    while (b.winner === null && b.time < 1000) { bots.forEach((x) => x.step(b)); b.step() }
    return b
  }
  it('máy khó hơn thì thắng, và trận nào cũng kết thúc trong 8 phút', () => {
    for (const [a, c] of [['vua', 'de'], ['kho', 'vua']] as const) {
      let won = 0
      for (let s = 1; s <= 6; s++) {
        // Both ways round: neither end of the table is the better one.
        const flip = s % 2 === 1
        const b = flip ? match(a, c, s) : match(c, a, s)
        if (b.winner === (flip ? 0 : 1)) won++
        expect(b.time).toBeLessThan(480)
      }
      expect(won).toBeGreaterThanOrEqual(5)
    }
    expect(LEVELS).toHaveLength(3)
  })
})

describe('ngắm nỏ', () => {
  const eye = [-10, 8, 0]
  const toward = (x: number, y: number, z: number) => { const d = [x - eye[0], y - eye[1], z - eye[2]]; const n = Math.hypot(...d); return d.map((v) => v / n) }
  it('nhìn xuống sân ra điểm trên sân, nhìn lên trời thì không', () => {
    const m = aimAt(eye, toward(2, 0, 1), [], 0)
    expect(m?.x).toBeCloseTo(2, 5)
    expect(m?.z).toBeCloseTo(1, 5)
    expect(m?.ok).toBe(true)
    expect(aimAt(eye, toward(8, 0, 0), [], 0)?.ok).toBe(false)
    expect(aimAt(eye, toward(8, 0, 0), [], 1)?.ok).toBe(true)
    expect(aimAt(eye, toward(2, 20, 0), [], 0)).toBeNull()
  })
  it('ngắm gần lính địch thì bắt vào lính đó, kể cả khi cúi ngang mặt bàn', () => {
    const foes = [{ id: 7, x: 2, z: 0, kind: 'kiem' as const }, { id: 8, x: 2, z: 1.5, kind: 'lon' as const }]
    expect(aimAt(eye, toward(2, 0.4, 0.2), foes, 0)?.id).toBe(7)
    expect(aimAt(eye, toward(2, 0.9, 1.6), foes, 0)?.id).toBe(8)
    expect(aimAt([-10, 0.5, 0], [1, 0, 0], foes, 0)?.id).toBe(7)
    expect(aimAt(eye, toward(-4, 0, 0), foes, 0)?.id).toBeUndefined()
  })
})
