// Believable Vietnamese test rows, made on the device. Everything here is invented:
// pure functions of (setup, seed, today), so the same seed gives a teammate the same set.

import {
  CARRIERS, COMPANY_FIELDS, COMPANY_FIRST, COMPANY_FORMS, COMPANY_SECOND, EMAIL_DOMAINS, FAMILY_NAMES, GIVEN_NAMES_FEMALE, GIVEN_NAMES_MALE,
  JOB_TITLES, MIDDLE_NAMES_FEMALE, MIDDLE_NAMES_MALE, PHONE_PREFIXES, PROVINCES, SENTENCES, STREETS, WARD_NAMES,
  type Carrier, type Province, type Weighted,
} from './fake-data-vn'
import { removeAccents } from './text-tools'
import { BANKS, type Bank } from './vietqr'

/** A number in [0, 1), like Math.random. */
export type Rng = () => number
export type Cell = string | number | boolean

export const MAX_ROWS = 1000
export const MAX_FIELDS = 40
export const PREVIEW_ROWS = 50
export const STORAGE_KEY = 'wv-fake-data'

// ── Seeded randomness ───────────────────────────────────────────────────────

/** Text → 32-bit number (xmur3). */
export function hashSeed(text: string): number {
  let h = 1779033703 ^ text.length
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

/** mulberry32: small, fast, and the same on every machine. Not for secrets. */
export function makeRng(seed: string): Rng {
  let a = hashSeed(seed)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Whole number from min to max, both included. */
export const intBetween = (rng: Rng, min: number, max: number): number => min + Math.floor(rng() * (max - min + 1))
export const pick = <T,>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]

export function pickWeighted(rng: Rng, list: readonly Weighted[]): string {
  let at = rng() * list.reduce((sum, [, w]) => sum + w, 0)
  for (const [value, weight] of list) {
    at -= weight
    if (at < 0) return value
  }
  return list[list.length - 1][0]
}

const digits = (rng: Rng, length: number): string => Array.from({ length }, () => Math.floor(rng() * 10)).join('')

// ── Dates (always Việt Nam time, so a seed means the same thing everywhere) ──

const DAY = 86_400_000
const VN_OFFSET = 7 * 3_600_000
const pad = (n: number, length = 2) => String(n).padStart(length, '0')

/** "2026-12-31" → that day as UTC midnight, or null when it is not a real date. */
export function parseDay(text: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim())
  if (!m) return null
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3])
  return dayText(ms) === text.trim() ? ms : null
}

