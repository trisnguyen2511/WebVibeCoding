// Xây Nhà Quanh Mình — building after a plan: the thing stands in the room as a ghost, and layer by layer one walks around
// it and fills it in. The plan chooses the kind of block, the player only has to get there. Pure but for the storage.
import { placed, type Stamp } from './build'
import { dayOf } from './daily'
import { aim, cellOf, inside, keyOf, kind, type Aim, type BlockId, type Cell, type World } from './world'

type Put = (id: BlockId, x: number | [number, number], y: number | [number, number], z: number | [number, number]) => void
/** Later blocks take the place of earlier ones. Its front looks along +z, its middle is at 0, 0. */
function drawn(draw: (put: Put, hollow: Put) => void): [Cell, number][] {
  const all = new Map<string, [Cell, number]>()
  const span = (v: number | [number, number]) => (typeof v === 'number' ? [v, v] : v)
  const fill = (only: (x: number, z: number, xs: number[], zs: number[]) => boolean): Put => (id, a, b, c) => {
    const [xs, ys, zs] = [span(a), span(b), span(c)]
    for (let y = ys[0]; y <= ys[1]; y++) for (let x = xs[0]; x <= xs[1]; x++) for (let z = zs[0]; z <= zs[1]; z++) if (only(x, z, xs, zs)) all.set(`${x},${y},${z}`, [[x, y, z], kind(id)])
  }
  draw(fill(() => true), fill((x, z, xs, zs) => x === xs[0] || x === xs[1] || z === zs[0] || z === zs[1]))
  return Array.from(all.values())
}
const mirror = [-1, 1] as const

