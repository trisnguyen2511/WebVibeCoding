/**
 * Bốc Lì Xì — a tray of sealed lucky-money envelopes on one phone passed around.
 * Pure rules only: building the tray, the random split, turns, undo, summary, saved state. No UI imports.
 * The tool only decides who gets how much; the money itself changes hands outside the app.
 */
import { formatMoney, parseMoney } from './split-bill'

export type Picker = (n: number) => number
export type Mode = 'manual' | 'random'
export type Phase = 'setup' | 'draw' | 'done'
export type Step = 1000 | 10000 | 50000

export const STEPS: Step[] = [1000, 10000, 50000]
export const SHARES = [20, 30, 50] as const
export const MAX_ENVELOPES = 100
export const MAX_ROWS = 12
export const NAME_MAX = 20
export const PEOPLE_TEXT_MAX = 4000

/** Twenty short Tết wishes — for children, elders and colleagues alike. */
export const WISHES: string[] = [
  'Năm mới hay ăn chóng lớn, học giỏi chăm ngoan!',
  'Chúc con thêm tuổi mới, điểm mười đầy vở!',
  'Tiền vào như nước, tiền ra nhỏ giọt!',
  'An khang thịnh vượng, vạn sự như ý!',
  'Sức khoẻ dồi dào, cả năm bình an!',
  'Năm mới lương tăng, thưởng đậm, sếp thương!',
  'Chúc ông bà sống lâu trăm tuổi, vui vầy cùng con cháu!',
  'Tấn tài tấn lộc, phát tài phát lộc!',
  'Cười nhiều hơn, lo ít đi, ngủ thật ngon!',
  'Năm mới deadline nhẹ nhàng, dự án nào cũng về đích!',
  'Xuân sang gõ cửa, may mắn vào nhà!',
  'Chúc bé lớn nhanh, cao thêm mười phân!',
  'Đi đâu cũng gặp quý nhân, làm gì cũng thuận!',
  'Tình duyên phơi phới, ví lúc nào cũng dày!',
  'Cả nhà sum vầy, tiếng cười quanh năm!',
  'Năm mới thăng chức, công việc hanh thông!',
  'Chúc ba mẹ luôn mạnh khoẻ, trẻ mãi không già!',
  'Lộc đầu xuân — giữ lấy hên cả năm nha!',
  'Mã đáo thành công, muốn gì được nấy!',
  'Ăn Tết thả ga mà không lên cân nào!',
]

export interface RowText { count: string; amount: string }

export interface RandomSettings {
  budget: string
  count: string
  min: string
  step: Step
  special: boolean
  /** Percent of the budget that goes into the one special envelope. */
  share: number
}

export interface Envelope {
  amount: number
  /** Who opened it; null while sealed. */
  by: string | null
  /** Index into WISHES; -1 while sealed. */
  wish: number
}

export interface LiXi {
  mode: Mode
  rows: RowText[]
  random: RandomSettings
  /** Names as typed: commas or one per line. */
  people: string
  muted: boolean
  phase: Phase
  tray: Envelope[]
  /** Envelope indexes in the order they were opened. */
  opened: number[]
}

export type Split = { ok: true; amounts: number[] } | { ok: false; error: string }

export const DEFAULT_ROWS: RowText[] = [{ count: '1', amount: '500k' }, { count: '2', amount: '200k' }, { count: '7', amount: '50k' }]
export const DEFAULT_RANDOM: RandomSettings = { budget: '1tr', count: '10', min: '20k', step: 10000, special: false, share: 30 }

export function emptyGame(): LiXi {
  return { mode: 'manual', rows: DEFAULT_ROWS.map((r) => ({ ...r })), random: { ...DEFAULT_RANDOM }, people: '', muted: false, phase: 'setup', tray: [], opened: [] }
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

/** "500k", "1tr", "1tr5", "1tr25"; anything that is not round thousands is written in full. */
export function shortMoney(n: number): string {
  if (n >= 1_000_000 && n % 10_000 === 0) {
    const whole = Math.floor(n / 1_000_000)
    const rest = String((n % 1_000_000) / 10_000).padStart(2, '0').replace(/0+$/, '')
    return `${whole}tr${rest}`
  }
  if (n >= 1000 && n % 1000 === 0) return `${n / 1000}k`
  return formatMoney(n)
}

/** Whole number of envelopes from a text box; null when it is not a plain positive number. */
export function parseCount(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,4}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 ? n : null
}

