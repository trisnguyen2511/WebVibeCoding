import { IDLE, LIVES } from '@/lib/games/ar/duel'
import { LADDER, loadRungs, nextRung, openRung, saveRung } from '@/lib/games/ar/duel-ladder'
import { fromWire, GuestRing, HostRing, loadTaste, Ring, toWire, type DuelMsg, type Taste } from '@/lib/games/ar/duel-room'
import { FakeNet } from '../helpers/fake-hub'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const TASTE: Taste = { animal: 'tho', size: 1, level: 'vua', foes: 2, fill: 0 }
const open: Ring[] = []
beforeEach(() => localStorage.clear())
afterEach(() => { open.splice(0).forEach((r) => r.close()); wait(200) })

function room(more: Partial<Taste> = {}) {
  const net = new FakeNet<DuelMsg>()
  const host = new HostRing({ ...TASTE, ...more }, { id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub())
  open.push(host)
  const guest = (id: string, name: string, animal: Taste['animal'] = 'gau') => {
    const g = new GuestRing({ ...TASTE, animal }, { id, name, code: 'ABCDE' }, () => net.dial())
    open.push(g)
    return g
  }
  return { host, guest }
}
function playing() {
  const r = room()
  const g = r.guest('g', 'Sửu')
  wait(300)
  r.host.see('build')
  g.see('build')
  wait(3600)
  return { ...r, g }
}

test('alone: counts down once the sheet is scanned, and the menu stops the clock', () => {
  const r = new Ring(TASTE)
  open.push(r)
  r.see('scan')
  wait(1000)
  expect(r.stage).toBe('wait')
  r.see('build')
  wait(1000)
  expect(r.stage).toBe('count')
  expect(r.seats.map((s) => s.id)).toEqual(['me', null, null])
  expect(new Set(r.seats.map((s) => s.animal)).size).toBe(3)
  wait(2600)
  expect(r.stage).toBe('play')
  r.pause(true)
  wait(100)
  const { time } = r.duel
  wait(2000)
  expect(r.duel.time).toBe(time)
})

test('a fight of the ladder brings its own animals', () => {
  const r = new Ring(TASTE)
  open.push(r)
  r.choose(LADDER[6])
  r.see('build')
  wait(500)
  expect(r.seats.slice(1).map((s) => s.animal)).toEqual(LADDER[6].foes)
})

test('two phones: both see the same fight, and the stick of the guest arrives', () => {
  const { host, g } = playing()
  expect(g.line).toBe('live')
  expect([host.stage, g.stage]).toEqual(['play', 'play'])
  expect(g.me).toBe(1)
  expect(g.seats.map((s) => [s.name, s.animal])).toEqual([['Tí', 'tho'], ['Sửu', 'gau']])
  const before = host.duel.fighters[1].x
  g.steer({ ...IDLE, x: 1 })
  wait(50)
  // At once on one's own phone.
  expect(g.duel.fighters[1].x).toBeGreaterThan(before)
  wait(500)
  g.steer(IDLE)
  wait(600)
  expect(host.duel.fighters[1].x).toBeGreaterThan(before + 2)
  expect(g.duel.fighters[1].x).toBeCloseTo(host.duel.fighters[1].x, 1)
  expect(g.duel.fighters[0].x).toBeCloseTo(host.duel.fighters[0].x, 1)
})

test('stands still while one of them is away, and goes on afterwards', () => {
  const { host, g } = playing()
  g.see('scan')
  wait(300)
  const { time } = host.duel
  wait(1000)
  expect(host.duel.time).toBe(time)
  expect(host.halted).toBe(true)
  g.see('build')
  wait(500)
  expect(host.duel.time).toBeGreaterThan(time)
})

test('who leaves is replaced by the machine, and wins are counted over the rounds', () => {
  const { host, guest } = room()
  const [a, b] = [guest('a', 'Dần'), guest('b', 'Mão', 'rong')]
  wait(300)
  for (const r of [host, a, b]) r.see('build')
  wait(3600)
  expect(host.seats).toHaveLength(3)
  b.close()
  wait(300)
  expect(host.seats[2]).toMatchObject({ id: null, name: 'Mão (máy)' })
  // The guest wins.
  for (const i of [0, 2]) Object.assign(host.duel.fighters[i], { lives: 1, x: 99, safe: 0 })
  wait(1500)
  expect([host.stage, a.stage]).toEqual(['over', 'over'])
  expect(a.seats[a.me].wins).toBe(1)
  a.again()
  wait(4000)
  expect(host.stage).toBe('play')
  expect(host.seats.map((s) => s.name)).toEqual(['Tí', 'Dần'])
  expect(a.duel.fighters.map((f) => f.lives)).toEqual([LIVES, LIVES])
  expect(a.me).toBe(1)
})

test('machines fill up the room; a fifth phone is told that it is full', () => {
  const { host, guest } = room({ fill: 2 })
  host.see('build')
  wait(500)
  expect(host.seats).toHaveLength(3)
  const all = ['a', 'b', 'c'].map((id) => guest(id, id))
  wait(500)
  expect(host.people).toHaveLength(4)
  const fifth = guest('d', 'd')
  wait(500)
  expect(fifth.line).toBe('full')
  expect(all.every((g) => g.line === 'live')).toBe(true)
  all.forEach((g) => g.see('build'))
  wait(1000)
  expect(host.seats.every((s) => s.id)).toBe(true)
})

test('a guest chooses an animal in the lobby', () => {
  const { host, guest } = room()
  const g = guest('g', 'Sửu')
  wait(300)
  g.setTaste({ animal: 'rong' })
  wait(300)
  expect(host.seats[1].animal).toBe('rong')
  expect(loadTaste().animal).toBe('rong')
})

test('pictures travel intact, rubbish is left out, and nobody runs faster by lying', () => {
  const { host, g } = playing()
  const s = host.duel.save()
  const back = fromWire(JSON.parse(JSON.stringify(toWire(s))))
  expect(back?.fighters.map((f) => [f.animal, f.lives, f.doing])).toEqual(s.fighters.map((f) => [f.animal, f.lives, f.doing]))
  const w = toWire(s)
  for (const junk of [undefined, {}, { ...w, f: [] }, { ...w, f: [[1, 2]] }, { ...w, t: 'x' }, { ...w, f: w.f.map((f) => [9, ...f.slice(1)]) }]) expect(fromWire(junk as never)).toBeNull()
  const before = host.duel.fighters[1].x
  g.steer({ ...IDLE, x: 50 })
  wait(300)
  expect(host.duel.fighters[1].x - before).toBeLessThan(4)
})

test('the ladder opens rung by rung and keeps the best stars', () => {
  expect(nextRung(loadRungs())).toBe(LADDER[0])
  expect(openRung(1, {})).toBe(false)
  saveRung('g1', 2)
  saveRung('g1', 1)
  saveRung('nope', 3)
  expect(loadRungs()).toEqual({ g1: 2 })
  expect(openRung(1, loadRungs())).toBe(true)
  expect(nextRung(loadRungs())).toBe(LADDER[1])
})
