import { HOLIDAYS_FROM, addWorkdays, isRestDay, isoToJd, jdToIso, publicHolidays, type Week } from '@/lib/date-time'
import { MAX_YEAR, fromJd, lunarMonthLabel, toJd, toLunar, weekday } from '@/lib/lunar'
import { NAME_MAX, WEEKDAYS, pad2, type Reminder } from '@/lib/lunar-events'

// Where to put annual leave so that it joins a public holiday to the weekends around it.
// Days are Julian day numbers, as everywhere else in the calendar code.

export const PLAN_FROM = HOLIDAYS_FROM
export const PLAN_TO = MAX_YEAR
export const MAX_BUDGET = 15
/**
 * The last year whose days around Tết and Quốc khánh `publicHolidays` takes from an announcement (see its comment).
 * Later years follow the same pattern and are only what to expect.
 */
export const ANNOUNCED_TO = 2027

export interface PaidDay {
  jd: number
  /** The holiday, also on the day given back for it. */
  name: string
  makeUp: boolean
}

/** One holiday as people take it: the paid days and the weekly rest days stuck to them. */
export interface HolidayPeriod {
  title: string
  days: PaidDay[]
  /** First and last day of the unbroken rest. */
  from: number
  to: number
  /** Tết and Giỗ Tổ follow the lunar calendar. */
  lunar: boolean
}

const MAKE_UP = 'Nghỉ bù '
const TITLES: Record<string, string> = {
  'Ngày Thống nhất 30/4': 'Lễ 30/4 – 1/5',
  'Quốc tế Lao động 1/5': 'Lễ 30/4 – 1/5',
  'Thương binh Liệt sĩ 27/7': 'Ngày Thương binh Liệt sĩ 27/7',
  'Quốc khánh': 'Quốc khánh 2/9',
}
const LUNAR = ['Tết Nguyên đán', 'Giỗ Tổ Hùng Vương']

const plannable = (year: number) => Number.isInteger(year) && year >= PLAN_FROM && year <= PLAN_TO

/** Every unbroken run of days off around `year`; runs cut by the edge of the window are left out. */
function restBlocks(year: number, week: Week): HolidayPeriod[] {
  const paid = new Map<number, PaidDay>()
  for (const y of [year - 1, year, year + 1]) {
    for (const h of publicHolidays(y, week)) {
      const makeUp = h.name.startsWith(MAKE_UP)
      if (!paid.has(h.jd)) paid.set(h.jd, { jd: h.jd, name: makeUp ? h.name.slice(MAKE_UP.length) : h.name, makeUp })
    }
  }
  const first = toJd({ d: 1, m: 1, y: year }) - 21
  const last = toJd({ d: 31, m: 12, y: year }) + 21
  const off = (jd: number) => paid.has(jd) || isRestDay(jd, week)
  const out: HolidayPeriod[] = []
  for (let jd = first; jd <= last; jd++) {
    if (!off(jd)) continue
    const from = jd
    while (jd < last && off(jd + 1)) jd++
    if (from === first || jd === last) continue
    const days: PaidDay[] = []
    for (let d = from; d <= jd; d++) { const p = paid.get(d); if (p) days.push(p) }
    const names: string[] = []
    for (const d of days) {
      const other = fromJd(d.jd).y !== year ? ` ${fromJd(d.jd).y}` : ''
      const title = (TITLES[d.name] ?? d.name) + other
      if (!names.includes(title)) names.push(title)
    }
    out.push({ title: names.join(' + '), days, from, to: jd, lunar: days.some((d) => LUNAR.includes(d.name)) })
  }
  return out
}

/** The holidays of a year, in order. Empty outside the years the app knows. */
export function holidayPeriods(year: number, week: Week): HolidayPeriod[] {
  if (!plannable(year)) return []
  return restBlocks(year, week).filter((b) => b.days.some((d) => fromJd(d.jd).y === year))
}

