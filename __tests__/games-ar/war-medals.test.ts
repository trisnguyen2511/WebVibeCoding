import { Battle, seeded } from '@/lib/games/ar/war'
import { MISSIONS, PUZZLES, SURVIVAL } from '@/lib/games/ar/war-campaign'
import { award, count, earned, loadRecord, MEDALS, saveCounts, type Career, type Counts } from '@/lib/games/ar/war-medals'
import type { Snap } from '@/lib/games/ar/war-room'

const NONE: Counts = { battles: 0, wins: 0, felled: 0, bosses: 0, clean: 0, hard: 0, friends: 0, hero: 0, brave: 0 }
const over = (winner: 0 | 1, tally: Partial<Snap['camps'][0]['tally']> = {}, wave = -1) => ({ winner, wave, camps: [0, 1].map(() => ({ tally: { felled: 0, lost: 0, mines: 0, aimed: 0, bosses: 0, hero: 0, ...tally } })) }) as unknown as Snap
const plain = { mission: null, level: 'vua', online: false } as const
beforeEach(() => localStorage.clear())

describe('counting battles', () => {
  test('wins, enemies, bosses, and wins without a loss', () => {
    let c = count(NONE, over(0, { felled: 12, lost: 3, bosses: 1 }), 0, plain)
    expect(c).toEqual({ ...NONE, battles: 1, wins: 1, felled: 12, bosses: 1 })
    c = count(c, over(0, { felled: 5 }), 0, plain)
    expect(c).toMatchObject({ battles: 2, wins: 2, felled: 17, clean: 1 })
    expect(count(c, over(1, { felled: 5 }), 0, plain)).toMatchObject({ battles: 3, wins: 2, clean: 1 })
  })

  test('the hard machine counts only in a free battle alone; a friend counts win or lose', () => {
    const win = over(0, { felled: 1, lost: 1 })
    expect(count(NONE, win, 0, { ...plain, level: 'kho' }).hard).toBe(1)
    expect(count(NONE, win, 0, { ...plain, level: 'kho', mission: MISSIONS[0] }).hard).toBe(0)
    expect(count(NONE, win, 1, { ...plain, level: 'kho', online: true })).toMatchObject({ hard: 0, friends: 1, wins: 0 })
  })

  test('lasting long enough against the waves is a win', () => {
    expect(count(NONE, over(1, {}, 5), 0, { ...plain, mission: SURVIVAL }).wins).toBe(0)
    expect(count(NONE, over(1, {}, 6), 0, { ...plain, mission: SURVIVAL }).wins).toBe(1)
  })

  test('a boss who falls is counted for the other side', () => {
    const b = new Battle(seeded(2), { troops: [{ side: 1, kind: 'lon', x: 2, z: 0, boss: true }] })
    b.units[0].hp = 1
    for (let i = 0; i < 4; i++) b.add(0, 'giao', 1, i * 0.5 - 1)
    for (let t = 0; t < 200 && !b.camps[0].tally.bosses; t++) b.step()
    expect(b.camps.map((c) => c.tally.bosses)).toEqual([1, 0])
  })
})

it('lính tự tay hạ: cộng dồn, và có huy chương riêng khi hạ mười trong một trận', () => {
  const nine = count(NONE, over(0, { felled: 20, hero: 9 }), 0, plain)
  expect(nine).toMatchObject({ hero: 9, brave: 0 })
  expect(count(nine, over(1, { felled: 20, hero: 10 }), 0, plain)).toMatchObject({ hero: 19, brave: 1 })
})

describe('medals', () => {
  const r = (more: Partial<Career> = {}, counts: Partial<Counts> = {}): Career => ({ counts: { ...NONE, ...counts }, stars: {}, best: 0, streak: 0, ...more })
  const names = (c: Career) => MEDALS.filter((m) => earned(m, c)).map((m) => m.id)

  test('none to begin with, and each for what it says', () => {
    expect(names(r())).toEqual([])
    expect(names(r({}, { wins: 1, felled: 100 }))).toEqual(['thang', 'ha-100'])
    expect(names(r({ best: 20, streak: 7 }))).toEqual(['dot-20', 'chuoi-7'])
    const all = (list: readonly { id: string }[], n: number) => Object.fromEntries(list.map((m) => [m.id, n]))
    // The first twelve are worth what they were before there were sixteen.
    expect(names(r({ stars: all(MISSIONS.slice(0, 12), 1) }))).toEqual(['chien-dich'])
    expect(names(r({ stars: all(MISSIONS.slice(0, 12), 3) }))).toEqual(['chien-dich', 'du-sao'])
    expect(names(r({ stars: all(MISSIONS, 1) }))).toEqual(['chien-dich', 'dat-moi'])
    expect(names(r({ stars: all(PUZZLES, 1) }))).toEqual(['cau-do'])
    expect(new Set(MEDALS.map((m) => m.id)).size).toBe(MEDALS.length)
  })

  test('are new only once, and stay when a streak ends', () => {
    expect(award(r({ streak: 7 })).fresh.map((m) => m.id)).toEqual(['chuoi-7'])
    const later = award(r({ streak: 0 }))
    expect(later.fresh).toEqual([])
    expect(later.all.has('chuoi-7')).toBe(true)
  })

  test('the counts are remembered, and rubbish is not', () => {
    saveCounts({ ...NONE, felled: 42 })
    expect(loadRecord().counts).toEqual({ ...NONE, felled: 42 })
    localStorage.setItem('wv-ar-huy-chuong', '{"felled":"many","wins":-3,"battles":2.7}')
    expect(loadRecord().counts).toEqual({ ...NONE, battles: 2 })
    localStorage.setItem('wv-ar-huy-chuong', '[')
    localStorage.setItem('wv-ar-huy-chuong-co', '{}')
    expect(loadRecord().counts).toEqual(NONE)
    expect(award(r()).all.size).toBe(0)
  })
})
