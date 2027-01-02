import { MOST_ALL, RISE } from '@/lib/games/ar/fireworks'
import { GuestParty, HostParty, rocketOf, wire, type FireMsg, type Party } from '@/lib/games/ar/fireworks-room'
import { FakeNet } from '../helpers/fake-hub'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const open: Party[] = []
afterEach(() => { open.splice(0).forEach((c) => c.close()); wait(200) })

function room() {
  const net = new FakeNet<FireMsg>()
  const host = new HostParty({ id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub(), 'troi')
  open.push(host)
  const guest = (id: string, name: string) => {
    const g = new GuestParty({ id, name, code: 'ABCDE' }, () => net.dial())
    open.push(g)
    return g
  }
  const g = guest('g', 'Sửu')
  wait(400)
  ;[host, g].forEach((p) => { p.see('build'); p.advance(0) })
  wait(200)
  return { host, g, guest }
}

test('what one launches, all see: same place, same colours, same word', () => {
  const { host, g, guest } = room()
  const k = guest('k', 'Dần')
  wait(400)
  k.see('build')
  k.advance(0)
  wait(1200)
  expect([g.size, k.size]).toEqual(['troi', 'troi'])
  expect(host.people.map((p) => p.name)).toEqual(['Tí', 'Sửu', 'Dần'])
  ;[host, g, k].forEach((p) => p.advance(0))
  g.sky.message = 'Nhớ bạn'
  g.sky.launch('chu', 0.25, -0.5)
  wait(200)
  const [mine] = g.sky.up
  expect(mine.word).toBe('NHỚ BẠN')
  for (const p of [host, k]) expect(p.sky.up).toMatchObject([{ kind: 'chu', x: 0.25, z: -0.5, color: mine.color, second: mine.second, word: 'NHỚ BẠN', theirs: true }])
  ;[host, g, k].forEach((p) => p.advance(RISE + 0.1))
  // Everybody has seen it, and it is one more only for who launched it.
  expect([host, g, k].map((p) => [p.sky.count, p.sky.mine])).toEqual([[1, 0], [1, 1], [1, 0]])
})

test('a show is seen by all', () => {
  const { host, g } = room()
  host.sky.message = 'a'
  host.sky.play(true)
  let seen = 0
  for (let t = 0; t < 30; t += 0.05) { host.advance(0.05); wait(50); seen += g.advance(0.05).filter((f) => f.what === 'up').length }
  expect(seen).toBe(host.sky.count)
  expect(seen).toBeGreaterThan(20)
  expect(g.sky.show).toBeNull()
})

test('who is not looking is not buried in rockets later', () => {
  const { host, g } = room()
  host.see('scan')
  wait(100)
  g.sky.launch('cuc', 0, 0)
  wait(200)
  expect(host.sky.up).toHaveLength(0)
  host.see('build')
  for (let i = 0; i < 200; i++) host.sky.join({ kind: 'cuc', x: 0, z: 0, y: 1, color: 0, second: 1 })
  expect(host.sky.up).toHaveLength(MOST_ALL)
})

test('nonsense from the line is left alone', () => {
  const good = wire({ kind: 'tim', x: 1, z: -1, y: 1, color: 2, second: 3 })
  expect(rocketOf(good)).toMatchObject({ kind: 'tim', x: 1, z: -1 })
  for (const [i, v] of [[0, 99], [1, NaN], [1, 1e9], [3, 99], [4, 44], [5, 0.5], [2, 'x']] as const) {
    const bad: unknown[] = [...good]
    bad[i] = v
    expect(rocketOf(bad)).toBeNull()
  }
  expect(rocketOf(null)).toBeNull()
  expect(rocketOf([5, 0, 0, 1, 0, 1, 'x'.repeat(999)])?.word).toHaveLength(10)
})

test('the host leaves, and the guests are told', () => {
  const { host, g } = room()
  host.close()
  wait(300)
  expect(g.line).toBe('over')
  g.sky.launch('cuc', 0, 0)
  expect(g.sky.up).toHaveLength(1)
})

test('máy đang mở bảng hay ẩn đi thì không dồn pháo lại để nổ cùng lúc', () => {
  const { host, g } = room()
  wait(2000)
  g.sky.launch('cuc', 0, 0)
  wait(50)
  expect(host.sky.up).toHaveLength(0)
  host.advance(0.05)
  g.sky.launch('cuc', 0.3, 0)
  wait(50)
  expect(host.sky.up).toHaveLength(1)
})