export interface Model extends Stamp { text: string }
/** The easy ones first. */
export const MODELS: readonly Model[] = [
  { id: 'nam', name: 'Cây nấm', icon: '🍄', text: 'Nhỏ thôi, để làm quen', blocks: drawn((put) => {
    put('white', 0, [0, 1], 0)
    put('red', [-2, 2], 2, [-1, 1])
    put('red', [-1, 1], 2, [-2, 2])
    put('red', [-1, 1], 3, [-1, 1])
    for (const s of mirror) { put('white', s * 2, 2, 0); put('white', 0, 2, s * 2) }
    put('white', 0, 3, 0)
  }) },
  { id: 'qua', name: 'Hộp quà', icon: '🎁', text: 'Thắt nơ vàng trên nắp', blocks: drawn((put, hollow) => {
    hollow('red', [-2, 2], [0, 2], [-2, 2])
    put('red', [-2, 2], 3, [-2, 2])
    for (const s of mirror) { put('yellow', 0, [0, 3], s * 2); put('yellow', s * 2, [0, 3], 0) }
    put('yellow', [-2, 2], 3, 0)
    put('yellow', 0, 3, [-2, 2])
    for (const s of mirror) put('yellow', s, 4, 0)
  }) },
  { id: 'ten-lua', name: 'Tên lửa', icon: '🚀', text: 'Cao quá đầu, phải ngước lên', blocks: drawn((put, hollow) => {
    put('lamp', 0, 0, 0)
    for (const s of mirror) { put('red', s * 2, [0, 2], 0); put('red', 0, [0, 2], s * 2) }
    hollow('white', [-1, 1], [1, 7], [-1, 1])
    put('glass', 0, [5, 6], 1)
    put('blue', [-1, 1], 3, 1)
    put('red', [-1, 1], 8, [-1, 1])
    put('red', 0, [9, 10], 0)
  }) },
  { id: 'vit', name: 'Vịt vàng', icon: '🦆', text: 'Bơi trong cái ao giữa nhà', blocks: drawn((put, hollow) => {
    put('water', [-4, 4], 0, [-4, 4])
    hollow('sand', [-4, 4], 0, [-4, 4])
    put('yellow', [-1, 1], 1, [-3, 1])
    put('yellow', [-2, 2], 2, [-3, 1])
    put('yellow', [-1, 1], 3, [-4, 1])
    for (const s of mirror) put('white', s * 2, 3, [-2, 0])
    put('yellow', 0, 4, -4)
    put('yellow', [-1, 1], [4, 6], [0, 2])
    put('red', [-1, 1], 4, 3)
    for (const s of mirror) { put('black', s, 5, 2); put('flowers', s * 4, 1, 4); put('mushroom', s * 4, 1, -3) }
  }) },
  { id: 'thuyen', name: 'Thuyền buồm', icon: '⛵', text: 'Giong buồm ra giữa phòng khách', blocks: drawn((put, hollow) => {
    put('log', [-3, 3], 0, [-1, 1])
    hollow('planks', [-4, 4], 1, [-1, 1])
    put('planks', [-3, 3], 1, 0)
    put('log', 0, [2, 8], 0)
    for (let y = 0; y < 5; y++) { put('white', [1, 5 - y], 3 + y, 0); if (y < 4) put('white', [y - 4, -1], 3 + y, 0) }
    put('red', 1, 8, 0)
    put('planks', 5, 2, 0)
  }) },
  { id: 'banh', name: 'Bánh ba tầng', icon: '🎂', text: 'Thắp nến xong nhớ bật Ban đêm', blocks: drawn((put, hollow) => {
    hollow('white', [-3, 3], [0, 1], [-3, 3])
    put('red', [-3, 3], 2, [-3, 3])
    hollow('white', [-2, 2], 3, [-2, 2])
    put('yellow', [-2, 2], 4, [-2, 2])
    put('white', [-1, 1], 5, [-1, 1])
    put('red', [-1, 1], 6, [-1, 1])
    for (const x of [-1, 1]) for (const z of [-1, 1]) { put('candle', x, 7, z); put('candle', x * 3, 3, z * 3) }
    put('star', 0, 7, 0)
  }) },
  { id: 'ro-bot', name: 'Rô-bốt', icon: '🤖', text: 'Cao bằng người lớn, ngực có pha lê', blocks: drawn((put) => {
    for (const s of mirror) {
      put('black', [s, s * 2].sort((a, b) => a - b) as [number, number], 0, [-1, 1])
      put('stone', s, [1, 2], 0)
      put('blue', s * 3, [4, 6], 0)
      put('stone', s * 3, 3, 0)
      put('yellow', s * 3, 7, 0)
    }
    put('blue', [-2, 2], [3, 6], [-1, 1])
    put('stone', [-1, 1], [4, 5], 1)
    put('crystal', 0, 5, 1)
    put('stone', 0, 7, 0)
    put('white', [-1, 1], [8, 10], [-1, 1])
    for (const s of mirror) put('lamp', s, 9, 1)
    put('black', 0, 9, 1)
    put('red', 0, 11, 0)
  }) },
  { id: 'meo', name: 'Mèo ngồi', icon: '🐱', text: 'Ngồi canh cửa, mắt sáng ban đêm', blocks: drawn((put) => {
    put('sand', [-2, 2], [0, 3], [-2, 1])
    put('white', [-1, 1], [0, 2], 1)
    for (const s of mirror) put('sand', s, 0, 2)
    put('sand', [-2, 2], [4, 6], [-1, 2])
    for (const s of mirror) { put('sand', s * 2, 7, 1); put('lamp', s, 5, 2); put('black', s * 2, 3, [-2, -1]) }
    put('white', [-1, 1], 4, 2)
    put('red', 0, 4, 2)
    put('sand', 3, 0, [-2, 1])
    put('black', 3, 0, 1)
  }) },
  { id: 'nha-san', name: 'Nhà sàn', icon: '🛖', text: 'Ở trên cao, dưới sàn để bếp lửa', blocks: drawn((put, hollow) => {
    for (const x of [-4, 0, 4]) for (const z of [-2, 2]) put('log', x, [0, 2], z)
    put('lantern', -2, 0, 0)
    put('planks', [-4, 4], 3, [-2, 3])
    hollow('planks', [-4, 4], [4, 5], [-2, 2])
    for (const x of [-2, 2]) put('glass', x, 5, 2)
    put('log', 0, [4, 5], 2)
    for (let i = 0; i < 4; i++) put('log', 0, i, 7 - i)
    for (let i = 0; i < 4; i++) put('sand', [-5, 5], 6 + i, [i - 3, 3 - i])
    for (const s of mirror) put('gold', s * 5, 10, 0)
  }) },
  { id: 'coi-xay', name: 'Cối xay gió', icon: '🌷', text: 'Bốn cánh dài, quanh chân đầy hoa', blocks: drawn((put, hollow) => {
    put('grass', [-4, 4], 0, [-4, 4])
    for (const [x, z] of [[-4, 4], [-3, 2], [3, 3], [4, -1], [-4, -2], [2, 4]] as const) put('flowers', x, 1, z)
    hollow('brick', [-2, 2], [1, 3], [-2, 2])
    put('log', 0, [1, 2], 2)
    hollow('white', [-1, 1], [4, 8], [-1, 1])
    put('glass', 0, 5, 1)
    put('roof', [-2, 2], 9, [-2, 2])
    put('roof', [-1, 1], 10, [-1, 1])
    put('log', 0, 8, 2)
    for (let i = 1; i <= 3; i++) for (const s of mirror) { put(i > 1 ? 'white' : 'planks', s * i, 8 + s * i, 3); put(i > 1 ? 'white' : 'planks', s * i, 8 - s * i, 3) }
    put('gold', 0, 8, 3)
  }) },
  { id: 'chua', name: 'Chùa Một Cột', icon: '🛕', text: 'Ngôi chùa trên một cột đá giữa hồ sen', blocks: drawn((put, hollow) => {
    put('water', [-4, 4], 0, [-4, 4])
    hollow('stone', [-4, 4], 0, [-4, 4])
    for (const [x, z] of [[-3, -2], [3, 1], [-2, 3], [2, -3]] as const) put('flowers', x, 1, z)
    put('stone', 0, [0, 3], 0)
    for (const s of mirror) { put('log', s, 3, 0); put('log', 0, 3, s) }
    put('planks', [-2, 2], 4, [-2, 2])
    hollow('red', [-1, 1], [5, 6], [-1, 1])
    put('lantern', 0, 5, 0)
    put('planks', 0, [5, 6], 1)
    put('roof', [-3, 3], 7, [-3, 3])
    put('roof', [-2, 2], 8, [-2, 2])
    put('roof', [-1, 1], 9, [-1, 1])
    for (const x of [-3, 3]) for (const z of [-3, 3]) put('gold', x, 8, z)
    put('gold', 0, 10, 0)
  }) },
  { id: 'thap-rua', name: 'Tháp Rùa', icon: '🐢', text: 'Ba tầng cổ kính trên gò cỏ', blocks: drawn((put, hollow) => {
    put('grass', [-5, 5], 0, [-3, 3])
    hollow('stone', [-4, 4], [1, 3], [-2, 2])
    for (const x of [-2, 0, 2]) for (const z of [-2, 2]) put('lamp', x, 2, z)
    put('sand', [-4, 4], 4, [-2, 2])
    hollow('stone', [-3, 3], [5, 6], [-1, 1])
    for (const x of [-1, 1]) for (const z of mirror) put('lamp', x, 5, z)
    put('sand', [-3, 3], 7, [-1, 1])
    put('stone', [-1, 1], [8, 9], [-1, 1])
    put('lamp', 0, 8, 1)
    put('roof', [-2, 2], 10, [-1, 1])
    put('roof', [-1, 1], 11, 0)
    put('gold', 0, 12, 0)
  }) },
  { id: 'khue-van-cac', name: 'Khuê Văn Các', icon: '📜', text: 'Gác đẹp của Văn Miếu, cửa sổ tròn như sao', blocks: drawn((put, hollow) => {
    put('brick', [-3, 3], 0, [-3, 3])
    for (const x of mirror) for (const z of mirror) put('white', x * 2, [1, 4], z * 2)
    put('red', [-3, 3], 5, [-3, 3])
    hollow('red', [-2, 2], [6, 8], [-2, 2])
    for (const s of mirror) { put('yellow', [-1, 1], 7, s * 2); put('yellow', s * 2, 7, [-1, 1]); put('yellow', 0, [6, 8], s * 2); put('yellow', s * 2, [6, 8], 0); put('star', 0, 7, s * 2); put('star', s * 2, 7, 0) }
    put('roof', [-3, 3], 9, [-3, 3])
    put('roof', [-2, 2], 10, [-2, 2])
    put('roof', [-1, 1], 11, [-1, 1])
    for (const x of mirror) for (const z of mirror) put('gold', x * 3, 10, z * 3)
    put('gold', 0, 12, 0)
  }) },
  { id: 'xe', name: 'Xe buýt', icon: '🚌', text: 'Chuyến cuối ngày, còn nguyên ghế trống', blocks: drawn((put, hollow) => {
    for (const x of [-3, 3]) for (const z of [-2, 2]) put('black', x, 0, z)
    put('black', [-4, 4], 1, [-2, 2])
    hollow('yellow', [-5, 5], 2, [-2, 2])
    hollow('glass', [-5, 5], [3, 4], [-2, 2])
    for (const x of [-5, -2, 1, 5]) for (const z of [-2, 2]) put('yellow', x, [3, 4], z)
    put('red', [0, 0], [2, 4], 2)
    put('yellow', [-5, 5], 5, [-2, 2])
    for (const z of [-1, 1]) put('lamp', 5, 2, z)
    for (const x of [-3, -1, 2]) put('blue', x, 2, [-1, 0])
  }) },
  { id: 'lau-dai', name: 'Lâu đài', icon: '🏰', text: 'Bốn tháp, một cổng, cờ bay trên nóc', blocks: drawn((put, hollow) => {
    hollow('stone', [-5, 5], [0, 3], [-5, 5])
    for (let i = -4; i <= 4; i += 2) for (const s of mirror) { put('stone', i, 4, s * 5); put('stone', s * 5, 4, i) }
    for (const x of [-5, 5]) for (const z of [-5, 5]) {
      put('white', x, [0, 6], z)
      put('roof', x, 7, z)
      put(z > 0 ? 'red' : 'yellow', x, 8, z)
    }
    hollow('white', [-2, 2], [0, 6], [-2, 2])
    put('roof', [-2, 2], 7, [-2, 2])
    put('roof', [-1, 1], 8, [-1, 1])
    put('gold', 0, 9, 0)
    for (const s of mirror) { put('glass', s, 4, 2); put('glass', s * 2, 4, 0) }
    put('log', [-1, 1], [0, 2], 5)
    put('planks', 0, [0, 1], 2)
    for (const s of mirror) put('lamp', s * 2, 2, 5)
  }) },
]

