import { evaluate, isCalculation, parsePaste, pretty, prettyExpr } from './calculator'
import { hexToHsl, hexToRgb, parseColor } from './color-utils'
import { inZone, parseMoment, relative } from './date-time'
import { MAX_YEAR, MIN_YEAR, isRealDate, lunarMonthLabel, toJd, toLunar, weekday, type SolarDate } from './lunar'
import { WEEKDAYS, countdown, formatSolar, holidaysOn } from './lunar-events'

/** What the search box can answer by itself, without opening a tool. */
export interface QuickAnswer {
  kind: 'math' | 'date' | 'time' | 'color'
  text: string
  note: string
  copy: string
  /** The tool to continue in, and the link that takes the question there. */
  slug: string
  href: string
}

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

export function quickAnswers(query: string, now = Date.now()): QuickAnswer[] {
  const text = query.trim()
  if (text.length < 2 || text.length > 100) return []

  if (/^#|^(rgb|hsl)a?\(/i.test(text)) {
    const hex = parseColor(text)
    if (!hex) return []
    const { r, g, b } = hexToRgb(hex)!
    const hsl = hexToHsl(hex)!
    return [{ kind: 'color', text: hex.toUpperCase(), note: `rgb(${r}, ${g}, ${b}) · hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)`, copy: hex.toUpperCase(), slug: 'color-palette', href: `/tools/color-palette?color=${encodeURIComponent(hex)}` }]
  }

  const out: QuickAnswer[] = []
  const today = new Date(now)
  const date = readDate(text, today)
  if (date) {
    const jd = toJd(date)
    const l = toLunar(date)
    const holiday = holidaysOn(date, l)[0]
    const full = `${WEEKDAYS[weekday(jd)]} ${formatSolar(date)}`
    const days = jd - toJd({ d: today.getDate(), m: today.getMonth() + 1, y: today.getFullYear() })
    out.push({
      kind: 'date',
      text: full,
      note: [`${l.d} ${lunarMonthLabel(l.m, l.leap).toLowerCase()} âm`, days < 0 ? `${-days} ngày trước` : countdown(days).toLowerCase(), holiday?.name].filter(Boolean).join(' · '),
      copy: `${full} (${l.d}/${l.m}${l.leap ? ' nhuận' : ''} âm lịch)`,
      slug: 'lunar-calendar',
      href: '/tools/lunar-calendar',
    })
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
