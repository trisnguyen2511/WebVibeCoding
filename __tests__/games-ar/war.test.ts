/** @jest-environment node */
import { AGE_COST, aimAt, Battle, BOLT, CASTLE_HP, BEATS, FIGHTERS, LIMIT, MAX_ARMY, MAX_MINERS, MINES, POWERS, SPEC, STEP, UPGRADE_COST, WALL, WIDE, type Age, type Fighter, type Side, type Unit } from '@/lib/games/ar/war'
import { Bot, LEVELS, SKILLS, type Level } from '@/lib/games/ar/war-bot'

const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const run = (b: Battle, seconds: number) => { for (let i = 0; i < seconds / STEP; i++) b.step() }
const put = (b: Battle, side: Side, kind: Fighter, x: number, z = 0, age: Age = 0) => {
  const u: Unit = { id: 9000 + b.units.length, side, kind, age, x, z, hp: SPEC[age][kind].hp, lane: z, post: null, march: 0, run: 0, wait: 0, doing: 'walk' }
  b.units.push(u)
  return u
}

describe('luật trận đấu', () => {
  it('mua thì trừ vàng, chờ rồi lính mới ra; thiếu vàng thì không mua được', () => {
    const b = new Battle(rng(1))
    expect(b.command(0, { c: 'buy', what: 'lon' })).toBe(false)
    expect(b.command(0, { c: 'buy', what: 'kiem' })).toBe(true)
    expect(b.camps[0].gold).toBe(150 - SPEC[0].kiem.cost)
    expect(b.units).toHaveLength(0)
    run(b, SPEC[0].kiem.train + 0.2)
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
      expect(Math.abs(u.x - toward * -(WALL - 2.4))).toBeLessThan(0.4)
      expect(u.doing).toBe('stand')
      b.command(side, { c: 'order', to: 'giu' })
      run(b, 10)
      expect(Math.abs(u.x - toward * -4)).toBeLessThan(0.4)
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
    expect(u.hp).toBe(SPEC[0].kiem.hp - BOLT.hit)
    run(b, BOLT.every)
    expect(b.command(0, { c: 'fire', x: WALL - 1, z: 0 })).toBe(false)
  })

  it('không ai ra khỏi sân, không ai đứng chồng lên nhau', () => {
    const b = new Battle(rng(5))
    for (let i = 0; i < 12; i++) { put(b, 0, FIGHTERS[i % 7], -3); put(b, 1, FIGHTERS[i % 7], 3) }
    run(b, 6)
    for (const u of b.units) { expect(Math.abs(u.x)).toBeLessThanOrEqual(WALL); expect(Math.abs(u.z)).toBeLessThanOrEqual(WIDE) }
  })
})

