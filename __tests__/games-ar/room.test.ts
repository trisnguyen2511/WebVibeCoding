/** @jest-environment node */
import { GuestSite, HostSite, type Msg } from '@/lib/games/ar/room'
import { applied, difference, fitting, MAX_PEOPLE, NONE, Site, undone, type Change, type Look } from '@/lib/games/ar/site'
import { keyOf, MAX_BLOCKS, pack, roofless, type Cell, type World } from '@/lib/games/ar/world'
import { NIGHT } from '@/lib/games/ar/watch'
import { FakeNet } from '../helpers/fake-hub'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const put = (c: Cell, to = 3): Change => ({ key: keyOf(c), from: NONE, to })
const sorted = (w: World) => JSON.stringify(Array.from(w).sort((a, b) => a[0] - b[0]))
const look: Look = { p: [1, 1.5, 2], d: [0, 0, -1], cell: keyOf([0, 1, 0]) }

const open: Site[] = []
afterEach(() => { open.splice(0).forEach((s) => s.close()); wait(100) })

function room(blocks: World = new Map()) {
  const net = new FakeNet<Msg>()
  const host = new HostSite({ size: 0.5, blocks }, { id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub())
  const lines: ReturnType<typeof net.dial>[] = []
  const guest = (id: string, name = id) => {
    const g = new GuestSite(0.25, { id, name, code: 'ABCDE' }, () => {
      const l = net.dial()
      lines.push(l)
      return l
    })
    open.push(g)
    return g
  }
  open.push(host)
  return { net, host, guest, lines }
}

describe('thay đổi khối', () => {
  it('đến sau thì không còn hợp lệ; dữ liệu bậy bị bỏ', () => {
    const w = new Map([[keyOf([0, 0, 0]), 1]])
    expect(fitting(w, [put([0, 0, 0]), put([1, 0, 0]), { key: -5, from: NONE, to: 1 }, { key: 5, from: NONE, to: 99 }])).toEqual([put([1, 0, 0])])
  })
  it('hoàn tác và so hai công trình', () => {
    const house = roofless()
    const diff = difference(new Map([[keyOf([0, 9, 0]), 2]]), house)
    expect(sorted(applied(new Map([[keyOf([0, 9, 0]), 2]]), diff))).toBe(sorted(house))
    expect(sorted(applied(house, undone(diff)))).toBe(sorted(new Map([[keyOf([0, 9, 0]), 2]])))
  })
  it('không vượt số khối tối đa', () => {
    const many = Array.from({ length: MAX_BLOCKS + 5 }, (_, i) => ({ key: i, from: NONE, to: 1 }))
    expect(fitting(new Map(), many)).toHaveLength(MAX_BLOCKS)
  })
})

describe('xây chung', () => {
  it('khách vào là nhận nguyên công trình và cỡ khối, kể cả nhà rất to', () => {
    const big = new Map(Array.from({ length: 2500 }, (_, i) => [i * 3, i % 12]))
    const { host, guest } = room(big)
    const g = guest('g', 'Sửu')
    expect(g.line).toBe('dialing')
    wait(500)
    expect(g.line).toBe('live')
    expect(g.size).toBe(0.5)
    expect(sorted(g.world)).toBe(sorted(big))
    expect(host.people.map((p) => p.name)).toEqual(['Tí', 'Sửu'])
    expect(g.people).toEqual(host.people)
  })

  it('ai đặt gì cả phòng đều thấy, người đặt thấy ngay', () => {
    const { host, guest } = room()
    const [a, b] = [guest('a'), guest('b')]
    wait(500)
    a.edit([put([1, 0, 0])])
    expect(a.world.size).toBe(1)
    expect(host.world.size).toBe(0)
    host.edit([put([2, 0, 0], 5)])
    wait(200)
    for (const s of [host, a, b]) expect(sorted(s.world)).toBe(sorted(new Map([[keyOf([1, 0, 0]), 3], [keyOf([2, 0, 0]), 5]])))
  })

  it('hai người tranh một ô: mọi máy ra cùng kết quả', () => {
    const { host, guest } = room()
    const [a, b] = [guest('a'), guest('b')]
    wait(500)
    a.edit([put([0, 0, 0], 1)])
    b.edit([put([0, 0, 0], 2)])
    wait(300)
    expect(host.world.get(keyOf([0, 0, 0]))).toBe(1)
    expect(sorted(a.world)).toBe(sorted(host.world))
    expect(sorted(b.world)).toBe(sorted(host.world))
  })

  it('mạng rớt một nửa số gói, cuối cùng vẫn giống nhau và không khối nào bị đặt hai lần', () => {
    const { net, host, guest } = room(roofless())
    const [a, b] = [guest('a'), guest('b')]
    wait(500)
    let i = 0
    net.lose = () => i++ % 2 === 0
    for (let k = 0; k < 20; k++) {
      a.edit([put([k, 6, 0], 1)])
      b.edit([{ key: keyOf([-3, 0, -3]) + 0, from: b.world.get(keyOf([-3, 0, -3])) ?? NONE, to: k % 2 ? NONE : 4 }])
      host.edit([put([k, 7, 0], 2)])
      wait(150)
    }
    i = 1
    net.lose = () => i++ % 3 === 0
    wait(30000)
    net.lose = () => false
    wait(6000)
    expect(sorted(a.world)).toBe(sorted(host.world))
    expect(sorted(b.world)).toBe(sorted(host.world))
    for (let k = 0; k < 20; k++) expect(host.world.get(keyOf([k, 6, 0]))).toBe(1)
  })

  it('đứt mạng giữa chừng: tự nối lại, giữ chỗ, giữ khối đặt lúc mất mạng', () => {
    const { host, guest, lines } = room()
    const g = guest('g', 'Sửu')
    wait(500)
    host.guard(1)
    wait(200)
    expect(g.watch).not.toBeNull()
    lines[0].cut()
    expect(g.line).toBe('lost')
    // Nothing of the night is left standing there.
    expect(g.watch).toBeNull()
    g.edit([put([4, 0, 0])])
    host.edit([put([5, 0, 0])])
    wait(8000)
    expect(g.line).toBe('live')
    expect(g.watch?.fire).toEqual(host.watch?.fire)
    expect(host.people).toHaveLength(2)
    expect(host.world.size).toBe(2)
    expect(sorted(g.world)).toBe(sorted(host.world))
  })

  it('đi luôn không về thì hết tên trong phòng', () => {
    const { host, guest, lines } = room()
    const g = guest('g')
    wait(500)
    g.close()
    wait(100)
    expect(host.people).toHaveLength(1)
    guest('k')
    wait(500)
    lines[1].cut()
    open.pop()?.close()
    wait(25000)
    expect(host.people).toHaveLength(1)
  })

  it('thấy chỗ đứng và trạng thái của nhau', () => {
    const { host, guest } = room()
    const [a, b] = [guest('a'), guest('b')]
    wait(500)
    a.see('build', look)
    host.see('scan', null)
    wait(500)
    expect(host.friends().find((f) => f.id === 'a')?.look).toEqual(look)
    expect(b.friends().find((f) => f.id === 'a')?.look).toEqual(look)
    expect(b.people.map((p) => p.phase)).toEqual(['scan', 'build', 'away'])
    expect(a.friends().map((f) => f.id)).toEqual(['h', 'b'])
  })

  it('đủ chỗ thì từ chối, chủ phòng đóng thì báo', () => {
    const { host, guest } = room()
    const all = Array.from({ length: MAX_PEOPLE }, (_, i) => guest(`g${i}`))
    wait(1000)
    expect(all.map((g) => g.line)).toEqual([...Array(MAX_PEOPLE - 1).fill('live'), 'full'])
    expect(new Set(host.people.map((p) => p.color)).size).toBe(MAX_PEOPLE)
    host.close()
    wait(200)
    expect(all[0].line).toBe('over')
  })

  it('chủ phòng đổi cỡ, dựng nhà mẫu, xoá hết: khách theo kịp; khách không đổi cỡ được', () => {
    const { host, guest } = room()
    const g = guest('g')
    wait(500)
    host.setSize(1)
    host.edit(difference(host.world, roofless()))
    wait(200)
    expect(g.size).toBe(1)
    expect(sorted(g.world)).toBe(sorted(roofless()))
    g.setSize()
    host.edit(difference(host.world, new Map()))
    wait(200)
    expect(g.size).toBe(1)
    expect(pack(g.world)).toEqual([])
  })

  it('gọi mãi không ai trả lời thì báo', () => {
    const net = new FakeNet<Msg>()
    const g = new GuestSite(0.5, { id: 'g', name: 'g', code: 'ZZZZZ' }, () => net.dial())
    open.push(g)
    wait(11000)
    expect(g.silent).toBe(true)
  })
})

it('khách dựng cả mảng tường lớn: không khối nào bị rơi mất, hoàn tác cũng trọn vẹn', () => {
  const { host, guest } = room()
  const g = guest('a')
  wait(400)
  const wall = Array.from({ length: 24 * 24 }, (_, i) => put([(i % 24) - 12, Math.floor(i / 24) % 24, -5]))
  const made = g.edit(wall)
  wait(1500)
  expect([made.length, host.world.size, g.world.size]).toEqual([576, 576, 576])
  g.edit(undone(made))
  wait(1500)
  expect([host.world.size, g.world.size]).toEqual([0, 0])
})

it('canh đêm chung: khách thấy cùng đống lửa và cùng đám quái, ném trúng thì chủ tính; chủ thôi thì hết', () => {
  const { host, guest } = room(roofless())
  const g = guest('g', 'Sửu')
  wait(500)
  host.see('build', look)
  g.see('build', look)
  wait(300)
  expect(g.guard()).toBe(false)
  expect(host.guard(1)).toBe(true)
  wait(200)
  expect(g.watch?.fire).toEqual(host.watch?.fire)
  // Two of them, half as many again.
  expect(g.watch?.left).toBe(Math.round(NIGHT.foes * (1 + NIGHT.friend)))
  const go = (ms: number) => { for (let t = 0; t < ms; t += 50) { host.watch?.step(host.world, 0.05); wait(50) } }
  for (let i = 0; i < 100 && !g.watch?.foes.length; i++) go(100)
  const [f] = g.watch!.foes
  const before = f.hp
  g.watch!.step(g.world, 1)
  const shot = g.watch!.shoot([f.x, 6, f.z], [0, -1, 0])
  expect(shot?.hit).toBe(f.id)
  expect(g.watch!.foes[0].hp).toBe(before)
  // Twice at once is once too often.
  g.hit(shot!.hit!)
  g.hit(shot!.hit!)
  go(300)
  expect(host.watch!.foes.find((o) => o.id === f.id)?.hp).toBe(before - 1)
  expect(g.watch!.foes.find((o) => o.id === f.id)?.hp).toBe(before - 1)
  // The host scans again: the night stands still, for both sides.
  const other = host.watch!.foes[0]
  const hp = other.hp
  host.see('scan', null)
  wait(300)
  g.hit(other.id)
  wait(300)
  expect(other.hp).toBe(hp)
  host.guard(null)
  wait(200)
  expect(g.watch).toBeNull()
})