export function dayText(ms: number): string {
  const d = new Date(ms)
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Today's date in Việt Nam as YYYY-MM-DD. */
export const todayInVietnam = (now = Date.now()): string => dayText(now + VN_OFFSET)

const vnDay = (ms: number) => { const [y, m, d] = dayText(ms).split('-'); return `${d}/${m}/${y}` }

/** Full years between two days (UTC-midnight values). */
export function ageOn(birth: number, today: number): number {
  const b = new Date(birth)
  const t = new Date(today)
  const before = t.getUTCMonth() < b.getUTCMonth() || (t.getUTCMonth() === b.getUTCMonth() && t.getUTCDate() < b.getUTCDate())
  return t.getUTCFullYear() - b.getUTCFullYear() - (before ? 1 : 0)
}

export const TIME_FORMATS = [['sql', '2026-12-31 08:30:15'], ['iso', 'ISO 8601 (+07:00)'], ['vn', '31/12/2026 08:30'], ['unix', 'Unix (giây)']] as const

export function formatTime(ms: number, format: string): string | number {
  if (format === 'unix') return Math.floor(ms / 1000)
  const d = new Date(ms + VN_OFFSET)
  const date = dayText(ms + VN_OFFSET)
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
  const seconds = pad(d.getUTCSeconds())
  if (format === 'iso') return `${date}T${time}:${seconds}+07:00`
  if (format === 'vn') return `${vnDay(ms + VN_OFFSET)} ${time}`
  return `${date} ${time}:${seconds}`
}

// ── Fields ──────────────────────────────────────────────────────────────────

export const FIELD_TYPES = [
  { type: 'id', label: 'Số thứ tự', key: 'id' },
  { type: 'fullName', label: 'Họ tên', key: 'full_name' },
  { type: 'gender', label: 'Giới tính', key: 'gender' },
  { type: 'birthDate', label: 'Ngày sinh', key: 'birth_date' },
  { type: 'age', label: 'Tuổi', key: 'age' },
  { type: 'phone', label: 'Số điện thoại', key: 'phone' },
  { type: 'email', label: 'Email', key: 'email' },
  { type: 'address', label: 'Địa chỉ', key: 'address' },
  { type: 'province', label: 'Tỉnh / thành', key: 'province' },
  { type: 'company', label: 'Công ty', key: 'company' },
  { type: 'jobTitle', label: 'Chức danh', key: 'job_title' },
  { type: 'bankAccount', label: 'Số tài khoản', key: 'bank_account' },
  { type: 'bankName', label: 'Ngân hàng', key: 'bank_name' },
  { type: 'amount', label: 'Số tiền', key: 'amount' },
  { type: 'orderCode', label: 'Mã đơn / mã giao dịch', key: 'order_code' },
  { type: 'uuid', label: 'UUID', key: 'uuid' },
  { type: 'timestamp', label: 'Thời điểm', key: 'created_at' },
  { type: 'status', label: 'Trạng thái', key: 'status' },
  { type: 'integer', label: 'Số nguyên', key: 'quantity' },
  { type: 'decimal', label: 'Số thập phân', key: 'rate' },
  { type: 'boolean', label: 'Đúng / sai', key: 'is_active' },
  { type: 'lorem', label: 'Câu tiếng Việt', key: 'note' },
  { type: 'cccd', label: 'CCCD 12 số (số test)', key: 'cccd' },
] as const

export type FieldType = (typeof FIELD_TYPES)[number]['type']
export const fieldInfo = (type: FieldType) => FIELD_TYPES.find((f) => f.type === type) ?? FIELD_TYPES[0]
const isFieldType = (v: unknown): v is FieldType => FIELD_TYPES.some((f) => f.type === v)

/** One bag for every field type; each type reads only the options that mean something to it. */
export interface FieldOptions {
  noAccent: boolean
  /** Which of the type's formats (see FORMATS). */
  format: string
  carrier: 'all' | Carrier
  min: number
  max: number
  decimals: number
  prefix: string
  /** YYYY-MM-DD, both ends included. */
  from: string
  to: string
  /** Values to pick from: one per line, or one line separated by commas. */
  list: string
  /** How often "true" comes up, 0–100. */
  truePercent: number
  /** On a "Thời điểm" column: put the rows in time order, oldest first. */
  sorted: boolean
}

export interface Field {
  id: string
  type: FieldType
  /** Column name typed by the person; empty means the default for the type. */
  key: string
  opts: FieldOptions
}

export const FORMATS: Partial<Record<FieldType, readonly (readonly [string, string])[]>> = {
  gender: [['vn', 'Nam / Nữ'], ['en', 'male / female'], ['short', 'M / F']],
  birthDate: [['iso', '1992-05-21'], ['vn', '21/05/1992']],
  phone: [['plain', '0912345678'], ['spaced', '0912 345 678'], ['intl', '+84912345678']],
  // The safe test domain comes first and is the default: a made-up gmail address may well belong to somebody.
  email: [['example', 'example.com (an toàn)'], ['real', 'gmail.com, yahoo.com…']],
  timestamp: TIME_FORMATS,
  lorem: [['sentence', 'Một câu'], ['paragraph', 'Một đoạn']],
}

const RANGES: Partial<Record<FieldType, readonly [number, number]>> = {
  amount: [10_000, 5_000_000],
  integer: [1, 100],
  decimal: [0, 1],
}

export function defaultOptions(type: FieldType, today: string): FieldOptions {
  const [min, max] = RANGES[type] ?? [0, 100]
  const day = parseDay(today) ?? 0
  return {
    noAccent: false,
    format: FORMATS[type]?.[0][0] ?? '',
    carrier: 'all',
    min,
    max,
    decimals: 2,
    prefix: 'DH',
    from: dayText(day - 30 * DAY),
    to: dayText(day),
    list: 'Mới tạo\nĐang xử lý\nHoàn tất\nĐã hủy',
    truePercent: 50,
    sorted: false,
  }
}

export const makeField = (type: FieldType, id: string, today: string, key = '', opts: Partial<FieldOptions> = {}): Field =>
  ({ id, type, key, opts: { ...defaultOptions(type, today), ...opts } })

/** One value per line; a single line may list them with commas instead. A value on its own line can hold a comma. */
export const listValues = (text: string): string[] =>
  text.trim().split(text.trim().includes('\n') ? /\r?\n/ : ',').map((v) => v.trim()).filter(Boolean)

// ── Presets ─────────────────────────────────────────────────────────────────

type PresetField = readonly [FieldType, string?, Partial<FieldOptions>?]

export const PRESETS: readonly { id: string; label: string; table: string; fields: readonly PresetField[] }[] = [
  {
    id: 'customer', label: 'Khách hàng', table: 'customers',
    fields: [['id'], ['fullName'], ['gender'], ['birthDate'], ['phone'], ['email'], ['address']],
  },
  {
    id: 'payment', label: 'Giao dịch thanh toán', table: 'transactions',
    fields: [
      ['orderCode', 'transaction_id', { prefix: 'GD' }], ['uuid', 'request_id'], ['timestamp', '', { sorted: true }], ['fullName', 'payer_name', { noAccent: true }],
      ['bankName'], ['bankAccount'], ['amount', '', { min: 10_000, max: 20_000_000 }], ['status', '', { list: 'SUCCESS\nSUCCESS\nSUCCESS\nPENDING\nFAILED\nREFUNDED' }],
    ],
  },
  {
    id: 'employee', label: 'Nhân viên', table: 'employees',
    fields: [
      ['id', 'employee_id'], ['fullName'], ['gender'], ['birthDate'], ['phone'], ['email', '', { format: 'example' }], ['jobTitle'],
      ['status', 'department', { list: 'Kinh doanh\nKế toán\nKỹ thuật\nNhân sự\nVận hành' }], ['amount', 'salary', { min: 8_000_000, max: 60_000_000 }],
    ],
  },
  {
    id: 'order', label: 'Đơn hàng', table: 'orders',
    fields: [
      ['orderCode'], ['timestamp', '', { sorted: true }], ['fullName', 'customer_name'], ['phone'], ['address', 'shipping_address'], ['integer', '', { min: 1, max: 10 }],
      ['amount', 'total', { min: 50_000, max: 5_000_000 }], ['status', '', { list: 'Chờ xác nhận\nĐang giao\nĐã giao\nĐã hủy' }], ['lorem'],
    ],
  },
]

export function presetFields(id: string, today: string): Field[] {
  const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0]
  return preset.fields.map(([type, key, opts], i) => makeField(type, `${preset.id}-${i}`, today, key, opts))
}

