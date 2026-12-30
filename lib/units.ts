// Everyday unit conversion, read from a sentence: "5 inch sang cm", "70kg = lb", "2 chỉ vàng", "100°F".

/** sign shown · size in the group's base unit · names people type (no accents) · unit a bare "5 inch" turns into · shift (temperature) */
type Row = [sign: string, factor: number, names: string, pair?: string, shift?: number]

const GROUPS: Row[][] = [
  [ // length, in metres
    ['mm', 0.001, 'mm|milimet|li'], ['cm', 0.01, 'cm|centimet|phan'], ['m', 1, 'm|met'], ['km', 1000, 'km|cay so|kilomet'],
    ['inch', 0.0254, 'inch|inches|in|"', 'cm'], ['ft', 0.3048, 'ft|feet|foot', 'm'], ['yard', 0.9144, 'yard|yards|yd', 'm'],
    ['dặm', 1609.344, 'dam|mile|miles|mi', 'km'], ['hải lý', 1852, 'hai ly|nmi', 'km'],
  ],
  [ // mass, in grams
    ['mg', 0.001, 'mg'], ['g', 1, 'g|gam|gram|gr'], ['kg', 1000, 'kg|ky|ki|can|kilogam'], ['lạng', 100, 'lang'], ['yến', 10_000, 'yen'],
    ['tạ', 100_000, 'ta'], ['tấn', 1_000_000, 'tan'], ['lb', 453.59237, 'lb|lbs|pound|pounds', 'kg'], ['oz', 28.349523125, 'oz|ounce|ounces', 'g'],
    ['chỉ', 3.75, 'chi vang|chi', 'g'], ['lượng', 37.5, 'luong vang|cay vang|luong', 'g'],
  ],
  [ // area, in square metres
    ['m²', 1, 'm2|m²|met vuong'], ['km²', 1_000_000, 'km2|km²'], ['ha', 10_000, 'ha|hecta|hec ta'],
    ['ft²', 0.09290304, 'ft2|ft²|sqft', 'm²'], ['acre', 4046.8564224, 'acre|acres|mau anh', 'm²'],
  ],
  [ // volume, in litres
    ['ml', 0.001, 'ml'], ['lít', 1, 'l|lit'], ['m³', 1000, 'm3|m³|khoi|met khoi'], ['gallon', 3.785411784, 'gallon|gallons|gal', 'lít'],
  ],
  [ // data, in bytes
    ['byte', 1, 'byte|bytes'], ['KB', 1024, 'kb'], ['MB', 1024 ** 2, 'mb'], ['GB', 1024 ** 3, 'gb'], ['TB', 1024 ** 4, 'tb'],
  ],
  [ // time, in seconds
    ['giây', 1, 's|giay|sec'], ['phút', 60, 'phut|min'], ['giờ', 3600, 'gio|h|tieng|hour|hours'], ['ngày', 86_400, 'ngay|day|days'], ['tuần', 604_800, 'tuan|week|weeks'],
  ],
  [ // speed, in metres per second
    ['km/h', 1 / 3.6, 'km/h|kmh|kph|km/gio'], ['m/s', 1, 'm/s'], ['mph', 0.44704, 'mph', 'km/h'], ['knot', 1852 / 3600, 'knot|knots', 'km/h'],
  ],
  [ // temperature, in kelvin
    ['°C', 1, 'c|°c|do c|celsius', undefined, 273.15], ['°F', 5 / 9, '°f|do f|fahrenheit|f', '°C', 459.67], ['K', 1, 'kelvin|do k|°k'],
  ],
]

const GROUP_LABELS = ['Độ dài', 'Khối lượng', 'Diện tích', 'Thể tích', 'Dữ liệu', 'Thời gian', 'Tốc độ', 'Nhiệt độ']
/** Said in full where the sign alone could puzzle. */
const FULL: Record<string, string> = { ft: 'ft (feet)', lb: 'lb (pound)', oz: 'oz (ounce)', 'chỉ': 'chỉ vàng', 'lượng': 'lượng vàng (cây)', K: 'K (Kelvin)', knot: 'knot (hải lý/giờ)', byte: 'byte' }

