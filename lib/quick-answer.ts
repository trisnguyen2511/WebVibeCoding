import { evaluate, isCalculation, parsePaste, pretty, prettyExpr } from './calculator'
import { hexToHsl, hexToRgb, parseColor } from './color-utils'
import { describeCron, nextRuns, parseCron } from './cron'
import { addMonths, addWorkdays, inZone, parseMoment, relative } from './date-time'
import { fullName, makePerson, makePhone } from './fake-data'
import { findGoodDays, goodDaysOfMonth, lunarLabel, purposeOf, reasons, shareLine, type DayReading, type Purpose } from './good-days'
import { bestPlan, holidayPeriods, isProvisional, leaveLabel, nextHoliday, rangeLabel } from './leave-planner'
import { MAX_YEAR, MIN_YEAR, fromJd, isRealDate, lunarMonthLabel, toJd, toLunar, toSolar, weekday, yearName, yearZodiac, type SolarDate } from './lunar'
import { WEEKDAYS, countdown, formatSolar, holidaysOn, nextOccurrences, nextTet, pad2, validDayMonth } from './lunar-events'
import { DEFAULT_PASSWORD, MAX_LENGTH, MIN_LENGTH, makePassword, makePin, makeUuid, randomInt } from './password'
import { MAX_MONTHS, loan, monthsText, readAmount, readRate } from './interest'
import { fromGross, fromNet, rulesOn, salaryText } from './salary'
import { formatMoney, parseMoney } from './split-bill'
import { moneyInWords, removeAccents } from './text-tools'
import { readConversion, showNumber } from './units'
import { offsetOf, wallIn } from './zones'

/** What the search box can answer by itself, without opening a tool. */
export interface QuickAnswer {
  kind: 'math' | 'date' | 'time' | 'color' | 'unit' | 'code' | 'text' | 'salary' | 'secret' | 'random' | 'cron'
  text: string
  note: string
  copy: string
  /** The tool to continue in, and the link that takes the question there. */
  slug: string
  href: string
  /** A draw: pressing it draws again instead of copying. */
  again?: boolean
}

/** Things to type, shown to people who have not found the answers yet. */
export const QUICK_EXAMPLES: { label: string; examples: string[] }[] = [
  { label: 'Tính tiền', examples: ['15% của 2tr5', '45k * 3', 'lương 30tr', 'net 25tr 1 npt', 'vay 500tr 10% 5 năm'] },
  { label: 'Ngày tháng', examples: ['tết', 'nghỉ tết', 'nghỉ phép 2 ngày', 'ngày tốt tháng 2', 'rằm tháng 7', '23/12 âm', '45 ngày nữa', '20 ngày làm việc nữa', 'sinh 1995'] },
  { label: 'Đổi đơn vị', examples: ['5 inch sang cm', '70 kg sang lb', '2 chỉ vàng', '100°F', '1.5 GB sang MB'] },
  { label: 'Giờ & mã', examples: ['giờ tokyo', 'now', '30 8 * * 1-5', '0xff', '255 sang hex', '#7c3aed'] },
  { label: 'Chữ', examples: ['1.250.000 bằng chữ', 'bỏ dấu Nguyễn Văn Ánh'] },
  { label: 'Bốc thăm & tạo nhanh', examples: ['tung xu', 'xúc xắc', 'random 1-100', 'chọn phở, bún, cơm', 'uuid', 'mật khẩu 20'] },
]

const UNIT = '(k|nghìn|ngàn|nghin|ngan|triệu|trieu|tr|tỷ|tỉ|ty|ti)(?![a-zà-ỹđ])'
const SCALE: Record<string, string> = { k: '1000', n: '1000', t: '1000000' }
const scaleOf = (unit: string) => (/^t[ỷỉyi]$/.test(unit) ? '1000000000' : SCALE[unit[0]])

/** "2tr5 + 300k", "15% của 1,5 tỷ" → an expression the calculator reads. */
function readMath(text: string): string | null {
  let t = text.toLowerCase().replace(/=\s*$/, '').replace(/\s+(của|cua|nhân|nhan)\s+/g, '*').replace(/\s+chia\s+/g, '/').replace(/\s+(cộng|cong)\s+/g, '+').replace(/\s+(trừ|tru)\s+/g, '-')
  // 2tr5 is how people write 2.5 million.
  t = t.replace(/(\d+)(tr|k|tỷ|tỉ|ty)(\d)(?!\d)/g, '$1.$3$2')
  const units: string[] = []
  t = t.replace(new RegExp(`(\\d+(?:[.,]\\d{1,2})?)\\s*${UNIT}`, 'g'), (_, n: string, unit: string) => {
    const v = evaluate(`${n.replace(',', '.')}*${scaleOf(unit)}`)
    if (!v.ok) return _
    units.push(unit)
    return v.text
  })
  // A phone number or a code with dashes is not a subtraction.
  if (/(^|[^\d.,])0\d/.test(t)) return null
  const expr = parsePaste(t)
  return expr && (units.length > 0 || isCalculation(expr)) ? expr : null
}

