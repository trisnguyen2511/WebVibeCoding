import { ENDLESS, fromWire, GuestHaunt, Haunt, HostHaunt, toWire, type GhostMsg } from '@/lib/games/ar/ghost-room'
import { FakeNet } from '../helpers/fake-hub'
import type { Vec3 } from '@/lib/games/ar/anchor'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const open: Haunt[] = []
beforeEach(() => localStorage.clear())
afterEach(() => { open.splice(0).forEach((c) => c.close()); wait(200) })

function room(night = 'd1') {
  const net = new FakeNet<GhostMsg>()
  const host = new HostHaunt({ id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub(), night, () => 7)
  open.push(host)
  const guest = (id: string, name: string) => {
    const g = new GuestHaunt({ id, name, code: 'ABCDE' }, () => net.dial())
    open.push(g)
    return g
  }
  return { net, host, guest }
}
const EYE: Vec3 = [0, 1.4, 0]
/** Points at the first ghost there is. */
function hunt(h: Haunt, on = true) {
  const g = h.picture.ghosts.find((o) => o.doing !== 'in')
  const d = g ? [g.x - EYE[0], g.y - EYE[1], g.z - EYE[2]] : [0, 0, -1]
  const n = Math.hypot(...d)
  h.aim(EYE, [d[0] / n, d[1] / n, d[2] / n], on && !!g)
}
function outside() {
  const r = room()
  const g = r.guest('g', 'Sửu')
  wait(300)
  r.host.see('build')
  g.see('build')
  wait(300)
  return { ...r, g }
}

test('alone: three, two, one, and nothing moves while the menu is open', () => {
  const h = new Haunt(null, true, { id: 'me', name: 'Bạn' }, 'd1', () => 1)
  open.push(h)
  wait(1000)
  expect(h.stage).toBe('wait')
  h.see('build')
  wait(1000)
  expect(h.stage).toBe('count')
  wait(3000)
  expect(h.stage).toBe('play')
  h.pause(true)
  const { time } = h.picture
  wait(2000)
  expect(h.picture.time).toBe(time)
  h.pause(false)
  wait(1000)
  expect(h.picture.time).toBeGreaterThan(time + 0.8)
})

test('a friend sees the same ghosts, and their beam catches one', () => {
  const { host, g } = outside()
  expect(host.seats).toEqual(['h', 'g'])
  expect(g.me).toBe(1)
  for (let i = 0; i < 400 && !host.picture.hunters[1].caught; i++) { hunt(g); wait(50) }
  expect(host.picture.hunters[1].caught).toBe(1)
  expect(host.picture.hunters[0].caught).toBe(0)
  wait(200)
  expect(g.picture.ghosts.map((o) => o.id)).toEqual(host.picture.ghosts.map((o) => o.id))
  const news = g.hear()
  expect(news.filter((e) => e.what === 'caught')).toHaveLength(1)
  expect(news.filter((e) => e.what === 'wave').length).toBeGreaterThan(0)
  expect(g.hear()).toHaveLength(0)
  expect(host.hear().filter((e) => e.what === 'caught')).toHaveLength(1)
})

test('waits for the friend who is still scanning, and the host’s menu does not stop the friends', () => {
  const r = room()
  const g = r.guest('g', 'Sửu')
  wait(300)
  r.host.see('build')
  g.see('scan')
  wait(6000)
  expect(r.host.waiting).toEqual(['Sửu'])
  expect(r.host.stage).not.toBe('play')
  g.see('build')
  wait(4500)
  expect(r.host.stage).toBe('play')
  r.host.pause()
  const { time } = r.host.picture
  wait(1000)
  expect(r.host.picture.time).toBeGreaterThan(time + 0.5)
})

test('a friend who leaves does not hold up the night; who comes late joins with the next one', () => {
  const { host, g, guest } = outside()
  wait(4000)
  expect(host.stage).toBe('play')
  const late = guest('l', 'Dần')
  late.see('build')
  wait(1500)
  expect(late.me).toBe(-1)
  expect(late.picture.hunters).toHaveLength(2)
  g.close()
  wait(300)
  expect(host.picture.hunters[1].hearts).toBe(0)
  host.again()
  wait(300)
  expect(host.seats).toEqual(['h', 'l'])
  expect(late.me).toBe(1)
})

test('a friend may ask for the next night only once this one is over', () => {
  const { host, g } = outside()
  wait(4000)
  g.again()
  wait(300)
  expect(host.stage).toBe('play')
  for (let i = 0; i < 3000 && host.stage !== 'over'; i++) { hunt(host); hunt(g); wait(50) }
  expect(host.picture.over).toBe('win')
  wait(300)
  expect(g.stage).toBe('over')
  expect(g.picture.stars).toBe(host.picture.stars)
  g.next()
  wait(300)
  expect(host.night).toBe('d2')
  expect(g.night).toBe('d2')
  expect(host.stage).not.toBe('over')
})

test('no more than four, and the room closes for all', () => {
  const r = room(ENDLESS)
  const list = ['a', 'b', 'c', 'd'].map((id) => { const g = r.guest(id, id); wait(300); return g })
  expect(list.map((g) => g.line)).toEqual(['live', 'live', 'live', 'full'])
  expect(r.host.waves).toBeNull()
  r.host.close()
  wait(300)
  expect(list[0].line).toBe('over')
})

test('nonsense over the line is left out', () => {
  const { host } = outside()
  wait(6000)
  const w = toWire(host.picture)
  expect(fromWire(w)?.ghosts).toHaveLength(host.picture.ghosts.length)
  expect(fromWire({ ...w, g: [[1, 99, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0], [NaN]] as number[][] })?.ghosts).toHaveLength(0)
  expect(fromWire({ ...w, t: [1] })).toBeNull()
  expect(fromWire(null as never)).toBeNull()
})

test('a friend sees the things to choose from and what has been kept', () => {
  const { host } = outside()
  const o = { id: 5, gear: 'loa' as const, x: 1, y: 1.2, z: -1, hp: 0.5 }
  const back = fromWire(toWire({ ...host.picture, presents: [o], bag: { loa: 2, vang: 1 } }))
  expect(back?.presents).toEqual([o])
  expect(back?.bag).toEqual({ loa: 2, vang: 1 })
  // A host who has not got them yet.
  const { o: _o, b: _b, ...old } = toWire(host.picture)
  expect(fromWire(old)).toMatchObject({ presents: [], bag: {} })
})

test('the host loads the page again: the friend goes on seeing what happens', () => {
  const { net, host, g } = outside()
  wait(40000)
  // No goodbye: the page is just gone.
  net.lose = () => true
  host.close()
  wait(100)
  net.lose = () => false
  const again = new HostHaunt({ id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub(), 'd1', () => 7)
  open.push(again)
  again.see('build')
  wait(12000)
  expect(again.stage).toBe('play')
  expect(Math.abs(g.picture.time - again.picture.time)).toBeLessThan(0.5)
})

test('guests are told that the night waits for the host', () => {
  const { host, g } = outside()
  wait(4000)
  expect(g.waiting).toEqual([])
  host.see('away')
  wait(300)
  expect(g.waiting).toEqual(['Tí'])
})
