/**
 * Calculator core. Numbers are kept as exact fractions, so 0.1 × 3 − 0.3 is 0, 1 ÷ 3 × 3 is 1 and
 * large sums of money keep every digit. An expression is plain text: digits . + - * / ( ) %
 */

interface Fraction { n: bigint; d: bigint }

const ZERO = BigInt(0)
const ONE = BigInt(1)
const TEN = BigInt(10)
const pow10 = (n: number) => BigInt(`1${'0'.repeat(n)}`)
const abs = (n: bigint) => (n < ZERO ? -n : n)

function make(n: bigint, d: bigint): Fraction {
  let [a, b] = [abs(n), abs(d)]
  while (b !== ZERO) [a, b] = [b, a % b]
  const g = a === ZERO ? ONE : a
  return d < ZERO ? { n: -n / g, d: -d / g } : { n: n / g, d: d / g }
}

const add = (a: Fraction, b: Fraction) => make(a.n * b.d + b.n * a.d, a.d * b.d)
const mul = (a: Fraction, b: Fraction) => make(a.n * b.n, a.d * b.d)
const neg = (a: Fraction): Fraction => ({ n: -a.n, d: a.d })

function parseNumber(text: string): Fraction {
  const [whole, part = ''] = text.split('.')
  return make(BigInt(`${whole}${part}` || '0'), pow10(part.length))
}

// ── Evaluating ───────────────────────────────────────────────────

const NUMBER = /^(\d+\.?\d*|\.\d+)/

const BY_ZERO = 'Không chia được cho 0'
const UNREADABLE = 'Phép tính chưa đúng'

/** Value of a complete expression. Throws an Error with one of the messages above when there is none. */
function evaluateFraction(text: string): Fraction {
  let i = 0

  /** `percent`: the value is nothing but "x%", which + and − take as a share of what stands before it. */
  function factor(): { v: Fraction; percent: boolean } {
    if (text[i] === '-') {
      i++
      const f = factor()
      return { v: neg(f.v), percent: f.percent }
    }
    let v: Fraction
    if (text[i] === '(') {
      i++
      v = sum()
      if (text[i++] !== ')') throw new Error(UNREADABLE)
    } else {
      const m = NUMBER.exec(text.slice(i))
      if (!m) throw new Error(UNREADABLE)
      i += m[0].length
      v = parseNumber(m[0])
    }
    let percent = false
    while (text[i] === '%') {
      i++
      percent = true
      v = make(v.n, v.d * BigInt(100))
    }
    return { v, percent }
  }

  function product(): { v: Fraction; percent: boolean } {
    let left = factor()
    while (text[i] === '*' || text[i] === '/') {
      const divide = text[i++] === '/'
      const right = factor().v
      if (divide && right.n === ZERO) throw new Error(BY_ZERO)
      left = { v: mul(left.v, divide ? make(right.d, right.n) : right), percent: false }
    }
    return left
  }

  function sum(): Fraction {
    let total = product().v
    while (text[i] === '+' || text[i] === '-') {
      const minus = text[i++] === '-'
      const { v, percent } = product()
      const amount = percent ? mul(total, v) : v
      total = add(total, minus ? neg(amount) : amount)
    }
    return total
  }

  const value = sum()
  if (i < text.length) throw new Error(UNREADABLE)
  return value
}

// ── Writing numbers ──────────────────────────────────────────────

/** `sig` significant digits (rounded) and the power of ten of the first one. */
function significant(v: Fraction, sig: number): { digits: string; exp: number } {
  const n = abs(v.n)
  if (n === ZERO) return { digits: '0', exp: 0 }
  let exp = String(n).length - String(v.d).length
  if (exp >= 0 ? n < v.d * pow10(exp) : n * pow10(-exp) < v.d) exp--
  const shift = sig - 1 - exp
  const top = shift >= 0 ? n * pow10(shift) : n
  const bottom = shift >= 0 ? v.d : v.d * pow10(-shift)
  let digits = String((top * BigInt(2) + bottom) / (bottom * BigInt(2)))
  if (digits.length > sig) exp++
  digits = digits.slice(0, sig).replace(/0+$/, '')
  return { digits, exp }
}

function plain(digits: string, exp: number): string {
  if (exp < 0) return `0.${'0'.repeat(-exp - 1)}${digits}`
  if (digits.length <= exp + 1) return digits + '0'.repeat(exp + 1 - digits.length)
  return `${digits.slice(0, exp + 1)}.${digits.slice(exp + 1)}`
}

/** For the screen: exact when it fits, otherwise 12 significant digits (more for large amounts). */
function show(v: Fraction): string {
  const sign = v.n < ZERO ? '-' : ''
  if (v.d === ONE && String(abs(v.n)).length <= 21) return String(v.n)
  let s = significant(v, 15)
  const exact = parseNumber(plain(s.digits, Math.max(s.exp, -60)))
  if (exact.n !== abs(v.n) || exact.d !== v.d) s = significant(v, Math.min(21, Math.max(12, s.exp + 3)))
  if (s.exp > 20 || s.exp < -9) {
    s = significant(v, 12)
    return `${sign}${s.digits[0]}${s.digits.length > 1 ? `.${s.digits.slice(1)}` : ''}e${s.exp}`
  }
  return sign + plain(s.digits, s.exp)
}

/** For calculating on: enough digits that rounding never shows. */
function carry(v: Fraction): string {
  if (v.d === ONE) return String(v.n)
  const s = significant(v, 40)
  return (v.n < ZERO ? '-' : '') + plain(s.digits, s.exp)
}

// ── What the page uses ───────────────────────────────────────────

export type Outcome = { ok: true; text: string; carry: string } | { ok: false; error: string }