function readDate(text: string, now: Date): SolarDate | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/.exec(text)
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  if (!m && !iso) return null
  // Without a year only "28/12" is a date: 1.5 and 10-2 are numbers.
  if (m && !m[3] && !text.includes('/')) return null
  const s = iso ? { y: +iso[1], m: +iso[2], d: +iso[3] } : { d: +m![1], m: +m![2], y: m![3] ? +m![3] : now.getFullYear() }
  return s.y >= MIN_YEAR && s.y <= MAX_YEAR && isRealDate(s) ? s : null
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim()
const jdOf = (d: Date) => toJd({ d: d.getDate(), m: d.getMonth() + 1, y: d.getFullYear() })
const inRange = (jd: number) => { const y = fromJd(jd).y; return y >= MIN_YEAR && y <= MAX_YEAR }

/** One day, said the way the date answers say it. `lead` goes first in the small line. */
function dayAnswer(jd: number, today: number, lead = '', slug = 'lunar-calendar'): QuickAnswer {
  const date = fromJd(jd)
  const l = toLunar(date)
  const full = `${WEEKDAYS[weekday(jd)]} ${formatSolar(date)}`
  const days = jd - today
  return {
    kind: 'date',
    text: full,
    note: [lead, `${l.d} ${lunarMonthLabel(l.m, l.leap).toLowerCase()} âm`, days < 0 ? `${-days} ngày trước` : countdown(days).toLowerCase(), holidaysOn(date, l)[0]?.name].filter(Boolean).join(' · '),
    copy: `${full} (${l.d}/${l.m}${l.leap ? ' nhuận' : ''} âm lịch)`,
    slug,
    href: `/tools/${slug}`,
  }
}

// ── Days asked in words ──────────────────────────────────────────

/** Words that only pad a question about Tết: "còn bao nhiêu ngày nữa đến tết". */
const PADDING = new Set(['bao', 'gio', 'khi', 'nao', 'con', 'may', 'nhieu', 'ngay', 'nua', 'den', 'toi', 'la', 'thi', 'vao', 'nam', 'nguyen', 'dan', 'am', 'lich', 'ta'])
const MONTH_WORDS: Record<string, number> = { gieng: 1, chap: 12, mot: 11 }

function readDay(p: string, today: number): QuickAnswer | null {
  if (/^(hom nay|today)( (la )?(ngay|thu) (may|bao nhieu|gi))?( am lich| am)?$|^(am lich|ngay am|lich am) hom nay$/.test(p)) return dayAnswer(today, today)
  if (/^(ngay mai|tomorrow|mai (la )?(ngay|thu) may)( (la )?(ngay|thu) may)?( am lich| am)?$/.test(p)) return dayAnswer(today + 1, today)
  if (/^(hom qua|yesterday)( (la )?(ngay|thu) may)?( am lich| am)?$/.test(p)) return dayAnswer(today - 1, today)

  const words = p.split(' ').filter((w) => !PADDING.has(w))
  if (words[0] === 'tet' && (words.length === 1 || (words.length === 2 && /^\d{4}$/.test(words[1])))) {
    const year = words[1] ? Number(words[1]) : null
    const solar = year !== null && year >= MIN_YEAR && year <= MAX_YEAR ? toSolar({ d: 1, m: 1, y: year, leap: false }) : null
    const tet = year === null ? nextTet(today) : solar && { jd: toJd(solar), year }
    return tet ? dayAnswer(tet.jd, today, `Tết ${yearName(tet.year)} ${yearZodiac(tet.year)}`) : null
  }
  if (words.join(' ') === 'giao thua') {
    const tet = nextTet(today + 1)
    return tet && dayAnswer(tet.jd - 1, today, `Đón năm ${yearName(tet.year)}`)
  }

  // A lunar day: "rằm", "mùng 1", "rằm tháng 7", "23/12 âm", "10/3/2027 âm".
  const said = /^(ram|(?:mung|mong|ngay) (\d{1,2}))(?: thang (gieng|chap|mot|\d{1,2}))?( am lich| am| al)?$/.exec(p)
  const slashed = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))? ?(?:am lich|am|al)$/.exec(p)
  if (slashed || (said && (said[4] || !said[1].startsWith('ngay')))) {
    const d = slashed ? Number(slashed[1]) : said![1] === 'ram' ? 15 : Number(said![2])
    const monthText = slashed ? slashed[2] : said![3]
    const m = monthText === undefined ? null : MONTH_WORDS[monthText] ?? Number(monthText)
    const y = slashed?.[3] ? Number(slashed[3]) : null
    if (m === null) {
      // The next time the moon reaches that day.
      for (let jd = today; jd < today + 62; jd++) if (toLunar(fromJd(jd)).d === d) return dayAnswer(jd, today)
      return null
    }
    if (!validDayMonth(d, m, true)) return null
    if (y !== null) {
      const solar = y >= MIN_YEAR && y <= MAX_YEAR ? toSolar({ d, m, y, leap: false }) : null
      return solar && dayAnswer(toJd(solar), today)
    }
    const next = nextOccurrences({ id: '', name: '', d, m, lunar: true }, today, 1)[0]
    return next === undefined ? null : dayAnswer(next, today)
  }

  // Counting from today: "45 ngày nữa", "sau 2 tuần", "20 ngày làm việc nữa", "10 ngày trước".
  const count = /^(sau |\+ ?)?(\d{1,4}) (ngay|tuan|thang)( lam viec)?( nua| sau| toi| truoc)?$/.exec(p)
  if (count && (count[1] || count[5]) && !(count[1] && count[5] === ' truoc')) {
    const n = Number(count[2]) * (count[5] === ' truoc' ? -1 : 1)
    const working = Boolean(count[4])
    if (working && count[3] !== 'ngay') return null
    const jd = working ? addWorkdays(today, n, 'sat-sun') : count[3] === 'thang' ? addMonths(today, n) : today + n * (count[3] === 'tuan' ? 7 : 1)
    if (!inRange(jd)) return null
    const unit = working ? 'ngày làm việc' : count[3] === 'tuan' ? 'tuần' : count[3] === 'thang' ? 'tháng' : 'ngày'
    // Plain days are already counted in the line itself.
    const lead = working || count[3] !== 'ngay' ? `${Math.abs(n)} ${unit} ${n < 0 ? 'trước' : 'nữa'}${working ? ', trừ T7, CN và lễ' : ''}` : ''
    return dayAnswer(jd, today, lead, 'date-time')
  }

  // A year: which animal, how old.
  const born = /^(?:sinh nam|sinh|nam|tuoi) (\d{4})$|^(\d{4}) (?:tuoi gi|tuoi con gi|con gi|la nam gi|la nam con gi|nam gi|nam con gi|bao nhieu tuoi|may tuoi|tuoi)$/.exec(p)
  if (born) {
    const y = Number(born[1] ?? born[2])
    const tet = y >= MIN_YEAR && y <= MAX_YEAR ? toSolar({ d: 1, m: 1, y, leap: false }) : null
    if (!tet) return null
    const age = fromJd(today).y - y
    const name = `${yearName(y)} ${yearZodiac(y)}`
    return {
      kind: 'date',
      text: name,
      note: [age > 0 && `Năm nay ${age} tuổi, tuổi mụ ${age + 1}`, `Tết năm đó: ${formatSolar(tet)}, sinh trước ngày này là tuổi ${yearName(y - 1)}`].filter(Boolean).join(' · '),
      copy: `${y}: năm ${yearName(y)}`,
      slug: 'lunar-calendar',
      href: '/tools/lunar-calendar',
    }
  }
  return null
}

