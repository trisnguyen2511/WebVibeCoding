import { netLook, openLine, openRoom, type Road } from '@/lib/games/room-net'
import type { LinkStatus } from '@/lib/games/p2p'
import { Air } from '../helpers/air'
import { installRtc, rtc } from '../helpers/fake-rtc'

interface Msg { n: number }
let remove: () => void
beforeEach(() => { jest.useFakeTimers({ now: 1_800_000_000_000 }); remove = installRtc() })
afterEach(() => { remove(); jest.clearAllTimers(); jest.useRealTimers() })
const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms)
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

async function pair(road: Road) {
  const air = new Air()
  const hub = openRoom<Msg>(air.socket('chủ'), { road })
  const line = openLine<Msg>(air.socket('khách'))
  const heard: number[] = []
  const atHost: number[] = []
  const said: LinkStatus[] = []
  line.onMessage((m) => heard.push(m.n))
  line.onStatus((s) => said.push(s))
  hub.onPeer((l) => l.onMessage((m) => atHost.push(m.n)))
  await wait(800)
  return { air, hub, line, heard, atHost, said }
}

it('vào qua socket trước, rồi tự chuyển sang nối thẳng, không mất tin lúc chuyển', async () => {
  const { air, hub, line, heard, atHost, said } = await pair('tu')
  expect(said[0]).toBe('relay')
  for (const n of upTo(40)) { hub.broadcast({ n }); line.send({ n }); await wait(50) }
  await wait(1000)
  expect(line.status).toBe('open')
  expect(heard).toEqual(upTo(40))
  expect(atHost).toEqual(upTo(40))
  expect(netLook()?.lines[0]).toMatchObject({ road: 'direct' })
  await wait(2000)
  air.parcels = []
  hub.broadcast({ n: 99 })
  await wait(10)
  expect(heard).toContain(99)
  await wait(3000)
  // With a direct road the server has nothing to do.
  expect(air.parcels).toHaveLength(0)
})

it('đường thẳng chết lặng: hai giây sau đã đi đường vòng, không mất tin, không báo mất mạng', async () => {
  const { hub, line, heard, said } = await pair('tu')
  await wait(3000)
  expect(line.status).toBe('open')
  rtc.alive = false
  for (const n of upTo(20)) { hub.broadcast({ n }); await wait(200) }
  await wait(1500)
  expect(heard).toEqual(upTo(20))
  expect(said).not.toContain('lost')
  rtc.alive = true
  await wait(10_000)
  expect(line.status).toBe('open')
})

it('router không cho nối thẳng: vẫn chơi qua socket; Cùng Wi-Fi thì cứ thử mãi, Tự chọn thì thưa dần', async () => {
  rtc.works = false
  const a = await pair('tu')
  await wait(70_000)
  expect(a.line.status).toBe('relay')
  expect(a.said).toEqual(['relay'])
  const few = rtc.made
  a.hub.close()
  await wait(1000)
  Object.assign(rtc, { made: 0, servers: [] })
  const b = await pair('wifi')
  await wait(70_000)
  expect(b.line.status).toBe('relay')
  expect(rtc.made).toBeGreaterThan(few * 1.5)
  // Nobody outside is asked anything.
  expect(rtc.servers.every((n) => n === 0)).toBe(true)
  rtc.works = true
  await wait(20_000)
  expect(b.line.status).toBe('open')
})

it('Internet: chỉ đi qua socket; chủ phòng đổi giữa chừng thì cả hai máy đổi theo', async () => {
  const { hub, line, heard } = await pair('net')
  await wait(20_000)
  expect(rtc.made).toBe(0)
  expect(line.status).toBe('relay')
  hub.choose('wifi')
  await wait(2000)
  expect(line.status).toBe('open')
  hub.choose('net')
  hub.broadcast({ n: 1 })
  await wait(1000)
  expect(line.status).toBe('relay')
  expect(heard).toEqual([1])
  await wait(30_000)
  expect(line.status).toBe('relay')
})
