import { wallIn, wallToMs } from './zones'

// Cron expressions: read them, say them in Vietnamese, and work out when they fire next.
// Standard 5 fields, or 6 with a leading seconds field (Spring / Quartz style).

export type FieldId = 'sec' | 'min' | 'hour' | 'dom' | 'month' | 'dow'

export interface FieldSpec { id: FieldId; label: string; min: number; max: number; allowed: string }

export const FIELD_SPECS: Record<FieldId, FieldSpec> = {
  sec: { id: 'sec', label: 'Giây', min: 0, max: 59, allowed: '0–59' },
  min: { id: 'min', label: 'Phút', min: 0, max: 59, allowed: '0–59' },
  hour: { id: 'hour', label: 'Giờ', min: 0, max: 23, allowed: '0–23' },
  dom: { id: 'dom', label: 'Ngày', min: 1, max: 31, allowed: '1–31' },
  month: { id: 'month', label: 'Tháng', min: 1, max: 12, allowed: '1–12 hoặc JAN–DEC' },
  dow: { id: 'dow', label: 'Thứ', min: 0, max: 7, allowed: '0–7 (0 và 7 là Chủ nhật) hoặc SUN–SAT' },
}

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const DOW_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
export const WEEKDAYS_VI = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy']

/** One comma-separated piece of a field. */
export interface Part { kind: 'any' | 'value' | 'range' | 'step'; from: number; to: number; step: number }

export interface CronField {
  id: FieldId
  raw: string
  parts: Part[]
  /** Every value the field allows, ascending, no repeats (Sunday is always 0). */
  values: number[]
  /** The field starts with `*` or is `?`: it does not restrict the day by itself. */
  star: boolean
}

export interface Cron {
  /** The expression with single spaces, shortcuts expanded. */
  text: string
  hasSeconds: boolean
  sec: CronField
  min: CronField
  hour: CronField
  dom: CronField
  month: CronField
  dow: CronField
}

export interface CronError { field: FieldId | null; message: string }
export type ParseResult = { ok: true; cron: Cron } | { ok: false; error: CronError }

export const SHORTCUTS: Record<string, string> = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
}

class Refused { constructor(public message: string) {} }

function number(text: string, spec: FieldSpec): number {
  const upper = text.toUpperCase()
  if (spec.id === 'month' && MONTH_NAMES.includes(upper)) return MONTH_NAMES.indexOf(upper) + 1
  if (spec.id === 'dow' && DOW_NAMES.includes(upper)) return DOW_NAMES.indexOf(upper)
  if (!/^\d{1,4}$/.test(text)) throw new Refused(`“${text}” không phải giá trị hợp lệ. Được phép: ${spec.allowed}.`)
  const n = Number(text)
  if (n < spec.min || n > spec.max) throw new Refused(`${n} nằm ngoài khoảng cho phép. Được phép: ${spec.allowed}.`)
  return n
}