// ── Days off ─────────────────────────────────────────────────────

/** "nghỉ tết 2027", "nghỉ lễ", "nghỉ phép 3 ngày": the public holidays and the leave days worth asking for. */
function readHoliday(p: string, today: number): QuickAnswer | null {
  const rest = (from: number, to: number) => `${to - from + 1} ngày, ${rangeLabel(from, to)}`
  const soon = (from: number) => (from > today ? countdown(from - today).toLowerCase() : 'đang nghỉ')
  const tet = /^(?:lich )?nghi tet(?: nguyen dan| am lich| am| ta)?(?: (\d{4}))?(?: may ngay| bao nhieu ngay| tu ngay nao| ngay nao)?$/.exec(p) ?? /^tet(?: (\d{4}))? (?:duoc )?nghi (?:may|bao nhieu) ngay$/.exec(p)
  if (tet) {
    const year = tet[1] ? Number(tet[1]) : nextTet(today)?.year
    const period = year ? holidayPeriods(year, 'sat-sun').find((h) => h.title === 'Tết Nguyên đán') : undefined
    if (!year || !period) return null
    return {
      kind: 'date',
      text: `Nghỉ ${rest(period.from, period.to)}`,
      note: [`Tết ${yearName(year)} ${yearZodiac(year)}`, 'tính cả cuối tuần và nghỉ bù', period.to >= today && soon(period.from), isProvisional(period, year) && 'dự kiến, chưa có thông báo'].filter(Boolean).join(' · '),
      copy: `Nghỉ Tết ${year}: ${rangeLabel(period.from, period.to)}`,
      slug: 'lunar-calendar',
      href: `/tools/lunar-calendar?tab=nghi-le&nam=${year}`,
    }
  }
  if (/^(?:lich )?(?:nghi le|ky nghi|le)(?: sap toi| tiep theo| gan nhat| toi)?$|^(?:bao gio|khi nao) (?:duoc )?nghi(?: le)?$/.test(p) && p !== 'le') {
    const next = nextHoliday(today, 'sat-sun')
    if (!next) return null
    const year = fromJd(next.from).y
    return {
      kind: 'date',
      text: `${next.title}: ${rest(next.from, next.to)}`,
      note: ['Kỳ nghỉ lễ sắp tới', soon(next.from), 'tính cả cuối tuần và nghỉ bù'].join(' · '),
      copy: `${next.title}: ${rangeLabel(next.from, next.to)}`,
      slug: 'lunar-calendar',
      href: `/tools/lunar-calendar?tab=nghi-le&nam=${year}`,
    }
  }
  const leave = /^(?:xin )?nghi phep(?: (\d{1,2}) ngay)?(?: ngay nao| khi nao| the nao)?(?: loi nhat| dep nhat)?$/.exec(p) ?? /^(\d{1,2}) ngay phep$/.exec(p)
  if (leave) {
    const budget = Math.min(15, Math.max(1, Number(leave[1] ?? 2)))
    // Late in a year there is nothing left to plan: look at the next one.
    const plans = [fromJd(today).y, fromJd(today).y + 1].filter((y) => y <= MAX_YEAR).map((y) => ({ year: y, plan: bestPlan(y, 'sat-sun', budget, today) }))
    const found = plans.find((x) => x.plan.breaks.length > 0)
    if (!found) return null
    const { year, plan } = found
    const pick = plan.breaks[0]
    const lead = plan.breaks.length > 1 ? `Kỳ đầu trong ${plan.breaks.length} kỳ nghỉ của ${plan.used} ngày phép năm ${year}` : `${pick.leave.length} ngày phép năm ${year}`
    return {
      kind: 'date',
      text: `Xin ${leaveLabel(pick.leave)}, nghỉ liền ${pick.length} ngày`,
      note: [lead, pick.periods[0]?.title, rangeLabel(pick.from, pick.to)].filter(Boolean).join(' · '),
      copy: `Xin nghỉ phép ${leaveLabel(pick.leave)}/${year}, nghỉ liền ${pick.length} ngày (${rangeLabel(pick.from, pick.to)})`,
      slug: 'lunar-calendar',
      href: `/tools/lunar-calendar?tab=nghi-phep&nam=${year}&phep=${budget}`,
    }
  }
  return null
}