/** Whether the days of this holiday in `year` are only what to expect, not yet an announcement. */
export const isProvisional = (p: HolidayPeriod, year: number): boolean =>
  year > ANNOUNCED_TO && p.days.some((d) => d.name === 'Tết Nguyên đán' || d.name === 'Quốc khánh')

/** The holiday going on, or else the next one, seen from `today`. */
export function nextHoliday(today: number, week: Week): HolidayPeriod | null {
  const y = fromJd(today).y
  for (const year of [y, y + 1]) {
    const hit = holidayPeriods(year, week).find((p) => p.days[p.days.length - 1].jd >= today)
    if (hit) return hit
  }
  return null
}

// ── Where to put leave ───────────────────────────────────────────

export interface Bridge {
  /** Days to ask for: working days of the planned year, in order. */
  leave: number[]
  /** First and last day off in a row once they are taken. */
  from: number
  to: number
  length: number
  /** The longest rest inside that stretch with no leave at all. */
  base: number
  /** Holidays inside it. */
  periods: HolidayPeriod[]
}

/** Days the longest rest grows by. */
export const gainOf = (b: Bridge): number => b.length - b.base
/** The same for each day of leave: the higher, the better the deal. */
export const ratioOf = (b: Bridge): number => gainOf(b) / b.leave.length

const clamp = (budget: number) => (Number.isFinite(budget) ? Math.max(0, Math.min(MAX_BUDGET, Math.floor(budget))) : 0)
/** Best deal first; of two equal deals the one that costs fewer days, then the earlier one. */
const byDeal = (a: Bridge, b: Bridge) => ratioOf(b) - ratioOf(a) || a.leave.length - b.leave.length || b.length - a.length || a.from - b.from

/**
 * Every way to join a holiday of `year` to the days off around it with at most `budget` days of leave.
 * A stretch always starts and ends on a day that is off anyway, so no leave day is left hanging at an end.
 * Leave is only ever placed inside `year`, and after the day `after` when one is given (today, so that nothing
 * already gone is offered); the stretch itself may begin in December before or run into January after.
 */
function candidates(year: number, week: Week, budget: number, after = 0): Bridge[] {
  const max = clamp(budget)
  if (!plannable(year) || max === 0) return []
  const blocks = restBlocks(year, week)
  const jan1 = toJd({ d: 1, m: 1, y: year })
  const dec31 = toJd({ d: 31, m: 12, y: year })
  const out: Bridge[] = []
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].to + 1 < jan1 || blocks[i].to + 1 <= after) continue
    const leave: number[] = []
    for (let j = i + 1; j < blocks.length; j++) {
      for (let jd = blocks[j - 1].to + 1; jd < blocks[j].from; jd++) leave.push(jd)
      if (leave.length > max || leave[leave.length - 1] > dec31) break
      const inside = blocks.slice(i, j + 1)
      const periods = inside.filter((b) => b.days.length > 0)
      if (periods.length === 0) continue
      const [from, to] = [blocks[i].from, blocks[j].to]
      out.push({ leave: [...leave], from, to, length: to - from + 1, base: Math.max(...inside.map((b) => b.to - b.from + 1)), periods })
    }
  }
  return out
}

/** All of them, best deal first. */
export function bridges(year: number, week: Week, budget: number, after = 0): Bridge[] {
  return candidates(year, week, budget, after).sort(byDeal)
}

export interface PeriodAdvice {
  period: HolidayPeriod
  /** Best deal first. */
  options: Bridge[]
  /** Leave days the cheapest bridge takes, when the budget is too small for any. */
  need: number | null
}

/**
 * For each holiday that leave can still reach: the ways to stretch it, best first, at most `limit` each. Holidays
 * come in order of their best deal (the longer break first when equal), those out of reach of the budget last.
 * January 1st of the next year is one of them, since December leave reaches it.
 */