// ── People ───────────────────────────────────────────────────────

/** Names from free text (commas, semicolons or new lines). Repeated names get "(2)", "(3)" so the summary can tell them apart. */
export function peopleList(text: string): string[] {
  const seen: Record<string, number> = {}
  const out: string[] = []
  for (const raw of text.slice(0, PEOPLE_TEXT_MAX).split(/[,;\n\r]+/)) {
    const name = Array.from(raw.normalize('NFC').replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('')
    if (!name) continue
    const key = name.toLowerCase()
    seen[key] = (seen[key] ?? 0) + 1
    out.push(seen[key] > 1 ? `${name} (${seen[key]})` : name)
    if (out.length >= MAX_ENVELOPES) break
  }
  return out
}

/** Whose turn turn number `k` (0-based) is. Names go round again when there are more envelopes than people. */
export function turnName(people: string[], k: number): string {
  return people.length > 0 ? people[k % people.length] : `Người thứ ${k + 1}`
}

// ── Building the tray ────────────────────────────────────────────

/** "Tự xếp": rows of count × amount. Rows left completely empty are skipped. */
export function manualAmounts(rows: RowText[]): Split {
  const amounts: number[] = []
  for (let i = 0; i < rows.length; i++) {
    const { count, amount } = rows[i]
    if (!count.trim() && !amount.trim()) continue
    const n = parseCount(count)
    if (n === null) return { ok: false, error: `Dòng ${i + 1}: số bao phải là số từ 1 trở lên.` }
    const money = parseMoney(amount)
    if (money === null) return { ok: false, error: `Dòng ${i + 1}: chưa đọc được mệnh giá — thử 50k, 200k hoặc 1tr.` }
    if (amounts.length + n > MAX_ENVELOPES) return { ok: false, error: `Một khay chứa tối đa ${MAX_ENVELOPES} bao.` }
    for (let j = 0; j < n; j++) amounts.push(money)
  }
  if (amounts.length === 0) return { ok: false, error: 'Khay đang trống — thêm ít nhất một bao.' }
  return { ok: true, amounts }
}

export const QUICK_AMOUNTS = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000] as const

/** One more envelope of `amount`: the row that already has it grows by one, otherwise an empty row is filled or a new one added. */
export function addDenomination(rows: RowText[], amount: number): RowText[] {
  const same = rows.findIndex((r) => parseMoney(r.amount) === amount)
  if (same >= 0) {
    const n = parseCount(rows[same].count) ?? 0
    return rows.map((r, i) => (i === same ? { ...r, count: String(Math.min(n + 1, MAX_ENVELOPES)) } : r))
  }
  const fresh = { count: '1', amount: shortMoney(amount) }
  const blank = rows.findIndex((r) => !r.amount.trim())
  if (blank >= 0) return rows.map((r, i) => (i === blank ? fresh : r))
  return rows.length >= MAX_ROWS ? rows : [...rows, fresh]
}

/** Cuts `units` into `parts` non-negative whole pieces at random cut points (the "broken stick"). */
function sticks(units: number, parts: number, pick: Picker): number[] {
  if (parts === 1) return [units]
  const cuts = Array.from({ length: parts - 1 }, () => pick(units + 1)).sort((a, b) => a - b)
  const out: number[] = []
  let prev = 0
  for (const c of cuts) { out.push(c - prev); prev = c }
  out.push(units - prev)
  return out
}

export interface SplitOptions {
  /** Total to hand out, in đồng. */
  budget: number
  count: number
  /** Smallest envelope; rounded up to the step. */
  min: number
  step: number
  /** Percent of the budget for one special envelope; leave out for none. */
  special?: number
}

/**
 * "Chia ngẫu nhiên": `count` envelopes, each a multiple of `step` and at least `min`, adding up to exactly `budget`.
 * With `special`, the first amount returned is the special envelope and no other envelope is bigger than it.
 */