// ── Clocks elsewhere ─────────────────────────────────────────────

const PLACES: [zone: string, name: string, keys: string][] = [
  ['Asia/Ho_Chi_Minh', 'Việt Nam', 'viet nam|vn|ha noi|sai gon|hcm'], ['UTC', 'UTC', 'utc|gmt'], ['Asia/Singapore', 'Singapore', 'singapore|sing'],
  ['Asia/Tokyo', 'Tokyo', 'tokyo|nhat|nhat ban|japan'], ['Asia/Seoul', 'Seoul', 'seoul|han|han quoc|korea'], ['Asia/Shanghai', 'Bắc Kinh', 'bac kinh|trung quoc|beijing|china|thuong hai'],
  ['Asia/Bangkok', 'Bangkok', 'bangkok|thai|thai lan'], ['Asia/Kolkata', 'Ấn Độ', 'an do|india|delhi|mumbai'], ['Asia/Dubai', 'Dubai', 'dubai'],
  ['Australia/Sydney', 'Sydney', 'sydney|uc|australia'], ['Europe/London', 'London', 'london|anh|uk'], ['Europe/Paris', 'Paris', 'paris|phap'],
  ['Europe/Berlin', 'Berlin', 'berlin|duc'], ['Europe/Moscow', 'Moscow', 'moscow|nga|moskva'], ['America/New_York', 'New York', 'new york|ny|nyc'],
  ['America/Los_Angeles', 'San Francisco', 'san francisco|sf|california|cali|los angeles'],
]

function readClock(p: string, now: number): QuickAnswer | null {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (/^(now|timestamp|unix|epoch|unix time|timestamp now)$/.test(p)) {
    const seconds = String(Math.floor(now / 1000))
    return { kind: 'time', text: seconds, note: `Unix timestamp lúc ${inZone(now, here)}`, copy: seconds, slug: 'date-time', href: '/tools/date-time' }
  }
  const m = /^(?:may gio|bay gio|gio|time)(?: o| tai| ben)? (.+?)(?: may gio| bay gio)?(?: roi)?$/.exec(p) ?? /^(?:o |tai |ben )?(.+?) (?:dang )?(?:may gio|bay gio|time|gio)(?: roi)?$/.exec(p)
  const place = m && PLACES.find(([, , keys]) => keys.split('|').includes(m[1]))
  if (!place) return null
  const [zone, name] = place
  const at = inZone(now, zone)
  const ahead = offsetOf(now, zone) - offsetOf(now, here)
  const hours = showNumber(Math.abs(ahead) / 60)
  const utc = offsetOf(now, zone) / 60
  return {
    kind: 'time',
    text: `${at.slice(11, 16)} ngày ${at.slice(0, 5)}`,
    note: `${name}${zone === 'UTC' ? '' : ` (UTC${utc < 0 ? '−' : '+'}${showNumber(Math.abs(utc))})`} · ${ahead === 0 ? 'cùng giờ với máy này' : `${ahead > 0 ? 'đi trước' : 'đi sau'} máy này ${hours} giờ`}`,
    copy: at,
    slug: 'date-time',
    href: '/tools/date-time',
  }
}

// ── Numbers in other bases ───────────────────────────────────────

const nibbles = (bits: string) => bits.padStart(Math.ceil(bits.length / 4) * 4, '0').replace(/(.{4})(?=.)/g, '$1 ')

