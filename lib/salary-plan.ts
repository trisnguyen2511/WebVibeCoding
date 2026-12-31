// Planning on top of the monthly salary: comparing two amounts, raises, a year, day and hour rates,
// the text summary and the share link. Nothing here knows a legal number: it only adds, subtracts
// and divides what fromGross / fromNet in ./salary return.
import { RULES, fromGross, fromNet, type Salary, type SalaryInput } from './salary'

export type Direction = 'gross' | 'net'

const money = (n: number) => `${n.toLocaleString('vi-VN')}đ`

/** One ordinary month for an amount typed in either direction. */
export function solve(direction: Direction, amount: number, input: SalaryInput): Salary {
  return direction === 'gross' ? fromGross(amount, input) : fromNet(amount, input)
}

// ── Two amounts side by side ─────────────────────────────────────

export interface Comparison {
  a: Salary
  b: Salary
  /** b minus a, per month. */
  gross: number
  net: number
  insurance: number
  tax: number
  employerCost: number
  /** Twelve ordinary months. */
  netYear: number
  grossYear: number
}

export function compare(a: Salary, b: Salary): Comparison {
  const net = b.net - a.net
  const gross = b.gross - a.gross
  return {
    a, b, gross, net,
    insurance: b.insurance - a.insurance,
    tax: b.tax - a.tax,
    employerCost: b.employerCost - a.employerCost,
    netYear: net * 12,
    grossYear: gross * 12,
  }
}

// ── Raises ───────────────────────────────────────────────────────

export const MAX_RAISE = 500

/** "10", "7,5", "+12.5%" → a percent with one decimal, above 0 and up to MAX_RAISE; anything else is null. */
export function parsePercent(text: string): number | null {
  const m = /^\+?(\d{1,3})(?:[.,](\d))?%?$/.exec(text.trim())
  if (!m) return null
  const tenths = Number(m[1]) * 10 + Number(m[2] ?? 0)
  return tenths > 0 && tenths <= MAX_RAISE * 10 ? tenths / 10 : null
}

/** The part a raise adds, rounded to the nearest đồng (half a đồng rounds up). */
export function raiseAmount(amount: number, percent: number): number {
  return Math.round((amount * Math.round(percent * 10)) / 1000)
}

export function raised(amount: number, percent: number): number {
  return amount + raiseAmount(amount, percent)
}

/** Share of a gross raise that reaches the pocket, in percent with one decimal; null when gross did not move. */
export function keptPercent(c: Pick<Comparison, 'gross' | 'net'>): number | null {
  return c.gross > 0 ? Math.round((c.net * 1000) / c.gross) / 10 : null
}

