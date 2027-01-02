/** @jest-environment node */
import { Battle, BOSS, CASTLE_HP, FIGHTERS, MINES, POINTS, SPEC, STEP, WALL, WAVES, waveWorth, WIDE } from '@/lib/games/ar/war'
import { CHAPTERS, isOpen, met, MISSIONS, nextOf, starsFor, SURVIVAL } from '@/lib/games/ar/war-campaign'
import { clear, inWoods, LANDS, MAPS, way } from '@/lib/games/ar/war-maps'
import { fromWire, toWire, War, type Snap } from '@/lib/games/ar/war-room'

const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const run = (b: Battle, seconds: number) => { for (let i = 0; i < seconds / STEP; i++) b.step() }
/** Leaves the cards lying. */
const bare = (b: Battle, seconds: number) => { for (let i = 0; i < seconds / STEP; i++) { b.offer = null; b.step() } }

describe('địa hình', () => {
  it('công bằng cho hai bên, không chắn mỏ vàng, không chắn cổng thành', () => {
    for (const map of MAPS) for (const b of [...LANDS[map].blocks, ...LANDS[map].woods]) {
      expect([...LANDS[map].blocks, ...LANDS[map].woods].some((o) => Math.hypot(o.x + b.x, o.z + b.z) < 1e-9 && o.r === b.r)).toBe(true)
      if (LANDS[map].blocks.includes(b)) for (const at of [...MINES, { x: WALL, z: 0 }, { x: -WALL, z: 0 }]) expect(Math.hypot(at.x - b.x, at.z - b.z)).toBeGreaterThan(b.r + 0.6)
    }
  })

  it('mọi loại lính đi được từ thành này sang thành kia, không ai đứng trong đá hay dưới hồ', () => {
    for (const map of MAPS) for (const kind of FIGHTERS) for (const lane of [-2.7, -1, 0, 1, 2.7]) {
      const b = new Battle(rng(3), { map, walls: [1, 50] })
      const u = b.add(0, kind, -WALL, lane)
      b.add(0, 'kiem', WALL - 2, 0)
      b.command(0, { c: 'order', to: 'cong' })
      for (let t = 0; t < 45; t += STEP) {
        b.step()
        for (const o of LANDS[map].blocks) expect(Math.hypot(u.x - o.x, u.z - o.z)).toBeGreaterThan(o.r + SPEC[0][kind].body - 0.06)
        expect(Math.abs(u.z)).toBeLessThanOrEqual(WIDE + 1e-9)
      }
      expect([map, kind, lane, u.x > 4]).toEqual([map, kind, lane, true])
    }
  })

  it('chọn chỗ nằm trong hồ thì ra sát bờ hồ; đường đi vòng nằm trong sân', () => {
    const at = clear('ho', 0.2, 0.1, 0.3, WIDE)
    expect(Math.hypot(at.x, at.z)).toBeCloseTo(LANDS.ho.blocks[0].r + 0.3, 5)
    for (let z = -2.9; z <= 2.9; z += 0.2) expect(Math.abs(way('da', { x: -WALL, z }, WALL, z, 0.55, WIDE).z)).toBeLessThanOrEqual(WIDE + 0.06)
    expect(way('ho', { x: -5, z: 2.5 }, 5, 2.5, 0.3, WIDE)).toEqual({ x: 5, z: 2.5 })
  })

  it('trong rừng đi chậm hơn và ít dính tên hơn', () => {
    const wood = LANDS.rung.woods[0]
    expect(inWoods('rung', wood.x, wood.z)).toBe(true)
    const hurt = (map: 'dong' | 'rung') => {
      const b = new Battle(rng(5), { map })
      const u = b.add(1, 'lon', wood.x, wood.z)
      b.add(0, 'cung', wood.x - 3, wood.z)
      run(b, 0.9)
      return u.full - u.hp
    }
    expect(hurt('rung')).toBeLessThan(hurt('dong') * 0.7)
    expect(hurt('rung')).toBeGreaterThan(0)
  })
})