function readBase(p: string): QuickAnswer | null {
  const answer = (text: string, note: string): QuickAnswer => ({ kind: 'code', text, note, copy: text.replace(/\s/g, ''), slug: 'calculator', href: '/tools/calculator' })
  if (/^0x[0-9a-f]{1,32}$/.test(p) || /^0b[01]{1,64}$/.test(p)) {
    const n = BigInt(p)
    const hex = p[1] === 'x'
    const other = hex ? (p.length <= 10 ? `nhị phân ${nibbles(n.toString(2))}` : '') : `hex 0x${n.toString(16).toUpperCase()}`
    return answer(n.toString(), [hex ? 'Hex sang thập phân' : 'Nhị phân sang thập phân', other].filter(Boolean).join(' · '))
  }
  const m = /^(\d{1,30}) (?:sang|to|ra|=|->) (?:he )?(hex|16|thap luc phan|bin|binary|2|nhi phan|oct|8|bat phan)$/.exec(p) ?? /^(?:doi )?(\d{1,30}) (?:he )?(hex|bin|binary|nhi phan|thap luc phan)$/.exec(p)
  if (!m) return null
  const n = BigInt(m[1])
  if (/^(hex|16|thap)/.test(m[2])) return answer(`0x${n.toString(16).toUpperCase()}`, `${m[1]} viết ở hệ 16`)
  if (/^(oct|8|bat)/.test(m[2])) return answer(`0o${n.toString(8)}`, `${m[1]} viết ở hệ 8`)
  return answer(`0b${nibbles(n.toString(2))}`, `${m[1]} viết ở hệ 2`)
}

// ── Pay ──────────────────────────────────────────────────────────

function readSalary(p: string, today: SolarDate): QuickAnswer | null {
  if (!/^(luong|gross|net|thuc nhan) /.test(p) && !/ (gross|net)$/.test(p)) return null
  const kind = /\b(gross|net|thuc nhan)\b/.exec(p)?.[1] ?? 'gross'
  const dependents = Number(/(\d) ?(?:npt|nguoi phu thuoc|phu thuoc)\b/.exec(p)?.[1] ?? 0)
  const amountText = p.replace(/\d ?(?:npt|nguoi phu thuoc|phu thuoc)\b/, '').replace(/\b(luong|gross|net|thuc nhan|sang|ra|to|la|bao nhieu|thang|mot|moi|\/)\b/g, ' ').replace(/trieu/g, 'tr').replace(/\s+/g, '')
  const amount = amountText ? parseMoney(salaryText(amountText)) : null
  if (!amount || amount < 1_000_000) return null
  const input = { rules: rulesOn(`${today.y}-${pad2(today.m)}-${pad2(today.d)}`), region: 0, dependents, insured: null, bonus: 0 }
  const fromNetPay = kind !== 'gross'
  const s = fromNetPay ? fromNet(amount, input) : fromGross(amount, input)
  const shown = fromNetPay ? s.gross : s.net
  return {
    kind: 'salary',
    text: `${fromNetPay ? 'Gross' : 'Net'} ${formatMoney(shown)}`,
    note: [`${fromNetPay ? 'Net' : 'Gross'} ${formatMoney(amount)}`, `bảo hiểm ${formatMoney(s.insurance)}`, `thuế ${formatMoney(s.tax)}`, `vùng I${dependents ? `, ${dependents} người phụ thuộc` : ''}`].join(' · '),
    copy: String(shown),
    slug: 'salary',
    href: `/tools/salary?${fromNetPay ? 'net' : 'gross'}=${amount}${dependents ? `&npt=${dependents}` : ''}`,
  }
}

/** "vay 500tr 10% 5 năm": the monthly payment with equal instalments. */
function readLoan(p: string): QuickAnswer | null {
  const m = /^vay (.+?) (?:lai (?:suat )?)?(\d{1,2}(?:[.,]\d{1,2})?) ?%(?: ?\/ ?nam| nam| mot nam)?(?: trong| tra gop| tra trong)? (\d{1,3}) (nam|thang)$/.exec(p)
  if (!m) return null
  const principal = readAmount(m[1])
  const rate = readRate(m[2])
  const months = Number(m[3]) * (m[4] === 'nam' ? 12 : 1)
  if (!principal || rate === null || months < 1 || months > MAX_MONTHS) return null
  const result = loan({ principal, months, rate, method: 'annuity', introMonths: 0, laterRate: 0 })
  return {
    kind: 'salary',
    text: `${formatMoney(result.rows[0].payment)} mỗi tháng`,
    note: [`Vay ${formatMoney(principal)}`, `${m[2].replace('.', ',')}%/năm`, monthsText(months), `tổng lãi ${formatMoney(result.totalInterest)}`].join(' · '),
    copy: String(result.rows[0].payment),
    slug: 'interest',
    href: `/tools/interest?vay=${principal}&lai=${rate}&thang=${months}`,
  }
}

/** "1250000 bằng chữ", "đọc số 1.250.000": the amount as written on an invoice. "bỏ dấu Tiếng Việt": accents off. */
function readText(text: string, p: string): QuickAnswer | null {
  const number = /^(?:doc so |doc )?(\d[\d.,]*) (?:bang chu|thanh chu|viet bang chu|doc la gi)$/.exec(p) ?? /^doc so (\d[\d.,]*)$/.exec(p)
  if (number) {
    const said = moneyInWords(number[1])
    const digits = number[1].replace(/[.,]/g, '')
    return said ? { kind: 'text', text: said, note: 'Số tiền bằng chữ', copy: said, slug: 'text-tools', href: `/tools/text-tools?so=${digits}` } : null
  }
  const plainText = /^(?:bỏ dấu|bo dau|không dấu|khong dau)\s*:?\s+(.+)$/i.exec(text)
  if (plainText && removeAccents(plainText[1]) !== plainText[1]) {
    const out = removeAccents(plainText[1])
    return { kind: 'text', text: out, note: 'Bỏ dấu tiếng Việt', copy: out, slug: 'text-tools', href: '/tools/text-tools' }
  }
  return null
}