export function randomSplit(o: SplitOptions, pick: Picker): Split {
  const { budget, count, step } = o
  if (!Number.isInteger(count) || count < 1 || count > MAX_ENVELOPES) return { ok: false, error: `Số bao phải từ 1 đến ${MAX_ENVELOPES}.` }
  if (!Number.isInteger(step) || step < 1) return { ok: false, error: 'Mức làm tròn không hợp lệ.' }
  if (!Number.isSafeInteger(budget) || budget <= 0) return { ok: false, error: 'Nhập tổng tiền, ví dụ 1tr hoặc 500k.' }
  if (!Number.isFinite(o.min) || o.min < 0) return { ok: false, error: 'Bao nhỏ nhất không hợp lệ.' }
  if (budget % step !== 0) return { ok: false, error: `Tổng tiền phải chia hết cho ${formatMoney(step)} — đổi tổng tiền hoặc chọn mức làm tròn nhỏ hơn.` }
  const min = Math.max(step, Math.ceil(o.min / step) * step)
  if (budget < count * min) {
    return { ok: false, error: `${count} bao, mỗi bao ít nhất ${formatMoney(min)} thì cần tối thiểu ${formatMoney(count * min)} — còn thiếu ${formatMoney(count * min - budget)}.` }
  }

  if (o.special === undefined) {
    const extra = sticks((budget - count * min) / step, count, pick)
    return { ok: true, amounts: extra.map((u) => min + u * step) }
  }

  if (count < 2) return { ok: false, error: 'Cần ít nhất 2 bao mới có bao đặc biệt.' }
  if (!Number.isFinite(o.special) || o.special <= 0 || o.special >= 100) return { ok: false, error: 'Phần của bao đặc biệt phải từ 1% đến 99%.' }
  const special = Math.round((budget * o.special) / 100 / step) * step
  const rest = budget - special
  const others = count - 1
  if (special < min || rest < others * min) {
    return { ok: false, error: `Bao đặc biệt ${formatMoney(special)} thì ${others} bao còn lại không đủ mỗi bao ${formatMoney(min)} — giảm phần đặc biệt hoặc bao nhỏ nhất.` }
  }
  if (others * special < rest) {
    const need = Math.ceil(budget / count / step) * step
    return { ok: false, error: `Bao đặc biệt ${formatMoney(special)} chưa phải bao lớn nhất — cần ít nhất ${formatMoney(need)}. Tăng phần của nó hoặc thêm bao.` }
  }
  // Nobody outdoes the special envelope: clip the lucky ones and hand the clippings to envelopes with room.
  const cap = (special - min) / step
  const extra = sticks((rest - others * min) / step, others, pick)
  let spill = 0
  for (let i = 0; i < extra.length; i++) if (extra[i] > cap) { spill += extra[i] - cap; extra[i] = cap }
  while (spill > 0) {
    const room = extra.map((u, i) => (u < cap ? i : -1)).filter((i) => i >= 0)
    const at = room[pick(room.length)]
    const give = Math.min(cap - extra[at], 1 + pick(spill))
    extra[at] += give
    spill -= give
  }
  return { ok: true, amounts: [special, ...extra.map((u) => min + u * step)] }
}

/** The same split, straight from what the host typed. */
export function planRandom(s: RandomSettings, pick: Picker): Split {
  const budget = parseMoney(s.budget)
  if (budget === null) return { ok: false, error: 'Nhập tổng tiền, ví dụ 1tr hoặc 500k.' }
  const count = parseCount(s.count)
  if (count === null || count > MAX_ENVELOPES) return { ok: false, error: `Số bao phải từ 1 đến ${MAX_ENVELOPES}.` }
  const min = s.min.trim() ? parseMoney(s.min) : 0
  if (min === null) return { ok: false, error: 'Chưa đọc được bao nhỏ nhất — thử 10k hoặc 20k.' }
  return randomSplit({ budget, count, min, step: s.step, special: s.special ? s.share : undefined }, pick)
}

/** Fisher–Yates; returns a new list. */
export function shuffle<T>(list: T[], pick: Picker): T[] {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    const t = out[i]
    out[i] = out[j]
    out[j] = t
  }
  return out
}