describe('chiều sâu', () => {
  it('lên đời tốn chiến công, vá thành một chút, mở máy công thành; hết đời thì thôi', () => {
    const b = new Battle(rng(2))
    const camp = b.camps[0]
    expect(b.command(0, { c: 'age' })).toBe(false)
    camp.gold = 1e5
    expect(b.command(0, { c: 'buy', what: 'xe' })).toBe(false)
    camp.merit = 1000
    camp.hp = CASTLE_HP / 2
    expect(b.command(0, { c: 'age' })).toBe(true)
    expect(camp).toMatchObject({ age: 1, merit: 1000 - (AGE_COST[0] ?? 0) })
    expect(camp.hp).toBeGreaterThan(CASTLE_HP / 2)
    for (let i = 0; i < 40; i++) { b.command(0, { c: 'buy', what: 'xe' }); run(b, 1) }
    expect(b.units.filter((u) => u.kind === 'xe')).toHaveLength(LIMIT.xe ?? 0)
    expect(b.units.every((u) => u.age === 1)).toBe(true)
    expect(b.command(0, { c: 'age' })).toBe(true)
    expect(b.command(0, { c: 'age' })).toBe(false)
  })

  it('đánh nhau thì cả hai có chiến công, bên hạ được lính nhiều hơn', () => {
    const b = new Battle(rng(2))
    put(b, 1, 'cung', 0).hp = 1
    put(b, 0, 'kiem', 0)
    run(b, 2)
    expect(b.units).toHaveLength(1)
    const quiet = new Battle(rng(2))
    run(quiet, 2)
    expect(b.camps[1].merit).toBeGreaterThan(quiet.camps[1].merit + 1)
    expect(b.camps[0].merit).toBeGreaterThan(b.camps[1].merit + 1)
  })

  it('tuyệt chiêu đời nào cũng đánh trúng đám đông, phải nghỉ rồi mới dùng tiếp, không thả lên thành địch', () => {
    for (const age of [0, 1, 2] as const) {
      const b = new Battle(rng(6))
      b.camps[0].age = age
      b.camps[0].merit = 1000
      for (let i = 0; i < 6; i++) put(b, 1, 'kiem', 2 + (i % 3) * 0.6, i < 3 ? -0.4 : 0.4, age)
      b.command(1, { c: 'order', to: 'giu' })
      const before = b.units.reduce((n, u) => n + u.hp, 0)
      expect(b.command(0, { c: 'power', x: WALL - 1, z: 0 })).toBe(false)
      expect(b.command(0, { c: 'power', x: 2.4, z: 0 })).toBe(true)
      expect(b.command(0, { c: 'power', x: 2.4, z: 0 })).toBe(false)
      expect(b.camps[0].merit).toBe(1000 - POWERS[age].cost)
      run(b, 5)
      expect(b.units.reduce((n, u) => n + u.hp, 0)).toBeLessThan(before * 0.75)
      expect(b.shots.filter((s) => s.what === 'rain')).toHaveLength(0)
    }
  })

  it('nâng cấp ba bậc; giáp làm mình đau ít hơn, vá thành phải chờ thợ', () => {
    const b = new Battle(rng(2))
    b.camps[0].gold = 1e5
    for (let i = 0; i < UPGRADE_COST.length; i++) expect(b.command(0, { c: 'up', what: 'armour' })).toBe(true)
    expect(b.command(0, { c: 'up', what: 'armour' })).toBe(false)
    const u = put(b, 0, 'lon', 2)
    b.command(1, { c: 'fire', x: 2, z: 0, id: u.id })
    run(b, 1)
    expect(SPEC[0].lon.hp - u.hp).toBeLessThan(BOLT.hit * 0.8)
    expect(SPEC[0].lon.hp - u.hp).toBeGreaterThan(BOLT.hit * 0.6)
    expect(b.command(0, { c: 'mend' })).toBe(false)
    b.camps[0].hp = 100
    expect(b.command(0, { c: 'mend' })).toBe(true)
    expect(b.command(0, { c: 'mend' })).toBe(false)
  })

  it('mỏ vàng: đứng một mình thì chiếm được và có thêm vàng, đi rồi vẫn của mình, địch tới thì bị cướp', () => {
    const b = new Battle(rng(2))
    const at = MINES[1]
    const plain = b.income(0)
    const a = put(b, 0, 'kiem', at.x, at.z)
    a.post = { ...at }
    run(b, 4)
    expect(b.mines[1].owner).toBe(0)
    expect(b.income(0)).toBeGreaterThan(plain)
    a.hp = 0
    run(b, 1)
    expect(b.mines[1].owner).toBe(0)
    put(b, 1, 'kiem', at.x, at.z).post = { ...at }
    run(b, 7)
    expect(b.mines[1].owner).toBe(1)
  })

  it('bốn mỏ công bằng cho hai bên: xoay sân nửa vòng thì vẫn như cũ', () => {
    for (const at of MINES) expect(MINES.some((o) => Math.abs(o.x + at.x) < 1e-9 && Math.abs(o.z + at.z) < 1e-9)).toBe(true)
  })

  it('thành tự sập: bên giữ nhiều mỏ hơn thì sập chậm hơn và thắng', () => {
    const b = new Battle(rng(2))
    b.mines[1].owner = 1
    b.time = 900
    run(b, 120)
    expect(b.winner).toBe(1)
  })

  it('kéo lính: đi tới đúng chỗ rồi giữ ở đó, lệnh mới thì nghe theo lệnh; không kéo được lính địch', () => {
    const b = new Battle(rng(2))
    const mine = [put(b, 0, 'kiem', -6, 0), put(b, 0, 'kiem', -6, 0.8)]
    const foe = put(b, 1, 'kiem', 8)
    b.command(1, { c: 'order', to: 'thu' })
    const ids = mine.map((u) => u.id)
    expect(b.command(0, { c: 'move', ids: [foe.id], x: 0, z: 0 })).toBe(false)
    expect(b.command(0, { c: 'move', ids, x: 30, z: 0 })).toBe(false)
    expect(b.command(0, { c: 'move', ids, x: 1, z: -2 })).toBe(true)
    run(b, 12)
    for (const u of mine) expect(Math.hypot(u.x - 1, u.z + 2)).toBeLessThan(1)
    b.command(0, { c: 'order', to: 'thu' })
    run(b, 10)
    for (const u of mine) expect(u.x).toBeLessThan(-WALL + 3)
  })

  it('kéo lính từ nút mua ra sân: ra lò là chạy thẳng tới đó; thả ngoài sân thì đi theo lệnh chung', () => {
    const b = new Battle(rng(7))
    b.camps[0].gold = 1000
    b.command(0, { c: 'order', to: 'thu' })
    b.command(0, { c: 'buy', what: 'kiem', x: MINES[0].x, z: MINES[0].z })
    b.command(0, { c: 'buy', what: 'kiem', x: 99, z: 0 })
    run(b, 20)
    expect(Math.hypot(b.units[0].x - MINES[0].x, b.units[0].z - MINES[0].z)).toBeLessThan(1)
    expect(b.units[1].post).toBeNull()
    expect(b.units[1].x).toBeLessThan(-WALL + 4)
  })

  it('bảng thành tích: đếm lính hạ được, mỏ chiếm được, sức phá của nỏ', () => {
    const b = new Battle(rng(8))
    const foe = put(b, 1, 'kiem', -6)
    foe.hp = 5
    b.command(0, { c: 'fire', x: -6, z: 0, id: foe.id })
    run(b, 1.5)
    expect(b.camps[0].tally).toMatchObject({ felled: 1, lost: 0, aimed: 5 })
    expect(b.camps[1].tally).toMatchObject({ felled: 0, lost: 1 })
    put(b, 0, 'kiem', MINES[0].x, MINES[0].z).post = { x: MINES[0].x, z: MINES[0].z }
    run(b, 15)
    expect(b.camps[0].tally.mines).toBe(1)
  })

  it('kéo về phía sau thì rút được khỏi chỗ đang đánh nhau; kéo sát thành địch thì phá thành', () => {
    const b = new Battle(rng(2))
    const u = put(b, 0, 'kiem', 0)
    for (const camp of b.camps) camp.order = 'giu'
    put(b, 1, 'giao', 0.9)
    run(b, 0.5)
    expect(u.doing).toBe('hit')
    b.command(0, { c: 'move', ids: [u.id], x: -7, z: 0 })
    run(b, 2)
    expect(u.x).toBeLessThan(-2)
    const c = new Battle(rng(2))
    const k = put(c, 0, 'kiem', 5)
    c.command(0, { c: 'move', ids: [k.id], x: WALL, z: 1 })
    run(c, 6)
    expect(c.camps[1].hp).toBeLessThan(CASTLE_HP)
  })

  it('kỵ binh lấy đà thì cú đầu mạnh gấp đôi, trừ khi gặp giáo; quân y chữa cho đồng đội', () => {
    const first = (kind: Fighter) => {
      const b = new Battle(rng(2))
      b.command(0, { c: 'order', to: 'cong' })
      put(b, 0, 'ngua', -3, 0, 1)
      const foe = put(b, 1, kind, 1.3, 0, 1)
      foe.wait = 99
      while (foe.hp === SPEC[1][kind].hp && b.time < 5) b.step()
      return (SPEC[1][kind].hp - foe.hp) / SPEC[1].ngua.hit
    }
    expect(first('kiem')).toBeCloseTo(2, 1)
    expect(first('giao')).toBeCloseTo(1, 1)
    const b = new Battle(rng(2))
    const hurt = put(b, 0, 'kiem', -1.6, 0, 2)
    hurt.hp = 20
    put(b, 0, 'y', -3, 0, 2)
    run(b, 6)
    expect(hurt.hp).toBeGreaterThan(100)
    expect(b.camps[1].hp).toBe(CASTLE_HP)
  })
})