// ── Good days ────────────────────────────────────────────────────

const PURPOSE_WORDS: [words: string, purpose: Purpose][] = [
  ['khai truong|mo cua hang|mo hang', 'opening'], ['cuoi hoi|cuoi|dam cuoi|ket hon|an hoi', 'wedding'], ['dong tho|khoi cong|xay nha', 'groundbreaking'],
  ['chuyen nha|nhap trach|don nha|ve nha moi', 'moving'], ['xuat hanh|di xa', 'travel'],
]
const GOOD_DAY = new RegExp(`^(?:xem |chon |tim )?ngay (?:tot|dep|hoang dao)(?: (?:de |cho )?(${PURPOSE_WORDS.map(([w]) => w).join('|')}))?(?: (?:trong )?thang (\\d{1,2})(?:(?: nam |[ /])(\\d{4}))?)?$`)
const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const isoDay = (s: SolarDate) => `${s.y}-${pad2(s.m)}-${pad2(s.d)}`

/** "ngày tốt tháng 2", "ngày đẹp khai trương tháng 2 2027", "ngày hoàng đạo": hoàng đạo days, Tam nương and Nguyệt kỵ left out. */
function readGoodDay(p: string, today: number): QuickAnswer | null {
  const m = GOOD_DAY.exec(p)
  if (!m) return null
  const purpose: Purpose = PURPOSE_WORDS.find(([w]) => m[1] !== undefined && w.split('|').includes(m[1]))?.[1] ?? 'general'
  const asked = purpose !== 'general'
  const noun = asked ? ` ${purposeOf(purpose).noun}` : ''
  // A day called good here has nothing held against it: no Tam nương, no Nguyệt kỵ, no trực to avoid.
  // For a purpose, the days whose trực suits it come first; a month without any falls back to the rest.
  const choose = (find: (favouredOnly: boolean) => DayReading[]) => {
    const suited = asked ? find(true) : []
    return suited.length > 0 ? suited : find(false).filter((d) => reasons(d, purpose).fit !== 'against')
  }
  const link = `/tools/lunar-calendar?tab=chon-ngay`
  const viec = asked ? `&viec=${purpose}` : ''
  const line = (d: DayReading) => `${WEEKDAYS[weekday(d.jd)]} ${formatSolar(d.solar)} (${lunarLabel(d.lunar)})`

  if (m[2] === undefined) {
    const next = choose((favouredOnly) => findGoodDays(today, today + 90, { skipAvoided: true, favouredOnly, purpose }))[0]
    if (!next) return null
    return {
      kind: 'date',
      text: `${WEEKDAYS[weekday(next.jd)]} ${formatSolar(next.solar)}`,
      note: [`Ngày tốt${noun} gần nhất`, `${lunarLabel(next.lunar)} âm`, reasons(next, purpose).why, countdown(next.jd - today).toLowerCase()].join(' · '),
      copy: shareLine(next, purpose),
      slug: 'lunar-calendar',
      href: `${link}${viec}`,
    }
  }

  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  const now = fromJd(today)
  let year = m[3] ? Number(m[3]) : month < now.m ? now.y + 1 : now.y
  let days = choose((favouredOnly) => goodDaysOfMonth(month, year, { skipAvoided: true, favouredOnly, purpose }))
  if (!m[3]) {
    // "tháng này" is asked for the days still to come; when none are left, the same month next year.
    days = days.filter((d) => d.jd >= today)
    if (days.length === 0) { year++; days = choose((favouredOnly) => goodDaysOfMonth(month, year, { skipAvoided: true, favouredOnly, purpose })) }
  }
  if (days.length === 0) return null
  const shown = days.slice(0, 3)
  const from = toJd({ d: 1, m: month, y: year })
  const to = (month === 12 ? toJd({ d: 1, m: 1, y: year + 1 }) : toJd({ d: 1, m: month + 1, y: year })) - 1
  return {
    kind: 'date',
    // A no-break space keeps each weekday with its date when the line wraps on a phone.
    text: shown.map((d) => `${SHORT_DAYS[weekday(d.jd)]}\u00a0${pad2(d.solar.d)}/${pad2(d.solar.m)}`).join(' · '),
    note: [`${shown.length < days.length ? `${shown.length} ngày đầu trong ${days.length}` : `${days.length}`} ngày tốt${noun} tháng ${month}/${year}`, `${pad2(shown[0].solar.d)}/${pad2(shown[0].solar.m)} là ${lunarLabel(shown[0].lunar)} âm, ${reasons(shown[0], purpose).why}`, 'đã bỏ Tam nương, Nguyệt kỵ'].join(' · '),
    copy: `Ngày tốt${noun} tháng ${month}/${year}: ${shown.map(line).join(', ')}`,
    slug: 'lunar-calendar',
    href: `${link}&tu=${isoDay(fromJd(from))}&den=${isoDay(fromJd(to))}${viec}`,
  }
}

// ── Cron ─────────────────────────────────────────────────────────