/** Seals the amounts into a shuffled tray and starts the draw. */
export function startDraw(g: LiXi, amounts: number[], pick: Picker): LiXi {
  const clean = amounts.filter((a) => Number.isSafeInteger(a) && a > 0).slice(0, MAX_ENVELOPES)
  if (clean.length === 0) return g
  return { ...g, phase: 'draw', tray: shuffle(clean, pick).map((amount) => ({ amount, by: null, wish: -1 })), opened: [] }
}

// ── Drawing ──────────────────────────────────────────────────────

export const sealedCount = (g: LiXi) => g.tray.length - g.opened.length
export const currentName = (g: LiXi) => turnName(peopleList(g.people), g.opened.length)

/** A wish nobody has had since the pack of twenty was last used up. */
export function nextWish(used: number[], pick: Picker): number {
  const recent = used.slice(used.length - (used.length % WISHES.length))
  const free = WISHES.map((_, i) => i).filter((i) => recent.indexOf(i) < 0)
  return free[pick(free.length)]
}

/** The person whose turn it is opens envelope `index`. Returns the game unchanged when that is not allowed. */
export function openEnvelope(g: LiXi, index: number, pick: Picker): LiXi {
  const env = g.tray[index]
  if (g.phase !== 'draw' || !env || env.by !== null) return g
  const wish = nextWish(g.opened.map((i) => g.tray[i].wish), pick)
  const tray = g.tray.map((e, i) => (i === index ? { ...e, by: currentName(g), wish } : e))
  return { ...g, tray, opened: [...g.opened, index] }
}

/**
 * Takes back the last opening (a mis-tap). The amounts of every sealed envelope are shuffled again,
 * so having peeked into that one envelope tells nobody anything.
 */
export function undoLast(g: LiXi, pick: Picker): LiXi {
  if (g.opened.length === 0 || g.phase === 'setup') return g
  const last = g.opened[g.opened.length - 1]
  const opened = g.opened.slice(0, -1)
  const sealed = g.tray.map((_, i) => i).filter((i) => i === last || g.tray[i].by === null)
  const amounts = shuffle(sealed.map((i) => g.tray[i].amount), pick)
  const tray = g.tray.map((e) => ({ ...e }))
  sealed.forEach((i, k) => { tray[i] = { amount: amounts[k], by: null, wish: -1 } })
  return { ...g, phase: 'draw', tray, opened }
}

export const finish = (g: LiXi): LiXi => (g.phase === 'draw' ? { ...g, phase: 'done' } : g)
/** Back to preparing a tray; people and settings stay. */
export const newTray = (g: LiXi): LiXi => ({ ...g, phase: 'setup', tray: [], opened: [] })

// ── Summary ──────────────────────────────────────────────────────

export interface SummaryRow { name: string; total: number; amounts: number[]; top: boolean }
export interface Summary { rows: SummaryRow[]; handed: number; leftCount: number; leftTotal: number }

/** Who got how much, biggest first; people who drew more than once are added up. */
export function summarize(g: LiXi): Summary {
  const byName: Record<string, number[]> = {}
  const order: string[] = []
  for (const i of g.opened) {
    const e = g.tray[i]
    const name = e.by ?? '?'
    if (!byName[name]) { byName[name] = []; order.push(name) }
    byName[name].push(e.amount)
  }
  const rows = order.map((name, at) => ({ name, total: sum(byName[name]), amounts: byName[name], at }))
  rows.sort((a, b) => b.total - a.total || a.at - b.at)
  const best = rows.length > 0 ? rows[0].total : 0
  const left = g.tray.filter((e) => e.by === null)
  return {
    rows: rows.map(({ name, total, amounts }) => ({ name, total, amounts, top: total === best })),
    handed: sum(rows.map((r) => r.total)),
    leftCount: left.length,
    leftTotal: sum(left.map((e) => e.amount)),
  }
}

/** "1 × 500k, 2 × 200k, 7 × 50k" — biggest first. */
export function groupAmounts(amounts: number[]): string {
  const counts: Record<number, number> = {}
  for (const a of amounts) counts[a] = (counts[a] ?? 0) + 1
  return Object.keys(counts).map(Number).sort((a, b) => b - a).map((a) => `${counts[a]} × ${shortMoney(a)}`).join(', ')
}

