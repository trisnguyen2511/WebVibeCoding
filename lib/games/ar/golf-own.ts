// Gôn Quanh Phòng — holes one draws oneself: a field of tiles, kept on this phone, passed on as a link.
import type { Hole } from './golf'
import type { Course } from './golf-holes'
import { NAME_MAX } from './site'

export const WIDE = 7
export const LONG = 11
export const MOST_OWN = 12
/** More mills than this and one sees nothing but sails. */
export const MILLS = 3
const MILL = { long: 1.2, every: 4.2 }
/** Gentler than the machine, which never misses. */
export const parOf = (strokes: number) => Math.max(2, Math.min(5, strokes + 1))

/** `M` is a mill; the rest as in `golf.ts`. */
const TILES = '.#swi^v<>oabcdt12MTH'
/** In a link: a letter for the tile, then how many of them if more than one. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRST'

export interface Own { id: string; name: string; cells: string; par: number }

export type Brush = 'co' | 'tuong' | 'goc' | 'cat' | 'nuoc' | 'bang' | 'doc' | 'coc' | 'cay' | 'ham' | 'coi' | 'bong' | 'lo'
/** `turns`: touching one that is there already turns it. */
export const BRUSHES: readonly { id: Brush; name: string; tiles: string; text: string }[] = [
  { id: 'co', name: 'Cỏ', tiles: '.', text: 'Cỏ: xoá những gì đang có ở ô đó' },
  { id: 'tuong', name: 'Tường', tiles: '#', text: 'Tường: bóng bật lại' },
  { id: 'goc', name: 'Góc', tiles: 'abdc', text: 'Góc chéo: bóng rẽ. Chạm lại để xoay' },
  { id: 'nuoc', name: 'Nước', tiles: 'w', text: 'Nước: rơi vào thì thêm một gậy' },
  { id: 'cat', name: 'Cát', tiles: 's', text: 'Cát: bóng chậm hẳn lại' },
  { id: 'bang', name: 'Băng', tiles: 'i', text: 'Băng: bóng trôi rất xa' },
  { id: 'doc', name: 'Dốc', tiles: '^>v<', text: 'Dốc: bóng lăn theo mũi tên. Chạm lại để xoay' },
  { id: 'coc', name: 'Cọc', tiles: 'o', text: 'Cọc cao su: bóng bật ra mạnh hơn' },
  { id: 'cay', name: 'Cây', tiles: 't', text: 'Cây: chắn như tường' },
  { id: 'ham', name: 'Hầm', tiles: '12', text: 'Hầm: đặt hai đầu, vào đầu này ra đầu kia' },
  { id: 'coi', name: 'Cối xay', tiles: 'M', text: `Cối xay: cánh quay gạt bóng, nhiều nhất ${MILLS} cái` },
  { id: 'bong', name: 'Phát bóng', tiles: 'T', text: 'Chỗ đánh gậy đầu tiên' },
  { id: 'lo', name: 'Lỗ', tiles: 'H', text: 'Chỗ cắm cờ' },
]

const put = (cells: string, i: number, c: string) => cells.slice(0, i) + c + cells.slice(i + 1)
const count = (cells: string, c: string) => cells.split(c).length - 1

export const EMPTY = put(put('.'.repeat(WIDE * LONG), WIDE + 3, 'H'), WIDE * (LONG - 2) + 3, 'T')

/** One touch of the brush. `first`: the finger has just come down, which is when things turn. */
export function paint(cells: string, i: number, brush: Brush, first = true): string {
  const old = cells[i]
  if (old === undefined) return cells
  const { tiles } = BRUSHES.find((b) => b.id === brush) ?? BRUSHES[0]
  // The tee and the cup are moved, never painted over.
  if ((old === 'T' || old === 'H') && !tiles.includes(old)) return cells
  if (brush === 'bong' || brush === 'lo') return put(cells.replace(tiles, '.'), i, tiles)
  if (brush === 'ham') {
    if (tiles.includes(old)) return cells
    // The third one takes the place of the first.
    const c = !cells.includes('1') ? '1' : !cells.includes('2') ? '2' : null
    return c ? put(cells, i, c) : put(cells.replace('1', '.').replace('2', '1'), i, '2')
  }
  if (brush === 'coi') return old === 'M' ? cells : put(count(cells, 'M') >= MILLS ? cells.replace('M', '.') : cells, i, 'M')
  const at = tiles.indexOf(old)
  if (at < 0) return put(cells, i, tiles[0])
  return first ? put(cells, i, tiles[(at + 1) % tiles.length]) : cells
}

