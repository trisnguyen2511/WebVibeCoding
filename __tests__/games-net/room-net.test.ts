import { netLook, openLine, openRoom, pace, type Words } from '@/lib/games/room-net'
import type { HubLink, LinkStatus, PeerLink } from '@/lib/games/p2p'
import { Air } from '../helpers/air'

interface Msg { n: number; big?: string }
beforeEach(() => { jest.useFakeTimers({ now: 1_800_000_000_000 }) })
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers() })
const wait = (ms: number) => jest.advanceTimersByTime(ms)
/** Always the same luck. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

function hosted(air = new Air(), maxPeers = 5) {
  const hub = openRoom<Msg>(air.socket('chủ'), { maxPeers, road: 'net' })
  const links: HubLink<Msg>[] = []
  const heard: [string, number][] = []
  hub.onPeer((l) => { links.push(l); l.onMessage((m) => heard.push([l.peerId, m.n])) })
  return { air, hub, links, heard }
}
function joined(air: Air, who = 'khách') {
  const line = openLine<Msg>(air.socket(who))
  const heard: number[] = []
  const said: LinkStatus[] = []
  line.onMessage((m) => heard.push(m.n))
  line.onStatus((s) => said.push(s))
  return { line, heard, said }
}
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

it('vào phòng trong chưa tới một giây', () => {
  const { air, links } = hosted()
  wait(1000)
  const { line } = joined(air)
  wait(600)
  expect(line.status).toBe('relay')
  expect(links).toHaveLength(1)
})

it('khách tới trước, chủ phòng mở sau vẫn gặp nhau', () => {
  const air = new Air()
  const { line } = joined(air)
  wait(20_000)
  expect(line.status).toBe('connecting')
  hosted(air)
  wait(1500)
  expect(line.status).toBe('relay')
})

it('mất một phần ba số gói, tới lộn xộn: tin nào cũng tới, đúng thứ tự, đúng một lần', () => {
  const { air, hub, heard: atHost } = hosted()
  const luck = dice(7)
  air.lose = () => luck() < 0.33
  air.delay = () => 20 + luck() * 250
  const a = joined(air, 'a')
  const b = joined(air, 'b')
  wait(6000)
  for (const n of upTo(60)) { hub.broadcast({ n }); a.line.send({ n }); wait(70) }
  wait(15_000)
  expect(a.heard).toEqual(upTo(60))
  expect(b.heard).toEqual(upTo(60))
  expect(atHost.map(([, n]) => n)).toEqual(upTo(60))
})

it('tin nhanh: chỉ cái mới nhất đáng gửi, cái cũ tới muộn bị bỏ', () => {
  const { air, hub } = hosted()
  const a = joined(air)
  wait(1000)
  const luck = dice(3)
  air.delay = () => luck() * 400
  for (const n of upTo(200)) { hub.broadcast({ n }, { fast: true, key: 'hình' }); wait(20) }
  wait(1000)
  expect(a.heard.length).toBeGreaterThan(15)
  expect(a.heard.length).toBeLessThan(60)
  expect([...a.heard].sort((x, y) => x - y)).toEqual(a.heard)
  expect(a.heard[a.heard.length - 1]).toBe(200)
})

it('socket chết ngầm khi máy khách ngủ: tự nối lại, không mất tin nào', () => {
  const { air, hub, links } = hosted()
  const a = joined(air)
  wait(1000)
  air.kill('khách')
  for (const n of upTo(10)) { hub.broadcast({ n }); wait(500) }
  expect(a.line.status).toBe('lost')
  wait(6000)
  expect(a.line.status).toBe('relay')
  expect(a.heard).toEqual(upTo(10))
  expect(links).toHaveLength(1)
})

it('chủ phòng sang Zalo gửi link rồi quay lại: nối lại ngay, không đợi', () => {
  const { air } = hosted()
  wait(1000)
  let state = 'visible'
  jest.spyOn(document, 'visibilityState', 'get').mockImplementation(() => state as DocumentVisibilityState)
  const turn = (s: string) => { state = s; document.dispatchEvent(new Event('visibilitychange')) }
  turn('hidden')
  air.kill('chủ')
  const a = joined(air)
  wait(10_000)
  expect(a.line.status).toBe('connecting')
  turn('visible')
  wait(1200)
  expect(a.line.status).toBe('relay')
})

it('máy bận mở camera mấy giây không bị coi là mất mạng', () => {
  const { air, hub } = hosted()
  const a = joined(air)
  wait(1000)
  // The clock runs on, and nothing of this page does.
  jest.setSystemTime(Date.now() + 9000)
  wait(1500)
  expect(a.said).toEqual(['relay'])
  hub.broadcast({ n: 1 })
  wait(300)
  expect(a.heard).toEqual([1])
})

it('chủ phòng tải lại trang: khách được báo ngay để gọi lại', () => {
  const air = new Air()
  const first = hosted(air)
  const a = joined(air)
  wait(1000)
  air.kill('chủ')
  void first
  hosted(air)
  wait(2000)
  expect(a.line.status).toBe('closed')
})

it('đóng phòng: lời cuối vẫn tới nơi rồi mới dập máy', () => {
  const { air, hub } = hosted()
  const a = joined(air)
  wait(1000)
  hub.broadcast({ n: 9 })
  hub.close()
  wait(500)
  expect(a.heard).toEqual([9])
  expect(a.line.status).toBe('closed')
  expect(netLook()).toBeNull()
})

it('khách rời đi thì chủ biết; phòng đầy thì báo đầy', () => {
  const { air, links } = hosted(new Air(), 1)
  const a = joined(air, 'a')
  wait(1000)
  const b = joined(air, 'b')
  wait(1000)
  expect(b.line.status).toBe('closed')
  a.line.close()
  wait(500)
  expect(links[0].status).toBe('closed')
  const c = joined(air, 'c')
  wait(1000)
  expect(c.line.status).toBe('relay')
})

it('nhiều người: lời gửi cả phòng chỉ đi một lần, và cả phòng không vượt sức máy chủ', () => {
  const { air, hub } = hosted()
  const all: PeerLink<Msg>[] = ['a', 'b', 'c'].map((w) => joined(air, w).line)
  wait(3000)
  air.parcels = []
  for (let i = 0; i < 100; i++) {
    hub.broadcast({ n: i, big: 'x'.repeat(50) }, { fast: true, key: 'k' })
    all.forEach((l) => l.send({ n: i }, { fast: true, key: 'k' }))
    wait(100)
  }
  const copies = air.parcels.filter((p) => p.t === 'h').map((p) => (p.b as unknown[]).length)
  expect(Math.max(...copies)).toBe(1)
  // Ten seconds, every parcel counted for the one who sends it and the three who hear it.
  expect((air.parcels.length * 4) / 10).toBeLessThan(100)
  expect(pace(2)).toBeLessThan(pace(4))
})

it('công trình lớn được chia ra, không gói nào quá cỡ', () => {
  const { air, hub } = hosted()
  const a = joined(air)
  wait(1000)
  for (const n of upTo(30)) hub.broadcast({ n, big: 'x'.repeat(9000) })
  wait(4000)
  expect(a.heard).toEqual(upTo(30))
  expect(Math.max(...air.parcels.map((p) => JSON.stringify(p).length))).toBeLessThan(60_000)
  void (null as Words | null)
})

it('màn hình biết đang đi đường nào và mất bao lâu', () => {
  const { air } = hosted()
  wait(1000)
  expect(netLook()).toMatchObject({ host: true, up: true, lines: [] })
  joined(air)
  wait(4000)
  expect(netLook()).toMatchObject({ lines: [{ road: 'socket', lost: false }] })
  expect(netLook()?.lines[0].ms).toBeGreaterThan(60)
})