/** What stands in the room: which one, turned how, where. */
export interface Plan { id: string; turn: number; at: Cell }
export const modelOf = (id: string) => MODELS.find((m) => m.id === id) ?? null
/** One a day, the same for everybody; none comes again before all the others have been. */
export function modelOfDay(day = dayOf()): Model {
  const [y, m, d] = day.split('-').map(Number)
  return MODELS[(Math.round(Date.UTC(y, m - 1, d) / 86400000) * 4) % MODELS.length]
}
export const cellsOfPlan = ({ id, turn, at }: Plan): World => new Map((modelOf(id)?.blocks.length ? placed(modelOf(id) as Model, turn, at) : []).filter(([c]) => inside(c)).map(([c, type]) => [keyOf(c), type]))

/** The free place nearest to the sheet, with a way all around; null: too much stands there. */
export function roomFor(world: World, model: Model, turn: number): Cell | null {
  const cells = placed(model, turn).map(([c]) => c)
  const [x0, x1, z0, z1] = [Math.min(...cells.map((c) => c[0])) - 1, Math.max(...cells.map((c) => c[0])) + 1, Math.min(...cells.map((c) => c[2])) - 1, Math.max(...cells.map((c) => c[2])) + 1]
  const taken = Array.from(world.keys(), cellOf)
  for (let far = 0; far <= 24; far++) for (let x = 0 - far; x <= far; x++) for (let z = 0 - far; z <= far; z++) {
    if (Math.max(Math.abs(x), Math.abs(z)) !== far) continue
    if (!taken.some(([a, , c]) => a >= x + x0 && a <= x + x1 && c >= z + z0 && c <= z + z1)) return [x, 0, z]
  }
  return null
}

