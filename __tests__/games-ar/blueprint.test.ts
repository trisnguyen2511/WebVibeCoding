/** @jest-environment jsdom */
import { aimAt, cellsOfPlan, keepPlan, loadPlans, modelOfDay, MODELS, planDone, timeOfDay, roomFor, todoOf } from '@/lib/games/ar/blueprint'
import { aim, cellOf, keyOf, type Cell, type World } from '@/lib/games/ar/world'

beforeEach(() => localStorage.clear())
const plan = (id: string, turn = 0, at: Cell = [0, 0, 0]) => cellsOfPlan({ id, turn, at })

test('every model stands on the floor, layer upon layer, in any turn', () => {
  expect(new Set(MODELS.map((m) => m.id)).size).toBe(MODELS.length)
  for (const m of MODELS) for (const turn of [0, 1, 2, 3]) {
    const cells = plan(m.id, turn)
    expect(cells.size).toBe(m.blocks.length)
    expect(cells.size).toBeLessThanOrEqual(400)
    const high = Array.from(cells.keys(), (k) => cellOf(k)[1])
    // No empty layer on the way up.
    expect(new Set(high).size).toBe(Math.max(...high) + 1)
  }
})

test('layer by layer until nothing is left', () => {
  const cells = plan('ten-lua')
  const world = new Map<number, number>()
  let last = 0
  for (let n = cells.size; n > 0; n--) {
    const todo = todoOf(cells, world)
    expect(todo.left).toBe(n)
    expect(todo.layer).toBeGreaterThanOrEqual(last)
    last = todo.layer
    const [[at, type]] = todo.now
    world.set(keyOf(at), type)
  }
  expect(todoOf(cells, world)).toMatchObject({ left: 0, now: [], total: cells.size })
  // Broken again, or the wrong kind: that layer has to be mended first.
  const key = keyOf([0, 0, 0])
  world.set(key, 1)
  expect(todoOf(cells, world)).toMatchObject({ left: 1, layer: 0 })
})

test('walking around it with the button held builds all of it', () => {
  for (const m of MODELS) {
    const cells = plan(m.id)
    const world = new Map<number, number>()
    let steps = 0
    for (; steps < 40000; steps++) {
      const todo = todoOf(cells, world)
      const { now } = todo
      if (!todo.left) break
      // Round and round at some distance, looking at what is missing.
      const a = steps * 0.05
      const eye: Cell = [Math.cos(a) * 9, 5, Math.sin(a) * 9]
      const [to] = now[steps % now.length]
      const dir: Cell = [to[0] - eye[0], to[1] + 0.5 - eye[1], to[2] - eye[2]]
      const at = aimAt(todo, eye, dir, 30, aim(world, eye, dir, 30))?.place
      if (at) world.set(keyOf(at), cells.get(keyOf(at)) as number)
    }
    expect([m.id, todoOf(cells, world).left]).toEqual([m.id, 0])
  }
})

test('one aims at what is missing, not at the floor behind it, and not through a wall', () => {
  const now: [Cell, number][] = [[[0, 0, 0], 2], [[0, 0, -3], 2]]
  const look = (world: World, from: Cell, dir: Cell) => aimAt({ now, solid: world }, from, dir, 30, aim(world, from, dir, 30))
  expect(look(new Map(), [0, 0.5, 5], [0, 0, -1])?.place).toEqual([0, 0, 0])
  // A little beside it is enough.
  expect(look(new Map(), [0.7, 0.5, 5], [0, 0, -1])?.place).toEqual([0, 0, 0])
  expect(look(new Map(), [0, 0.5, 5], [1, 0, 0])).toBeNull()
  const wall = new Map([[keyOf([0, 0, 2]), 2]])
  expect(look(wall, [0, 0.5, 5], [0, 0, -1])).toEqual({ hit: [0, 0, 2], place: null })
})

test('a new one stands beside what is there already', () => {
  const [small] = MODELS
  expect(roomFor(new Map(), small, 0)).toEqual([0, 0, 0])
  const house = plan('lau-dai')
  const at = roomFor(house, small, 1) as Cell
  cellsOfPlan({ id: small.id, turn: 1, at }).forEach((_, key) => expect(house.has(key)).toBe(false))
  const full = new Map<number, number>()
  for (let x = -40; x <= 40; x += 2) for (let z = -40; z <= 40; z += 2) full.set(keyOf([x, 0, z]), 1)
  expect(roomFor(full, small, 0)).toBeNull()
})

test('the one being built and the best times are remembered, nonsense is not', () => {
  keepPlan({ id: 'chua', turn: 2, at: [3, 0, -1], seconds: 41 })
  expect(loadPlans()).toEqual({ best: {}, now: { id: 'chua', turn: 2, at: [3, 0, -1], seconds: 41 } })
  expect(planDone('chua', 200)).toBe(true)
  expect(planDone('chua', 250)).toBe(false)
  // Finished in a friend's room: the one at home still waits.
  expect(loadPlans()).toEqual({ best: { chua: 200 }, now: { id: 'chua', turn: 2, at: [3, 0, -1], seconds: 41 } })
  keepPlan(null)
  expect(loadPlans()).toEqual({ best: { chua: 200 }, now: null })
  localStorage.setItem('wv-ar-xay-nha-ban-ve', JSON.stringify({ best: { chua: 'x', la: 3 }, now: { id: 'chua', turn: 9, at: [0, 0] } }))
  expect(loadPlans()).toEqual({ best: {}, now: null })
})

test('one blueprint a day: all of them come before one comes again, and only its time of today counts', () => {
  const day = (n: number) => `2027-01-${String(n).padStart(2, '0')}`
  expect(new Set(MODELS.map((_, i) => modelOfDay(day(i + 1)).id)).size).toBe(MODELS.length)
  const other = MODELS.find((m) => m !== modelOfDay())!
  planDone(other.id, 50)
  expect(timeOfDay()).toBeNull()
  planDone(modelOfDay().id, 80)
  planDone(modelOfDay().id, 120)
  expect(timeOfDay()).toBe(80)
  expect(timeOfDay('2020-01-01')).toBeNull()
})