describe('cân bằng', () => {
  /** What is left of equal gold on both sides, -1..1. */
  const duel = (a: Fighter, c: Fighter, gold = 590, ages: [Age, Age] = [1, 1]) => {
    let sum = 0
    for (let s = 1; s <= 5; s++) {
      const b = new Battle(rng(s * 77))
      for (const camp of b.camps) { camp.order = 'cong'; camp.hp = 1e6 }
      for (const [k, side] of [[a, 0], [c, 1]] as const) for (let i = 0; i < Math.round(gold / SPEC[ages[side]][k].cost); i++) put(b, side, k, (side ? 1 : -1) * (4 + Math.floor(i / 5) * 0.6), (i % 5) * 0.9 - 1.8, ages[side])
      for (let i = 0; i < 2400 && b.army(0) && b.army(1); i++) b.step()
      sum += b.units.reduce((n, u) => n + ((u.side ? -1 : 1) * SPEC[u.age][u.kind].cost * u.hp) / SPEC[u.age][u.kind].hp, 0) / gold
    }
    return sum / 5
  }
  it('cùng số vàng: loại này thắng loại kia đúng như trong Sổ quân', () => {
    for (const a of FIGHTERS) for (const c of BEATS[a]) expect([a, c, duel(a, c) > 0.15]).toEqual([a, c, true])
  })
  it('cùng số vàng: quân đời sau thắng quân đời trước', () => {
    for (const k of ['kiem', 'giao', 'lon'] as const) for (const ages of [[1, 0], [2, 1]] as [Age, Age][]) expect([k, ages, duel(k, k, 1760, ages) > 0.05]).toEqual([k, ages, true])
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