export interface Todo { /** Of the lowest layer that is not finished. */ now: [Cell, number][]; /** Above it. */ later: [Cell, number][]; layer: number; layers: number; left: number; total: number; /** What one cannot aim through. Not the thing itself: high up nobody sees the top of it, and the middle of a roof would be out of reach. */ solid: World }
export function todoOf(plan: World, world: World): Todo {
  const open: [Cell, number][] = []
  let layers = 0
  plan.forEach((type, key) => {
    const c = cellOf(key)
    layers = Math.max(layers, c[1] + 1)
    if (world.get(key) !== type) open.push([c, type])
  })
  const layer = Math.min(layers, ...open.map(([c]) => c[1]))
  const solid = new Map(world)
  plan.forEach((_, key) => { solid.delete(key) })
  return { solid, now: open.filter(([c]) => c[1] === layer), later: open.filter(([c]) => c[1] > layer), layer, layers, left: open.length, total: plan.size }
}

/** When the ray goes into this block, in blocks; Infinity: never, or one is in it. */
function enters([x, y, z]: Cell, from: readonly number[], d: readonly number[]): number {
  let [near, far] = [-Infinity, Infinity]
  for (const [i, lo] of [[0, x - 0.5], [1, y], [2, z - 0.5]] as const) {
    if (!d[i]) { if (from[i] < lo || from[i] > lo + 1) return Infinity; continue }
    const [a, b] = [(lo - from[i]) / d[i], (lo + 1 - from[i]) / d[i]]
    near = Math.max(near, Math.min(a, b))
    far = Math.min(far, Math.max(a, b))
  }
  return near <= far && near > 0 ? near : Infinity
}
/** Missing by this much still counts, in radians. */
const HELP = 0.09