// ── Setup (what is remembered — settings only, never data) ───────────────────

export type KeyCase = 'snake' | 'camel'
export const EXPORT_FORMATS = [['json', 'JSON'], ['csv', 'CSV'], ['sql', 'SQL'], ['tsv', 'TSV']] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number][0]

export interface Setup {
  fields: Field[]
  rows: number
  seed: string
  ageMin: number
  ageMax: number
  keyCase: KeyCase
  table: string
  format: ExportFormat
}

export const defaultSetup = (today: string): Setup =>
  ({ fields: presetFields('customer', today), rows: 20, seed: '', ageMin: 18, ageMax: 60, keyCase: 'snake', table: 'customers', format: 'json' })

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, fallback: number, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
const str = (v: unknown, fallback: string, max: number): string => (typeof v === 'string' ? v.slice(0, max) : fallback)
const LIMIT = 1e15

function readOptions(type: FieldType, raw: unknown, today: string): FieldOptions {
  const base = defaultOptions(type, today)
  if (!isObj(raw)) return base
  const formats = FORMATS[type]
  const carrier = raw.carrier
  return {
    noAccent: raw.noAccent === true,
    format: formats?.some(([id]) => id === raw.format) ? String(raw.format) : base.format,
    carrier: CARRIERS.some(([id]) => id === carrier) ? (carrier as Carrier) : 'all',
    min: num(raw.min, base.min, -LIMIT, LIMIT),
    max: num(raw.max, base.max, -LIMIT, LIMIT),
    decimals: Math.round(num(raw.decimals, base.decimals, 0, 6)),
    prefix: str(raw.prefix, base.prefix, 12),
    from: typeof raw.from === 'string' && parseDay(raw.from) !== null ? raw.from : base.from,
    to: typeof raw.to === 'string' && parseDay(raw.to) !== null ? raw.to : base.to,
    list: str(raw.list, base.list, 4000),
    truePercent: num(raw.truePercent, base.truePercent, 0, 100),
    sorted: raw.sorted === true,
  }
}

