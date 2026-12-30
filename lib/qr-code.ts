// What goes into a QR code, and what one turns out to hold when scanned.
import { bankName, parseVietQr, type ScannedTransfer } from './vietqr'

/** Past this, phones struggle to read the code off a screen. */
export const DENSE_BYTES = 500
/** Fits the largest QR version at error level L (2953), with room to spare. */
export const MAX_BYTES = 2800

/** Bytes the text takes as UTF-8, which is how a code stores it. */
export function byteLength(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    const pair = c >= 0xd800 && c <= 0xdbff && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00
    bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : pair ? 4 : 3
    if (pair) i++
  }
  return bytes
}

// ── Making ───────────────────────────────────────────────────────

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass'

export interface Wifi {
  ssid: string
  password: string
  security: WifiSecurity
  hidden: boolean
}

const escapeWifi = (s: string) => s.replace(/([\\;,:"])/g, '\\$1')

export function wifiPayload({ ssid, password, security, hidden }: Wifi): string | null {
  if (!ssid || (security !== 'nopass' && !password)) return null
  const secret = security === 'nopass' ? '' : `P:${escapeWifi(password)};`
  return `WIFI:T:${security};S:${escapeWifi(ssid)};${secret}${hidden ? 'H:true;' : ''};`
}

export interface Contact {
  name: string
  phone: string
  email: string
  org: string
}

const escapeCard = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n')

export function contactPayload(c: Contact): string | null {
  const [name, phone, email, org] = [c.name, c.phone, c.email, c.org].map((s) => s.trim())
  if (!name || !(phone || email)) return null
  return [
    'BEGIN:VCARD', 'VERSION:3.0', `N:${escapeCard(name)};;;;`, `FN:${escapeCard(name)}`,
    org && `ORG:${escapeCard(org)}`, phone && `TEL;TYPE=CELL:${phone.replace(/[^\d+]/g, '')}`, email && `EMAIL:${escapeCard(email)}`,
    'END:VCARD',
  ].filter(Boolean).join('\n')
}

/** A number as a phone dials it: digits, with one leading + kept. */
const dial = (phone: string) => phone.trim().replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '')
const dialable = (number: string) => number.replace('+', '').length >= 3

export function phonePayload(phone: string): string | null {
  const number = dial(phone)
  return dialable(number) ? `tel:${number}` : null
}

export interface Sms {
  phone: string
  message: string
}

/** "SMSTO:number:text" is the form both iPhone and Android cameras open as a ready-to-send message. */
export function smsPayload({ phone, message }: Sms): string | null {
  const number = dial(phone)
  if (!dialable(number)) return null
  const text = message.trim().replace(/\r\n?/g, '\n')
  return text ? `SMSTO:${number}:${text}` : `SMSTO:${number}`
}

export interface Email {
  to: string
  subject: string
  body: string
}

export const isEmail = (text: string) => /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\.]{2,}$/.test(text)

export function emailPayload({ to, subject, body }: Email): string | null {
  const address = to.trim()
  if (!isEmail(address)) return null
  const query = [
    subject.trim() && `subject=${encodeURIComponent(subject.trim())}`,
    body.trim() && `body=${encodeURIComponent(body.trim().replace(/\r\n?|\n/g, '\r\n'))}`,
  ].filter(Boolean).join('&')
  return `mailto:${encodeURIComponent(address).replace(/%40/g, '@')}${query ? `?${query}` : ''}`
}

export interface Place {
  lat: number
  lng: number
}

const onEarth = (lat: number, lng: number): Place | null =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null

/** 10°46'37.0"N 106°42'03.2"E — what Google Maps shows above a dropped pin. */
function readDegrees(text: string): Place | null {
  const parts = Array.from(text.matchAll(/(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]\s*([NSEWnsew])/g))
  if (parts.length !== 2) return null
  const value = (m: RegExpMatchArray) => (Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600) * (/[SWsw]/.test(m[4]) ? -1 : 1)
  const lat = parts.find((m) => /[NSns]/.test(m[4]))
  const lng = parts.find((m) => /[EWew]/.test(m[4]))
  return lat && lng ? onEarth(value(lat), value(lng)) : null
}

/**
 * Coordinates as people have them: "10.7769, 106.7009" copied from a map, degrees-minutes-seconds,
 * a geo: address, or a Google Maps link with the point in it. Null when there is no point on Earth in the text.
 */
export function parsePlace(text: string): Place | null {
  const t = text.trim()
  if (!t || t.length > 2000) return null
  const dms = readDegrees(t)
  if (dms) return dms
  const pair = '(-?\\d{1,3}(?:\\.\\d+)?)\\s*(?:,|%2C|\\s)\\s*(-?\\d{1,3}(?:\\.\\d+)?)'
  const found =
    new RegExp(`^(?:geo:)?${pair}(?:[;?].*)?$`, 'i').exec(t) ??
    /!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/.exec(t) ??
    new RegExp(`[?&](?:q|query|ll|destination|center)=(?:loc:)?${pair}(?:[&#]|$)`, 'i').exec(t) ??
    new RegExp(`/@${pair}(?:,|/|$)`).exec(t)
  return found ? onEarth(Number(found[1]), Number(found[2])) : null
}

/** Six decimals is about 10 cm on the ground; more only makes the code denser. */
const degrees = (n: number) => String(Math.round(n * 1e6) / 1e6)
export const formatPlace = ({ lat, lng }: Place) => `${degrees(lat)}, ${degrees(lng)}`

/** A link opens in Google Maps on any phone; geo: opens the phone's own map app, but an iPhone camera does not read it. */
export function placePayload(place: Place | null, as: 'maps' | 'geo'): string | null {
  const p = place && onEarth(place.lat, place.lng)
  if (!p) return null
  return as === 'geo' ? `geo:${degrees(p.lat)},${degrees(p.lng)}` : `https://www.google.com/maps/search/?api=1&query=${degrees(p.lat)}%2C${degrees(p.lng)}`
}

export interface EventInfo {
  title: string
  /** "2026-12-31T19:00" as a date-time field gives it, or "2026-12-31" for a whole day. */
  start: string
  /** Empty: one hour, or that one day. */
  end: string
  allDay: boolean
  location: string
  note: string
}

/** Minutes since 1970 of a wall-clock time, with no time zone involved; null when it isn't a real date. */
function wallMinutes(text: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(text.trim())
  if (!m) return null
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0'].map(Number)
  const at = Date.UTC(y, mo - 1, d, h, mi)
  const back = new Date(at)
  const real = y >= 1900 && back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d && h < 24 && mi < 60
  return real ? at / 60000 : null
}

function stamp(minutes: number, dateOnly: boolean): string {
  const d = new Date(minutes * 60000)
  const two = (n: number) => String(n).padStart(2, '0')
  const date = `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}`
  return dateOnly ? date : `${date}T${two(d.getUTCHours())}${two(d.getUTCMinutes())}00`
}

/** Why an event can't be made yet, in words for the form; null when it can. */
export function eventProblem(e: EventInfo): string | null {
  if (!e.title.trim()) return 'Nhập tên sự kiện.'
  const start = wallMinutes(e.start)
  if (start === null) return 'Chọn ngày bắt đầu.'
  if (!e.end.trim()) return null
  const end = wallMinutes(e.end)
  if (end === null) return 'Ngày kết thúc chưa đúng.'
  return (e.allDay ? Math.floor(end / 1440) < Math.floor(start / 1440) : end <= start) ? 'Kết thúc phải sau lúc bắt đầu.' : null
}

/**
 * A calendar entry. Times are written as on the wall clock, without a time zone, so the phone that scans
 * shows 19:00 as 19:00. A whole-day event ends on the day after its last day, as the format wants.
 */
export function eventPayload(e: EventInfo): string | null {
  if (eventProblem(e)) return null
  const start = wallMinutes(e.start)!
  const end = e.end.trim() ? wallMinutes(e.end)! : null
  const day = (minutes: number) => Math.floor(minutes / 1440) * 1440
  const when = e.allDay
    ? [`DTSTART;VALUE=DATE:${stamp(start, true)}`, `DTEND;VALUE=DATE:${stamp(day(end ?? start) + 1440, true)}`]
    : [`DTSTART:${stamp(start, false)}`, `DTEND:${stamp(end ?? start + 60, false)}`]
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `SUMMARY:${escapeCard(e.title.trim())}`, ...when,
    e.location.trim() && `LOCATION:${escapeCard(e.location.trim())}`, e.note.trim() && `DESCRIPTION:${escapeCard(e.note.trim())}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\n')
}

/** "shop.vn/menu" → true: phones show it as plain text unless it starts with https://. */
export function missingScheme(text: string): boolean {
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]\S*)?$/i.test(text.trim())
}

// ── How the code looks ───────────────────────────────────────────

export type QrLevel = 'L' | 'M' | 'Q' | 'H'
export const QR_LEVELS: QrLevel[] = ['L', 'M', 'Q', 'H']
/** Bytes the largest code holds at each level. */
export const LEVEL_CAPACITY: Record<QrLevel, number> = { L: 2953, M: 2331, Q: 1663, H: 1273 }
export const LEVEL_NOTE: Record<QrLevel | 'auto', string> = {
  auto: 'Tự chọn theo độ dài nội dung — hợp với hầu hết trường hợp.',
  L: 'Vẫn đọc được khi hỏng khoảng 7% — mã thưa nhất, hợp nội dung dài.',
  M: 'Vẫn đọc được khi hỏng khoảng 15% — cân bằng, hợp xem trên màn hình.',
  Q: 'Vẫn đọc được khi hỏng khoảng 25% — hợp in giấy, dán nơi dễ trầy.',
  H: 'Vẫn đọc được khi hỏng khoảng 30% — bền nhất nhưng mã dày hơn.',
}

/**
 * The level to draw with: the one asked for, or the strongest below it that still holds `bytes`; null when even L can't.
 * "auto" is M for short texts and L past DENSE_BYTES, where a thinner code is easier to read off a screen.
 */
export function fitLevel(wanted: QrLevel | 'auto', bytes: number): QrLevel | null {
  const from = wanted === 'auto' ? (bytes > DENSE_BYTES ? 'L' : 'M') : wanted
  for (let i = QR_LEVELS.indexOf(from); i >= 0; i--) if (bytes <= LEVEL_CAPACITY[QR_LEVELS[i]]) return QR_LEVELS[i]
  return null
}

export interface QrColor {
  id: string
  name: string
  /** The squares. Always the dark one: many scanners do not read light-on-dark. */
  fg: string
  bg: string
}

/** Dark on light only, each pair far apart enough for a phone camera in poor light. These colours exist inside the QR image and nowhere else. */
export const QR_COLORS: QrColor[] = [
  { id: 'ink', name: 'Đen', fg: '#08080E', bg: '#FFFFFF' },
  { id: 'navy', name: 'Xanh đậm', fg: '#1E3A8A', bg: '#FFFFFF' },
  { id: 'forest', name: 'Xanh lá', fg: '#14532D', bg: '#FFFFFF' },
  { id: 'wine', name: 'Đỏ rượu', fg: '#7F1D1D', bg: '#FFFFFF' },
  { id: 'plum', name: 'Tím than', fg: '#3B0764', bg: '#FFFFFF' },
  { id: 'cream', name: 'Nền kem', fg: '#1F2937', bg: '#FEF3C7' },
]
/** WCAG's strictest text contrast; every pair above clears it with room. */
export const MIN_QR_CONTRAST = 7

export const QR_SIZES = [
  { px: 512, name: 'Nhỏ', note: '512 px — gửi qua chat, in rõ tới khoảng 4 cm' },
  { px: 1024, name: 'Vừa', note: '1024 px — in rõ tới khoảng 9 cm' },
  { px: 2048, name: 'Lớn', note: '2048 px — in poster, rõ tới khoảng 17 cm' },
] as const

export interface QrStyle {
  color: string
  size: number
  level: QrLevel | 'auto'
  margin: boolean
}
export const DEFAULT_STYLE: QrStyle = { color: 'ink', size: 1024, level: 'auto', margin: true }

/** Saved choices, checked piece by piece: storage can hold anything. */
export function sanitizeStyle(raw: unknown): QrStyle {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_STYLE
  const r = raw as Record<string, unknown>
  return {
    color: QR_COLORS.find((c) => c.id === r.color)?.id ?? DEFAULT_STYLE.color,
    size: QR_SIZES.find((s) => s.px === r.size)?.px ?? DEFAULT_STYLE.size,
    level: r.level === 'auto' || QR_LEVELS.some((l) => l === r.level) ? (r.level as QrStyle['level']) : DEFAULT_STYLE.level,
    margin: r.margin !== false,
  }
}

export const colorOf = (style: QrStyle): QrColor => QR_COLORS.find((c) => c.id === style.color) ?? QR_COLORS[0]

/** Lines of a pasted list, one code each: blank lines dropped, the same text only once. */
export const MAX_BATCH = 60
export function batchLines(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim()
    if (!t || seen.has(t) || byteLength(t) > MAX_BYTES) continue
    seen.add(t)
    out.push(t)
    if (out.length === MAX_BATCH) break
  }
  return out
}

/** A file name from what a code holds: accents dropped, anything a file system dislikes becomes a dash. */
export function fileSlug(text: string, fallback = 'qr'): string {
  const slug = text
    .replace(/^https?:\/\//i, '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
  return slug || fallback
}

// ── Reading ──────────────────────────────────────────────────────

export interface ScannedEvent {
  title: string
  /** "31/12/2026 19:00", or "31/12/2026" for a whole day; empty when the code gave no readable time. */
  start: string
  end: string
  /** The times were given in UTC rather than as local clock time. */
  utc: boolean
  location: string
  note: string
}

export type Scanned =
  | { kind: 'url'; url: string; host: string }
  | ({ kind: 'wifi' } & Wifi)
  | ({ kind: 'transfer' } & ScannedTransfer)
  | ({ kind: 'contact' } & Contact)
  | { kind: 'phone'; phone: string }
  | ({ kind: 'sms' } & Sms)
  | ({ kind: 'email' } & Email)
  | ({ kind: 'place' } & Place)
  | ({ kind: 'event' } & ScannedEvent)
  | { kind: 'text' }

/** Percent-decoding that gives the text back unchanged when it is malformed. */
function unescapeUrl(text: string): string {
  try { return decodeURIComponent(text.replace(/\+/g, '%20')) } catch { return text }
}

/** "a=1&b=2" → lower-case key → decoded value. */
function readQuery(query: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of query.split('&')) {
    const cut = part.indexOf('=')
    if (cut > 0) out[part.slice(0, cut).toLowerCase()] = unescapeUrl(part.slice(cut + 1))
  }
  return out
}

function readSms(text: string): Sms | null {
  // SMSTO:number:text (also MMSTO), or sms:number?body=text as a link would have it
  const short = /^(?:sms|mms)to:([^:?]*)(?::([\s\S]*))?$/i.exec(text)
  const link = short ? null : /^(?:sms|mms):([^?;&]*)(?:[?;&]([\s\S]*))?$/i.exec(text)
  const phone = dial(short?.[1] ?? link?.[1] ?? '')
  if (!dialable(phone)) return null
  return { phone, message: short ? (short[2] ?? '').trim() : (readQuery(link?.[2] ?? '').body ?? '').trim() }
}

function readEmail(text: string): Email | null {
  const link = /^mailto:([^?]*)(?:\?([\s\S]*))?$/i.exec(text)
  if (link) {
    const fields = readQuery(link[2] ?? '')
    const to = unescapeUrl(link[1]).trim() || (fields.to ?? '').trim()
    return isEmail(to) ? { to, subject: fields.subject ?? '', body: fields.body ?? '' } : null
  }
  // MATMSG:TO:a@b.vn;SUB:…;BODY:…;; — the older form some generators still write
  if (!/^MATMSG:/i.test(text)) return null
  const fields = readFields(text.slice(7))
  const to = (fields.TO ?? '').trim()
  return isEmail(to) ? { to, subject: fields.SUB ?? '', body: fields.BODY ?? '' } : null
}

/** "20261231T190000Z" → "31/12/2026 19:00"; "" when it is not a date. */
function readStamp(raw: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}Z?)?$/i.exec(raw.trim())
  if (!m || wallMinutes(`${m[1]}-${m[2]}-${m[3]}T${m[4] ?? '00'}:${m[5] ?? '00'}`) === null) return ''
  return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}:${m[5]}` : ''}`
}

function readEvent(text: string): ScannedEvent | null {
  const body = /BEGIN:VEVENT([\s\S]*?)(?:END:VEVENT|$)/i.exec(text)?.[1]
  if (body === undefined) return null
  // A long value may be folded: the next line then starts with a space.
  const lines = body.replace(/\r?\n[ \t]/g, '')
  const line = (name: string) => {
    const raw = lines.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, 'mi'))?.[1].trim() ?? ''
    return raw.replace(/\\(.)/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c))
  }
  const [from, to] = [line('DTSTART'), line('DTEND')]
  const event = { title: line('SUMMARY'), start: readStamp(from), end: readStamp(to), utc: /z$/i.test(from), location: line('LOCATION'), note: line('DESCRIPTION') }
  // A whole-day event ends on the day after its last day; one day is shown as just that day.
  if (/^\d{8}$/.test(from.trim()) && /^\d{8}$/.test(to.trim())) {
    const last = wallMinutes(`${to.slice(0, 4)}-${to.slice(4, 6)}-${to.slice(6, 8)}`)
    const shown = last === null ? '' : readStamp(stamp(last - 1440, true))
    event.end = shown === event.start ? '' : shown
  }
  return event.title || event.start ? event : null
}

/** "A:x;B:y\\;z;" → { A: 'x', B: 'y;z' } */
function readFields(text: string): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const [, key, value] of Array.from(text.matchAll(/([A-Z]+):((?:\\.|[^\\;])*);/gi))) fields[key.toUpperCase()] = value.replace(/\\(.)/g, '$1')
  return fields
}

function readWifi(text: string): Wifi | null {
  const fields = readFields(text.slice(5))
  if (!fields.S) return null
  const type = (fields.T ?? '').toUpperCase()
  const security: WifiSecurity = !fields.P || type === 'NOPASS' ? 'nopass' : type === 'WEP' ? 'WEP' : 'WPA'
  return { ssid: fields.S, password: fields.P ?? '', security, hidden: fields.H?.toLowerCase() === 'true' }
}

function readContact(text: string): Contact | null {
  const line = (name: string) => {
    const raw = text.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, 'mi'))?.[1].trim() ?? ''
    return raw.replace(/\\n/gi, ' ').replace(/\\(.)/g, '$1')
  }
  const contact = { name: line('FN') || line('N').replace(/;+/g, ' ').trim(), phone: line('TEL'), email: line('EMAIL'), org: line('ORG') }
  return contact.name || contact.phone || contact.email ? contact : null
}

export function readScanned(text: string): Scanned {
  const t = text.trim()
  // Marks that flip the reading direction can make a link show as another address: such a code stays plain text.
  const flipped = new RegExp('[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]').test(t)
  if (!flipped && /^https?:\/\/\S+$/i.test(t)) {
    try {
      const { host } = new URL(t)
      return { kind: 'url', url: t, host }
    } catch { /* not a real address */ }
  }
  if (/^WIFI:/i.test(t)) {
    const wifi = readWifi(t)
    if (wifi) return { kind: 'wifi', ...wifi }
  }
  if (/^BEGIN:VCARD/i.test(t)) {
    const contact = readContact(t)
    if (contact) return { kind: 'contact', ...contact }
  }
  if (/^tel:/i.test(t)) {
    const phone = dial(t.slice(4))
    if (dialable(phone)) return { kind: 'phone', phone }
  }
  if (/^(?:sms|mms)(?:to)?:/i.test(t)) {
    const sms = readSms(t)
    if (sms) return { kind: 'sms', ...sms }
  }
  if (/^(?:mailto|matmsg):/i.test(t)) {
    const email = readEmail(t)
    if (email) return { kind: 'email', ...email }
  }
  if (/^geo:/i.test(t)) {
    const place = parsePlace(t)
    if (place) return { kind: 'place', ...place }
  }
  if (/BEGIN:VEVENT/i.test(t)) {
    const event = readEvent(t)
    if (event) return { kind: 'event', ...event }
  }
  const transfer = parseVietQr(t)
  return transfer ? { kind: 'transfer', ...transfer } : { kind: 'text' }
}

/** "shop.vn/menu?ban=2": the real host first, so a look-alike name before an @ never leads the line. */
function address(url: string, host: string): string {
  try {
    const u = new URL(url)
    return `${u.host}${u.pathname === '/' ? '' : u.pathname}${u.search}`
  } catch {
    return host
  }
}

/** What a scanned code is, in two words, and the one line that tells it from the others. Never the secret part: no Wi-Fi password here. */
export function describeScan(text: string): { title: string; line: string } {
  const found = readScanned(text)
  const one = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 80)
  switch (found.kind) {
    case 'url': return { title: 'Đường link', line: one(address(found.url, found.host)) }
    case 'wifi': return { title: 'Mạng Wi-Fi', line: one(found.ssid) }
    case 'transfer': return { title: 'Chuyển khoản', line: one(`${bankName(found.bin) ?? `Mã ${found.bin}`} · ${found.account}`) }
    case 'contact': return { title: 'Danh bạ', line: one(found.name || found.phone || found.email) }
    case 'phone': return { title: 'Số điện thoại', line: found.phone }
    case 'sms': return { title: 'Tin nhắn SMS', line: found.phone }
    case 'email': return { title: 'Email', line: one(found.to) }
    case 'place': return { title: 'Vị trí', line: formatPlace(found) }
    case 'event': return { title: 'Sự kiện', line: one(found.title || found.start) }
    default: return { title: 'Nội dung', line: one(text) }
  }
}

// ── What was scanned before ──────────────────────────────────────

/** Kept on this device only and left out of the backup file: a scanned code can hold a password. */
export const MAX_SCANS = 20
/** More than any QR code can hold; longer saved texts were not written by this page. */
const MAX_SCAN_LENGTH = 7100

export interface Scan {
  text: string
  /** When it was scanned, in ms. */
  at: number
}

export function sanitizeScans(raw: unknown): Scan[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: Scan[] = []
  for (const item of raw as unknown[]) {
    if (typeof item !== 'object' || item === null) continue
    const { text, at } = item as Record<string, unknown>
    if (typeof text !== 'string' || !text.trim() || text.length > MAX_SCAN_LENGTH || seen.has(text)) continue
    seen.add(text)
    out.push({ text, at: typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : 0 })
    if (out.length === MAX_SCANS) break
  }
  return out
}

/** Newest first; scanning the same code again moves it to the top instead of listing it twice. */
export function addScan(list: Scan[], text: string, at: number): Scan[] {
  if (!text.trim() || text.length > MAX_SCAN_LENGTH) return list
  return [{ text, at }, ...list.filter((s) => s.text !== text)].slice(0, MAX_SCANS)
}