export function adviceByPeriod(year: number, week: Week, budget: number, after = 0, limit = 3): PeriodAdvice[] {
  const all = candidates(year, week, MAX_BUDGET, after)
  const max = clamp(budget)
  const periods: HolidayPeriod[] = []
  for (const b of all) for (const p of b.periods) if (!periods.some((x) => x.from === p.from)) periods.push(p)
  const advice = periods.map((period): PeriodAdvice => {
    const mine = all.filter((b) => b.periods.some((p) => p.from === period.from))
    const options = mine.filter((b) => b.leave.length <= max).sort(byDeal).slice(0, Math.max(1, limit))
    return { period, options, need: options.length > 0 ? null : Math.min(...mine.map((b) => b.leave.length)) }
  })
  return advice.sort((a, b) => {
    if (a.options.length === 0 || b.options.length === 0) return (b.options.length ? 1 : 0) - (a.options.length ? 1 : 0) || a.period.from - b.period.from
    // Between two holidays an equal deal goes to the longer break.
    const [x, y] = [a.options[0], b.options[0]]
    return ratioOf(y) - ratioOf(x) || y.length - x.length || x.from - y.from
  })
}

export interface Plan {
  /** In order through the year; never two that touch. */
  breaks: Bridge[]
  used: number
  /** Leave days no bridge could use. */
  spare: number
  /** Days off in a row over all breaks. */
  daysOff: number
  gained: number
}

interface Best { gained: number; used: number; daysOff: number; pick: number; then: Best | null }
const NONE: Best = { gained: 0, used: 0, daysOff: 0, pick: -1, then: null }

/**
 * The set of breaks that makes the rests of the year grow the most for `budget` days of leave. Among equal ones,
 * the plan that spends fewer days, then the one with more days off, then the one that starts earlier.
 */
export function bestPlan(year: number, week: Week, budget: number, after = 0): Plan {
  const max = clamp(budget)
  const list = candidates(year, week, max, after).sort((a, b) => a.from - b.from || a.to - b.to)
  // best[i][b]: the best that candidates from i on can do with b days.
  const best: Best[][] = Array.from({ length: list.length + 1 }, () => Array.from({ length: max + 1 }, () => NONE))
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i]
    let next = i + 1
    while (next < list.length && list[next].from <= c.to) next++
    for (let b = 0; b <= max; b++) {
      const skip = best[i + 1][b]
      best[i][b] = skip
      if (c.leave.length > b) continue
      const rest = best[next][b - c.leave.length]
      const take: Best = { gained: rest.gained + gainOf(c), used: rest.used + c.leave.length, daysOff: rest.daysOff + c.length, pick: i, then: rest }
      // On a full tie the earlier break wins: it is the one to ask for first.
      if ((take.gained - skip.gained || skip.used - take.used || take.daysOff - skip.daysOff) >= 0) best[i][b] = take
    }
  }
  const breaks: Bridge[] = []
  const top = list.length > 0 ? best[0][max] : NONE
  for (let at: Best | null = top; at && at.pick >= 0; at = at.then) breaks.push(list[at.pick])
  return { breaks, used: top.used, spare: max - top.used, daysOff: top.daysOff, gained: top.gained }
}

// ── Words ────────────────────────────────────────────────────────

const dm = (jd: number) => { const s = fromJd(jd); return `${pad2(s.d)}/${pad2(s.m)}` }

/** "26/07", "11–12/02", "30/08–01/09" */
export function rangeLabel(from: number, to: number): string {
  if (from === to) return dm(from)
  return fromJd(from).m === fromJd(to).m ? `${pad2(fromJd(from).d)}–${dm(to)}` : `${dm(from)}–${dm(to)}`
}

/** Days next to each other, as [first, last] pairs. */
export function runs(days: number[]): [number, number][] {
  const out: [number, number][] = []
  for (const jd of [...days].sort((a, b) => a - b)) {
    const last = out[out.length - 1]
    if (last && jd <= last[1] + 1) last[1] = jd
    else out.push([jd, jd])
  }
  return out
}

/** "11–12/02", "01–03/02 và 11–12/02" */
export const leaveLabel = (leave: number[]): string => runs(leave).map(([a, b]) => rangeLabel(a, b)).join(' và ')

