// Xây Nhà Quanh Mình — faster than one block at a time: a wall or a floor in one sweep, ready-made things, and several
// houses kept side by side. Pure functions, no DOM but for the storage at the end.
import { NONE, type Change } from './site'
import { BLOCKS, cellOf, inside, isSize, isSmall, keyOf, kind, MAX_BLOCKS, pack, shines, unpack, type BlockId, type Cell, type Size, type World } from './world'

/** One block, a wall, a floor (or a ceiling), something ready-made. */
export const TOOLS = ['khoi', 'tuong', 'san', 'do'] as const
export type Tool = (typeof TOOLS)[number]

/** Blocks along one side of a sweep. */
export const LONGEST = 24

export interface Sweep { tool: 'tuong' | 'san'; from: Cell; /** Which way a wall faces. */ normal: 0 | 2; end: Cell }

/** A wall faces the player, or as nearly as blocks allow. */
export const sweep = (tool: Sweep['tool'], from: Cell, dir: readonly number[]): Sweep => ({ tool, from, normal: Math.abs(dir[0]) > Math.abs(dir[2]) ? 0 : 2, end: from })

/** Where the sweep ends when looking along this ray; where it ended before if the ray misses its plane. */
export function sweepTo(s: Sweep, eye: readonly number[], dir: readonly number[], reach: number): Cell {
  const axis = s.tool === 'san' ? 1 : s.normal
  // The middle of the blocks: whole numbers sideways, halves upwards.
  const plane = s.from[axis] + (axis === 1 ? 0.5 : 0)
  const t = (plane - eye[axis]) / dir[axis]
  if (!Number.isFinite(t) || t <= 0 || t > reach) return s.end
  const at = eye.map((v, i) => v + dir[i] * t)
  const end: Cell = [Math.round(at[0]), Math.max(0, Math.floor(at[1])), Math.round(at[2])]
  end[axis] = s.from[axis]
  const near = end.map((v, i) => Math.max(s.from[i] - LONGEST + 1, Math.min(s.from[i] + LONGEST - 1, v))) as Cell
  return inside(near) ? near : s.end
}

export function cellsOf({ from, end }: Sweep): Cell[] {
  const [lo, hi] = [0, 1].map((side) => from.map((v, i) => (side ? Math.max : Math.min)(v, end[i])))
  const out: Cell[] = []
  for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[2]; z <= hi[2]; z++) out.push([x, y, z])
  return out
}

/** The block the phone is in: nobody gets walled in. */
const within = (c: Cell, eye: readonly number[]) => Math.abs(eye[0] - c[0]) < 0.62 && Math.abs(eye[2] - c[2]) < 0.62 && Math.abs(eye[1] - c[1] - 0.5) < 0.62

/** Fills what is empty, up to the most a house may have. Nothing that stands there already is replaced. */
export function filling(world: World, blocks: readonly (readonly [Cell, number])[], eye: readonly number[]): Change[] {
  const room = MAX_BLOCKS - world.size
  return blocks.filter(([c]) => inside(c) && !world.has(keyOf(c)) && !within(c, eye)).slice(0, Math.max(0, room)).map(([c, to]) => ({ key: keyOf(c), from: NONE, to }))
}
export const clearing = (world: World, cells: readonly Cell[]): Change[] => cells.flatMap((c) => {
  const from = inside(c) ? world.get(keyOf(c)) : undefined
  return from === undefined ? [] : [{ key: keyOf(c), from, to: NONE }]
})

// ── Ready-made ────────────────────────────────────────────────

