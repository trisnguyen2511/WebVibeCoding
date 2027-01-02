/** @jest-environment node */
// No WebRTC here, just as in many TVs: everything takes the detour through the server.
import type { SignalChannel } from '@/lib/games/p2p'
import { openLink } from '@/lib/games/p2p'
import { Pad } from '@/lib/games/real-action/pad'
import { PhoneLine, TvRoom } from '@/lib/games/real-action/room'
import { Show } from '@/lib/games/real-action/show'
import type { Msg } from '@/lib/games/real-action/wire'

/** A server that passes everything on, a little late, and now and then forgets something. */
function server(loss = 0) {
  const all = new Set<Map<string, ((p: Record<string, unknown>) => void)[]>>()
  let n = 0
  let relayed = 0
  const join = (): SignalChannel => {
    const mine = new Map<string, ((p: Record<string, unknown>) => void)[]>()
    all.add(mine)
    return {
      on: (e, cb) => { mine.set(e, [...(mine.get(e) ?? []), cb]) },
      send: (e, p) => {
        if (e === 'relay') relayed++
        if (e === 'relay' && loss && ++n % loss === 0) return
        const text = JSON.stringify(p)
        setTimeout(() => all.forEach((o) => { if (o !== mine) for (const cb of o.get(e) ?? []) cb(JSON.parse(text) as Record<string, unknown>) }), 60)
      },
      ready: () => Promise.resolve(),
      close: () => { all.delete(mine) },
    }
  }
  return { join, count: () => relayed }
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

function evening(names: string[], loss = 0) {
  const net = server(loss)
  const show = new Show(Date.now(), 3)
  const room = new TvRoom('ABCD', show, net.join())
  const tv = setInterval(() => { show.tick(Date.now()); room.tick() }, 50)
  const phones = names.map((name) => {
    const motion = { tapped: false, turns: 0, shaky: false, steps: 0, moving: false, swings: 0, swungAt: 0, aimed: 0, steer: { x: 0, y: 0 }, learn(on: boolean) { void on }, degrees: 0, lean: 0, needs: 13, slope: 0, softSteps: 0, hops: 0, hoppedAt: 0, held: { lean: 0, slope: 80, swings: 0 }, level() {}, reset() { this.turns = this.steps = 0 } }
    const line = new PhoneLine(() => openLink<Msg>('guest', net.join()), () => undefined)
    const pad = new Pad(`id-${name}`, name, line, motion)
    const timer = setInterval(() => pad.tick(), 66)
    return { pad, motion, line, stop: () => { clearInterval(timer); pad.leave() }, sleep: () => clearInterval(timer) }
  })
  const run = async (ms: number, each?: () => void) => { for (let i = 0; i < ms; i += 50) { each?.(); await jest.advanceTimersByTimeAsync(50) } }
  return { net, show, room, phones, run, end: () => { clearInterval(tv); phones.forEach((p) => p.stop()); room.close() } }
}

it.each([0, 4])('two phones play Quấn Giấy without WebRTC (every %pth message lost)', async (loss) => {
  const { net, show, phones: [a, b], run, end } = evening(['An', 'Bi'], loss)
  await run(4000)
  expect(show.players.map((p) => p.name).sort()).toEqual(['An', 'Bi'])
  const lead = [a, b].find((p) => p.pad.captain)
  expect(lead).toBeDefined()
  lead?.pad.ask({ k: 'play', game: 'quan-giay', size: 0 })
  await run(1500)
  expect(a.pad.tv?.phase).toBe('try')
  a.motion.turns = b.motion.turns = 3
  await run(3000)
  expect(show.phase).toBe('count')
  for (let i = 0; i < 180 && show.phase !== 'reveal'; i++) await run(50, () => {
    if (a.pad.live) a.motion.turns += 0.2
    if (b.pad.live) b.motion.turns += 0.1
  })
  const [pa, pb] = ['An', 'Bi'].map((n) => show.players.find((p) => p.name === n))
  expect(show.phase).toBe('reveal')
  expect(pa?.rank).toBe(1)
  // 15 turns at 4 a second: 3.75 seconds, by the phone's own clock.
  expect(pa?.ms).toBeGreaterThan(3600)
  expect(pa?.ms).toBeLessThan(4100)
  expect(pb?.turns).toBeGreaterThan(5)
  expect(pb?.turns).toBeLessThan(11)
  await run(9000)
  expect(a.pad.me?.rank).toBe(1)
  expect(b.pad.me?.rank).toBe(2)
  // Realtime allows about ten messages a second per device.
  expect(net.count() / 24).toBeLessThan(3 * 9)
  end()
})

describe('two phones whose direct connection never comes about', () => {
  // As between two phones behind a mobile network: WebRTC is there, but only its time-out ends the trying.
  class Deaf {
    createDataChannel() { return { readyState: 'connecting' } }
    createOffer() { return Promise.resolve({ type: 'offer', sdp: 'x' }) }
    createAnswer() { return Promise.resolve({ type: 'answer', sdp: 'y' }) }
    setLocalDescription() { return Promise.resolve() }
    setRemoteDescription() { return Promise.resolve() }
    addIceCandidate() { return Promise.resolve() }
    close() { /* never was open */ }
  }
  beforeEach(() => Object.assign(globalThis, { RTCPeerConnection: Deaf }))
  afterEach(() => { Reflect.deleteProperty(globalThis, 'RTCPeerConnection') })

  it('the controller does not hang up just when the detour opens', async () => {
    const { show, phones: [a], run, end } = evening(['An'])
    await run(13000)
    expect(show.players).toHaveLength(1)
    expect(a.line.state).toBe('live')
    const seen = new Set<string>()
    await run(20000, () => seen.add(a.line.state))
    expect(Array.from(seen)).toEqual(['live'])
    end()
  })
})

it('Đếm Chim: taps count once, only while the birds are there', async () => {
  const { show, phones: [a], run, end } = evening(['An'])
  await run(3000)
  a.pad.plus()
  expect(a.pad.count).toBe(0)
  a.pad.ask({ k: 'play', game: 'dem-chim', size: 0 })
  await run(1000)
  for (let i = 0; i < 2; i++) a.pad.plus()
  a.pad.done()
  expect(a.pad.ready).toBe(false)
  a.pad.plus()
  a.pad.done()
  await run(2500)
  expect(show.phase).toBe('count')
  a.pad.plus()
  expect(a.pad.count).toBe(0)
  await run(5000)
  expect(show.phase).toBe('play')
  for (let i = 0; i < show.birds; i++) a.pad.plus()
  a.pad.done()
  a.pad.plus()
  await run(600)
  expect(show.phase).toBe('reveal')
  expect(show.players[0]).toMatchObject({ right: true, wrong: 0, count: show.birds })
  end()
})

it('a fifth phone is told that the room is full', async () => {
  const { phones, run, end } = evening(['An', 'Bi', 'Cu', 'Do', 'Em'])
  await run(4000)
  expect(phones.filter((p) => p.line.state === 'live')).toHaveLength(4)
  expect(phones.filter((p) => p.line.state === 'full')).toHaveLength(1)
  const late = phones.find((p) => p.line.state === 'full')
  phones.find((p) => p.line.state === 'live')?.stop()
  await run(1500)
  expect(late?.line.state).toBe('live')
  end()
})

it('a phone that slept comes back to its seat', async () => {
  const { show, phones: [a, b], run, end } = evening(['An', 'Bi'])
  await run(3000)
  show.players.forEach((p) => { p.points = 3 })
  a.sleep()
  await run(12000)
  expect(show.players.find((p) => p.name === 'An')).toBeDefined()
  expect(show.captain?.name).toBe('Bi')
  const timer = setInterval(() => a.pad.tick(), 66)
  await run(14000)
  clearInterval(timer)
  expect(a.line.state).toBe('live')
  expect(show.players).toHaveLength(2)
  expect(show.players.find((p) => p.name === 'An')?.points).toBe(3)
  expect(b.line.state).toBe('live')
  end()
})

/** The same seat, another page. */
const again = (e: ReturnType<typeof evening>, old: ReturnType<typeof evening>['phones'][number]) => {
  old.sleep()
  const line = new PhoneLine(() => openLink<Msg>('guest', e.net.join()), () => undefined), pad = new Pad(old.pad.id, old.pad.name, line, old.motion)
  const timer = setInterval(() => pad.tick(), 66)
  return { pad, stop: () => { clearInterval(timer); pad.leave() } }
}
it('a phone that is reloaded goes on where it was, and its captain can still choose', async () => {
  const e = evening(['An']), [a] = e.phones
  await e.run(4000)
  for (const n of [1, 2, 1]) { a.pad.ask({ k: 'bots', n }); await e.run(300) }
  a.pad.ask({ k: 'play', game: 'quan-giay', size: 0 })
  await e.run(1500)
  a.motion.turns = 3
  for (let i = 0; i < 200 && a.pad.turns < 6; i++) await e.run(50, () => { if (a.pad.live) a.motion.turns += 0.2 })
  expect(e.show.phase).toBe('play')
  await e.run(300)
  const before = a.pad.turns, b = again(e, a)
  await e.run(5000, () => { if (b.pad.live && b.pad.turns < before + 2) a.motion.turns += 0.1 })
  expect(b.pad.turns).toBeGreaterThan(before + 1.5)
  expect(b.pad.turns).toBeLessThan(before + 2.5)
  b.pad.ask({ k: 'menu' })
  await e.run(500)
  expect(e.show.phase).toBe('lobby')
  b.stop()
  e.end()
})
it('a line that is gone for a while costs the fruit of that while, not all of it', async () => {
  const e = evening(['An']), [a] = e.phones
  await e.run(4000)
  a.pad.ask({ k: 'play', game: 'hung-qua', size: 0 })
  await e.run(500)
  a.motion.lean = -1; await e.run(300)
  a.motion.lean = 1; await e.run(300)
  const hold = () => { const t = Date.now() - e.show.startAt, d = e.show.fruit.find((f) => f.at > t - 150); a.motion.lean = d ? d.x : 0 }
  for (let i = 0; i < 800 && !(e.show.phase === 'play' && e.show.passed > 20000); i++) await e.run(50, hold)
  expect(e.show.phase).toBe('play')
  expect(e.show.players[0].turns).toBe(0)
  expect(e.show.players[0].down).toBeGreaterThan(10)
  const left = e.show.fruit.length - e.show.players[0].down
  a.sleep()
  await e.run(7000)
  expect(e.show.phase).toBe('play')
  await e.run(13000)
  const [lost] = e.show.players[0].times
  expect(lost).toBeGreaterThan(left - 3)
  expect(lost).toBeLessThanOrEqual(left)
  e.end()
})
it('a page that is reloaded while fruit falls pays for what it missed', async () => {
  const e = evening(['An']), [a] = e.phones
  await e.run(4000)
  a.pad.ask({ k: 'play', game: 'hung-qua', size: 0 })
  await e.run(500)
  a.motion.lean = -1; await e.run(300)
  a.motion.lean = 1; await e.run(300)
  const hold = () => { const t = Date.now() - e.show.startAt, d = e.show.fruit.find((f) => f.at > t - 150); a.motion.lean = d ? d.x : 0 }
  for (let i = 0; i < 800 && !(e.show.phase === 'play' && e.show.passed > 12000); i++) await e.run(50, hold)
  a.sleep()
  const before = e.show.players[0].down
  await e.run(8000)
  const b = again(e, a)
  await e.run(4000, hold)
  const [an] = e.show.players, fell = e.show.fruit.filter((d, i) => i >= before && d.at < 20000).length
  expect(fell).toBeGreaterThan(4)
  expect(an.turns).toBeGreaterThanOrEqual(fell - 1)
  expect(b.pad.got).toBeGreaterThan(0)
  b.stop()
  e.end()
})
it('what an arm shows in one game does not count in another', async () => {
  const e = evening(['An']), [a] = e.phones
  a.motion.learn = (on: boolean) => { if (!on) a.motion.needs = 20 }
  await e.run(4000)
  a.pad.ask({ k: 'play', game: 'dap-nieu', size: 0 })
  await e.run(1500)
  a.motion.swings = 3
  for (let i = 0; i < 100 && e.show.phase !== 'count'; i++) await e.run(50)
  await e.run(300)
  expect(a.motion.needs).toBe(20)
  a.pad.ask({ k: 'menu' }); await e.run(500)
  a.pad.ask({ k: 'play', game: 'cau-ca', size: 0 }); await e.run(500)
  expect([a.pad.tv?.game, a.motion.needs]).toEqual(['cau-ca', 13])
  e.end()
})
it('a phone that lies still does not roll off in the sky, nor one that has just been reloaded', async () => {
  const e = evening(['An', 'Bi']), [a] = e.phones
  await e.run(4000)
  a.pad.ask({ k: 'play', game: 'huc-vang', size: 0 })
  await e.run(500)
  a.pad.ask({ k: 'now' })
  for (let i = 0; i < 400 && e.show.phase !== 'play'; i++) await e.run(50)
  const way: number[] = [], look = () => { const b = e.show.arena?.ball(a.pad.id); if (b) way.push(Math.hypot(b.vx, b.vy)) }
  await e.run(3000, look)
  a.sleep()
  await e.run(4500)
  const b = again(e, a)
  await e.run(4000, look)
  expect(way.length).toBeGreaterThan(60)
  expect(Math.max(...way)).toBeLessThan(0.02)
  expect(e.show.arena?.ball(a.pad.id)?.falls).toBe(0)
  b.stop()
  e.end()
})