/** With a plan one aims at what is missing: the first such place in sight, or one right next to the middle of the screen.
 * `seen`: what is aimed at without a plan. */
export function aimAt({ now, solid }: Pick<Todo, 'now' | 'solid'>, from: Cell, dir: Cell, reach: number, seen: Aim | null): Aim | null {
  const n = Math.hypot(...dir) || 1
  const d = dir.map((v) => v / n)
  const first = aim(solid, from, dir, reach)?.hit
  const wall = first ? enters(first, from, d) : Infinity
  let best: { at: Cell; t: number } | null = null
  let close: { at: Cell; off: number } | null = null
  for (const [at] of now) {
    const t = enters(at, from, d)
    if (t <= Math.min(reach, wall + 1e-6)) { if (!best || t < best.t) best = { at, t }; continue }
    const v = [at[0] - from[0], at[1] + 0.5 - from[1], at[2] - from[2]]
    const far = Math.hypot(...v)
    const c = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / (far || 1)
    const beside = far * Math.sqrt(Math.max(0, 1 - c * c))
    // Of two alike, the nearer one.
    const off = beside + far * 0.05
    if (far > 1 && far <= reach && far < wall + 1.2 && c > 0 && beside - 0.5 < HELP * far && (!close || off < close.off)) close = { at, off }
  }
  const at = best?.at ?? close?.at ?? null
  return at || seen?.hit ? { hit: seen?.hit ?? null, place: at } : null
}

const KEY = 'wv-ar-xay-nha-ban-ve'
/** `best`: seconds; `now`: the one being built alone, to go on with another day. */
export interface Kept { best: Record<string, number>; now: (Plan & { seconds: number }) | null }
export function loadPlans(): Kept {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { best?: unknown; now?: Partial<Record<'id' | 'turn' | 'at' | 'seconds', unknown>> | null } | null
    const best = raw?.best && typeof raw.best === 'object' ? Object.fromEntries(Object.entries(raw.best).filter((e): e is [string, number] => !!modelOf(e[0]) && typeof e[1] === 'number' && e[1] > 0)) : {}
    const n = raw?.now
    const ok = !!n && typeof n.id === 'string' && !!modelOf(n.id) && [0, 1, 2, 3].includes(n.turn as number) && Array.isArray(n.at) && n.at.length === 3 && n.at.every(Number.isInteger) && inside(n.at as Cell)
    return { best, now: ok ? { id: n.id as string, turn: n.turn as number, at: n.at as Cell, seconds: Math.max(0, Number(n.seconds) || 0) } : null }
  } catch { return { best: {}, now: null } }
}
const keep = (k: Kept) => { try { localStorage.setItem(KEY, JSON.stringify(k)) } catch { /* only for now, then */ } }
export const keepPlan = (now: Kept['now']) => keep({ ...loadPlans(), now })
const TODAY = 'wv-ar-xay-nha-hom-nay'
/** The best time for the one of the day, null: not built yet. Only today's is kept. */
export function timeOfDay(day = dayOf()): number | null {
  try {
    const [on, s] = (localStorage.getItem(TODAY) ?? '').split(' ')
    return on === day && Number(s) > 0 ? Number(s) : null
  } catch { return null }
}
/** True: never as fast before (or never at all). */
export function planDone(id: string, seconds: number): boolean {
  const { best, now } = loadPlans()
  const better = !best[id] || seconds < best[id]
  const [day, whole] = [dayOf(), Math.max(1, Math.round(seconds))]
  if (id === modelOfDay(day).id && whole < (timeOfDay(day) ?? Infinity)) try { localStorage.setItem(TODAY, `${day} ${whole}`) } catch { /* only for now, then */ }
  keep({ best: better ? { ...best, [id]: whole } : best, now })
  return better
}
export const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
