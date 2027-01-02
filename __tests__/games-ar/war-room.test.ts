/** @jest-environment node */
import { fromWire, GuestWar, HostWar, toWire, War, type Taste, type WarMsg } from '@/lib/games/ar/war-room'
import { START_GOLD } from '@/lib/games/ar/war'
import { FakeNet } from '../helpers/fake-hub'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const TASTE: Taste = { length: 1.35, level: 'vua', map: 'dong', mode: 'thanh', budget: 1200 }
const open: War[] = []
afterEach(() => { open.splice(0).forEach((w) => w.close()); wait(200) })

function room() {
  const net = new FakeNet<WarMsg>()
  const host = new HostWar(TASTE, { id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub())
  const lines: ReturnType<typeof net.dial>[] = []
  const guest = (id = 'g', name = 'Sửu') => {
    const g = new GuestWar({ ...TASTE, length: 0.8, level: 'de' }, { id, name, code: 'ABCDE' }, () => { const l = net.dial(); lines.push(l); return l })
    open.push(g)
    return g
  }
  open.push(host)
  return { net, host, guest, lines }
}
function playing() {
  const r = room()
  const g = r.guest()
  wait(300)
  r.host.see('build')
  g.see('build')
  wait(3500)
  return { ...r, g }
}

it('đấu với máy: quét xong mới đếm ngược rồi vào trận; mở menu thì trận đứng yên', () => {
  const w = new War(TASTE)
  open.push(w)
  wait(1000)
  expect(w.snap.stage).toBe('wait')
  w.see('scan')
  wait(1000)
  expect(w.snap.stage).toBe('wait')
  w.see('build')
  wait(1000)
  expect(w.snap.stage).toBe('count')
  wait(3000)
  expect(w.snap.stage).toBe('play')
  w.do({ c: 'buy', what: 'kiem' })
  expect(w.snap.camps[0].queue).toEqual(['kiem'])
  wait(4000)
  expect(w.snap.units.some((u) => u.side === 0)).toBe(true)
  w.pause(true)
  wait(200)
  const { time } = w.snap
  wait(5000)
  expect(w.snap.time).toBe(time)
  expect(w.snap.held).toBe(true)
})

it('gói dữ liệu đi về nguyên vẹn, rác thì bị bỏ', () => {
  const { host } = playing()
  host.do({ c: 'buy', what: 'kiem' })
  host.do({ c: 'fire', x: 1.25, z: -0.5 })
  wait(3000)
  const s = host.snap
  const back = fromWire(JSON.parse(JSON.stringify(toWire(s))))
  expect(back).toMatchObject({ n: s.n, stage: 'play', held: false, length: 1.35, winner: null })
  expect(back?.units).toHaveLength(s.units.length)
  expect(back?.units[0].x).toBeCloseTo(s.units[0].x, 1)
  expect(back?.camps[0]).toMatchObject({ age: 0, up: { arms: 0, armour: 0, bow: 0 }, queue: s.camps[0].queue })
  const [n, head, a, b] = toWire(s)
  for (const junk of [null, 5, [], [n, [9, ...head.slice(1)], a, b, [], []], [1, 'x'], [n, head, a, b, ['a'], []], [n, head, a.slice(0, 6), b, [], []]]) expect(fromWire(junk)).toBeNull()
})

it('hai máy: cả hai sẵn sàng mới đánh, lệnh của khách tới nơi, khách ở bên phải', () => {
  const { host, guest } = room()
  const g = guest()
  wait(300)
  expect(g.line).toBe('live')
  expect(g.people.map((p) => p.name)).toEqual(['Tí', 'Sửu'])
  expect(g.length).toBe(1.35)
  host.see('build')
  wait(4000)
  expect(host.snap.stage).toBe('wait')
  g.see('build')
  wait(3500)
  expect(g.snap.stage).toBe('play')
  g.do({ c: 'buy', what: 'cung' })
  g.do({ c: 'order', to: 'cong' })
  wait(300)
  expect(g.snap.camps[1]).toMatchObject({ queue: ['cung'], order: 'cong' })
  expect(g.snap.camps[1].gold).toBeLessThan(START_GOLD)
  expect(host.snap.camps[0]).toMatchObject({ queue: [], order: 'giu' })
  expect(host.names).toEqual(g.names)
})

it('gói tin rơi thì lệnh vẫn tới, và chỉ được làm một lần', () => {
  const { net, host, g } = playing()
  let n = 0
  net.lose = (m, from) => from === 'guest' && m.k === 'do' && ++n <= 2
  g.do({ c: 'buy', what: 'kiem' })
  g.do({ c: 'order', to: 'thu' })
  wait(1500)
  expect(host.snap.camps[1]).toMatchObject({ queue: ['kiem'], order: 'thu' })
  // The answers get lost: the same commands come in again and again.
  net.lose = (m, from) => from === 'host' && m.k === 'snap'
  g.do({ c: 'buy', what: 'kiem' })
  wait(1000)
  net.lose = () => false
  wait(1000)
  expect(host.snap.camps[1].queue.length + host.snap.units.length).toBe(2)
})

it('một người quét lại giấy hoặc rớt mạng thì trận chờ, quay lại đánh tiếp', () => {
  const { host, g, lines } = playing()
  g.see('scan')
  wait(300)
  const { time } = host.snap
  wait(3000)
  expect(host.snap.time).toBe(time)
  expect(g.snap.held).toBe(true)
  g.see('build')
  wait(1000)
  expect(host.snap.time).toBeGreaterThan(time)
  lines[0].cut()
  wait(300)
  expect(g.line).toBe('lost')
  const held = host.snap.time
  wait(2000)
  expect(host.snap.time).toBe(held)
  // This line never comes back by itself (a real one does, see games-net): after a while a new one is tried.
  wait(12_000)
  expect(g.line).toBe('live')
  expect(g.snap.stage).toBe('play')
  expect(g.snap.time).toBeGreaterThan(held)
  expect(host.people).toHaveLength(2)
})

it('người thứ ba được báo phòng đủ; đối thủ đi hẳn thì trận bỏ, chờ người mới', () => {
  const { host, guest } = room()
  const g = guest()
  wait(300)
  const third = guest('x', 'Dần')
  wait(300)
  expect(third.line).toBe('full')
  host.see('build')
  g.see('build')
  wait(5000)
  expect(host.snap.stage).toBe('play')
  g.close()
  wait(1000)
  expect(host.people).toHaveLength(1)
  expect(host.snap.stage).toBe('wait')
})

it('hết trận: khách bấm chơi lại thì trận mới bắt đầu; chủ phòng đóng thì khách biết', () => {
  const { host, g } = playing()
  // Nobody does anything: both castles crumble at the same time.
  wait(480_000)
  expect(g.snap.stage).toBe('over')
  expect(g.snap.winner).toBe('draw')
  g.again()
  wait(4000)
  expect(g.snap.stage).toBe('play')
  expect(host.snap.time).toBeLessThan(3)
  host.close()
  wait(300)
  expect(g.line).toBe('over')
})

it('khách tự tay cầm lính: chạy theo cần gạt của khách, chủ cũng thấy, lệnh cũ không dồn lại', () => {
  const { host, g } = playing()
  g.do({ c: 'buy', what: 'kiem' })
  wait(5000)
  const mine = () => g.snap.units.find((u) => u.side === 1)!
  const { id } = mine()
  g.do({ c: 'lead', id })
  wait(300)
  expect([g.snap.camps[1].lead, host.snap.camps[1].lead]).toEqual([id, id])
  const from = mine()
  // He comes out anywhere along the wall: across the middle there is room to run.
  const dz = from.z > 0 ? -1 : 1
  for (let i = 0; i < 20; i++) { g.do({ c: 'steer', dx: 0, dz }); wait(100) }
  expect((mine().z - from.z) * dz).toBeGreaterThan(1)
  expect((g as unknown as { waiting: unknown[] }).waiting.length).toBeLessThan(3)
  g.do({ c: 'lead', id: null })
  wait(300)
  expect(host.snap.camps[1].lead).toBe(0)
  // Không nhận rác.
  g.do({ c: 'steer', dx: 'x', dz: 1 } as never)
  g.do({ c: 'lead', id: 'x' } as never)
  wait(300)
  expect(host.snap.stage).toBe('play')
})

it('cùng giữ thành: hai người chung thành, chung vàng, thay phiên chọn thẻ, mỗi lúc một người cầm quân', () => {
  const { host, guest } = room()
  const g = guest()
  wait(300)
  expect([g.side, g.seat]).toEqual([1, 1])
  host.setTaste({ mode: 'tru' })
  wait(300)
  expect([g.side, g.seat, g.mission?.id, host.mission?.id]).toEqual([0, 1, 'sinh-ton', 'sinh-ton'])
  expect(g.names).toEqual(['Tí và Sửu', 'Quân địch'])
  host.see('build')
  g.see('build')
  wait(7000)
  expect(g.snap.stage).toBe('play')
  const { gold } = g.snap.camps[0]
  g.do({ c: 'buy', what: 'kiem' })
  host.do({ c: 'buy', what: 'kiem' })
  wait(400)
  expect(host.snap.camps[0].queue).toEqual(['kiem', 'kiem'])
  expect(g.snap.camps[0].gold).toBeLessThan(gold - 60)
  expect(g.snap.wave).toBe(0)
  wait(8000)
  const [a, b] = g.snap.units.filter((u) => u.side === 0)
  g.do({ c: 'lead', id: a.id })
  wait(400)
  expect([host.snap.camps[0].lead, host.snap.rider, g.snap.rider]).toEqual([a.id, 1, 1])
  host.do({ c: 'lead', id: b.id })
  host.do({ c: 'lead', id: null })
  wait(400)
  expect(host.snap.camps[0].lead).toBe(a.id)
  g.do({ c: 'lead', id: null })
  wait(400)
  host.do({ c: 'lead', id: b.id })
  expect([host.snap.camps[0].lead, host.snap.rider]).toEqual([b.id, 0])

  for (let i = 0; i < 100 && !g.snap.offer; i++) wait(500)
  expect(g.snap.offer).toEqual(host.snap.offer)
  expect(g.snap.offer).toHaveLength(3)
  const [first] = host.snap.offer!
  g.do({ c: 'pick', card: first })
  wait(400)
  expect(host.snap.offer).toHaveLength(3)
  host.do({ c: 'pick', card: first })
  wait(400)
  expect([g.snap.offer, g.snap.hand]).toEqual([null, { [first]: 1 }])
  for (let i = 0; i < 300 && !g.snap.offer && g.snap.stage === 'play'; i++) wait(500)
  const [second] = g.snap.offer!
  host.do({ c: 'pick', card: second })
  expect(host.snap.offer).toHaveLength(3)
  g.do({ c: 'pick', card: second })
  wait(400)
  expect(host.snap.offer).toBeNull()
  expect(Object.values(host.snap.hand!).reduce((n, v) => n + (v ?? 0), 0)).toBe(2)

  host.setTaste({ mode: 'thanh' })
  wait(300)
  expect([g.side, g.mission, g.snap.hand]).toEqual([1, null, undefined])
})
