import { Anchoring, level, toWorld, type Anchor, type Eye, type Vec3 } from '@/lib/games/ar/anchor'
import { placeAt, SPOTS, tweak } from '@/lib/games/ar/free'

/** An engine world where a metre is 1.7 units and the table lies at height 0.4. */
const K = 1.7
const TABLE = 0.4
/** Looks down by `pitch`, turned by `yaw`. */
function eye(p: Vec3, yaw: number, pitch: number): { eye: Eye; way: Vec3 } {
  const [c, s] = [Math.cos(pitch), Math.sin(pitch)]
  const tip = [1, 0, 0, 0, c, -s, 0, s, c]
  const turn = level(yaw)
  const R = [0, 1, 2].flatMap((r) => [0, 1, 2].map((k) => turn[r * 3] * tip[k] + turn[r * 3 + 1] * tip[3 + k] + turn[r * 3 + 2] * tip[6 + k]))
  return { eye: { p, R }, way: [-R[2], -R[5], -R[8]] }
}
const table = (at: readonly number[], n = 15): Vec3[] => Array.from({ length: n }, (_, i) => [at[0] + Math.sin(i * 7) * 0.3, TABLE + Math.sin(i * 3) * 0.004, at[2] + Math.cos(i * 5) * 0.3])
const { eye: me, way } = eye([0.5, TABLE + 0.5 * K, 1], 0.7, -0.9)
const reach = (0.5 * K) / -way[1]
const middle = [me.p[0] + way[0] * reach, TABLE, me.p[2] + way[2] * reach]

test('the board lies where the crosshair points, level, with its near edge to the player', () => {
  const a = placeAt(me, way, table(middle), 'bàn') as Anchor
  expect(a.t[0]).toBeCloseTo(middle[0], 1)
  expect(a.t[1]).toBeCloseTo(TABLE, 2)
  const seen = toWorld(a, me)
  expect(Math.hypot(...seen.p)).toBeCloseTo(0.65, 2)
  expect(seen.p[0]).toBeCloseTo(0, 5)
  expect(seen.p[2]).toBeGreaterThan(0.2)
  expect(a.R[4]).toBe(1)
})
test('on the floor it goes by how high the phone is held', () => {
  const a = placeAt(me, way, table(middle), 'sàn') as Anchor
  expect(toWorld(a, me).p[1]).toBeCloseTo(1.3, 1)
})
test('also straight down the near edge is the player’s', () => {
  const down = eye([0, 2, 0], 0.4, -Math.PI / 2 + 0.001)
  const a = placeAt(down.eye, down.way, table([0, 0, 0]), 'bàn') as Anchor
  // Up on the screen is away from the player: -z.
  const up = toWorld(a, down.eye).R
  expect(up[7]).toBeLessThan(-0.99)
})
test('a cup on the table does not lift it, and a few spots are not enough', () => {
  const cup: Vec3[] = [0, 1, 2, 3].map((i) => [middle[0] + i * 0.01, TABLE + 0.2, middle[2]])
  expect(placeAt(me, way, [...table(middle), ...cup], 'bàn')?.t[1]).toBeCloseTo(TABLE, 2)
  expect(placeAt(me, way, table(middle, SPOTS - 1), 'bàn')).toBeNull()
  expect(placeAt(me, eye(me.p, 0, 0.1).way, table(middle), 'bàn')).toBeNull()
})
test('bigger, higher, turned: the middle stays', () => {
  const a = placeAt(me, way, table(middle), 'bàn') as Anchor
  const big = tweak(a, { size: 2 })
  expect(Math.hypot(...toWorld(big, me).p)).toBeCloseTo(0.325, 2)
  const high = tweak(a, { up: 0.1 })
  expect(toWorld(high, me).p[1]).toBeCloseTo(toWorld(a, me).p[1] - 0.1, 5)
  const left = tweak(a, { turn: Math.PI / 2 })
  const [was, is] = [toWorld(a, me).p, toWorld(left, me).p]
  // The board turned left: I now stand on its left side.
  expect(Math.hypot(is[0], is[2])).toBeCloseTo(Math.hypot(was[0], was[2]), 5)
  expect(is[0]).toBeLessThan(-0.2)
  expect(is[2]).toBeCloseTo(0, 5)
})
test('put down by hand, a sheet that comes into view changes nothing until one starts over', () => {
  const anchoring = new Anchoring()
  const a = placeAt(me, way, table(middle), 'bàn') as Anchor
  anchoring.pin(a)
  anchoring.add({ sheet: me, slam: me, at: 1 })
  expect(anchoring.glide(16)).toEqual(a)
  expect(anchoring.progress).toBe(1)
  anchoring.reset()
  expect(anchoring.pinned).toBe(false)
  expect(anchoring.glide(16)).toBeNull()
})
