/** @jest-environment node */
import { crowdOf, FLAMES, FOES, giftOf, hearth, LAMP, NIGHT, opensAt, pictured, ringOf, Watch, type WatchEvent } from '@/lib/games/ar/watch'
import { placed, STAMPS } from '@/lib/games/ar/build'
import { BLOCKS, cellOf, keyOf, kind, roofless, type Cell, type World } from '@/lib/games/ar/world'

const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const of = (type: 'stone' | 'lamp' | 'leaves', cells: Cell[], on: World = new Map()) => new Map([...Array.from(on), ...cells.map((c) => [keyOf(c), kind(type)] as const)])
const ringed = (type: 'stone' | 'leaves', r: number) => {
  const cells: Cell[] = []
  for (let i = -r; i <= r; i++) cells.push([i, 0, r], [i, 0, -r], [r, 0, i], [-r, 0, i])
  return of(type, cells)
}
const watch = (world: World, night = 1, seed = 5) => new Watch(night, hearth(world)!, 9, rng(seed))
const run = (w: Watch, world: World, seconds: number, each: (w: Watch) => void = () => undefined, dogs: { x: number; z: number }[] = []) => {
  const out: WatchEvent[] = []
  for (let t = 0; t < seconds && !w.over; t += 0.05) { out.push(...w.step(world, 0.05, dogs)); each(w) }
  return out
}
/** When the first of them gets to the fire. */
const reaches = (world: World, seed = 5) => {
  const w = watch(world, 1, seed)
  while (w.hp === FLAMES && w.time < 200) w.step(world, 0.05)
  return w.time
}
/** From right above; nothing to hide behind. */
const shootAt = (w: Watch, i = 0) => { const f = w.foes[i]; return f && w.shoot([f.x, 6, f.z], [0, -1, 0]) }

it('lửa nhóm ở ô trống gần tờ giấy nhất; quanh đó kín hết thì thôi', () => {
  expect(hearth(new Map())).toEqual([0, 0, 0])
  expect(hearth(roofless())).toEqual([0, 0, 0])
  const taken = of('stone', [[0, 0, 0]])
  expect(Math.hypot(...hearth(taken)!)).toBe(1)
  const full: Cell[] = []
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) full.push([x, 1, z])
  expect(hearth(of('stone', full))).toBeNull()
  expect([0.1, 0.5, 1].map(ringOf)).toEqual([14, 9, 7])
})

it('đêm sau đông hơn và có loại mới; con nào cũng mọc lên trước rồi mới bò', () => {
  expect(crowdOf(1, rng(3))).toEqual(Array(NIGHT.foes).fill('bun'))
  expect(crowdOf(8, rng(3)).length).toBe(NIGHT.foes + 7 * NIGHT.more)
  expect(new Set(crowdOf(8, rng(3))).size).toBe(4)
  expect(crowdOf(2, rng(3))).not.toContain('doi')
  const empty: World = new Map()
  const w = watch(empty)
  while (!w.foes.length) w.step(empty, 0.05)
  const { x, z } = w.foes[0]
  expect(Math.max(Math.abs(x), Math.abs(z))).toBe(9)
  run(w, empty, NIGHT.rise - 0.1)
  expect([w.foes[0].x, w.foes[0].z]).toEqual([x, z])
  run(w, empty, 1)
  expect(w.far(Math.round(w.foes[0].x), Math.round(w.foes[0].z))).toBeLessThan(w.far(x, z))
})

it('không ai canh thì lửa tắt; xua hết thì trời sáng', () => {
  const empty: World = new Map()
  const lost = watch(empty)
  expect(run(lost, empty, 200).at(-1)).toEqual({ e: 'lost' })
  expect([lost.hp, lost.over]).toEqual([0, 'lost'])
  const held = watch(empty)
  const events = run(held, empty, 200, (w) => { shootAt(w) })
  expect([held.over, held.hp, held.felled, held.left]).toEqual(['won', FLAMES, NIGHT.foes, 0])
  expect(events.filter((e) => e.e === 'rise')).toHaveLength(NIGHT.foes)
  expect(held.shoot([0, 6, 0], [0, -1, 0])).toBeNull()
})