export interface UnitGroup { label: string; units: { sign: string; name: string }[] }
/** Every group and its units, smallest first, for pickers. */
export const UNIT_GROUPS: UnitGroup[] = GROUPS.map((rows, i) => ({ label: GROUP_LABELS[i], units: rows.map(([sign]) => ({ sign, name: FULL[sign] ?? sign })) }))

/** `value` of one unit in another of the same group; null when they do not belong together or the amount cannot exist. */
export function convert(value: number, from: string, to: string): number | null {
  const group = GROUPS.find((rows) => rows.some((r) => r[0] === from))
  const a = group?.find((r) => r[0] === from)
  const b = group?.find((r) => r[0] === to)
  if (!a || !b || !Number.isFinite(value)) return null
  const base = (value + (a[4] ?? 0)) * a[1]
  const result = base / b[1] - (b[4] ?? 0)
  return Number.isFinite(result) && base >= -1e-9 ? result : null
}

/** Too short or too common a word to stand without "sang …": "5 in", "2 chi", "100 f". */
const NEEDS_TARGET = new Set(['in', 'mi', 'f', 'dam', 'chi', 'luong'])

interface Found { row: Row; group: Row[] }

function find(name: string): Found | null {
  for (const group of GROUPS) {
    const row = group.find((r) => r[2].split('|').includes(name))
    if (row) return { row, group }
  }
  return null
}

export interface Conversion {
  /** Index into UNIT_GROUPS. */
  group: number
  value: number
  from: string
  result: number
  to: string
  /** How many `to` in one `from`; null where that is not a plain ratio (temperature). */
  rate: number | null
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')

/** "1,5" and "1.5" are both one and a half; "1.500,5" and "1,500.5" keep their thousands. */
export function readNumber(raw: string): number | null {
  if (!/^-?\d[\d.,]*$/.test(raw) || /[.,]$/.test(raw)) return null
  const marks = raw.replace(/[-\d]/g, '')
  if (marks.length <= 1) return Number(raw.replace(',', '.'))
  const last = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','))
  const mixed = marks.includes('.') && marks.includes(',')
  if (!mixed) return /^-?\d{1,3}([.,]\d{3})+$/.test(raw) ? Number(raw.replace(/[.,]/g, '')) : null
  return Number(`${raw.slice(0, last).replace(/[.,]/g, '')}.${raw.slice(last + 1)}`)
}

/** A conversion asked in words, or null when the text is something else. */
export function readConversion(text: string): Conversion | null {
  const t = plain(text).replace(/\?+$/, '').replace(/^(doi|quy doi|convert)\s+/, '').replace(/\s*(=>|->|→|=)\s*/g, ' = ').replace(/\s+/g, ' ').trim()
  if (t.length > 60) return null
  const asked = /^(-?[\d.,]+) ?(.+?) (?:(?:sang|ra|to|in|qua|thanh|bang|la|=)(?: bao nhieu)?|bao nhieu) (.+)$/.exec(t)
  const bare = asked ? null : /^(-?[\d.,]+) ?(.+)$/.exec(t)
  const m = asked ?? bare
  if (!m) return null
  const value = readNumber(m[1])
  const from = find(m[2])
  if (value === null || !Number.isFinite(value) || !from) return null
  if (bare && (!from.row[3] || NEEDS_TARGET.has(m[2]))) return null
  const to = asked ? find(asked[3]) : find(plain(from.row[3] ?? ''))
  if (!to || to.group !== from.group || to.row === from.row) return null
  // Null below absolute zero or for a negative length: not a real quantity.
  const result = convert(value, from.row[0], to.row[0])
  if (result === null) return null
  const shifted = from.row[4] !== undefined || to.row[4] !== undefined
  return { group: GROUPS.indexOf(from.group), value, from: from.row[0], result, to: to.row[0], rate: shifted ? null : from.row[1] / to.row[1] }
}

/** A few significant digits, never 0.30000000000000004. */
export function showNumber(n: number, digits = 6): string {
  if (n === 0) return '0'
  const abs = Math.abs(n)
  if (abs >= 1e15 || abs < 1e-6) return n.toExponential(3).replace(/\.?0+e/, 'e').replace('e+', 'e')
  // Whole numbers keep every digit: 1 GB is 1 073 741 824 bytes, not 1 073 740 000.
  return String(Number.isInteger(n) ? n : Number(n.toPrecision(Math.max(digits, Math.floor(Math.log10(abs)) + 1))))
}
