// Săn Ma Quanh Phòng — fifteen nights, and what this phone remembers of them.
import { dayOf } from './daily'
import { GHOSTS, KINDS, type GhostKind, type Night } from './ghost'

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

// ── One night a day, the same for everybody ───────────────────

const DAY = /^dem-(\d{4}-\d{2}-\d{2})$/
export const dayId = (now = new Date()) => `dem-${dayOf(now)}`
/** What each is worth of the trouble a wave may make. */
const WORTH: readonly (readonly [GhostKind, number])[] = [['thuong', 1], ['nhat', 1.2], ['nhanh', 1.5], ['giap', 2], ['tang', 1.8], ['deo', 2.2], ['ninja', 1.8]]
const TROUBLE = [2.2, 3.8, 5.2, 6.6]
function dayNight(day: string): Night {
  let seed = Array.from(day).reduce((n, c) => (n * 41 + c.charCodeAt(0)) | 0, 23)
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]
  // One kind is the guest of honour, and it is in every wave.
  const star = pick(WORTH.slice(1))
  const big = rnd() < 0.3
  const list = TROUBLE.map((most, n) => {
    if (big && n === TROUBLE.length - 1) return ['chua', star[0]] as GhostKind[]
    const wave: GhostKind[] = [star[0]]
    for (let left = most - star[1]; left >= 1 && wave.length < 5;) {
      const [kind, worth] = pick(WORTH.filter(([, w]) => w <= left))
      wave.push(kind)
      left -= worth
    }
    return wave
  })
  if (rnd() < 0.6) list[1 + Math.floor(rnd() * 2)].push('vang')
  const name = KINDS[star[0]].name
  return { id: `dem-${day}`, name: `Đêm của ${name.toLowerCase()}`, text: `Đêm nay đợt nào cũng có ${name.toLowerCase()}${big ? ', và ma chúa tới sau cùng' : ''}. ${KINDS[star[0]].text}`, spread: 360, calm: 2.8, waves: list }
}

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
const TODAY = 'wv-ar-san-ma-ngay'
/** Stars for the night of the day; only today's are kept. */
export function starsOfDay(id = dayId()): number {
  try {
    const [day, n] = (localStorage.getItem(TODAY) ?? '').split(' ')
    return day === id && ['1', '2', '3'].includes(n) ? Number(n) : 0
  } catch { return 0 }
}
export function saveStars(id: string, n: number) {
  if (DAY.test(id)) {
    if (n > starsOfDay(id)) try { localStorage.setItem(TODAY, `${id} ${n}`) } catch { /* private mode */ }
    return
  }
  const now = loadStars()
  if (n <= (now[id] ?? 0)) return
  try { localStorage.setItem(STARS, JSON.stringify({ ...now, [id]: n })) } catch { /* private mode */ }
}
export const openNight = (i: number, stars: Stars) => i === 0 || !!stars[NIGHTS[i - 1].id]
export const nextNight = (stars: Stars): Night => NIGHTS.find((n) => !stars[n.id]) ?? NIGHTS[NIGHTS.length - 1]
const made = new Map<string, Night>()
export function nightOf(id: unknown): Night | null {
  const day = typeof id === 'string' ? DAY.exec(id)?.[1] : undefined
  if (!day) return NIGHTS.find((n) => n.id === id) ?? null
  const night = made.get(day) ?? dayNight(day)
  made.set(day, night)
  return night
}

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
