// Xây Khối AR — the blocks: what stands where, what the player is aiming at. Pure functions, no DOM.
// Coordinates are whole blocks. Block (0,0,0) sits on the ground with its middle over the middle of the sheet.

export const BLOCKS = [
  { id: 'grass', name: 'Cỏ' },
  { id: 'dirt', name: 'Đất' },
  { id: 'stone', name: 'Đá' },
  { id: 'brick', name: 'Gạch' },
  { id: 'planks', name: 'Ván gỗ' },
  { id: 'log', name: 'Thân cây' },
  { id: 'leaves', name: 'Lá' },
  { id: 'glass', name: 'Kính' },
  { id: 'roof', name: 'Ngói' },
  { id: 'sand', name: 'Cát' },
  { id: 'white', name: 'Tường trắng' },
  { id: 'lamp', name: 'Đèn' },
  // New ones go to the end: the numbers are in saved houses and travel between phones.
  { id: 'water', name: 'Nước' },
  { id: 'red', name: 'Len đỏ' },
  { id: 'yellow', name: 'Len vàng' },
  { id: 'blue', name: 'Len xanh' },
  { id: 'black', name: 'Than' },
  { id: 'gold', name: 'Vàng' },
  { id: 'lantern', name: 'Đèn lồng' },
  { id: 'crystal', name: 'Pha lê' },
  { id: 'star', name: 'Đá sao' },
  // From here on not blocks but small things standing in a block's place.
  { id: 'table', name: 'Bàn tròn', small: true },
  { id: 'stool', name: 'Ghế đôn', small: true },
  { id: 'flowers', name: 'Chậu hoa', small: true },
  { id: 'mai', name: 'Chậu mai', small: true },
  { id: 'dao', name: 'Chậu đào', small: true },
  { id: 'gift', name: 'Hộp quà', small: true },
  { id: 'cake', name: 'Bánh kem', small: true },
  { id: 'candle', name: 'Nến', small: true },
  { id: 'mushroom', name: 'Nấm', small: true },
  { id: 'pillar', name: 'Cột tròn', small: true },
  { id: 'slab', name: 'Nửa khối', small: true },
] as const
export type BlockId = (typeof BLOCKS)[number]['id']
/** Does not fill its place: what is behind it shows. */
export const isSmall = (type: number) => { const b = BLOCKS[type]; return !!b && 'small' in b }
export const kind = (id: BlockId) => BLOCKS.findIndex((b) => b.id === id)
/** Gives light at night. */
const SHINING = (['lamp', 'lantern', 'crystal', 'star', 'candle'] as const).map(kind)
export const shines = (type: number) => SHINING.includes(type)

/** Block edge in metres. */
export const SIZES = [0.1, 0.25, 0.5, 1] as const
export type Size = (typeof SIZES)[number]
export const isSize = (v: unknown): v is Size => SIZES.some((s) => s === v)

export const HALF = 64
export const HEIGHT = 64
export const MAX_BLOCKS = 4000

export type Cell = [number, number, number]
/** Cell key → block kind. */
export type World = ReadonlyMap<number, number>

export const inside = ([x, y, z]: Cell) => x >= -HALF && x < HALF && z >= -HALF && z < HALF && y >= 0 && y < HEIGHT
export const keyOf = ([x, y, z]: Cell) => x + HALF + (z + HALF) * 2 * HALF + y * 4 * HALF * HALF
export const cellOf = (key: number): Cell => [(key % (2 * HALF)) - HALF, Math.floor(key / (4 * HALF * HALF)), (Math.floor(key / (2 * HALF)) % (2 * HALF)) - HALF]

export interface Aim {
  /** The block looked at, or null for bare ground. */
  hit: Cell | null
  /** Where a new block would go, or null when there is no room. */
  place: Cell | null
}

/**
 * What a ray meets first: a block, or the ground at y = 0. `from` in blocks (ground height 0, block middles at whole x/z),
 * `reach` in blocks. Walks cell by cell (Amanatides & Woo).
 */