/** 80.5 → "80,5%", 80 → "80%". */
export function percentText(p: number): string {
  return `${p.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
}

// ── A year ───────────────────────────────────────────────────────

export interface Year {
  /** An ordinary month, no bonus. */
  month: Salary
  /** The one month the bonus is paid with the salary; null without a bonus. */
  bonusMonth: Salary | null
  /** What the bonus adds to that month's pay after tax. */
  bonusNet: number
  gross: number
  net: number
  tax: number
  insurance: number
  employerCost: number
}

/** Twelve months of the same gross salary; a bonus is paid in one of them, taxed the way fromGross taxes a bonus. */
export function yearPlan(gross: number, input: SalaryInput, bonus: number): Year {
  const month = fromGross(gross, { ...input, bonus: 0 })
  const bonusMonth = bonus > 0 ? fromGross(gross, { ...input, bonus }) : null
  const last = bonusMonth ?? month
  const sum = (pick: (s: Salary) => number) => pick(month) * 11 + pick(last)
  return {
    month, bonusMonth,
    bonusNet: last.net - month.net,
    gross: sum((s) => s.gross + s.bonus),
    net: sum((s) => s.net),
    tax: sum((s) => s.tax),
    insurance: sum((s) => s.insurance),
    employerCost: sum((s) => s.employerCost),
  }
}

// ── Per day, per hour ────────────────────────────────────────────

export const WORK_DAYS = [22, 26] as const
export type WorkDays = (typeof WORK_DAYS)[number]
export const HOURS_PER_DAY = 8

export interface Rates { days: number; hours: number; grossDay: number; netDay: number; grossHour: number; netHour: number }

/** A month's pay divided over its working days and hours, each rounded to the nearest đồng. */
export function rates(month: Pick<Salary, 'gross' | 'net'>, days: number, hoursPerDay: number = HOURS_PER_DAY): Rates {
  const hours = days * hoursPerDay
  const per = (n: number, by: number) => (by > 0 ? Math.round(n / by) : 0)
  return { days, hours, grossDay: per(month.gross, days), netDay: per(month.net, days), grossHour: per(month.gross, hours), netHour: per(month.net, hours) }
}

// ── Text summary ─────────────────────────────────────────────────

const REGION_NAMES = ['I', 'II', 'III', 'IV']

/** "thêm 3.215.000đ" / "ít hơn 3.215.000đ" / "không đổi". */
export function deltaText(n: number, more = 'thêm', less = 'ít hơn'): string {
  return n === 0 ? 'không đổi' : `${n > 0 ? more : less} ${money(Math.abs(n))}`
}

/** The sentence under the two columns: what the second amount changes per month and per year. */
export function comparisonSentence(direction: Direction, c: Comparison, label = 'Mức so sánh'): string {
  if (direction === 'gross') {
    if (c.net === 0) return `${label}: mỗi tháng thực nhận không đổi.`
    return `${label}: mỗi tháng thực nhận ${deltaText(c.net)}, cả năm ${deltaText(c.netYear)}.`
  }
  if (c.gross === 0) return `${label}: lương gross cần thoả thuận không đổi.`
  return `${label}: mỗi tháng cần gross ${deltaText(c.gross, 'cao hơn', 'thấp hơn')}, cả năm ${deltaText(c.grossYear, 'cao hơn', 'thấp hơn')}.`
}

/** "Tăng 10% gross là 3.000.000đ, thực nhận tăng 2.415.000đ, tức 80,5% phần tăng." */
export function raiseSentence(direction: Direction, percent: number, c: Comparison): string {
  const kept = keptPercent(c)
  if (direction === 'gross') {
    return `Tăng ${percentText(percent)} gross là ${money(c.gross)}, thực nhận tăng ${money(c.net)}${kept === null ? '' : `, tức ${percentText(kept)} phần tăng`}.`
  }
  return `Tăng ${percentText(percent)} net là ${money(c.net)}, gross phải tăng ${money(c.gross)}${kept === null ? '' : `: ${percentText(kept)} phần tăng gross về túi`}.`
}

export interface SummaryInput {
  direction: Direction
  result: Salary
  input: SalaryInput
  /** The second amount, already solved with the same settings and no bonus. */
  versus?: { comparison: Comparison; raise: number | null }
}

/** Plain text for a chat or an email. */
export function summaryText({ direction, result, input, versus }: SummaryInput): string {
  const lines = [
    `Lương gross: ${money(result.gross)}/tháng`,
    ...(result.bonus > 0 ? [`Thưởng trong tháng: ${money(result.bonus)}`] : []),
    `Bảo hiểm: −${money(result.insurance)} (BHXH ${money(result.social)}, BHYT ${money(result.health)}, BHTN ${money(result.unemployment)})`,
    `Thuế TNCN: −${money(result.tax)}`,
    `Thực nhận (net): ${money(result.net)}`,
    `Người phụ thuộc: ${input.dependents} · Vùng ${REGION_NAMES[input.region] ?? 'I'} · Quy định: ${input.rules.label}`,
  ]
  if (input.insured !== null) lines.push(`Lương đóng bảo hiểm: ${money(Math.min(input.insured, result.gross))}`)
  if (versus) {
    const { comparison: c, raise } = versus
    lines.push(
      '',
      `${raise === null ? 'Mức so sánh' : `Tăng ${percentText(raise)}`}: gross ${money(c.b.gross)}, net ${money(c.b.net)}${result.bonus > 0 ? ' (không tính thưởng)' : ''}`,
      comparisonSentence(direction, c, 'So với hiện tại'),
    )
    if (raise !== null) lines.push(raiseSentence(direction, raise, c))
  }
  lines.push('', 'Số tham khảo, tính theo từng tháng, chưa phải quyết toán thuế cuối năm.')
  return lines.join('\n')
}

// ── Share link ───────────────────────────────────────────────────

export interface LinkState {
  direction: Direction
  amount: number
  dependents: number
  /** 0–3. */
  region: number
  /** A `from` of RULES; null = whatever applies on the day the link is opened. */
  rulesFrom: string | null
  insured: number | null
  /** Bonus in the month, gross direction only. */
  bonus: number | null
  versus: number | null
  /** Raise in percent; wins over `versus`. */
  raise: number | null
  yearBonus: number | null
  days: WorkDays
}

const AMOUNT = /^\d{6,11}$/
const EXTRA = /^\d{1,11}$/

const extra = (text: string | null) => (text !== null && EXTRA.test(text) && Number(text) > 0 ? Number(text) : null)

/**
 * Reads `?gross=30000000` / `?net=25000000&npt=2` as before, plus what a shared link adds:
 * `vung` 1–4, `ky` (a rule set's first day), `bh`, `thuong`, `vs`, `tang`, `t13`, `ngay`.
 * A link is untrusted: anything that is not exactly the expected shape is dropped, and without a
 * valid main amount the whole link is ignored (null).
 */
export function readSalaryLink(search: string): LinkState | null {
  const q = new URLSearchParams(search)
  const net = q.get('net')
  const amount = net ?? q.get('gross')
  if (!amount || !AMOUNT.test(amount)) return null
  const direction: Direction = net ? 'net' : 'gross'
  const npt = Number(q.get('npt'))
  const vung = q.get('vung') ?? ''
  const ky = q.get('ky')
  const tang = q.get('tang')
  const raise = tang !== null && /^\d{1,3}(\.\d)?$/.test(tang) ? parsePercent(tang) : null
  return {
    direction,
    amount: Number(amount),
    dependents: Number.isInteger(npt) && npt > 0 && npt <= 20 ? npt : 0,
    region: /^[1-4]$/.test(vung) ? Number(vung) - 1 : 0,
    rulesFrom: ky !== null && RULES.some((r) => r.from === ky) ? ky : null,
    insured: extra(q.get('bh')),
    bonus: direction === 'gross' ? extra(q.get('thuong')) : null,
    versus: raise === null ? extra(q.get('vs')) : null,
    raise,
    yearBonus: extra(q.get('t13')),
    days: q.get('ngay') === '26' ? 26 : 22,
  }
}

/** The query string that reproduces a state, or null when the main amount cannot travel in a link. */
export function salaryQuery(state: LinkState): string | null {
  const whole = (n: number | null): n is number => n !== null && Number.isInteger(n) && n > 0 && EXTRA.test(String(n))
  if (!Number.isInteger(state.amount) || !AMOUNT.test(String(state.amount))) return null
  const q = new URLSearchParams()
  q.set(state.direction, String(state.amount))
  if (state.dependents > 0) q.set('npt', String(state.dependents))
  if (state.region > 0) q.set('vung', String(state.region + 1))
  if (state.rulesFrom) q.set('ky', state.rulesFrom)
  if (whole(state.insured)) q.set('bh', String(state.insured))
  if (state.direction === 'gross' && whole(state.bonus)) q.set('thuong', String(state.bonus))
  if (state.raise !== null) q.set('tang', String(state.raise))
  else if (whole(state.versus)) q.set('vs', String(state.versus))
  if (whole(state.yearBonus)) q.set('t13', String(state.yearBonus))
  if (state.days === 26) q.set('ngay', '26')
  return q.toString()
}