/** "30 8 * * 1-5", "@daily": a whole cron expression, said in words with its next run on this device's clock. */
function readCron(text: string, now: number): QuickAnswer | null {
  const words = text.split(/\s+/)
  const shortcut = words.length === 1 && words[0][0] === '@'
  // Five or six fields with something only cron writes: "1 2 3 4 5" and "1 * 2 * 3" are numbers and a sum.
  if (!shortcut && (words.length < 5 || words.length > 6 || !words.some((w) => /[*/?]|\d-\d|[a-z]{3}/i.test(w)) || /^\d+ \* \d+ \* \d+$/.test(words.join(' ')))) return null
  const parsed = parseCron(text)
  if (!parsed.ok) return null
  const { cron } = parsed
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  const next = nextRuns(cron, now, 1, here)[0]
  const sentence = describeCron(cron)
  let note = 'Không có lần chạy nào trong 12 năm tới'
  if (next !== undefined) {
    const w = wallIn(next, here)
    const clock = `${pad2(w.h)}:${pad2(w.min)}${cron.hasSeconds ? `:${pad2(Math.floor(next / 1000) % 60)}` : ''}`
    note = [`Lần tới: ${clock} ${WEEKDAYS[weekday(toJd(w))]} ${formatSolar(w)}`, `còn ${relative(next, now).replace(/ nữa$/, '')}`, 'giờ máy này'].join(' · ')
  }
  return { kind: 'cron', text: sentence, note, copy: sentence, slug: 'cron', href: `/tools/cron?expr=${encodeURIComponent(cron.text)}` }
}

// ── Made on the spot ─────────────────────────────────────────────

const clampLength = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

function readSecret(p: string, now: number): QuickAnswer | null {
  const answer = (text: string, note: string): QuickAnswer => ({ kind: 'secret', text, note: `${note} · tạo ngay trên máy này`, copy: text, slug: 'password', href: '/tools/password' })
  const uuid = /^(?:tao |new )?(?:uuid|guid) ?(?:v ?)?([47])?$/.exec(p)
  if (uuid) return answer(makeUuid(uuid[1] === '7' ? 7 : 4, now), `UUID v${uuid[1] ?? 4}`)
  const password = /^(?:tao |gen |random )(?:mat khau|password|pass|mk)(?: (\d{1,2}))?(?: ky tu)?$/.exec(p) ?? /^(?:mat khau|password|pass|mk) (\d{1,2})(?: ky tu)?$/.exec(p)
  if (password) {
    const length = clampLength(Number(password[1] ?? DEFAULT_PASSWORD.length), MIN_LENGTH, MAX_LENGTH)
    return answer(makePassword({ ...DEFAULT_PASSWORD, length }), `Mật khẩu ${length} ký tự`)
  }
  const pin = /^(?:tao )?(?:ma )?pin (\d{1,2})(?: so)?$/.exec(p) ?? /^tao (?:ma )?pin$/.exec(p)
  if (pin) {
    const length = clampLength(Number(pin[1] ?? 6), 4, 12)
    return answer(makePin(length), `PIN ${length} số`)
  }
  return null
}

const DICE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']
const HANDS = ['✌️ Kéo', '✊ Búa', '🖐️ Bao']

function readDraw(text: string, p: string, pick: (n: number) => number): QuickAnswer | null {
  const answer = (shown: string, note: string, copy = shown): QuickAnswer => ({ kind: 'random', text: shown, note, copy, slug: 'lucky-wheel', href: '/tools/lucky-wheel', again: true })
  if (/^(tung xu|tung dong xu|tung dong tien|sap ngua|sap hay ngua|ngua hay sap|coin|coin flip|flip|flip a coin)$/.test(p)) return answer(pick(2) ? 'Ngửa' : 'Sấp', 'Tung đồng xu')
  if (/^(oan tu ti|oan tu xi|keo bua bao|bua keo bao|rock paper scissors)$/.test(p)) return answer(HANDS[pick(3)], 'Oẳn tù tì')
  if (/^(co hay khong|co khong|nen hay khong|nen khong|co nen khong|yes no|yes or no)$/.test(p)) return answer(pick(2) ? 'Có' : 'Không', 'Hỏi trời')

  const dice = /^(?:tung |do |lac |gieo )?(?:(\d) )?(?:vien )?(?:xuc xac|xi ngau|xuc sac|dice)$/.exec(p) ?? /^roll(?: (\d))?$/.exec(p) ?? /^(\d)d6$/.exec(p)
  if (dice) {
    const rolls = Array.from({ length: clampLength(Number(dice[1] ?? 1), 1, 6) }, () => pick(6) + 1)
    const total = rolls.reduce((a, b) => a + b, 0)
    const faces = rolls.map((r) => DICE[r - 1]).join(' ')
    return rolls.length === 1 ? answer(`${faces} ${total}`, 'Xúc xắc 6 mặt', String(total)) : answer(`${faces} = ${total}`, `${rolls.length} xúc xắc: ${rolls.join(' + ')}`, String(total))
  }

  const range = /^(?:random|rand|ngau nhien|so ngau nhien|boc so|chon so|quay so)(?: tu)? (\d{1,9})(?: den | toi | to | ?- ?| )(\d{1,9})$/.exec(p)
  if (range) {
    const [low, high] = [Number(range[1]), Number(range[2])].sort((a, b) => a - b)
    if (low === high) return null
    return answer(String(low + pick(high - low + 1)), `Số ngẫu nhiên từ ${low} đến ${high}`)
  }

  const choose = /^(?:chọn giúp|chon giup|chọn|chon|pick|bốc|boc)\s*:?\s+(.+)$/i.exec(text)
  if (choose) {
    const options = choose[1].split(/\s*[,;|]\s*|\s+(?:hay|hoặc|hoac|or)\s+/i).map((o) => o.trim()).filter(Boolean)
    if (options.length < 2 || options.length > 20 || options.some((o) => o.length > 40)) return null
    return answer(options[pick(options.length)], `Chọn 1 trong ${options.length}`)
  }
  return null
}