export interface Stamp { id: string; name: string; icon: string; /** Its front looks along +z; (0,0,0) goes where the player points. */ blocks: readonly (readonly [Cell, number])[] }
/** Layers from the bottom up, rows from the back to the front, a letter per block. The anchor is the middle of the front row. */
function plan(layers: readonly string[], letters: Record<string, BlockId>): [Cell, number][] {
  return layers.flatMap((layer, y) => {
    const rows = layer.split('/')
    return rows.flatMap((row, z) => Array.from(row).flatMap((ch, x): [Cell, number][] => (letters[ch] ? [[[x - (row.length - 1) / 2, y, z - rows.length + 1], kind(letters[ch])]] : [])))
  })
}
/** The small things, one by one. */
export const THING_STAMPS: readonly Stamp[] = BLOCKS.flatMap(({ id, name }, type) => (isSmall(type) ? [{ id, name, icon: '', blocks: [[[0, 0, 0], type]] as const }] : []))
export const STAMPS: readonly Stamp[] = [
  { id: 'cay', name: 'Cây', icon: '🌳', blocks: plan(['.../.T./...', '.../.T./...', 'LLL/LTL/LLL', 'LLL/LTL/LLL', '.L./LLL/.L.'], { T: 'log', L: 'leaves' }) },
  // Wide enough to keep the bats off a fire, and its middle goes where one points: at the sheet, where the fire will be.
  { id: 'mai-che', name: 'Mái che', icon: '⛺', blocks: plan([...Array(3).fill('L...L/...../...../...../L...L'), 'YYYYY/YYYYY/YYYYY/YYYYY/YYYYY'], { L: 'log', Y: 'roof' }).map(([[x, y, z], t]) => [[x, y, z + 2], t] as const) },
  { id: 'cau-thang', name: 'Cầu thang', icon: '🪜', blocks: plan(['PPP/PPP/PPP/PPP', 'PPP/PPP/PPP/...', 'PPP/PPP/.../...', 'PPP/.../.../...'], { P: 'planks' }) },
  { id: 'ban-ghe', name: 'Bàn ghế', icon: '🪑', blocks: plan(['.R.R./.P.P./.R.R.', '...../PPPPP/.....'], { P: 'planks', R: 'red' }) },
  { id: 'tet', name: 'Góc Tết', icon: '🧧', blocks: plan(['M.T.H/.Q.Q.', '..N../.....'], { M: 'mai', H: 'dao', T: 'table', Q: 'gift', N: 'candle' }) },
  { id: 'tiec', name: 'Tiệc trà', icon: '🎂', blocks: plan(['.G./GBG/.G.', '.../.K./...'], { G: 'stool', B: 'table', K: 'cake' }) },
  { id: 'sofa', name: 'Sofa', icon: '🛋️', blocks: plan(['BBBBB/BWWWB', 'BBBBB/B...B'], { B: 'blue', W: 'white' }) },
  { id: 'giuong', name: 'Giường', icon: '🛏️', blocks: plan(['PPP/PPP/PPP/PPP', 'WWW/RRR/RRR/RRR', 'PPP/.../.../...'], { P: 'planks', W: 'white', R: 'red' }) },
  { id: 'den', name: 'Cột đèn', icon: '🏮', blocks: plan(['S', 'K', 'K', 'K', 'D'], { S: 'stone', K: 'black', D: 'lamp' }) },
  { id: 'cua', name: 'Cổng', icon: '⛩️', blocks: plan(['R...R', 'R...R', 'R...R', 'RRRRR', 'YYYYY'], { R: 'red', Y: 'roof' }) },
  { id: 'ho', name: 'Hồ nước', icon: '⛲', blocks: plan(['SSSSS/SAAAS/SALAS/SAAAS/SSSSS', '...../...../..L../...../.....', '...../...../..A../...../.....'], { S: 'stone', A: 'water', L: 'stone' }) },
  { id: 'thap', name: 'Tháp', icon: '🏰', blocks: plan(['SSSSS/S...S/S...S/S...S/SS.SS', 'SSSSS/S...S/S...S/S...S/SS.SS', 'SSGSS/S...S/G...G/S...S/SSSSS', 'SSSSS/S...S/S...S/S...S/SSSSS', 'SSSSS/SPPPS/SPPPS/SPPPS/SSSSS', 'S.S.S/...../S...S/...../S.S.S'], { S: 'stone', G: 'glass', P: 'planks' }) },
  { id: 'nha-nho', name: 'Nhà nhỏ', icon: '🏡', blocks: plan(['LWWWL/W...W/W...W/W...W/LW.WL', 'LWGWL/W...W/G...G/W...W/LW.WL', 'LWWWL/W...W/W...W/W...W/LWWWL', 'YYYYY/YYYYY/YYDYY/YYYYY/YYYYY', '...../.YYY./.YYY./.YYY./.....', '...../...../..Y../...../.....'], { L: 'log', W: 'white', G: 'glass', Y: 'roof', D: 'lamp' }) },
]

/** Quarter turns so that the front of the thing looks back at the player. */
export const facing = (dir: readonly number[]): 0 | 1 | 2 | 3 => (Math.abs(dir[0]) > Math.abs(dir[2]) ? (dir[0] > 0 ? 3 : 1) : dir[2] > 0 ? 2 : 0)
export function placed({ blocks }: Stamp, turn: number, [ax, ay, az]: Cell = [0, 0, 0]): [Cell, number][] {
  return blocks.map(([[x, y, z], type]) => {
    for (let i = 0; i < turn; i++) [x, z] = [z, -x]
    return [[x + ax, y + ay, z + az], type]
  })
}

// ── Several houses ────────────────────────────────────────────

export interface House { id: string; name: string; at: number; size: Size; blocks: Map<number, number> }
export const MOST_HOUSES = 8
const KEY = 'wv-ar-xay-nha-kho'
export function loadHouses(): House[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.slice(0, MOST_HOUSES).flatMap((h: Partial<Record<keyof House, unknown>> | null) => (h && typeof h.id === 'string' && typeof h.name === 'string' && isSize(h.size) ? [{ id: h.id, name: h.name.slice(0, 30), at: Number(h.at) || 0, size: h.size, blocks: unpack(h.blocks) }] : []))
  } catch { return [] }
}
/** False when this phone has no room for it. */
function keep(houses: readonly House[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(houses.map((h) => ({ ...h, blocks: pack(h.blocks) }))))
    return true
  } catch { return false }
}
/** Null: no room, here or in the list. */
export function storeHouse(name: string, size: Size, blocks: World, now = Date.now()): House[] | null {
  const before = loadHouses()
  if (!blocks.size || before.length >= MOST_HOUSES) return null
  const next = [{ id: now.toString(36), name: name.trim().slice(0, 30) || `Nhà ${before.length + 1}`, at: now, size, blocks: new Map(blocks) }, ...before]
  return keep(next) ? next : null
}
export function dropHouse(id: string): House[] {
  const next = loadHouses().filter((h) => h.id !== id)
  keep(next)
  return next
}

/** 0..1, how much light from lamps reaches each of these blocks. Lamps themselves shine fully. */
const GLOW = 6
export function lit(world: World): (key: number) => number {
  const lamps: Cell[] = []
  world.forEach((type, key) => { if (shines(type)) lamps.push(cellOf(key)) })
  return (key) => {
    const [x, y, z] = cellOf(key)
    let best = 0
    for (const [a, b, c] of lamps) {
      const d = Math.hypot(x - a, y - b, z - c)
      if (d < GLOW) best = Math.max(best, 1 - d / GLOW)
    }
    return best
  }
}