export function aim(world: World, from: [number, number, number], dir: [number, number, number], reach: number): Aim | null {
  const length = Math.hypot(...dir)
  if (!length) return null
  const d = dir.map((v) => v / length)
  // Shift x and z so that cell borders fall on whole numbers.
  const o = [from[0] + 0.5, from[1], from[2] + 0.5]
  const cell = o.map(Math.floor) as Cell
  const step = d.map((v) => (v > 0 ? 1 : -1))
  const per = d.map((v) => (v ? Math.abs(1 / v) : Infinity))
  const next = d.map((v, i) => (v ? (v > 0 ? cell[i] + 1 - o[i] : o[i] - cell[i]) * per[i] : Infinity))
  const room = (c: Cell): Cell | null => (inside(c) && !world.has(keyOf(c)) ? c : null)
  let axis = -1
  // Inside a block (walked into a wall, or the house is a little off) one sees straight through it, so the aim goes
  // through as well; with nothing behind it, the block itself can still be broken.
  const around: Aim | null = inside(cell) && world.has(keyOf(cell)) ? { hit: [...cell], place: null } : null
  let leaving = !!around
  for (let t = 0; t <= reach; ) {
    const solid = inside(cell) && world.has(keyOf(cell))
    if (!solid) leaving = false
    if (solid && !leaving) {
      const side: Cell = [...cell]
      side[axis] -= step[axis]
      return { hit: [...cell], place: room(side) }
    }
    axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2
    if (axis === 1 && step[1] < 0 && cell[1] === 0) return next[1] <= reach && !leaving ? { hit: null, place: room([...cell]) } : around
    t = next[axis]
    next[axis] += per[axis]
    cell[axis] += step[axis]
    if (cell[1] < 0 || (cell[1] >= HEIGHT && step[1] > 0)) return around
  }
  return around
}

/** Four walls around the sheet with a door and windows, and no roof: looking up and finishing it is the point of the test. */
export function roofless(): Map<number, number> {
  const out = new Map<number, number>()
  const R = 3
  for (let y = 0; y < 4; y++) {
    for (let x = -R; x <= R; x++) {
      for (let z = -R; z <= R; z++) {
        if (Math.abs(x) !== R && Math.abs(z) !== R) continue
        const corner = Math.abs(x) === R && Math.abs(z) === R
        if (z === R && x === 0 && y < 2) continue
        const window = !corner && y > 0 && y < 3 && (Math.abs(x) === R ? Math.abs(z) < 2 : z === -R && Math.abs(x) < 2)
        out.set(keyOf([x, y, z]), kind(corner ? 'log' : window ? 'glass' : y === 0 ? 'stone' : y === 3 ? 'planks' : 'white'))
      }
    }
  }
  return out
}

export const pack = (world: World): number[] => Array.from(world).flat()

export function unpack(raw: unknown): Map<number, number> {
  const out = new Map<number, number>()
  if (!Array.isArray(raw)) return out
  for (let i = 0; i + 1 < raw.length && out.size < MAX_BLOCKS; i += 2) {
    const key: unknown = raw[i]
    const type: unknown = raw[i + 1]
    if (typeof key !== 'number' || typeof type !== 'number' || !Number.isInteger(key) || !BLOCKS[type]) continue
    if (key >= 0 && key < 4 * HALF * HALF * HEIGHT) out.set(key, type)
  }
  return out
}

const KEY = 'wv-ar-xay-nha'

export interface Saved { size: Size; blocks: Map<number, number> }

export function load(): Saved {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (raw && typeof raw === 'object' && 'size' in raw && 'blocks' in raw) return { size: isSize(raw.size) ? raw.size : 0.5, blocks: unpack(raw.blocks) }
  } catch {
    /* damaged or blocked storage: start fresh */
  }
  return { size: 0.5, blocks: new Map() }
}

export function save({ size, blocks }: { size: Size; blocks: World }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ size, blocks: pack(blocks) }))
  } catch {
    /* private mode, storage full: the game still runs, it just forgets */
  }
}