/** Reads whatever is in storage; anything damaged falls back to the default, piece by piece. */
export function readSetup(raw: unknown, today: string): Setup {
  const base = defaultSetup(today)
  if (!isObj(raw)) return base
  const seen = new Set<string>()
  const fields: Field[] = []
  for (const item of Array.isArray(raw.fields) ? raw.fields.slice(0, MAX_FIELDS) : []) {
    if (!isObj(item) || !isFieldType(item.type)) continue
    let id = str(item.id, '', 40) || `f${fields.length}`
    while (seen.has(id)) id += '_'
    seen.add(id)
    fields.push({ id, type: item.type, key: str(item.key, '', 60), opts: readOptions(item.type, item.opts, today) })
  }
  // The two ends may be saved the wrong way round (someone half-way through typing); the generator reads them as a range either way.
  const ages = [Math.round(num(raw.ageMin, base.ageMin, 0, 100)), Math.round(num(raw.ageMax, base.ageMax, 0, 100))]
  return {
    fields: Array.isArray(raw.fields) ? fields : base.fields,
    rows: Math.round(num(raw.rows, base.rows, 1, MAX_ROWS)),
    seed: str(raw.seed, '', 60),
    ageMin: Math.min(ages[0], ages[1]),
    ageMax: Math.max(ages[0], ages[1]),
    keyCase: raw.keyCase === 'camel' ? 'camel' : 'snake',
    table: str(raw.table, base.table, 60),
    format: EXPORT_FORMATS.some(([id]) => id === raw.format) ? (raw.format as ExportFormat) : 'json',
  }
}

// ── A link that carries the setup, so a teammate opens exactly the same set ───

