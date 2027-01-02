// Săn Ma Quanh Phòng — fifteen nights, and what this phone remembers of them.
import { GHOSTS, type GhostKind, type Night } from './ghost'

const waves = (...list: string[]): GhostKind[][] => list.map((w) => w.split(' ') as GhostKind[])
export const NIGHTS: readonly Night[] = [
  { id: 'd1', name: 'Tiếng động lạ', text: 'Hình như có gì đó trong phòng. Rọi đèn tìm thử', spread: 110, calm: 8, waves: waves('thuong', 'thuong', 'thuong thuong', 'thuong thuong') },
  { id: 'd2', name: 'Ma nhát gan', text: 'Nó sợ bị nhìn. Thấy là hút ngay', spread: 180, calm: 6, waves: waves('nhat', 'thuong nhat', 'nhat nhat', 'nhat nhat thuong thuong') },
  { id: 'd3', name: 'Quanh bốn phía', text: 'Chúng ở cả sau lưng bạn. Nhìn theo mũi tên', spread: 360, calm: 5, waves: waves('thuong thuong', 'nhat thuong', 'nhat thuong thuong', 'thuong thuong nhat nhat') },
  { id: 'd4', name: 'Gió lùa', text: 'Ma gió bay rất nhanh, đón đầu nó', spread: 360, calm: 4.5, waves: waves('nhanh', 'thuong nhanh thuong', 'nhanh nhanh nhat', 'nhanh thuong thuong vang') },
  { id: 'd5', name: 'Ma chúa', text: 'Nó ném ba cục nhầy một lúc. Hút cục nhầy để phá, hoặc bước sang bên', spread: 200, calm: 3.6, waves: waves('thuong thuong nhat', 'nhanh nhanh thuong', 'chua') },
  { id: 'd6', name: 'Bếp nửa đêm', text: 'Ma đội nồi rất lì. Hút từng hơi, đừng để máy nóng', spread: 360, calm: 3.4, waves: waves('giap', 'giap thuong nhat', 'giap nhanh thuong', 'giap giap') },
  { id: 'd7', name: 'Không thấy gì', text: 'Ma tàng hình chỉ hiện khi đèn rọi gần trúng', spread: 360, calm: 3.2, waves: waves('tang', 'tang thuong nhat', 'tang tang nhanh', 'tang giap thuong vang') },
  { id: 'd8', name: 'Hội ma', text: 'Chúng rủ nhau tới đông nghịt', spread: 360, calm: 2.6, waves: waves('thuong thuong thuong', 'nhanh nhanh nhat nhat', 'giap tang thuong thuong', 'nhanh tang giap nhat thuong') },
  { id: 'd9', name: 'Hai bóng lớn', text: 'Hai ma chúa, lần lượt từng con', spread: 360, calm: 2.5, waves: waves('chua', 'nhat nhanh tang', 'chua thuong thuong', 'vang vang') },
  { id: 'd10', name: 'Đêm cuối', text: 'Tất cả cùng về. Bắt hết là căn phòng của bạn yên', spread: 360, calm: 2.1, waves: waves('thuong nhanh nhat tang', 'giap giap nhanh', 'tang tang nhat nhanh thuong', 'chua giap', 'chua nhanh tang') },
  { id: 'd11', name: 'Kẹo dẻo', text: 'Hút được một con, nó tách làm hai. Giữ nút hút tiếp luôn', spread: 360, calm: 3.4, waves: waves('deo', 'deo thuong', 'deo nhat vang', 'deo deo thuong') },
  { id: 'd12', name: 'Sau lưng bạn', text: 'Ma ninja không chịu để bạn nhìn. Nghe tiếng, xem mũi tên rồi quay thật nhanh', spread: 360, calm: 3, waves: waves('ninja', 'ninja thuong', 'ninja ninja', 'ninja nhanh nhat thuong') },
  { id: 'd13', name: 'Bếp nổi loạn', text: 'Nồi niêu và kẹo dẻo cùng bay', spread: 360, calm: 2.7, waves: waves('giap deo', 'giap giap thuong', 'deo nhanh nhanh', 'giap deo ninja') },
  { id: 'd14', name: 'Mất điện', text: 'Một nửa bọn chúng không hiện hình, nửa kia ở sau lưng', spread: 360, calm: 2.5, waves: waves('tang ninja', 'tang tang nhat', 'ninja ninja thuong', 'tang deo ninja vang') },
  { id: 'd15', name: 'Cả gia đình ma', text: 'Ma chúa dẫn cả nhà tới. Qua đêm nay là bạn thành thợ săn thứ thiệt', spread: 360, calm: 2.2, waves: waves('deo deo nhanh', 'chua ninja', 'giap tang ninja nhat', 'chua deo thuong') },
]

const STARS = 'wv-ar-san-ma-sao'
const BEST = 'wv-ar-san-ma-dai'
export type Stars = Record<string, number>
export function loadStars(): Stars {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STARS) ?? '{}')
    if (!raw || typeof raw !== 'object') return {}
    return Object.fromEntries(Object.entries(raw).filter(([id, n]) => NIGHTS.some((m) => m.id === id) && Number.isInteger(n) && n > 0 && n <= 3))
  } catch { return {} }
}
export function saveStars(id: string, n: number) {
  const now = loadStars()
  if (n <= (now[id] ?? 0)) return
  try { localStorage.setItem(STARS, JSON.stringify({ ...now, [id]: n })) } catch { /* private mode */ }
}
export const openNight = (i: number, stars: Stars) => i === 0 || !!stars[NIGHTS[i - 1].id]
export const nextNight = (stars: Stars): Night => NIGHTS.find((n) => !stars[n.id]) ?? NIGHTS[NIGHTS.length - 1]
export const nightOf = (id: unknown): Night | null => NIGHTS.find((n) => n.id === id) ?? null

/** Most points in the night without end. */
export function loadRecord(): number {
  try {
    const n = Number(localStorage.getItem(BEST))
    return Number.isInteger(n) && n > 0 ? n : 0
  } catch { return 0 }
}
/** True for a new record. */
export function saveRecord(points: number): boolean {
  if (points <= loadRecord()) return false
  try { localStorage.setItem(BEST, String(points)) } catch { /* private mode */ }
  return true
}

const BOOK = 'wv-ar-san-ma-so'
/** How many of each kind this phone has caught. */
export type Book = Partial<Record<GhostKind, number>>
export function loadBook(): Book {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BOOK) ?? '{}')
    if (!raw || typeof raw !== 'object') return {}
    return Object.fromEntries(Object.entries(raw).filter(([k, n]) => GHOSTS.includes(k as GhostKind) && Number.isInteger(n) && n > 0))
  } catch { return {} }
}
export function noteDown(caught: readonly GhostKind[]) {
  if (!caught.length) return
  const book = loadBook()
  for (const k of caught) book[k] = (book[k] ?? 0) + 1
  try { localStorage.setItem(BOOK, JSON.stringify(book)) } catch { /* private mode */ }
}

const BRIGHT = 'wv-ar-san-ma-sang'
/** Whether the room goes dark. Not for those who already sit in the dark. */
export function loadDark(): boolean {
  try { return localStorage.getItem(BRIGHT) !== '1' } catch { return true }
}
export function saveDark(dark: boolean) {
  try { localStorage.setItem(BRIGHT, dark ? '0' : '1') } catch { /* private mode */ }
}