/** "Thứ Năm 04/02" */
export const dayLabel = (jd: number): string => `${WEEKDAYS[weekday(jd)]} ${dm(jd)}`

/**
 * A line to send to a manager: "Em xin nghỉ phép 2 ngày 11/02 và 12/02/2027, Thứ Hai 15/02 em đi làm lại ạ."
 * Empty when there is nothing to ask for.
 */
export function leaveMessage(leave: number[], week: Week): string {
  const parts = runs(leave)
  if (parts.length === 0) return ''
  const count = parts.reduce((n, [a, b]) => n + b - a + 1, 0)
  // The year is written once, at the end, unless the days are in two different years.
  const year = new Set(parts.flat().map((jd) => fromJd(jd).y)).size === 1 ? fromJd(parts[0][0]).y : 0
  const day = (jd: number) => (year ? dm(jd) : `${dm(jd)}/${fromJd(jd).y}`)
  const [a, b] = parts[0]
  const when = parts.length > 1 ? `: ${parts.map(([x, y]) => (x === y ? day(x) : `${day(x)}–${day(y)}`)).join(parts.length === 2 ? ' và ' : ', ')}`
    : a === b ? ` ${day(a)}` : b === a + 1 ? ` ${day(a)} và ${day(b)}` : ` từ ${day(a)} đến ${day(b)}`
  const back = addWorkdays(parts[parts.length - 1][1], 1, week)
  const backYear = year && fromJd(back).y === year ? '' : `/${fromJd(back).y}`
  return `Em xin nghỉ phép ${count} ngày${when}${year ? `/${year}` : ''}, ${dayLabel(back)}${backYear} em đi làm lại ạ.`
}

/** The whole year's plan as one message, a line for each break. */
export function planMessage(plan: Plan, year: number, week: Week): string {
  if (plan.breaks.length === 0) return ''
  if (plan.breaks.length === 1) return leaveMessage(plan.breaks[0].leave, week)
  const lines = plan.breaks.map((b) => `- ${leaveLabel(b.leave)} (${b.leave.length} ngày), đi làm lại ${dayLabel(addWorkdays(b.leave[b.leave.length - 1], 1, week))}`)
  return [`Em xin đăng ký nghỉ phép năm ${year}, tổng ${plan.used} ngày:`, ...lines, 'Em cảm ơn ạ.'].join('\n')
}

/** A one-off day to remember on the first day of leave. */
export function leaveReminder(b: Bridge): Omit<Reminder, 'id'> {
  const s = fromJd(b.leave[0])
  return { name: `Nghỉ phép ${leaveLabel(b.leave)} · nghỉ liền ${b.length} ngày`.slice(0, NAME_MAX), d: s.d, m: s.m, y: s.y, lunar: false }
}

const lunarDay = (jd: number) => {
  const l = toLunar(fromJd(jd))
  return `${l.d <= 10 ? 'mùng ' : ''}${l.d} ${lunarMonthLabel(l.m, l.leap).replace('Tháng', 'tháng')}`
}

/** "28 tháng Chạp – mùng 3 tháng Giêng" for Tết and Giỗ Tổ; empty for the holidays of the solar calendar. */
export function lunarNote(p: HolidayPeriod): string {
  const days = p.days.filter((d) => LUNAR.includes(d.name) && !d.makeUp)
  if (days.length === 0) return ''
  const [first, last] = [days[0].jd, days[days.length - 1].jd]
  return first === last ? lunarDay(first) : `${lunarDay(first)} – ${lunarDay(last)}`
}