it('tường cầm chân chúng, đá lâu hơn lá; có cửa thì chúng đi vòng vào cửa; nhà không mất khối nào', () => {
  const [bare, leaves, stone] = [reaches(new Map()), reaches(ringed('leaves', 3)), reaches(ringed('stone', 3))]
  expect(leaves).toBeGreaterThan(bare + 2)
  expect(stone).toBeGreaterThan(leaves + 5)
  const door = ringed('stone', 3)
  door.delete(keyOf([0, 0, 3]))
  const size = door.size
  const w = watch(door, 1, 9)
  const through = new Set<string>()
  const events = run(w, door, 60, () => w.foes.forEach((f) => { if (Math.max(Math.abs(f.at[0]), Math.abs(f.at[1])) === 3) through.add(f.at.join()) }))
  expect(events.some((e) => e.e === 'bite')).toBe(true)
  expect(Array.from(through)).toEqual(['0,3'])
  expect(events.some((e) => e.e === 'gnaw')).toBe(false)
  expect(door.size).toBe(size)
})

it('xây thêm giữa chừng thì chúng tìm đường khác', () => {
  let world: World = new Map()
  const w = watch(world)
  run(w, world, 8)
  const was = w.far(9, 0)
  world = ringed('stone', 3)
  w.step(world, 0.05)
  expect(w.far(9, 0)).toBeGreaterThan(was + 5)
})

it('đèn làm chúng chậm và yếu dần, chó cắn con nào lại gần', () => {
  const lit = of('lamp', [[4, 0, 4], [-4, 0, 4], [4, 0, -4], [-4, 0, -4], [0, 0, 6], [0, 0, -6], [6, 0, 0], [-6, 0, 0]])
  expect(reaches(lit)).toBeGreaterThan(reaches(new Map()) + 1)
  expect(run(watch(lit), lit, LAMP.every * 3).some((e) => e.e === 'hurt')).toBe(true)
  const empty: World = new Map()
  const w = watch(empty)
  const events = run(w, empty, 60, undefined, [{ x: 0, z: 0 }])
  expect(events.some((e) => e.e === 'gone')).toBe(true)
})

it('ném sáng trúng con gần đường ngắm nhất, không trúng thì rơi xuống sàn, và phải chờ nạp', () => {
  const empty: World = new Map()
  const w = watch(empty)
  while (!w.foes.length) w.step(empty, 0.05)
  const [f] = w.foes
  const miss = w.shoot([0, 3, 0], [-f.x, -3, -f.z])
  expect(miss?.events).toEqual([])
  expect(miss?.at[1]).toBeCloseTo(0)
  expect(w.shoot([0, 3, 0], [f.x, FOES.bun.bulk - 3, f.z])).toBeNull()
  run(w, empty, 0.4)
  expect(w.shoot([0, 3, 0], [f.x, FOES.bun.bulk - 3, f.z])?.events[0]).toMatchObject({ e: 'hurt' })
  expect(f.hp).toBe(FOES.bun.hp - 1)
})

it('máy bạn bè theo hình chủ gửi: thấy đủ chuyện xảy ra, hình cũ tới trễ thì bỏ, rác thì bỏ', () => {
  const empty: World = new Map()
  const host = watch(empty)
  const first = host.wire()
  const guest = pictured(JSON.parse(JSON.stringify(first)), null)!
  expect([guest.night, guest.left, guest.hp]).toEqual([1, NIGHT.foes, FLAMES])
  const seen: string[] = []
  let late: number[] = []
  run(host, empty, 200, (w) => {
    if (w.foes.length > 1) shootAt(w)
    if (w.felled === 3 && !late.length) late = w.wire()
    expect(pictured(w.wire(), guest)).toBe(guest)
    guest.step(empty, 0.05).forEach((e) => seen.push(e.e))
  })
  expect([guest.over, guest.hp, guest.felled, guest.left]).toEqual([host.over, host.hp, host.felled, host.left])
  for (const e of ['rise', 'hurt', 'gone', 'bite', host.over]) expect(seen).toContain(e)
  expect(seen.filter((e) => e === 'rise')).toHaveLength(NIGHT.foes)
  expect(pictured(late, guest)).toBe(guest)
  expect(guest.over).toBe(host.over)
  expect(pictured(watch(empty).wire(), guest)).not.toBe(guest)
  for (const junk of [null, 5, [], [1, 2], [...first, NaN], 'x']) expect(pictured(junk, guest)).toBeNull()
})

it('đông người canh thì quái đông hơn; đêm có một người như cũ', () => {
  expect(crowdOf(3, rng(3), 1)).toHaveLength(NIGHT.foes + 2 * NIGHT.more)
  expect(crowdOf(3, rng(3), 3)).toHaveLength(2 * (NIGHT.foes + 2 * NIGHT.more))
})

