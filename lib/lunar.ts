/**
 * Vietnamese lunisolar calendar, computed on the device.
 * Follows Hồ Ngọc Đức's published algorithm (new moons + sun longitude, after Meeus).
 */

/** Day boundary used by the calendar of the time: Beijing mean time, then UTC+8 from 1929, then UTC+7 from 1968. */
const JD_1929 = 2425613
const JD_1968 = 2439857
const zone = (jd: number) => (jd < JD_1929 ? 7 + 46 / 60 : jd < JD_1968 ? 8 : 7) / 24
const EPOCH = 2415021.076998695
const SYNODIC = 29.530588853

export interface SolarDate { d: number; m: number; y: number }
export interface LunarDate { d: number; m: number; y: number; leap: boolean }

/**
 * Years the UI offers. Checked day by day against Hồ Ngọc Đức's tables in this range; further out a few
 * new moons fall within seconds of midnight, where no short series can be trusted.
 */
export const MIN_YEAR = 1900
export const MAX_YEAR = 2050

/** Julian day number of a Gregorian date. */
export function toJd({ d, m, y }: SolarDate): number {
  const a = Math.floor((14 - m) / 12)
  const yy = y + 4800 - a
  const mm = m + 12 * a - 3
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045
}

export function fromJd(jd: number): SolarDate {
  const a = jd + 32044
  const b = Math.floor((4 * a + 3) / 146097)
  const c = a - Math.floor((b * 146097) / 4)
  const dd = Math.floor((4 * c + 3) / 1461)
  const e = c - Math.floor((1461 * dd) / 4)
  const mm = Math.floor((5 * e + 2) / 153)
  return {
    d: e - Math.floor((153 * mm + 2) / 5) + 1,
    m: mm + 3 - 12 * Math.floor(mm / 10),
    y: b * 100 + dd - 4800 + Math.floor(mm / 10),
  }
}

export const isRealDate = (s: SolarDate): boolean => {
  const back = fromJd(toJd(s))
  return back.d === s.d && back.m === s.m && back.y === s.y
}

/** 0 = Monday … 6 = Sunday. */
export const weekday = (jd: number): number => jd % 7

/** Day (local, UTC+7) of the k-th new moon after 1/1/1900. */
function newMoonDay(k: number): number {
  const T = k / 1236.85
  const T2 = T * T
  const T3 = T2 * T
  const dr = Math.PI / 180
  let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3
  jd += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr)
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3
  let c = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M)
  c += -0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr)
  c += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr))
  c += 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr))
  c += 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M))
  const deltaT = T < -11
    ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
    : -0.000278 + 0.000265 * T + 0.000262 * T2
  return Math.floor(jd + c - deltaT + 0.5 + zone(jd))
}

/** Sun longitude in degrees [0, 360) at local midnight starting day `jd`. */
function sunLongitude(jd: number): number {
  const T = (jd - 2451545.5 - zone(jd)) / 36525
  const T2 = T * T
  const dr = Math.PI / 180
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2
  const DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M)
    + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M)
  // Pull of the Moon and planets, then aberration and nutation: minutes that can move a term across midnight.
  const C = T + 1 // centuries since 1900
  const pull = 0.00134 * Math.cos((153.23 + 22518.7541 * C) * dr) + 0.00154 * Math.cos((216.57 + 45037.5082 * C) * dr)
    + 0.002 * Math.cos((312.69 + 32964.3577 * C) * dr) + 0.00179 * Math.sin((350.74 + 445267.1142 * C) * dr)
    + 0.00178 * Math.sin((231.19 + 20.2 * C) * dr)
  const L = L0 + DL + pull - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * T) * dr)
  return L - 360 * Math.floor(L / 360)
}

const sunSector = (jd: number) => Math.floor(sunLongitude(jd) / 30)

/** First day of the month holding the winter solstice (lunar month 11) of solar year `y`. */
function month11(y: number): number {
  const k = Math.floor((toJd({ d: 31, m: 12, y }) - 2415021) / SYNODIC)
  const start = newMoonDay(k)
  return sunSector(start) >= 9 ? newMoonDay(k - 1) : start
}

/** Months from month 11 to the leap month — the first one without a major solar term. */
function leapOffset(a11: number): number {
  const k = Math.floor((a11 - EPOCH) / SYNODIC + 0.5)
  let i = 1
  let sector = sunSector(newMoonDay(k + i))
  let last: number
  do {
    last = sector
    i++
    sector = sunSector(newMoonDay(k + i))
  } while (sector !== last && i < 14)
  return i - 1
}