/** True when this envelope holds the single biggest amount of a tray that has more than one amount. */
export function isJackpot(g: LiXi, index: number): boolean {
  const env = g.tray[index]
  if (!env) return false
  const amounts = g.tray.map((e) => e.amount)
  return env.amount === Math.max(...amounts) && amounts.filter((a) => a === env.amount).length === 1 && amounts.length > 1
}

/** The result as plain text for the family chat. */
export function resultText(g: LiXi): string {
  const s = summarize(g)
  if (s.rows.length === 0) return 'Bốc lì xì: chưa ai bốc bao nào.'
  const lines = ['🧧 Kết quả bốc lì xì']
  s.rows.forEach((r, i) => {
    const detail = r.amounts.length > 1 ? ` (${r.amounts.map(shortMoney).join(' + ')})` : ''
    lines.push(`${i + 1}. ${r.name}: ${formatMoney(r.total)}${detail}${r.top ? ' 👑' : ''}`)
  })
  lines.push(`Tổng đã phát: ${formatMoney(s.handed)} · ${g.opened.length} bao`)
  if (s.leftCount > 0) lines.push(`Còn lại trong khay: ${s.leftCount} bao · ${formatMoney(s.leftTotal)}`)
  return lines.join('\n')
}

// ── Saved state ──────────────────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown, max: number, fallback: string) => (typeof v === 'string' ? v.slice(0, max) : fallback)

/** Whatever localStorage holds → a game that is safe to render. */
export function sanitize(raw: unknown): LiXi {
  const base = emptyGame()
  if (!isRecord(raw)) return base

  const rows: RowText[] = Array.isArray(raw.rows)
    ? raw.rows.filter(isRecord).slice(0, MAX_ROWS).map((r) => ({ count: text(r.count, 4, ''), amount: text(r.amount, 20, '') }))
    : base.rows
  const rnd = isRecord(raw.random) ? raw.random : {}
  const random: RandomSettings = {
    budget: text(rnd.budget, 20, base.random.budget),
    count: text(rnd.count, 4, base.random.count),
    min: text(rnd.min, 20, base.random.min),
    step: STEPS.indexOf(rnd.step as Step) >= 0 ? (rnd.step as Step) : base.random.step,
    special: rnd.special === true,
    share: typeof rnd.share === 'number' && Number.isInteger(rnd.share) && rnd.share >= 1 && rnd.share <= 99 ? rnd.share : base.random.share,
  }

  const tray: Envelope[] = []
  if (Array.isArray(raw.tray)) {
    for (const e of raw.tray.slice(0, MAX_ENVELOPES)) {
      if (!isRecord(e) || typeof e.amount !== 'number' || !Number.isSafeInteger(e.amount) || e.amount <= 0) continue
      const wish = typeof e.wish === 'number' && Number.isInteger(e.wish) && e.wish >= 0 && e.wish < WISHES.length ? e.wish : 0
      tray.push(typeof e.by === 'string' && e.by.trim() ? { amount: e.amount, by: e.by.slice(0, NAME_MAX + 6), wish } : { amount: e.amount, by: null, wish: -1 })
    }
  }
  // The order list and the envelopes must agree: anything opened but not listed goes to the end.
  const opened: number[] = []
  if (Array.isArray(raw.opened)) {
    for (const i of raw.opened) {
      if (typeof i === 'number' && Number.isInteger(i) && tray[i] && tray[i].by !== null && opened.indexOf(i) < 0) opened.push(i)
    }
  }
  tray.forEach((e, i) => { if (e.by !== null && opened.indexOf(i) < 0) opened.push(i) })

  const phase: Phase = tray.length === 0 ? 'setup' : raw.phase === 'done' ? 'done' : raw.phase === 'draw' ? 'draw' : 'setup'
  return {
    mode: raw.mode === 'random' ? 'random' : 'manual',
    rows: rows.length > 0 ? rows : base.rows,
    random,
    people: text(raw.people, PEOPLE_TEXT_MAX, ''),
    muted: raw.muted === true,
    phase,
    tray: phase === 'setup' ? [] : tray,
    opened: phase === 'setup' ? [] : opened,
  }
}