export const wellMade = (cells: unknown): cells is string =>
  typeof cells === 'string' && cells.length === WIDE * LONG && Array.from(cells).every((c) => TILES.includes(c))
  && count(cells, 'T') === 1 && count(cells, 'H') === 1 && count(cells, '1') < 2 && count(cells, '2') < 2 && count(cells, 'M') <= MILLS

/** With the wall around it. */
export function toHole({ id, name, cells, par }: Own): Hole {
  const edge = '#'.repeat(WIDE + 2)
  // One end of a tunnel leads nowhere.
  const whole = cells.includes('1') && cells.includes('2') ? cells : cells.replace(/[12]/, '.')
  const rows = Array.from({ length: LONG }, (_, z) => `#${whole.slice(z * WIDE, (z + 1) * WIDE).replace(/M/g, '.')}#`)
  const movers = Array.from(whole).flatMap((c, i) => (c === 'M' ? [{ kind: 'bar' as const, at: [(i % WIDE) + 1.5, Math.floor(i / WIDE) + 1.5] as const, long: MILL.long, every: i % 2 ? -MILL.every : MILL.every }] : []))
  return { id, name, text: 'Lỗ tự vẽ', par, rows: [edge, ...rows, edge], movers }
}

/** `lên-dốc~A5B2…` */
export const toCode = ({ name, cells }: Pick<Own, 'name' | 'cells'>) =>
  `${encodeURIComponent(holeName(name.replace(/~/g, ' ')))}~${cells.replace(/(.)\1*/g, (run, c: string) => LETTERS[TILES.indexOf(c)] + (run.length > 1 ? run.length : ''))}`

export function fromCode(code: string | null): Pick<Own, 'name' | 'cells'> | null {
  const [name, packed, more] = (code ?? '').split('~')
  if (!packed || more !== undefined || packed.length > 200 || !/^([A-T]\d{0,2})+$/.test(packed)) return null
  const cells = packed.replace(/([A-T])(\d*)/g, (_, l: string, n: string) => TILES[LETTERS.indexOf(l)].repeat(Number(n || 1)))
  let plain = name
  try { plain = decodeURIComponent(name) } catch { /* came decoded already */ }
  return wellMade(cells) ? { name: holeName(plain), cells } : null
}
export const holeName = (raw: string) => Array.from(raw.replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX + 6).join('').trim() || 'Lỗ của tôi'

export const OWN = 'tu-ve'
/** What one drew oneself, as a course. `pack` is how it travels to friends' phones. */
export interface OwnCourse extends Course { pack: readonly string[] }
export const ownCourse = (list: readonly Own[]): OwnCourse => ({ id: OWN, name: 'Sân tự vẽ', icon: '✏️', holes: list.map(toHole), pack: list.map((o) => `${o.par}${toCode(o)}`) })
export function unpack(pack: unknown): OwnCourse | null {
  if (!Array.isArray(pack)) return null
  const list = pack.slice(0, MOST_OWN).flatMap((p: unknown, i): Own[] => {
    const par = typeof p === 'string' ? Number(p[0]) : NaN
    const hole = typeof p === 'string' && par >= 2 && par <= 5 ? fromCode(p.slice(1)) : null
    return hole ? [{ ...hole, par, id: `own-${i}` }] : []
  })
  return list.length === pack.length && list.length ? ownCourse(list) : null
}

const KEY = 'wv-ar-gon-san'
export function loadOwn(): Own[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw)
      ? raw.flatMap((o: Partial<Own> | null): Own[] => (o && typeof o.id === 'string' && o.id.startsWith('own-') && wellMade(o.cells) ? [{ id: o.id, name: holeName(String(o.name ?? '')), cells: o.cells, par: Number.isInteger(o.par) ? Math.max(2, Math.min(5, o.par as number)) : 3 }] : [])).slice(0, MOST_OWN)
      : []
  } catch { return [] }
}
/** False when the phone refuses to keep it. */
export function saveOwn(list: readonly Own[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MOST_OWN))); return true } catch { return false }
}
export const newId = () => `own-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
