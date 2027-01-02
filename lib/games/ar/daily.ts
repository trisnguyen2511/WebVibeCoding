// AR games — three little jobs a day, each in another game, the same for everybody. The games only say what has happened
// (`mark`); what it is good for is decided here.
export type Deed = 'khoi' | 'canh-dem' | 'thang-tran' | 'ha-linh' | 'tu-tay' | 'thang-dau' | 'xong-lo' | 'lo-dep' | 'bat-ma' | 'qua-dem' | 'do-quan' | 'rung-chuong' | 'ban-phao'
export interface Job { id: string; slug: string; deed: Deed; text: string; need: number }

export const JOBS: readonly Job[] = [
  { id: 'khoi', slug: 'xay-nha', deed: 'khoi', text: 'Đặt 40 khối', need: 40 },
  { id: 'khoi-lon', slug: 'xay-nha', deed: 'khoi', text: 'Đặt 120 khối, thử tường và đồ dựng sẵn', need: 120 },
  { id: 'canh', slug: 'xay-nha', deed: 'canh-dem', text: 'Giữ lửa qua một đêm', need: 1 },
  { id: 'tran', slug: 'chien-tranh', deed: 'thang-tran', text: 'Thắng một trận hoặc một câu đố', need: 1 },
  { id: 'linh', slug: 'chien-tranh', deed: 'ha-linh', text: 'Hạ 40 lính', need: 40 },
  { id: 'tay', slug: 'chien-tranh', deed: 'tu-tay', text: 'Tự tay cầm quân hạ 5 lính', need: 5 },
  { id: 'dau', slug: 'dau-giay', deed: 'thang-dau', text: 'Thắng một trận đấu giấy', need: 1 },
  { id: 'dau-3', slug: 'dau-giay', deed: 'thang-dau', text: 'Thắng ba trận đấu giấy', need: 3 },
  { id: 'lo', slug: 'gon', deed: 'xong-lo', text: 'Đưa bóng vào ba lỗ', need: 3 },
  { id: 'dep', slug: 'gon', deed: 'lo-dep', text: 'Xong hai lỗ không quá số gậy chuẩn', need: 2 },
  { id: 'ma', slug: 'san-ma', deed: 'bat-ma', text: 'Hút 12 con ma', need: 12 },
  { id: 'dem', slug: 'san-ma', deed: 'qua-dem', text: 'Qua được một đêm', need: 1 },
  { id: 'do', slug: 'domino', deed: 'do-quan', text: 'Cho đổ tất cả 80 quân', need: 80 },
  { id: 'chuong', slug: 'domino', deed: 'rung-chuong', text: 'Rung hết chuông ở một thử thách', need: 1 },
  { id: 'phao', slug: 'phao-hoa', deed: 'ban-phao', text: 'Bắn 30 quả pháo hoa', need: 30 },
]
const A_DAY = 3
/** Each day with all three done is worth as much as a full mark elsewhere. */
export const DAY_STARS = 3

export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dayBefore = (day: string) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d - 1, 12)) }

export function jobsOf(day: string): Job[] {
  let seed = Array.from(day).reduce((n, c) => (n * 33 + c.charCodeAt(0)) | 0, 11)
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const slugs = Array.from(new Set(JOBS.map((j) => j.slug)))
  return Array.from({ length: A_DAY }, () => {
    const [slug] = slugs.splice(Math.floor(rnd() * slugs.length), 1)
    const own = JOBS.filter((j) => j.slug === slug)
    return own[Math.floor(rnd() * own.length)]
  })
}

/** `got`: by job. `last`: the last day with all three done, `row` such days on end, `days` in all. */
interface Kept { day: string; got: Record<string, number>; last: string; row: number; days: number }
const KEY = 'wv-ar-ngay'
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
function load(today: string): Kept {
  let raw: Partial<Kept> = {}
  try { raw = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept> | null) ?? {} } catch { /* as if nothing had been done */ }
  const same = raw.day === today && !!raw.got && typeof raw.got === 'object'
  return { day: today, got: same ? Object.fromEntries(Object.entries(raw.got ?? {}).map(([k, v]) => [k, count(v)])) : {}, last: typeof raw.last === 'string' ? raw.last : '', row: count(raw.row), days: count(raw.days) }
}

export interface Today { jobs: (Job & { got: number })[]; done: number; /** Days on end, today's too if it is done. */ row: number; days: number }
export function today(now = new Date()): Today {
  const day = dayOf(now)
  const k = load(day)
  const jobs = jobsOf(day).map((j) => ({ ...j, got: Math.min(j.need, k.got[j.id] ?? 0) }))
  return { jobs, done: jobs.filter((j) => j.got >= j.need).length, row: k.last === day || k.last === dayBefore(day) ? k.row : 0, days: k.days }
}

const ears = new Set<(said: string) => void>()
/** Told when a job is done, in words. */
export function onJob(f: (said: string) => void): () => void {
  ears.add(f)
  return () => { ears.delete(f) }
}

/** Something has happened in a game. */
export function mark(deed: Deed, n = 1, now = new Date()) {
  const day = dayOf(now)
  const jobs = jobsOf(day)
  if (n <= 0 || !jobs.some((j) => j.deed === deed)) return
  const k = load(day)
  const done = () => jobs.filter((j) => (k.got[j.id] ?? 0) >= j.need).length
  const before = done()
  for (const j of jobs) if (j.deed === deed) k.got[j.id] = Math.min(j.need, (k.got[j.id] ?? 0) + Math.floor(n))
  const after = done()
  const all = after === A_DAY && before < A_DAY
  if (all) {
    k.row = k.last === dayBefore(day) ? k.row + 1 : 1
    k.last = day
    k.days++
  }
  try { localStorage.setItem(KEY, JSON.stringify(k)) } catch { /* only until the page is closed */ }
  if (after > before) ears.forEach((f) => f(all ? `Xong cả ba nhiệm vụ hôm nay${k.row > 1 ? `, ${k.row} ngày liền` : ''}! +${DAY_STARS} sao` : `Xong nhiệm vụ hôm nay (${after}/${A_DAY})`))
}