const toBase64Url = (text: string): string =>
  btoa(encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

function fromBase64Url(text: string): string | null {
  try {
    const bytes = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    return decodeURIComponent(Array.from(bytes, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''))
  } catch {
    return null
  }
}

const DATED: readonly FieldType[] = ['timestamp', 'orderCode']

/** The setup as short text for a link. Options left at their default are dropped; date ranges always travel, since the default depends on the day. */
export function encodeSetup(setup: Setup, today: string): string {
  const fields = setup.fields.map((f) => {
    const base = defaultOptions(f.type, today)
    const names = (Object.keys(base) as (keyof FieldOptions)[]).filter((k) => f.opts[k] !== base[k] || (DATED.includes(f.type) && (k === 'from' || k === 'to')))
    const opts = Object.fromEntries(names.map((k) => [k, f.opts[k]]))
    return { type: f.type, ...(f.key.trim() ? { key: f.key } : {}), ...(names.length ? { opts } : {}) }
  })
  return toBase64Url(JSON.stringify({ ...setup, fields }))
}

/** Reads the text back; null when it is not one of ours. Anything odd inside is repaired like saved settings are. */
export function decodeSetup(text: string, today: string): Setup | null {
  const json = fromBase64Url(text.trim())
  if (json === null) return null
  try {
    const raw: unknown = JSON.parse(json)
    return isObj(raw) && Array.isArray(raw.fields) ? readSetup(raw, today) : null
  } catch {
    return null
  }
}

// ── One invented person per row, shared by every column of that row ─────────

export interface Person {
  male: boolean
  family: string
  middle: string
  given: string
  /** Birthday as UTC midnight. */
  birth: number
  province: Province
  bank: Bank
}

/** The same day `years` earlier; 29/02 falls back to 28/02 in a year without one. */
function yearsBefore(day: number, years: number): number {
  const d = new Date(day)
  const back = Date.UTC(d.getUTCFullYear() - years, d.getUTCMonth(), d.getUTCDate())
  return new Date(back).getUTCMonth() === d.getUTCMonth() ? back : back - DAY
}

/**
 * First and last birthday that keep the age inside [lo, hi].
 * A range of two years or more uses the window that is right on EVERY day of this year, so a seed gives
 * the same birthdays all year. A narrower range would squeeze everyone onto a few days, so it is counted
 * from today instead (exact today, shifts by a day each day).
 */
export function birthWindow(lo: number, hi: number, today: number): [number, number] {
  const year = new Date(today).getUTCFullYear()
  if (hi - lo >= 2) return [Date.UTC(year - hi, 0, 1), Date.UTC(year - lo, 0, 1)]
  return [yearsBefore(today, hi + 1) + DAY, yearsBefore(today, lo)]
}

export function makePerson(rng: Rng, ageMin: number, ageMax: number, today: number): Person {
  const male = rng() < 0.5
  const family = pickWeighted(rng, FAMILY_NAMES)
  const middle = pickWeighted(rng, male ? MIDDLE_NAMES_MALE : MIDDLE_NAMES_FEMALE)
  const given = pick(rng, male ? GIVEN_NAMES_MALE : GIVEN_NAMES_FEMALE)
  const [first, last] = birthWindow(Math.min(ageMin, ageMax), Math.max(ageMin, ageMax), today)
  const birth = first + intBetween(rng, 0, Math.round((last - first) / DAY)) * DAY
  const weights: Weighted[] = PROVINCES.map((p) => [p.name, p.weight])
  const name = pickWeighted(rng, weights)
  const province = PROVINCES.find((p) => p.name === name) ?? PROVINCES[0]
  return { male, family, middle, given, birth, province, bank: pick(rng, BANKS) }
}

export const fullName = (p: Person): string => `${p.family} ${p.middle} ${p.given}`

const plain = (text: string) => removeAccents(text).toLowerCase().replace(/[^a-z0-9]/g, '')

export function makeEmail(rng: Rng, p: Person, safe: boolean): string {
  const family = plain(p.family)
  const middle = plain(p.middle)
  const given = plain(p.given)
  const year = new Date(p.birth).getUTCFullYear()
  const local = [
    `${given}.${family}`,
    `${given}${family}${pad(year % 100)}`,
    `${family}${middle}${given}`,
    `${family}.${given}${intBetween(rng, 1, 99)}`,
    `${given}${family[0]}${middle[0]}${year}`,
    `${given}${family}${intBetween(rng, 100, 999)}`,
  ][Math.floor(rng() * 6)]
  return `${local}@${safe ? 'example.com' : pickWeighted(rng, EMAIL_DOMAINS)}`
}

export function makePhone(rng: Rng, carrier: 'all' | Carrier, format: string): string {
  const weights: Weighted[] = CARRIERS.map(([id, , weight]) => [id, weight])
  const from = carrier === 'all' ? (pickWeighted(rng, weights) as Carrier) : carrier
  const number = pick(rng, PHONE_PREFIXES[from]) + digits(rng, 7)
  if (format === 'intl') return `+84${number.slice(1)}`
  return format === 'spaced' ? `${number.slice(0, 4)} ${number.slice(4, 7)} ${number.slice(7)}` : number
}

export function makeAddress(rng: Rng, province: Province): string {
  const district = pick(rng, province.districts)
  const rural = district.startsWith('Huyện')
  const ward = province.numberedWards ? `Phường ${intBetween(rng, 1, 15)}` : `${rural ? 'Xã' : 'Phường'} ${pick(rng, WARD_NAMES)}`
  const house = rng() < 0.2 ? `${intBetween(rng, 1, 300)}/${intBetween(rng, 1, 40)}` : String(intBetween(rng, 1, 350))
  return `${house} ${pick(rng, STREETS)}, ${ward}, ${district}, ${province.name}`
}

export const makeCompany = (rng: Rng): string =>
  `${pickWeighted(rng, COMPANY_FORMS)} ${pick(rng, COMPANY_FIELDS)} ${pick(rng, COMPANY_FIRST)} ${pick(rng, COMPANY_SECOND)}`

/** Random version-4 UUID drawn from the seeded generator. */
export function makeUuid(rng: Rng): string {
  const b = Array.from({ length: 16 }, () => Math.floor(rng() * 256))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = b.map((x) => x.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

/**
 * 12 digits shaped like a citizen number so structure checks pass: province code (3), one digit for
 * century + gender (0/1 = nam/nữ sinh 1900–1999, 2/3 = nam/nữ sinh 2000–2099), birth year (2), then 6
 * random digits. The number has no check digit, so this is a test value by shape only — never a real one on purpose.
 */
export function makeCccd(rng: Rng, p: Person): string {
  const year = new Date(p.birth).getUTCFullYear()
  const century = (Math.floor(year / 100) - 19) * 2 + (p.male ? 0 : 1)
  return `${p.province.code}${century}${pad(year % 100)}${digits(rng, 6)}`
}

/** A moment inside [from, to], both days counted in Việt Nam time, on a whole second. */
export function makeTime(rng: Rng, opts: FieldOptions, today: number): number {
  const a = parseDay(opts.from) ?? today - 30 * DAY
  const b = parseDay(opts.to) ?? today
  const start = Math.min(a, b) - VN_OFFSET
  const seconds = (Math.abs(b - a) + DAY) / 1000
  return start + Math.floor(rng() * seconds) * 1000
}

/** Whole thousands of đồng inside [min, max]; when the range holds none, the nearest thousand above min. */
export function makeAmount(rng: Rng, min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max) / 1000)
  const hi = Math.max(lo, Math.floor(Math.max(min, max) / 1000))
  return intBetween(rng, lo, hi) * 1000
}

interface RowContext { row: number; person: Person; today: number; time: number | null }

function cell(field: Field, rng: Rng, ctx: RowContext): Cell {
  const { opts } = field
  const p = ctx.person
  const text = (value: string) => (opts.noAccent ? removeAccents(value) : value)
  const lo = Math.min(opts.min, opts.max)
  const hi = Math.max(opts.min, opts.max)
  switch (field.type) {
    case 'id': return ctx.row + 1
    case 'fullName': return text(fullName(p))
    case 'gender': return opts.format === 'en' ? (p.male ? 'male' : 'female') : opts.format === 'short' ? (p.male ? 'M' : 'F') : (p.male ? 'Nam' : 'Nữ')
    case 'birthDate': return opts.format === 'vn' ? vnDay(p.birth) : dayText(p.birth)
    case 'age': return ageOn(p.birth, ctx.today)
    case 'phone': return makePhone(rng, opts.carrier, opts.format)
    case 'email': return makeEmail(rng, p, opts.format !== 'real')
    case 'address': return text(makeAddress(rng, p.province))
    case 'province': return text(p.province.name)
    case 'company': return text(makeCompany(rng))
    case 'jobTitle': return text(pick(rng, JOB_TITLES))
    case 'bankAccount': return digits(rng, intBetween(rng, 9, 13))
    case 'bankName': return p.bank.name
    case 'amount': return makeAmount(rng, opts.min, opts.max)
    case 'orderCode': {
      const date = dayText((ctx.time ?? makeTime(rng, opts, ctx.today)) + VN_OFFSET).replace(/-/g, '')
      return `${opts.prefix.trim() ? `${opts.prefix.trim()}-` : ''}${date}-${pad(ctx.row + 1, 4)}`
    }
    case 'uuid': return makeUuid(rng)
    case 'timestamp': return formatTime(makeTime(rng, opts, ctx.today), opts.format)
    case 'status': { const values = listValues(opts.list); return values.length ? pick(rng, values) : '' }
    case 'integer': return intBetween(rng, Math.ceil(lo), Math.max(Math.ceil(lo), Math.floor(hi)))
    case 'decimal': return Number((lo + rng() * (hi - lo)).toFixed(opts.decimals))
    case 'boolean': return rng() * 100 < opts.truePercent
    case 'lorem': return text(opts.format === 'paragraph' ? Array.from({ length: intBetween(rng, 3, 5) }, () => pick(rng, SENTENCES)).join(' ') : pick(rng, SENTENCES))
    case 'cccd': return makeCccd(rng, p)
  }
}

export interface GenerateInput {
  fields: readonly Field[]
  rows: number
  seed: string
  ageMin: number
  ageMax: number
}

/**
 * Rows of cells, one per field. Every column draws from its own generator (seed + row + type + which
 * one of that type), so reordering, adding or removing a field leaves the other columns as they were.
 */
export function generateRows({ fields, rows, seed, ageMin, ageMax }: GenerateInput, today: string): Cell[][] {
  const day = parseDay(today) ?? 0
  const count = Math.min(MAX_ROWS, Math.max(0, Math.floor(rows)))
  const seenOfType: Partial<Record<FieldType, number>> = {}
  const slots = fields.map((f) => { const n = seenOfType[f.type] ?? 0; seenOfType[f.type] = n + 1; return `${f.type}#${n}` })
  const clockAt = fields.findIndex((f) => f.type === 'timestamp')
  const emails = fields.map(() => new Set<string>())
  // Rows can be put in time order (a transaction log reads oldest first); numbering then follows the new order.
  const sortAt = fields.findIndex((f) => f.type === 'timestamp' && f.opts.sorted)
  const order = Array.from({ length: count }, (_, i) => i)
  if (sortAt >= 0) {
    const times = order.map((i) => makeTime(makeRng(`${seed}\u0001${i}\u0001${slots[sortAt]}`), fields[sortAt].opts, day))
    order.sort((a, b) => times[a] - times[b] || a - b)
  }
  const out: Cell[][] = []
  for (let row = 0; row < count; row++) {
    const base = `${seed}\u0001${order[row]}\u0001`
    const person = makePerson(makeRng(`${base}person`), ageMin, ageMax, day)
    // A code such as DH-20261231-0007 carries the day of the row's first "Thời điểm" column when there is one.
    const time = clockAt < 0 ? null : makeTime(makeRng(base + slots[clockAt]), fields[clockAt].opts, day)
    const ctx: RowContext = { row, person, today: day, time }
    out.push(fields.map((field, i) => {
      const value = cell(field, makeRng(base + slots[i]), ctx)
      if (field.type !== 'email' || typeof value !== 'string') return value
      // Seeding a table with a unique email column should not fail on two people called Nguyễn Văn Anh.
      let unique = value
      for (let n = 2; emails[i].has(unique); n++) unique = value.replace('@', `${n}@`)
      emails[i].add(unique)
      return unique
    }))
  }
  return out
}

// ── Column names ────────────────────────────────────────────────────────────

export const toCamel = (key: string): string => key.replace(/_+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase())

/** Names typed by the person are kept as typed; defaults follow the chosen case. Repeats get _2, _3… */
export function columnKeys(fields: readonly Field[], keyCase: KeyCase): string[] {
  const used = new Set<string>()
  return fields.map((f) => {
    const typed = f.key.trim()
    const base = typed || (keyCase === 'camel' ? toCamel(fieldInfo(f.type).key) : fieldInfo(f.type).key)
    let key = base
    for (let n = 2; used.has(key); n++) key = keyCase === 'camel' && !typed ? `${base}${n}` : `${base}_${n}`
    used.add(key)
    return key
  })
}

// ── Exports ─────────────────────────────────────────────────────────────────

export function toJson(keys: readonly string[], rows: readonly Cell[][]): string {
  return JSON.stringify(rows.map((row) => Object.fromEntries(keys.map((key, i) => [key, row[i]]))), null, 2)
}

const csvCell = (value: Cell | string): string => {
  const text = String(value)
  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text
}

/** RFC 4180 with a BOM in front, so Excel opens Vietnamese text correctly. */
export function toCsv(keys: readonly string[], rows: readonly Cell[][]): string {
  return '\uFEFF' + [keys, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

/** For pasting into a sheet: one row per line, so tabs and line breaks inside a value become spaces. */
export function toTsv(keys: readonly string[], rows: readonly Cell[][]): string {
  return [keys, ...rows].map((row) => row.map((v) => String(v).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n')
}

const sqlName = (name: string): string => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `"${name.replace(/"/g, '""')}"`)

export function sqlValue(value: Cell): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL'
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  return `'${value.replace(/'/g, "''")}'`
}

/** Standard SQL: names in double quotes only when they need them, apostrophes doubled, 100 rows per statement. */
export function toSql(table: string, keys: readonly string[], rows: readonly Cell[][]): string {
  const name = table.trim().split('.').map((part) => part.trim()).filter(Boolean).map(sqlName).join('.') || 'my_table'
  const head = `INSERT INTO ${name} (${keys.map(sqlName).join(', ')}) VALUES`
  const out: string[] = []
  for (let i = 0; i < rows.length; i += 100) {
    out.push(`${head}\n${rows.slice(i, i + 100).map((row) => `  (${row.map(sqlValue).join(', ')})`).join(',\n')};`)
  }
  return out.join('\n\n')
}

export const EXPORT_FILES: Record<ExportFormat, { extension: string; mime: string }> = {
  json: { extension: 'json', mime: 'application/json' },
  csv: { extension: 'csv', mime: 'text/csv' },
  sql: { extension: 'sql', mime: 'application/sql' },
  tsv: { extension: 'tsv', mime: 'text/tab-separated-values' },
}

export function exportText(format: ExportFormat, table: string, keys: readonly string[], rows: readonly Cell[][]): string {
  if (format === 'csv') return toCsv(keys, rows)
  if (format === 'tsv') return toTsv(keys, rows)
  return format === 'sql' ? toSql(table, keys, rows) : toJson(keys, rows)
}