/** What the days of a holiday are made of: "Lễ 04–08/02 · nghỉ bù 09/02, 10/02", "Lễ 16–20/02 · 4 ngày cuối tuần". */
export function makeupNote(p: HolidayPeriod): string {
  const official = runs(p.days.filter((d) => !d.makeUp).map((d) => d.jd)).map(([a, b]) => rangeLabel(a, b)).join(', ')
  const back = p.days.filter((d) => d.makeUp).map((d) => dm(d.jd)).join(', ')
  const paid = new Set(p.days.map((d) => d.jd))
  let weekly = 0
  for (let jd = p.from; jd <= p.to; jd++) if (!paid.has(jd)) weekly++
  return [`Lễ ${official}`, back && `nghỉ bù ${back}`, weekly > 0 && `${weekly} ngày nghỉ hằng tuần`].filter(Boolean).join(' · ')
}

/** What the month grid writes under a day. */
export interface DayTag {
  /** "Lễ", "Bù" or "Phép". */
  text: string
  name: string
  leave: boolean
}

/**
 * Paid days of the years around `year` and the leave days picked from a suggestion, by day. A picked day that is
 * off anyway (the week changed since) is not marked.
 */
export function dayTags(year: number, week: Week, picked: string[]): Map<number, DayTag> {
  const map = new Map<number, DayTag>()
  for (const y of [year - 1, year, year + 1]) {
    for (const h of publicHolidays(y, week)) {
      if (!map.has(h.jd)) map.set(h.jd, h.name.startsWith(MAKE_UP) ? { text: 'Bù', name: h.name, leave: false } : { text: 'Lễ', name: 'Nghỉ lễ', leave: false })
    }
  }
  for (const iso of picked) {
    const jd = isoToJd(iso)
    if (jd !== null && !map.has(jd) && !isRestDay(jd, week)) map.set(jd, { text: 'Phép', name: 'Ngày phép gợi ý', leave: true })
  }
  return map
}

/** Paid days next to each other as one all-day event each, for the calendar file. */
export function holidayEvents(year: number, week: Week): { from: number; to: number; name: string }[] {
  const out: { from: number; to: number; name: string }[] = []
  for (const p of holidayPeriods(year, week)) {
    for (const [from, to] of runs(p.days.map((d) => d.jd))) {
      const days = p.days.filter((d) => d.jd >= from && d.jd <= to)
      const names = days.map((d) => d.name).filter((n, i, all) => all.indexOf(n) === i)
      out.push({ from, to, name: `${days.every((d) => d.makeUp) ? 'Nghỉ bù' : 'Nghỉ lễ'} ${names.join(', ')}` })
    }
  }
  return out
}

// ── What the page keeps ──────────────────────────────────────────

export const LEAVE_KEY = 'wv-lunar-leave'

export interface LeaveState {
  budget: number
  week: Week
  /** Leave days shown on the month grid, as ISO dates. */
  picked: string[]
  /** Put the public holidays in the exported calendar file. */
  holidaysInFile: boolean
}

export const DEFAULT_LEAVE: LeaveState = { budget: 2, week: 'sat-sun', picked: [], holidaysInFile: true }

/** Rebuilds saved data field by field; anything unusable falls back to the default. */
export function sanitizeLeave(raw: unknown): LeaveState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...DEFAULT_LEAVE }
  const { budget, week, picked, holidaysInFile } = raw as Record<string, unknown>
  const days = Array.isArray(picked) ? (picked as unknown[]).filter((d): d is string => typeof d === 'string' && isoToJd(d) !== null) : []
  return {
    budget: typeof budget === 'number' && Number.isInteger(budget) && budget >= 1 && budget <= MAX_BUDGET ? budget : DEFAULT_LEAVE.budget,
    week: week === 'sun' ? 'sun' : 'sat-sun',
    picked: days.filter((d, i) => days.indexOf(d) === i).sort().slice(0, MAX_BUDGET),
    holidaysInFile: typeof holidaysInFile === 'boolean' ? holidaysInFile : DEFAULT_LEAVE.holidaysInFile,
  }
}

export function loadLeave(): LeaveState {
  try { return sanitizeLeave(JSON.parse(localStorage.getItem(LEAVE_KEY) ?? 'null')) } catch { return { ...DEFAULT_LEAVE } }
}

export const toIsoDays = (days: number[]): string[] => days.map(jdToIso)