describe('kiểu chơi', () => {
  it('giữ mỏ: mỏ cho điểm, đủ điểm trước thì thắng', () => {
    const b = new Battle(rng(2), { mode: 'mo' })
    for (const m of MINES.slice(0, 2)) b.add(0, 'kiem', m.x, m.z).post = { ...m }
    run(b, 20)
    expect(b.camps[0].points).toBeGreaterThan(25)
    expect(b.camps[1].points).toBe(0)
    b.camps[0].points = POINTS.win - 1
    run(b, 2)
    expect(b.winner).toBe(0)
  })

  it('trụ vững: hết giờ thì thắng, thành sập trước thì thua, và thành không tự sập', () => {
    const b = new Battle(rng(2), { mode: 'tru', last: 30 })
    run(b, 29)
    expect(b.winner).toBeNull()
    expect(b.camps[0].hp).toBe(CASTLE_HP)
    run(b, 2)
    expect(b.winner).toBe(0)
  })

  it('trùm trâu và to hơn; quân kéo tới đúng giờ và cứ thế tiến lên', () => {
    const b = new Battle(rng(2), { troops: [{ side: 1, kind: 'lon', x: 11, z: 0, boss: true, wild: true, at: 5 }] })
    run(b, 4)
    expect(b.units).toHaveLength(0)
    run(b, 15)
    expect(b.units[0].full).toBe(SPEC[0].lon.hp * BOSS.hp)
    expect(b.units[0].x).toBeLessThan(3)
  })

  it('bị hạn chế quân hoặc đời thì không mua, không lên đời được', () => {
    const b = new Battle(rng(2), { only: [['kiem'], null], top: [0, 2], gold: [999, 999] })
    expect(b.command(0, { c: 'buy', what: 'cung' })).toBe(false)
    expect(b.command(0, { c: 'buy', what: 'kiem' })).toBe(true)
    expect(b.command(1, { c: 'buy', what: 'cung' })).toBe(true)
    b.camps.forEach((c) => { c.merit = 999 })
    expect(b.command(0, { c: 'age' })).toBe(false)
    expect(b.command(1, { c: 'age' })).toBe(true)
  })
})

describe('chiến dịch', () => {
  it('thắng mới mở màn sau; sao chấm đúng', () => {
    expect(isOpen('1', {})).toBe(true)
    expect(isOpen('2', {})).toBe(false)
    expect(isOpen('2', { 1: 1 })).toBe(true)
    expect(nextOf(MISSIONS[MISSIONS.length - 1].id)).toBeNull()
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(MISSIONS.length)
    // Every battle belongs to one chapter, and every chapter has a name.
    expect(CHAPTERS.flatMap((c) => c.missions)).toEqual([...MISSIONS])
    expect(CHAPTERS.every((c) => c.name && c.missions.length === 4)).toBe(true)
    const w = new War({ length: 1.35, level: 'kho', map: 'da', mode: 'mo', budget: 1200 })
    w.choose(MISSIONS[0])
    w.close()
    expect(w.snap).toMatchObject({ map: 'dong', mode: 'thanh' })
    const s = { ...w.snap, stage: 'over' as const, winner: 0 as const, time: 100 }
    expect(starsFor(MISSIONS[0], s)).toBe(3)
    expect(starsFor(MISSIONS[0], { ...s, time: 1000 })).toBe(2)
    expect(starsFor(MISSIONS[0], { ...s, winner: 1 })).toBe(0)
    expect(met({ k: 'mines', least: 1 }, s, MISSIONS[0])).toBe(false)
  })

  it('trùm, bản đồ, kiểu chơi, điểm đi qua mạng nguyên vẹn', () => {
    const w = new War({ length: 1.35, level: 'de', map: 'dong', mode: 'thanh', budget: 1200 })
    w.choose(MISSIONS[7])
    w.close()
    const back = fromWire(JSON.parse(JSON.stringify(toWire(w.snap))))
    expect(back).toMatchObject({ map: 'da', mode: 'thanh' })
    expect(back!.units.map((u) => [u.kind, u.boss, u.age])).toEqual(w.snap.units.map((u) => [u.kind, u.boss, u.age]))
    expect(back!.units.some((u) => u.boss)).toBe(true)
  })
})

describe('sinh tồn', () => {
  const last = (b: Battle) => { while (b.winner === null && b.time < 600) { b.offer = null; b.step() } return b }

  it('đợt sau nặng hơn đợt trước, đợt thứ bảy có trùm, chỉ dừng khi thành sập', () => {
    for (let n = 1; n < 30; n++) expect(waveWorth(n + 1)).toBeGreaterThan(waveWorth(n))
    const b = new Battle(rng(5), { ...SURVIVAL.setup, walls: [30, 1000] })
    bare(b, WAVES.first - 1)
    expect([b.wave, b.units.length]).toEqual([0, 0])
    bare(b, 2)
    expect(b.wave).toBe(1)
    expect(b.units.length).toBeGreaterThan(0)
    bare(b, WAVES.every * (WAVES.boss - 1))
    expect(b.wave).toBe(WAVES.boss)
    expect(b.units.some((u) => u.boss)).toBe(true)
    bare(b, 200)
    expect(b.army(1)).toBeLessThanOrEqual(WAVES.most + 1)
    expect(b.winner).toBeNull()
  })

  it('không làm gì thì thua sớm; sao tính theo số đợt', () => {
    const b = last(new Battle(rng(5), SURVIVAL.setup))
    expect(b.winner).toBe(1)
    expect(b.wave).toBeLessThan(10)
    const at = (wave: number) => starsFor(SURVIVAL, { wave, winner: 1, camps: [{}, {}] } as unknown as Snap)
    expect([5, 6, 13, 14, 22].map(at)).toEqual([0, 1, 1, 2, 3])
  })
})
