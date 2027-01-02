import { GuestFloor, HostFloor, sumOf, type DominoMsg, type Floor } from '@/lib/games/ar/domino-room'
import { MOST } from '@/lib/games/ar/domino'
import { FakeNet } from '../helpers/fake-hub'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const open: Floor[] = []
afterEach(() => { open.splice(0).forEach((c) => c.close()); wait(200) })

function room() {
  const net = new FakeNet<DominoMsg>()
  const host = new HostFloor({ id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub(), 'san')
  open.push(host)
  const links: { cut(): void }[] = []
  const guest = (id: string, name: string) => {
    const g = new GuestFloor({ id, name, code: 'ABCDE' }, () => { const l = net.dial(); links.push(l); return l })
    open.push(g)
    return g
  }
  const g = guest('g', 'Sửu')
  wait(400)
  return { net, host, g, guest, links }
}
/** A line with the finger, slow enough for the others to watch. */
function stroke({ yard: y }: Floor, [x0, z0]: readonly number[], [x1, z1]: readonly number[], ms = 20) {
  y.down(x0, z0)
  for (let i = 1; i <= 30; i++) { y.move(x0 + ((x1 - x0) * i) / 30, z0 + ((z1 - z0) * i) / 30); wait(ms) }
  y.up()
}
const fall = (...floors: Floor[]) => { for (let i = 0; i < 900 && floors.some((f) => f.yard.stage === 'run'); i++) floors.forEach((f) => f.yard.advance(1 / 30)) }
const same = (...floors: Floor[]) => { const [a, ...rest] = floors.map((f) => f.yard.pieces); rest.forEach((b) => expect(b).toEqual(a)) }

test('everybody builds at once, in a colour of their own', () => {
  const { host, g } = room()
  expect(g.size).toBe('san')
  expect(g.people.map((p) => p.name)).toEqual(['Tí', 'Sửu'])
  stroke(host, [-4, 0], [0, 0])
  g.yard.down(1, 3)
  for (let i = 1; i <= 10; i++) { g.yard.move(1 + i * 0.3, 3); wait(30) }
  // While the line is still being drawn.
  expect(host.yard.dominoes).toBeGreaterThan(10)
  g.yard.up()
  wait(300)
  same(host, g)
  expect(new Set(host.yard.pieces.map((p) => p.color)).size).toBe(2)
  expect(host.shares.map((s) => s.name).sort()).toEqual(['Bạn', 'Sửu'])
})

test('one pushes, and the same falls on every phone; anybody stands it up again', () => {
  const { host, g, guest } = room()
  stroke(host, [-4, 0], [0, 0])
  wait(300)
  // Going on where the friend stopped.
  stroke(g, [0, 0], [3, 2])
  wait(300)
  g.yard.push()
  wait(100)
  expect([host.yard.stage, g.yard.stage]).toEqual(['run', 'run'])
  fall(host, g)
  expect(host.yard.result!.fell).toBe(host.yard.dominoes)
  expect(g.yard.result).toEqual(host.yard.result)
  // Somebody coming in now sees it fall too.
  const late = guest('k', 'Dần')
  wait(400)
  expect(late.yard.stage).toBe('run')
  g.yard.again()
  wait(1500)
  expect([host, g, late].map((f) => f.yard.stage)).toEqual(['build', 'build', 'build'])
  host.yard.push()
  wait(100)
  expect(late.yard.stage).toBe('run')
})

test('rubbing out, taking back and clearing reach everybody', () => {
  const { host, g } = room()
  stroke(host, [-4, 0], [0, 0])
  wait(300)
  const n = host.yard.dominoes
  g.yard.tool = 'xoa'
  stroke(g, [-3, 0], [-2, 0])
  wait(300)
  expect(host.yard.dominoes).toBeLessThan(n)
  g.yard.undo()
  wait(300)
  expect(host.yard.dominoes).toBe(n)
  same(host, g)
  g.yard.clear()
  wait(300)
  expect(host.yard.dominoes).toBe(0)
  g.yard.undo()
  wait(300)
  expect(host.yard.dominoes).toBe(n)
  same(host, g)
})

test('two go for the same spot: one of them gets it', () => {
  const { host, g } = room()
  host.yard.down(0, 0)
  g.yard.down(0.05, 0)
  host.yard.tool = g.yard.tool = 'chuong'
  host.yard.up()
  g.yard.up()
  host.yard.down(3, 3)
  g.yard.down(3.1, 3)
  wait(1500)
  expect(host.yard.pieces.filter((p) => p.kind === 'chuong')).toHaveLength(1)
  same(host, g)
})

test('messages get lost: in the end all floors are the same', () => {
  const { net, host, g, guest } = room()
  const k = guest('k', 'Dần')
  wait(400)
  let i = 0
  net.lose = () => ++i % 3 === 0
  stroke(host, [-6, -4], [6, -4], 60)
  stroke(g, [-6, 0], [6, 0], 60)
  k.yard.tool = 'hoa'
  k.yard.down(0, 9)
  stroke(k, [0, 0], [0, 0])
  g.yard.tool = 'xoa'
  stroke(g, [-1, -4], [1, -4], 60)
  wait(25000)
  expect(host.yard.dominoes).toBeGreaterThan(60)
  same(host, g, k)
  net.lose = () => false
  k.yard.push()
  wait(1200)
  fall(host, g, k)
  expect(g.yard.result).toEqual(host.yard.result)
  expect(k.yard.result).toEqual(host.yard.result)
})

test('the line breaks while building: nothing of it is lost', () => {
  const { host, g, links } = room()
  links[0].cut()
  stroke(g, [-4, 0], [4, 0])
  expect(host.yard.dominoes).toBe(0)
  wait(12000)
  expect(g.line).toBe('live')
  expect(host.yard.dominoes).toBeGreaterThan(12)
  same(host, g)
})

test('a friend\'s finger is shown while it is down', () => {
  const { host, g } = room()
  g.point({ x: 2, z: 1 })
  wait(300)
  expect(host.hands).toMatchObject([{ name: 'Sửu', x: 2, z: 1 }])
  expect(g.hands).toEqual([])
  g.point(null)
  wait(1200)
  expect(host.hands).toEqual([])
  host.point({ x: 0, z: 0 })
  wait(300)
  expect(g.hands).toMatchObject([{ name: 'Tí' }])
  host.point(null)
  wait(1200)
  expect(g.hands).toEqual([])
})

test('the host leaves: one goes on alone', () => {
  const { host, g } = room()
  stroke(host, [-4, 0], [0, 0])
  wait(300)
  host.close()
  wait(100)
  expect(g.line).toBe('over')
  g.yard.push()
  expect(g.yard.stage).toBe('run')
  fall(g)
  expect(g.yard.result!.left).toBe(0)
  g.yard.again()
  expect(g.yard.stage).toBe('build')
})

test('a word kept secret arrives as one, in the same colours', () => {
  const { host, g } = room()
  host.yard.tool = 'chu'
  host.yard.words = 'An'
  host.yard.secret = true
  expect(host.yard.down(0, 0)).toBeNull()
  wait(2500)
  expect(g.yard.pieces.length).toBe(host.yard.pieces.length)
  expect(g.yard.pieces.every((p) => p.secret)).toBe(true)
  expect(sumOf(g.yard.pieces)).toBe(sumOf(host.yard.pieces))
})

test('nonsense is not built', () => {
  const { net, host, g } = room()
  const link = net.dial()
  wait(100)
  const say = (m: unknown) => link.send(m as DominoMsg)
  say({ k: 'mine', n: 1, add: [[8, 0, 1, 1, 0, 1]], gone: [] })
  wait(100)
  expect(host.yard.pieces).toEqual([])
  say({ k: 'join', id: 'x', name: 'Lạ', s: 1 })
  wait(100)
  say({ k: 'mine', n: 1, add: [[8, 0, 999, 1, 0, 1], [16, 9, 1, 1, 0, 1], [24, 0, 1, 1, 0, 99], [-1, 0, 1, 1, 0, 1], 'x', null, [32, 0, 1, 1, null, 1], [40, 0, 1, 1, 0, 1]], gone: 'abc' })
  say({ k: 'mine', n: 2, add: Array.from({ length: 900 }, (_, i) => [800 + i * 8, 0, -30 + (i % 30) * 2, -30 + Math.floor(i / 30) * 1.5, 0, 1]), gone: [] })
  wait(2500)
  expect(host.yard.pieces.length).toBeLessThanOrEqual(MOST)
  expect(host.yard.pieces.filter((p) => p.id < 800).map((p) => p.id)).toEqual([40])
  expect(sumOf(g.yard.pieces)).toBe(sumOf(host.yard.pieces))
})