it('đứng trên cao nhìn nhà thu nhỏ vẫn ném trúng; giữ nút thì không hụt nhịp nào', () => {
  const w = new Watch(1, [0, 0, 0], 14, rng(3))
  while (!w.foes.length) w.step(new Map(), 0.1)
  const [f] = w.foes
  expect(w.shoot([f.x + 20, 60, f.z], [-20, -59.5, 0])?.hit).toBe(f.id)
  const held = new Watch(1, [0, 0, 0], 14, rng(3))
  let thrown = 0
  // A frame every 33 ms, a throw every 310.
  for (let t = 0, next = 0; t < 9300; t += 100 / 3) {
    held.step(new Map(), 1 / 30)
    if (t >= next) { next += 310; if (held.shoot([0, 5, 0], [0, 1, 0])) thrown++ }
  }
  expect(thrown).toBe(30)
})

it('giữ được đêm 3, 6, 10 thì mở khối mới, mỗi khối một lần; khối phát sáng chặn được như đèn', () => {
  expect(BLOCKS.filter((_, i) => opensAt(i)).map((b) => b.id)).toEqual(['lantern', 'crystal', 'star'])
  expect([giftOf(1, 0), giftOf(3, 2), giftOf(3, 3), giftOf(6, 5), giftOf(10, 9), giftOf(11, 10)]).toEqual([null, 'Đèn lồng', null, 'Pha lê', 'Đá sao', null])
})

/** Only a bat, and how long it takes to get to the fire. */
const bat = (world: World) => {
  const w = watch(world, 1)
  while (!w.foes.length) w.step(world, 0.05)
  ;(w as unknown as { coming: unknown[] }).coming = []
  const [f] = w.foes
  Object.assign(f, { kind: 'doi', hp: 1, y: 4 })
  const since = w.time
  let lowest = 9
  const events = run(w, world, 200, () => { if (w.foes.length && Math.max(Math.abs(f.x), Math.abs(f.z)) > 2.6 && Math.max(Math.abs(f.x), Math.abs(f.z)) < 3.4) lowest = Math.min(lowest, f.y) })
  return { w, f, events, took: w.time - since, lowest }
}

it('dơi bay qua tường, chỉ mái trên đống lửa mới chặn được, hở một ô là nó chui vào; ngước lên ném thì trúng', () => {
  const open = bat(new Map())
  const tall: Cell[] = []
  for (const key of Array.from(ringed('stone', 3).keys())) for (let y = 0; y < 5; y++) { const [x, , z] = cellOf(key); tall.push([x, y, z]) }
  const walls = bat(of('stone', tall))
  expect(walls.took).toBeLessThan(open.took + 1.5)
  // Over the wall, not through it.
  expect(walls.lowest).toBeGreaterThan(4.5)
  const roof: Cell[] = []
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) roof.push([x, 3, z])
  const under = bat(of('stone', roof))
  expect(under.took).toBeGreaterThan(open.took + 8)
  expect(under.events.map((e) => e.e)).toEqual(expect.arrayContaining(['gnaw', 'bite']))
  expect(bat(of('stone', roof.slice(1))).took).toBeLessThan(open.took + 1.5)

  // The ready-made one does it too, put down right where the sheet lies, from any side.
  for (const turn of [0, 1, 2, 3]) {
    const made = new Map(placed(STAMPS.find((s) => s.id === 'mai-che')!, turn).map(([c, t]) => [keyOf(c), t] as const))
    expect(bat(made).took).toBeGreaterThan(open.took + 8)
  }

  const world: World = new Map()
  const w = watch(world)
  while (!w.foes.length) w.step(world, 0.05)
  const [f] = w.foes
  Object.assign(f, { kind: 'doi', hp: 1, y: 4 })
  const up = f.y + FOES.doi.bulk - 1.5
  expect(pictured(w.wire(), null)?.foes[0]).toMatchObject({ kind: 'doi', y: 4 })
  expect(w.shoot([0, 1.5, 0], [f.x, up, f.z])?.events[0]).toMatchObject({ e: 'gone', y: 4 })
})

it('dơi đang gặm mái mà bị ném trúng thì máy khách cũng thấy nó rơi, không tưởng là nó đã cắn lửa', () => {
  const roof: Cell[] = []
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) roof.push([x, 3, z])
  const world = of('stone', roof)
  const w = watch(world)
  while (!w.foes.length) w.step(world, 0.05)
  const [f] = w.foes
  Object.assign(f, { kind: 'doi', hp: 1, y: 4 })
  while (f.gnaw <= 0) w.step(world, 0.05)
  w.foes = [f]
  const guest = pictured(w.wire(), null)!
  guest.step(world, 0.05)
  w.strike(f.id)
  pictured(w.wire(), guest)
  expect(guest.step(world, 0.05)).toEqual([expect.objectContaining({ e: 'gone', kind: 'doi' })])
})
