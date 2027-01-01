import { Club, ClubRound, GuestClub, HostClub, type GolfMsg } from '@/lib/games/ar/golf-room'
import { COURSES } from '@/lib/games/ar/golf-holes'
import { EMPTY, ownCourse, paint, unpack } from '@/lib/games/ar/golf-own'
import { FakeNet } from '../helpers/fake-hub'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const open: Club[] = []
afterEach(() => { open.splice(0).forEach((c) => c.close()); wait(200) })

function room() {
  const net = new FakeNet<GolfMsg>()
  const host = new HostClub({ id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub(), 'ban')
  open.push(host)
  const guest = (id: string, name: string) => {
    const g = new GuestClub({ id, name, code: 'ABCDE' }, () => net.dial())
    open.push(g)
    return g
  }
  return { net, host, guest }
}
/** Straight into the cup, as far as the room can tell. */
function sink(r: ClubRound, strokes = 2) {
  const [x, z] = r.roll.cup
  Object.assign(r.roll.ball, { x: x - 0.1, z, vx: 0.8, vz: 0 })
  r.stage = 'roll'
  r.strokes = strokes
  for (let i = 0; i < 20 && r.stage === 'roll'; i++) r.advance(0.05)
  expect(r.stage).toBe('done')
}
function playing() {
  const r = room()
  const g = r.guest('g', 'Sửu')
  wait(300)
  const [a, b] = [r.host.play(), g.play()]
  r.host.see('build')
  g.see('build')
  wait(1200)
  return { ...r, g, a, b }
}

test('both see each other and each other\'s ball', () => {
  const { host, g, a, b } = playing()
  expect(host.people.map((p) => [p.name, p.phase])).toEqual([['Tí', 'build'], ['Sửu', 'build']])
  expect(g.people).toEqual(host.people)
  b.hit(-Math.PI / 2, 0.4)
  for (let i = 0; i < 10; i++) { b.advance(0.05); wait(50) }
  wait(300)
  expect(a.others).toHaveLength(1)
  expect(a.others[0]).toMatchObject({ name: 'Sửu', done: false })
  expect(Math.hypot(a.others[0].x - b.roll.ball.x, a.others[0].z - b.roll.ball.z)).toBeLessThan(0.6)
  expect(b.others.map((o) => o.name)).toEqual(['Tí'])
})

test('nobody goes on before everybody is done, then all go to the next hole together', () => {
  const { host, g, a, b } = playing()
  sink(b, 3)
  wait(400)
  expect(b.waiting).toEqual(['Tí'])
  b.next()
  wait(400)
  expect([a.at, b.at]).toEqual([0, 0])
  sink(a, 2)
  wait(400)
  expect(b.waiting).toEqual([])
  // Both press at once: one hole further, not two.
  a.next()
  b.next()
  wait(400)
  expect([a.at, b.at, a.stage, b.stage]).toEqual([1, 1, 'aim', 'aim'])
  expect(host.scores).toEqual({ h: [2], g: [3] })
  expect(g.scores).toEqual(host.scores)
  expect(b.table.map((p) => p.name)).toEqual(['Tí', 'Bạn'])
})

test('the whole course, and once more', () => {
  const { a, b } = playing()
  for (const hole of COURSES[0].holes) {
    expect(a.hole).toBe(hole)
    expect(b.hole).toBe(hole)
    sink(a)
    sink(b, 4)
    wait(400)
    b.next()
    b.next()
    wait(400)
  }
  expect([a.stage, b.stage]).toEqual(['end', 'end'])
  expect(b.total(b.player)).toBe(24)
  b.next()
  wait(400)
  expect([a.stage, b.stage, a.at, b.at]).toEqual(['aim', 'aim', 0, 0])
  expect(b.total(b.player)).toBe(0)
})

test('whoever goes away is not waited for, and gets a little over par for what they miss', () => {
  const { host, g, a, b } = playing()
  g.see('away')
  sink(a, 1)
  wait(400)
  expect(a.waiting).toEqual([])
  a.next()
  wait(400)
  expect(host.scores.g[0]).toBe(COURSES[0].holes[0].par + 2)
  expect(b.at).toBe(1)
})

test('a phone that loads the page again keeps its place and what it has done', () => {
  const { guest, b, g, a } = playing()
  sink(b, 3)
  wait(400)
  // No goodbye: the page is just gone.
  ;(g as unknown as { caller: { send(): void } }).caller.send = () => undefined
  g.close()
  const again = guest('g', 'Sửu')
  wait(1500)
  const r = again.play()
  expect(r).toMatchObject({ stage: 'done', strokes: 3, made: true })
  expect(a.players).toHaveLength(2)
})

test('holes the host drew travel to the friends, once', () => {
  const { host, guest } = room()
  const g = guest('g', 'Sửu')
  wait(300)
  const mine = ownCourse([{ id: 'own-a', name: 'Dốc dài', cells: EMPTY, par: 4 }, { id: 'own-b', name: 'Hồ', cells: paint(EMPTY, 30, 'nuoc'), par: 2 }])
  host.setting({ course: mine })
  wait(300)
  const got = g.course
  expect(got.holes.map((h) => [h.name, h.par, h.rows])).toEqual(mine.holes.map((h) => [h.name, h.par, h.rows]))
  const [a, b] = [host.play(), g.play()]
  host.see('build')
  g.see('build')
  wait(2500)
  expect(g.course).toBe(got)
  expect(g.round).toBe(b)
  sink(a)
  sink(b, 3)
  wait(400)
  a.next()
  wait(400)
  expect([a.at, b.at]).toEqual([1, 1])
  host.setting({ course: COURSES[1] })
  wait(300)
  expect(g.course).toBe(COURSES[1])
})
test('nonsense instead of holes is not played', () => {
  expect(unpack(['9x~A77'])).toBeNull()
  expect(unpack([])).toBeNull()
  expect(unpack('no')).toBeNull()
  expect(unpack([ownCourse([{ id: 'own-a', name: 'A', cells: EMPTY, par: 3 }]).pack[0], 7])).toBeNull()
})
test('the host picks the course, a guest hears of it, and a closed room says so', () => {
  const { host, guest } = room()
  const g = guest('g', 'Sửu')
  wait(300)
  host.setting({ course: COURSES[2], size: 'phong' })
  wait(300)
  expect(g).toMatchObject({ course: COURSES[2], size: 'phong', line: 'live' })
  host.close()
  wait(300)
  expect(g.line).toBe('over')
})

test('nonsense over the wire is left alone', () => {
  const { net, host } = room()
  const link = net.dial()
  wait(200)
  link.send({ k: 'join', id: 'x', name: 'Dần' })
  wait(100)
  link.send({ k: 'ball', g: 1, h: 0, b: [NaN, 0, 0, 0, 1, 1] })
  link.send({ k: 'ball', g: 9, h: 0, b: [1, 1, 0, 0, 1, 1] })
  link.send({ k: 'phase', phase: 'zz' as 'scan' })
  wait(100)
  expect(host.scores.x).toBeUndefined()
  expect(host.people[1].phase).toBe('away')
  link.send({ k: 'ball', g: 1, h: 0, b: [1, 1, 0, 0, -5, 1] })
  wait(100)
  expect(host.scores.x).toEqual([1])
})