/** Drops a dangling operator or "(" and closes what is still open. */
export function complete(expr: string): string {
  const cut = expr.replace(/[-+*/(]+$/, '')
  return cut + ')'.repeat(Math.max(0, openCount(cut)))
}

const openCount = (expr: string) => expr.split('(').length - expr.split(')').length

export function evaluate(expr: string): Outcome {
  const text = complete(expr)
  if (!text) return { ok: false, error: '' }
  try {
    const v = evaluateFraction(text)
    return { ok: true, text: show(v), carry: carry(v) }
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.message === BY_ZERO ? BY_ZERO : UNREADABLE }
  }
}

/** Is there anything to work out, or just one number? */
export const isCalculation = (expr: string): boolean => /[-+*/%]/.test(complete(expr).replace(/^[-(]+/, ''))

const MAX_LENGTH = 200
const MAX_DIGITS = 21
/** Last number of the expression, if it ends with one. */
const lastNumber = (expr: string) => /[\d.]+$/.exec(expr)?.[0] ?? ''

/** The expression after pressing a key. A key that makes no sense there changes nothing. Keys: 0–9 000 . + - * / % ( ) () ⌫ */
export function press(expr: string, key: string): string {
  const last = expr.slice(-1)
  const number = lastNumber(expr)
  const afterValue = /[\d.)%]/.test(last)
  if (key === '⌫') {
    // A result carried over may hold more digits than it shows: remove it as a whole.
    if (number && shortNumber(number) !== number) return expr.slice(0, -number.length)
    return expr.slice(0, -1)
  }
  if (expr.length >= MAX_LENGTH) return expr
  if (/^\d+$/.test(key)) {
    if (last === ')' || last === '%') return `${expr}*${Number(key)}`
    if (number === '0') return expr.slice(0, -1) + Number(key)
    if (!number) return expr + Number(key)
    const room = MAX_DIGITS - number.replace('.', '').length
    return expr + key.slice(0, Math.max(0, room))
  }
  switch (key) {
    case '.':
      if (number) return number.includes('.') ? expr : `${expr}.`
      return `${expr}${afterValue ? '*' : ''}0.`
    case '+': case '*': case '/':
      if (afterValue) return expr + key
      return /[\d.)%]/.test(expr.replace(/[-+*/]+$/, '').slice(-1)) ? expr.replace(/[-+*/]+$/, key) : expr
    case '-':
      return last === '+' || last === '-' ? `${expr.slice(0, -1)}-` : `${expr}-`
    case '%':
      return afterValue && last !== '%' ? `${expr}%` : expr
    case '(':
      return `${expr}${afterValue ? '*' : ''}(`
    case ')':
      return afterValue && openCount(expr) > 0 ? `${expr})` : expr
    case '()':
      return press(expr, afterValue && openCount(expr) > 0 ? ')' : '(')
    default:
      return expr
  }
}

const group = (whole: string) => whole.replace(/\B(?=(\d{3})+$)/g, '\u202f')

/** 1234567.5 → "1 234 567.5" (narrow spaces: no mix-up between the Vietnamese and English use of . and ,). */
export function pretty(number: string): string {
  const m = /^(-?)(\d+)(.*)$/.exec(number)
  return m ? `${m[1] ? '−' : ''}${group(m[2])}${m[3].replace('e-', 'e−')}` : number
}

function shortNumber(number: string): string {
  return number.replace('.', '').length <= MAX_DIGITS ? number : show(parseNumber(number))
}

const SIGNS: Record<string, string> = { '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' }

/** The expression as people write it. */
export function prettyExpr(expr: string): string {
  return expr
    .replace(/(^|[-+*/(])-/g, '$1~')
    .replace(/[\d.]+|[-+*/]/g, (t) => SIGNS[t] ?? pretty(shortNumber(t)))
    .replace(/~/g, '−')
}

/** One pasted number, whichever way its thousands and decimals are marked; null if it isn't one. */
function readNumber(raw: string, dotThousands: boolean): string | null {
  const marks = raw.replace(/\d/g, '')
  if (!/\d/.test(raw) || !/^[.,]*$/.test(marks)) return null
  const lastMark = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','))
  if (lastMark < 0) return raw
  const mark = raw[lastMark]
  const thousands = /^\d{1,3}([.,]\d{3})+$/.test(raw)
  const mixed = marks.includes('.') && marks.includes(',')
  if (!mixed && thousands && (marks.length > 1 || mark === ',' || dotThousands)) return raw.replace(/[.,]/g, '')
  if (raw.split(mark).length > 2) return null
  return `${raw.slice(0, lastMark).replace(/[.,]/g, '') || '0'}.${raw.slice(lastMark + 1)}`
}

/** Pasted text → expression, or null when it isn't a calculation this calculator can read. */
export function parsePaste(text: string): string | null {
  // "26.500" alone could be 26.5; next to a đ sign or a number like 1.000.000 it is twenty-six thousand.
  const dotThousands = /[₫đ]|vnd/i.test(text) || /\d\.\d{3}\.\d{3}/.test(text)
  const joined = text.trim().replace(/[₫đ]|vnd/gi, '').replace(/=\s*$/, '').replace(/[×x]/gi, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-')
    .replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1')
  if (/[\d.,]\s+[\d.,]/.test(joined)) return null
  const clean = joined.replace(/\s/g, '')
  if (!clean || clean.length > MAX_LENGTH || /[^\d.,+\-*/()%]/.test(clean)) return null
  let bad = false
  const expr = clean.replace(/[\d.,]+/g, (raw) => {
    const n = readNumber(raw, dotThousands)
    if (n === null) bad = true
    return n ?? raw
  }).replace(/^\+/, '')
  if (bad) return null
  const result = evaluate(expr)
  return result.ok || result.error === BY_ZERO ? expr : null
}
