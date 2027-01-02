// Xây Nhà Quanh Mình — a whole house in a link, for a friend to open on a phone of their own.
import { BLOCKS, cellOf, HALF, HEIGHT, isSize, keyOf, MAX_BLOCKS, type Cell, type Size, type World } from './world'

export interface Gift { name: string; size: Size; blocks: Map<number, number> }
const NAME = 30
/** Longer links get cut off on the way in some chats. */
export const LONGEST_LINK = 6000
/** A: nothing there, B: the first kind of block… and after Z the small letters. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const letter = (type: number | undefined) => LETTERS[type === undefined ? 0 : 1 + type]
const named = (raw: string) => Array.from(raw.replace(/[\s~]+/g, ' ').trim()).slice(0, NAME).join('') || 'Nhà của bạn bè'

/** `Nhà-mẫu~50~-3.0.-3.7.4.7~B7A12…`: name, block in cm, corner and extent, then what stands where. Null: nothing, or too much for a link. */
export function houseCode(name: string, size: Size, blocks: World): string | null {
  if (!blocks.size) return null
  const cells = Array.from(blocks.keys()).map(cellOf)
  const lo = [0, 1, 2].map((i) => cells.reduce((m, c) => Math.min(m, c[i]), Infinity))
  const long = [0, 1, 2].map((i) => cells.reduce((m, c) => Math.max(m, c[i]), -Infinity) - lo[i] + 1)
  let out = ''
  let last = ''
  let run = 0
  const put = () => { if (run) out += last + (run > 1 ? run : '') }
  for (let y = 0; y < long[1]; y++) for (let z = 0; z < long[2]; z++) for (let x = 0; x < long[0]; x++) {
    const l = letter(blocks.get(keyOf([lo[0] + x, lo[1] + y, lo[2] + z])))
    if (l !== last) { put(); last = l; run = 0 }
    run++
  }
  put()
  const code = `${encodeURIComponent(named(name))}~${size * 100}~${[...lo, ...long].join('.')}~${out}`
  return code.length > LONGEST_LINK ? null : code
}

export function houseFrom(code: string | null): Gift | null {
  const [name, cm, box, packed, more] = (code ?? '').split('~')
  const size = Number(cm) / 100
  if (!packed || more !== undefined || packed.length > LONGEST_LINK || !isSize(size) || !/^-?\d+(\.-?\d+){5}$/.test(box) || !/^([A-Za-z]\d{0,7})+$/.test(packed)) return null
  const [x0, y0, z0, w, h, d] = box.split('.').map(Number)
  const fits = (from: number, n: number, lo: number, hi: number) => n > 0 && from >= lo && from + n <= hi
  if (!fits(x0, w, -HALF, HALF) || !fits(z0, d, -HALF, HALF) || !fits(y0, h, 0, HEIGHT)) return null
  const blocks = new Map<number, number>()
  let at = 0
  for (const [, l, n] of Array.from(packed.matchAll(/([A-Za-z])(\d*)/g))) {
    const type = LETTERS.indexOf(l) - 1
    const end = at + Number(n || 1)
    if (end > w * h * d || type >= BLOCKS.length) return null
    if (type >= 0) {
      if (blocks.size + end - at > MAX_BLOCKS) return null
      for (let i = at; i < end; i++) {
        const cell: Cell = [x0 + (i % w), y0 + Math.floor(i / (w * d)), z0 + (Math.floor(i / w) % d)]
        blocks.set(keyOf(cell), type)
      }
    }
    at = end
  }
  let plain = name
  try { plain = decodeURIComponent(name) } catch { /* came decoded already */ }
  return at === w * h * d && blocks.size ? { name: named(plain), size, blocks } : null
}