/** "tên giả", "sđt giả": one invented name or mobile number for a form being tested. */
function readSample(p: string, now: number, pick: (n: number) => number): QuickAnswer | null {
  const rng = () => pick(1_000_000) / 1_000_000
  const answer = (text: string, note: string, copy = text): QuickAnswer => ({ kind: 'random', text, note, copy, slug: 'fake-data', href: '/tools/fake-data', again: true })
  if (/^(?:tao )?(?:ho ten|ho va ten|ten|ten nguoi) (?:gia|ngau nhien|mau|bia)$|^(?:fake|random) name$/.test(p)) return answer(fullName(makePerson(rng, 18, 60, now)), 'Tên bịa để test · không phải người thật')
  if (/^(?:tao )?(?:sdt|so dien thoai|so dt|so di dong) (?:gia|ngau nhien|mau|bia)$|^(?:fake|random) phone$/.test(p)) {
    const number = makePhone(rng, 'all', 'plain')
    return answer(`${number.slice(0, 4)} ${number.slice(4, 7)} ${number.slice(7)}`, 'Số bịa để test · đúng đầu số di động, có thể trùng số thật', number)
  }
  return null
}

function readUnit(text: string): QuickAnswer | null {
  const c = readConversion(text)
  if (!c) return null
  const result = showNumber(c.result)
  return {
    kind: 'unit',
    text: `${pretty(result)} ${c.to}`,
    // The rate is said the way round that gives a number above one: 1 giờ = 60 phút.
    note: [`${pretty(showNumber(c.value))} ${c.from}`, c.rate !== null && c.value !== 1 && (c.rate >= 1 ? `1 ${c.from} = ${pretty(showNumber(c.rate))} ${c.to}` : `1 ${c.to} = ${pretty(showNumber(1 / c.rate))} ${c.from}`)].filter(Boolean).join(' · '),
    copy: result,
    slug: 'calculator',
    href: `/tools/calculator?doi=${encodeURIComponent(`${showNumber(c.value, 12)} ${c.from} sang ${c.to}`)}`,
  }
}

/** `pick(n)` returns a whole number from 0 to n − 1; tests pass their own. */
export function quickAnswers(query: string, now = Date.now(), pick: (n: number) => number = randomInt): QuickAnswer[] {
  const text = query.trim()
  if (text.length < 2 || text.length > 100) return []

  if (/^#|^(rgb|hsl)a?\(/i.test(text)) {
    const hex = parseColor(text)
    if (!hex) return []
    const { r, g, b } = hexToRgb(hex)!
    const hsl = hexToHsl(hex)!
    return [{ kind: 'color', text: hex.toUpperCase(), note: `rgb(${r}, ${g}, ${b}) · hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)`, copy: hex.toUpperCase(), slug: 'color-palette', href: `/tools/color-palette?color=${encodeURIComponent(hex)}` }]
  }

  const today = new Date(now)
  const todayJd = jdOf(today)
  const p = plain(text)
  // Asked in words: one answer, and no second guess at what the words might also mean.
  const worded = readHoliday(p, todayJd) ?? readDay(p, todayJd) ?? readClock(p, now) ?? readBase(p) ?? readLoan(p) ?? readText(text, p) ?? readSalary(p, fromJd(todayJd)) ?? readSecret(p, now) ?? readDraw(text, p, pick) ?? readSample(p, now, pick) ?? readGoodDay(p, todayJd) ?? readCron(text, now) ?? readUnit(text)
  if (worded) return [worded]

  const out: QuickAnswer[] = []
  const date = readDate(text, today)
  if (date) {
    out.push(dayAnswer(toJd(date), todayJd))
  } else if (/^[1-9](\d{9}|\d{12})$/.test(text)) {
    const moment = parseMoment(text)
    if (moment) {
      const at = inZone(moment.ms, Intl.DateTimeFormat().resolvedOptions().timeZone)
      out.push({ kind: 'time', text: at, note: `${moment.read}, ${relative(moment.ms, now)}`, copy: at, slug: 'date-time', href: '/tools/date-time' })
    }
  }
  // 10/2 can be the 10th of February or 5: answer both. A full date is never a sum.
  if (!/^\d{1,4}([/.-])\d{1,2}\1\d{1,4}$/.test(text)) {
    const expr = readMath(text)
    const result = expr && evaluate(expr)
    if (expr && result && result.ok) out.push({ kind: 'math', text: pretty(result.text), note: isCalculation(expr) ? `${prettyExpr(expr)} =` : text, copy: result.text, slug: 'calculator', href: '/tools/calculator' })
  }
  return out
}