function parsePart(text: string, spec: FieldSpec): Part {
  if (text === '') throw new Refused('Có dấu phẩy thừa: giữa hai dấu phẩy phải có một giá trị.')
  // Quartz extras are refused by name rather than half-read. Month and weekday names are set aside first (WED has a W).
  const bare = text.toUpperCase().replace(/[A-Z]{3}/g, (w) => (MONTH_NAMES.indexOf(w) >= 0 || DOW_NAMES.indexOf(w) >= 0 ? '' : w))
  const extra0 = /[LW#]/.exec(bare)
  if (extra0) {
    const what = extra0[0] === 'L' ? '“L” (ngày cuối)' : extra0[0] === 'W' ? '“W” (ngày làm việc gần nhất)' : '“#” (thứ N trong tháng)'
    throw new Refused(`Chưa hỗ trợ ${what} của Quartz. Công cụ không đoán thay bạn, nên dừng ở đây.`)
  }
  const [body, stepText, extra] = text.split('/')
  if (extra !== undefined) throw new Refused(`“${text}” có hơn một dấu “/”.`)
  let step = 1
  if (stepText !== undefined) {
    if (!/^\d{1,4}$/.test(stepText) || Number(stepText) === 0) throw new Refused(`Bước nhảy “/${stepText}” phải là số nguyên từ 1 trở lên.`)
    step = Number(stepText)
    if (step > spec.max) throw new Refused(`Bước nhảy /${step} lớn hơn cả khoảng ${spec.allowed}.`)
  }
  if (body === '*' || body === '?') {
    if (body === '?' && spec.id !== 'dom' && spec.id !== 'dow') throw new Refused('“?” chỉ dùng được ở ô Ngày và ô Thứ.')
    if (body === '?' && stepText !== undefined) throw new Refused('“?” không đi kèm bước nhảy.')
    const max = spec.id === 'dow' ? 6 : spec.max
    return stepText === undefined ? { kind: 'any', from: spec.min, to: max, step: 1 } : { kind: 'step', from: spec.min, to: max, step }
  }
  const dash = body.indexOf('-', 1)
  if (dash > 0) {
    const from = number(body.slice(0, dash), spec)
    const to = number(body.slice(dash + 1), spec)
    if (from > to) throw new Refused(`Khoảng “${body}” bị ngược: số đầu phải nhỏ hơn hoặc bằng số cuối.`)
    return { kind: stepText === undefined ? 'range' : 'step', from, to, step }
  }
  const from = number(body, spec)
  // "5/15" = from 5 to the end, every 15.
  if (stepText !== undefined) return { kind: 'step', from, to: spec.id === 'dow' ? 6 : spec.max, step }
  return { kind: 'value', from, to: from, step: 1 }
}

function parseField(raw: string, id: FieldId): CronField {
  const spec = FIELD_SPECS[id]
  const parts = raw.split(',').map((p) => parsePart(p, spec))
  if (parts.length > 1 && parts.some((p) => p.kind === 'any')) throw new Refused('“*” đã là tất cả, không ghép thêm giá trị khác bằng dấu phẩy.')
  const set = new Set<number>()
  for (const p of parts) for (let v = p.from; v <= p.to; v += p.step) set.add(id === 'dow' && v === 7 ? 0 : v)
  return { id, raw, parts, values: Array.from(set).sort((a, b) => a - b), star: raw.charAt(0) === '*' || raw === '?' }
}

/** Reads an expression. Never guesses: anything it cannot read exactly is refused with the reason. */
export function parseCron(input: string): ParseResult {
  const trimmed = input.trim()
  if (!trimmed) return { ok: false, error: { field: null, message: 'Nhập một biểu thức cron, ví dụ 30 8 * * 1-5.' } }
  let words = trimmed.split(/\s+/)
  if (words[0].charAt(0) === '@') {
    const expanded = SHORTCUTS[words[0].toLowerCase()]
    if (words.length > 1 || !expanded) {
      const hint = words[0].toLowerCase() === '@reboot' ? '@reboot chạy khi máy khởi động, không theo giờ nên không tính được.' : `Không có lối tắt “${words[0]}”. Dùng được: @hourly, @daily, @weekly, @monthly, @yearly.`
      return { ok: false, error: { field: null, message: hint } }
    }
    words = expanded.split(' ')
  }
  if (words.length < 5) return { ok: false, error: { field: null, message: `Mới có ${words.length} ô, cần 5 ô (phút giờ ngày tháng thứ) hoặc 6 ô (thêm giây ở đầu).` } }
  if (words.length === 7) return { ok: false, error: { field: null, message: 'Có 7 ô: ô năm của Quartz chưa được hỗ trợ. Bỏ ô cuối đi để xem lịch chạy.' } }
  if (words.length > 7) return { ok: false, error: { field: null, message: `Có ${words.length} ô, nhiều quá: cron chỉ có 5 ô, hoặc 6 ô khi có giây ở đầu.` } }
  const hasSeconds = words.length === 6
  const ids: FieldId[] = hasSeconds ? ['sec', 'min', 'hour', 'dom', 'month', 'dow'] : ['min', 'hour', 'dom', 'month', 'dow']
  const fields: Partial<Record<FieldId, CronField>> = {}
  for (let i = 0; i < ids.length; i++) {
    try {
      fields[ids[i]] = parseField(words[i], ids[i])
    } catch (e) {
      if (e instanceof Refused) return { ok: false, error: { field: ids[i], message: `Ô ${FIELD_SPECS[ids[i]].label.toLowerCase()} “${words[i]}”: ${e.message}` } }
      throw e
    }
  }
  const { min, hour, dom, month, dow } = fields
  if (!min || !hour || !dom || !month || !dow) return { ok: false, error: { field: null, message: 'Không đọc được biểu thức.' } }
  return { ok: true, cron: { text: words.join(' '), hasSeconds, sec: fields.sec ?? parseField('0', 'sec'), min, hour, dom, month, dow } }
}

// ---------- Saying it in Vietnamese ----------

const two = (n: number) => String(n).padStart(2, '0')

function list(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} và ${items[items.length - 1]}`
}

const NOUN: Record<FieldId, string> = { sec: 'giây', min: 'phút', hour: 'giờ', dom: 'ngày', month: 'tháng', dow: 'thứ' }

function label(id: FieldId, v: number): string {
  if (id === 'dow') return WEEKDAYS_VI[v % 7]
  if (id === 'hour') return `${v} giờ`
  return `${NOUN[id]} ${v}`
}

const isWholeStep = (p: Part, id: FieldId) => p.kind === 'step' && p.from === FIELD_SPECS[id].min && p.to === (id === 'dow' ? 6 : FIELD_SPECS[id].max)

function partText(p: Part, id: FieldId): string {
  if (p.kind === 'any') return id === 'dow' ? 'mọi thứ trong tuần' : `mọi ${NOUN[id]}`
  if (p.kind === 'value') return label(id, p.from)
  if (p.kind === 'range') return `từ ${label(id, p.from)} đến ${label(id, p.to)}`
  const unit = id === 'dow' ? 'ngày' : NOUN[id]
  if (isWholeStep(p, id)) return `cứ ${p.step} ${unit} một lần`
  return `từ ${label(id, p.from)} đến ${label(id, p.to)}, cách nhau ${p.step} ${unit}`
}

/** What one field means, for the breakdown table. */
export function describeField(f: CronField): string {
  const text = list(f.parts.map((p) => partText(p, f.id)))
  const stepped = f.parts.some((p) => p.kind === 'step')
  if (!stepped || f.values.length > 12) return text
  const shown = f.values.map((v) => (f.id === 'dow' ? WEEKDAYS_VI[v] : String(v))).join(', ')
  return `${text} (${shown})`
}

const single = (f: CronField) => f.parts.length === 1 && f.parts[0].kind === 'value'
const any = (f: CronField) => f.parts.length === 1 && f.parts[0].kind === 'any'
const wholeStep = (f: CronField) => (f.parts.length === 1 && isWholeStep(f.parts[0], f.id) ? f.parts[0].step : 0)
const plain = (f: CronField) => f.parts.every((p) => p.kind === 'value')
const oneRange = (f: CronField) => (f.parts.length === 1 && f.parts[0].kind === 'range' ? f.parts[0] : null)

function hourWindow(hour: CronField): string {
  if (any(hour)) return ''
  const step = wholeStep(hour)
  if (step) return `cứ ${step} giờ một lần`
  const range = oneRange(hour)
  if (range) return `trong khoảng ${two(range.from)}:00–${two(range.to)}:59`
  if (single(hour)) return `trong khoảng ${two(hour.values[0])}:00–${two(hour.values[0])}:59`
  return `trong các giờ ${list(hour.values.map(String))}`
}

function clockPhrase(c: Cron): string {
  const { min, hour } = c
  const s = c.hasSeconds && single(c.sec) && c.sec.values[0] !== 0 ? `:${two(c.sec.values[0])}` : ''
  if (plain(min) && plain(hour) && min.values.length * hour.values.length <= 6) {
    const times: string[] = []
    for (const h of hour.values) for (const m of min.values) times.push(`${two(h)}:${two(m)}${s}`)
    return `Lúc ${list(times)}`
  }
  const window = hourWindow(hour)
  const tail = window ? `, ${window}` : ''
  if (any(min)) return `Mỗi phút${tail}`
  const minStep = wholeStep(min)
  if (minStep) return `Mỗi ${minStep} phút${tail}`
  if (single(min)) {
    const m = min.values[0]
    const at = m === 0 ? '' : `, vào phút ${two(m)}`
    if (any(hour)) return m === 0 ? 'Mỗi giờ, đúng phút 00' : `Mỗi giờ${at}`
    const hourStep = wholeStep(hour)
    if (hourStep) return `Mỗi ${hourStep} giờ${m === 0 ? ', đúng phút 00' : at}`
    const range = oneRange(hour)
    if (range) return `Mỗi giờ, từ ${two(range.from)}:${two(m)} đến ${two(range.to)}:${two(m)}`
    return `Vào phút ${two(m)}, ${window}`
  }
  return `Vào các phút ${list(min.values.map(two))}${any(hour) ? ' của mỗi giờ' : tail}`
}

function timePhrase(c: Cron): string {
  if (!c.hasSeconds || single(c.sec)) return clockPhrase(c)
  const step = wholeStep(c.sec)
  const sec = any(c.sec) ? 'Mỗi giây' : step ? `Mỗi ${step} giây` : `Vào các giây ${list(c.sec.values.map(two))}`
  if (any(c.min) && any(c.hour)) return sec
  const clock = clockPhrase(c)
  return `${sec}, ${clock.charAt(0).toLowerCase()}${clock.slice(1)}`
}

function dowPhrase(dow: CronField): string {
  if (single(dow)) return `mỗi ${WEEKDAYS_VI[dow.values[0]]}`
  return list(dow.parts.map((p) => partText(p, 'dow')))
}

function monthPhrase(month: CronField): string {
  if (plain(month)) return `tháng ${list(month.values.map(String))}`
  return list(month.parts.map((p) => partText(p, 'month')))
}

function domPhrase(dom: CronField, month: CronField): string {
  const days = plain(dom) ? `ngày ${list(dom.values.map(String))}` : list(dom.parts.map((p) => partText(p, 'dom')))
  if (any(month)) return `${days} hàng tháng`
  return plain(month) ? `${days} ${monthPhrase(month)}` : `${days}, ${monthPhrase(month)}`
}

/** True when the day-of-month OR day-of-week rule applies: both fields are restricted. */
export const usesOrRule = (c: Cron) => !c.dom.star && !c.dow.star

function dayPhrase(c: Cron): string {
  const { dom, month, dow } = c
  const domFree = any(dom)
  const dowFree = any(dow)
  if (domFree && dowFree) return any(month) ? '' : `mỗi ngày trong ${monthPhrase(month)}`
  if (domFree) return any(month) ? dowPhrase(dow) : `${dowPhrase(dow)}, trong ${monthPhrase(month)}`
  if (dowFree) return domPhrase(dom, month)
  if (usesOrRule(c)) return `${domPhrase(dom, month)}, hoặc ${dowPhrase(dow)}`
  return `${domPhrase(dom, month)}, và chỉ khi ngày đó là ${list(dow.values.map((v) => WEEKDAYS_VI[v]))}`
}

/** The whole schedule as one sentence: "Lúc 08:30, từ thứ Hai đến thứ Sáu". */
export function describeCron(c: Cron): string {
  const time = timePhrase(c)
  const day = dayPhrase(c)
  if (!day) return time.indexOf('Lúc ') === 0 ? `${time} mỗi ngày` : time
  return `${time}, ${day}`
}

// ---------- When it fires ----------

export interface CronWall { y: number; m: number; d: number; h: number; min: number; s: number }

/** How far ahead a schedule is searched before it is declared dead. Leap days are at most 8 years apart. */
export const SEARCH_YEARS = 12

const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

function dayMatches(c: Cron, y: number, m: number, d: number): boolean {
  const dom = c.dom.values.indexOf(d) >= 0
  const dow = c.dow.values.indexOf(new Date(Date.UTC(y, m - 1, d)).getUTCDay()) >= 0
  // Classic cron: when both day fields are restricted, either one is enough.
  return usesOrRule(c) ? dom || dow : dom && dow
}

/** First time of day at or after h:min:s that the schedule allows, or null when the day has none left. */
function timeFrom(c: Cron, h: number, min: number, s: number): { h: number; min: number; s: number } | null {
  for (const hh of c.hour.values) {
    if (hh < h) continue
    for (const mm of c.min.values) {
      if (hh === h && mm < min) continue
      for (const ss of c.sec.values) {
        if (hh === h && mm === min && ss < s) continue
        return { h: hh, min: mm, s: ss }
      }
    }
  }
  return null
}

/**
 * The next `count` wall-clock times strictly after `after`. Pure calendar arithmetic, no time zone.
 * Stops after SEARCH_YEARS: fewer results (or none) means the schedule runs out or never fires.
 */
export function nextWalls(c: Cron, after: CronWall, count: number): CronWall[] {
  const out: CronWall[] = []
  let { y, m, d } = after
  // Strictly after: start one tick later on the first day.
  let h = after.h
  let min = c.hasSeconds ? after.min : after.min + 1
  let s = c.hasSeconds ? after.s + 1 : 0
  const lastYear = after.y + SEARCH_YEARS
  while (out.length < count && y <= lastYear) {
    if (c.month.values.indexOf(m) < 0) { m++; d = 1; h = 0; min = 0; s = 0 }
    else if (d > daysIn(y, m)) { m++; d = 1 }
    else if (!dayMatches(c, y, m, d)) { d++; h = 0; min = 0; s = 0 }
    else {
      const t = timeFrom(c, h, min, s)
      if (t) {
        out.push({ y, m, d, h: t.h, min: t.min, s: t.s })
        h = t.h; min = t.min; s = t.s + 1
        if (!c.hasSeconds) { min++; s = 0 }
      } else { d++; h = 0; min = 0; s = 0 }
    }
    if (m > 12) { m = 1; y++ }
  }
  return out
}

/** The next runs as instants, with the schedule read on the wall clock of `zone`. */
export function nextRuns(c: Cron, afterMs: number, count: number, zone: string): number[] {
  const w = wallIn(afterMs, zone)
  const start: CronWall = { ...w, s: Math.floor(afterMs / 1000) % 60 }
  const out: number[] = []
  // A clock change can map two wall times to one instant, or put one before `afterMs`: ask for a few spare.
  for (const wall of nextWalls(c, start, count + 4)) {
    const ms = wallToMs(wall, zone) + wall.s * 1000
    if (ms > afterMs && (out.length === 0 || ms > out[out.length - 1])) out.push(ms)
    if (out.length === count) break
  }
  return out
}

// ---------- Building one ----------

export interface Preset { label: string; expr: string }

export const PRESETS: Preset[] = [
  { label: 'Mỗi phút', expr: '* * * * *' },
  { label: 'Mỗi 5 phút', expr: '*/5 * * * *' },
  { label: 'Mỗi 15 phút', expr: '*/15 * * * *' },
  { label: 'Mỗi giờ', expr: '0 * * * *' },
  { label: 'Hằng ngày 00:00', expr: '0 0 * * *' },
  { label: 'Ngày làm việc 08:30', expr: '30 8 * * 1-5' },
  { label: 'Giờ hành chính', expr: '0 9-17 * * 1-5' },
  { label: 'Chủ nhật 02:00', expr: '0 2 * * 0' },
  { label: 'Đầu tháng', expr: '0 0 1 * *' },
  { label: 'Đầu quý', expr: '0 0 1 1,4,7,10 *' },
  { label: 'Có giây: mỗi 10 giây', expr: '*/10 * * * * *' },
]

/** Days as cron writes them: [1,2,3,4,5] → "1-5", [1,3,5] → "1,3,5", none or all seven → "*". */
export function weekdayField(days: number[]): string {
  const set = Array.from(new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort((a, b) => a - b)
  if (set.length === 0 || set.length === 7) return '*'
  const runs: string[] = []
  for (let i = 0; i < set.length; i++) {
    let end = i
    while (end + 1 < set.length && set[end + 1] === set[end] + 1) end++
    runs.push(end - i >= 2 ? `${set[i]}-${set[end]}` : set.slice(i, end + 1).join(','))
    i = end
  }
  return runs.join(',')
}

/** "HH:MM" on the chosen weekdays → an expression. A bad time falls back to 00:00. */
export function buildDaily(time: string, days: number[]): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(time)
  const hour = m ? Math.min(23, Number(m[1])) : 0
  const minute = m ? Math.min(59, Number(m[2])) : 0
  return `${minute} ${hour} * * ${weekdayField(days)}`
}

export const CRON_KEY = 'wv-cron'
export const MAX_EXPR = 200

/** Whatever storage or a link holds → an expression worth showing, or null. */
export function cleanExpr(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()
  return text && text.length <= MAX_EXPR ? text : null
}