export function toLunar(s: SolarDate): LunarDate {
  const jd = toJd(s)
  let k = Math.floor((jd - EPOCH) / SYNODIC) + 1
  while (newMoonDay(k) > jd) k--
  const start = newMoonDay(k)
  let a11 = month11(s.y)
  let b11 = a11
  let y = s.y
  if (a11 >= start) a11 = month11(s.y - 1)
  else { y = s.y + 1; b11 = month11(s.y + 1) }
  const diff = Math.floor((start - a11) / 29)
  let m = diff + 11
  let leap = false
  if (b11 - a11 > 365) {
    const off = leapOffset(a11)
    if (diff >= off) { m = diff + 10; leap = diff === off }
  }
  if (m > 12) m -= 12
  if (m >= 11 && diff < 4) y -= 1
  return { d: jd - start + 1, m, y, leap }
}

/** First day and length of a lunar month, or null when that leap month does not exist. */
function lunarMonthSpan(m: number, y: number, leap: boolean): { start: number; days: number } | null {
  const a11 = month11(m < 11 ? y - 1 : y)
  const b11 = month11(m < 11 ? y : y + 1)
  const k = Math.floor(0.5 + (a11 - EPOCH) / SYNODIC)
  let off = m - 11
  if (off < 0) off += 12
  if (b11 - a11 > 365) {
    const at = leapOffset(a11)
    const leapMonth = ((at + 9) % 12) + 1
    if (leap && m !== leapMonth) return null
    if (leap || off >= at) off++
  } else if (leap) return null
  const start = newMoonDay(k + off)
  return { start, days: newMoonDay(k + off + 1) - start }
}

export const lunarMonthDays = (m: number, y: number, leap = false): number => lunarMonthSpan(m, y, leap)?.days ?? 0

/** Null when the date does not exist (day 30 of a short month, or no such leap month). */
export function toSolar({ d, m, y, leap }: LunarDate): SolarDate | null {
  const span = lunarMonthSpan(m, y, leap)
  if (!span || d < 1 || d > span.days) return null
  return fromJd(span.start + d - 1)
}

/** The leap month of lunar year `y`, or 0. */
export function leapMonthOf(y: number): number {
  for (let m = 1; m <= 12; m++) if (lunarMonthSpan(m, y, true)) return m
  return 0
}

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý']
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi']
const ZODIAC = ['🐭', '🐃', '🐯', '🐱', '🐲', '🐍', '🐴', '🐐', '🐵', '🐔', '🐶', '🐷']

export const yearName = (y: number): string => `${CAN[(y + 6) % 10]} ${CHI[(y + 8) % 12]}`
export const yearZodiac = (y: number): string => ZODIAC[(y + 8) % 12]
export const monthName = (m: number, y: number): string => `${CAN[(y * 12 + m + 3) % 10]} ${CHI[(m + 1) % 12]}`
export const dayName = (jd: number): string => `${CAN[(jd + 9) % 10]} ${CHI[(jd + 1) % 12]}`

/** "Tháng Giêng", "Tháng Chạp", "Tháng 6 nhuận"… */
export function lunarMonthLabel(m: number, leap: boolean): string {
  const base = m === 1 ? 'Giêng' : m === 12 ? 'Chạp' : String(m)
  return `Tháng ${base}${leap ? ' nhuận' : ''}`
}

const GOOD_HOURS = ['110100101100', '001101001011', '110011010010', '101100110100', '001011001101', '010010110011']

export function goodHours(jd: number): { name: string; from: number; to: number }[] {
  const row = GOOD_HOURS[((jd + 1) % 12) % 6]
  return CHI.map((name, i) => ({ name, from: (i * 2 + 23) % 24, to: (i * 2 + 1) % 24 })).filter((_, i) => row[i] === '1')
}

const TERMS = [
  'Xuân phân', 'Thanh minh', 'Cốc vũ', 'Lập hạ', 'Tiểu mãn', 'Mang chủng', 'Hạ chí', 'Tiểu thử', 'Đại thử', 'Lập thu',
  'Xử thử', 'Bạch lộ', 'Thu phân', 'Hàn lộ', 'Sương giáng', 'Lập đông', 'Tiểu tuyết', 'Đại tuyết', 'Đông chí', 'Tiểu hàn',
  'Đại hàn', 'Lập xuân', 'Vũ thủy', 'Kinh trập',
]
const termIndex = (jd: number) => Math.floor(sunLongitude(jd) / 15)

/** Solar term in force on that day; `starts` marks its first day. */
export function solarTerm(jd: number): { name: string; starts: boolean } {
  const now = termIndex(jd + 1)
  return { name: TERMS[now], starts: now !== termIndex(jd) }
}

/** Index of that day's solar term: 0 = Xuân phân, one step per 15° of the sun, 21 = Lập xuân. */
export const solarTermIndex = (jd: number): number => termIndex(jd + 1)

/** 0 = Tý … 11 = Hợi, the branch of the day. */
export const dayChi = (jd: number): number => (jd + 1) % 12
export const chiName = (i: number): string => CHI[((i % 12) + 12) % 12]
