import { VI_WORDS } from './vi-words'

// How long a password someone already uses would hold. Runs on the device; the password goes nowhere.
//
// The password is cut into the pieces an attacker would try first — a well-known password, a word or a name,
// a year, a date, a run like "1234" or "qwerty", a repeated character — and whatever is left counts as random.
// The fewest guesses over all the ways of cutting it is the estimate.

/** Tried first by every cracking tool: the top of leaked lists, plus what people here pick. */
const COMMON = `
123456 123456789 12345678 12345 1234567 1234567890 111111 000000 123123 654321 666666 888888 121212 112233 123321 696969 789456 147258 159753 102030
password password1 passw0rd qwerty qwerty123 qwertyuiop asdfgh asdfghjkl zxcvbnm 1q2w3e 1q2w3e4r 1qaz2wsx qazwsx abc123 abcd1234 a123456 admin admin123
administrator root toor guest login welcome letmein master monkey dragon iloveyou princess football baseball superman batman shadow sunshine trustno1
matkhau matkhau123 anhyeuem emyeuanh yeuem yeuanh anhyeuem123 khongbiet khongco conyeume toilatoi vietnam vietnam123 hanoi saigon tinhyeu hoilamgi
iloveu loveyou love123 hello hello123 test test123 demo secret changeme default samsung iphone google facebook zalo momo
`.trim().split(/\s+/)

/** Given names and family names seen in a large share of local passwords. */
const NAMES = `
an anh bao binh chau chi cuong dat dung duong duc duy giang ha hai hang hanh hien hieu hoa hoang hong hung huong huy khanh khoa kien lam lan linh loan long
mai minh my nam nga ngan nghia ngoc nguyen nhan nhi nhung phong phuc phuong quan quang quoc quyen son tam tan thanh thao thinh thu thuy tien toan tram trang
tri trinh trung tu tuan tung tuyet van viet vinh vu vy xuan yen le pham tran phan vo dang bui do ho ngo ly truong dinh
`.trim().split(/\s+/)

const WORDS = new Set([...VI_WORDS, ...NAMES])
const COMMON_RANK = new Map(COMMON.map((p, i) => [p, i + 1]))
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890', '0987654321', 'poiuytrewq', 'lkjhgfdsa', 'mnbvcxz']
const LEET: Record<string, string> = { '@': 'a', '4': 'a', '0': 'o', '1': 'i', '!': 'i', '3': 'e', '$': 's', '5': 's', '7': 't' }
const LONGEST_WORD = 20

export type Weakness = 'common' | 'word' | 'year' | 'date' | 'run' | 'repeat' | 'short' | 'digits' | 'phone'

interface Piece { length: number; guesses: number; why?: Weakness }

const log2 = Math.log2

/** How many characters a cracker has to try per position, from the kinds of character present. */
function poolSize(password: string): number {
  let pool = 0
  if (/[a-z]/.test(password)) pool += 26
  if (/[A-Z]/.test(password)) pool += 26
  if (/\d/.test(password)) pool += 10
  if (/[^a-zA-Z\d\s]/.test(password) && /[\x21-\x7e]/.test(password.replace(/[a-zA-Z\d]/g, ''))) pool += 33
  if (/\s/.test(password)) pool += 1
  // Accented letters and other scripts: a cracker needs a far wider alphabet.
  if (/[^\x00-\x7f]/.test(password)) pool += 100
  return Math.max(pool, 10)
}

const unaccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')

/** Pieces that start at `i`, each with the number of guesses it costs. */
function piecesAt(chars: string[], i: number, pool: number): Piece[] {
  const out: Piece[] = [{ length: 1, guesses: pool }]
  const rest = chars.slice(i, i + LONGEST_WORD).join('')
  const lower = unaccent(rest).toLowerCase()

  // The same character again and again: "aaaa", "0000".
  let same = 1
  while (i + same < chars.length && chars[i + same] === chars[i]) same++
  if (same >= 3) out.push({ length: same, guesses: pool * same, why: 'repeat' })

  // A run up or down the alphabet, the digits or a keyboard row.
  let run = 1
  const step = rest.length > 1 ? rest.charCodeAt(1) - rest.charCodeAt(0) : 0
  if (Math.abs(step) === 1 && /^[a-z\d]{2}/i.test(rest)) {
    run = 2
    while (run < rest.length && /[a-z\d]/i.test(rest[run]) && rest.charCodeAt(run) - rest.charCodeAt(run - 1) === step) run++
  }
  for (const row of KEY_ROWS) {
    let n = 0
    const at = row.indexOf(lower[0])
    if (at >= 0) while (n < lower.length && row[at + n] === lower[n]) n++
    run = Math.max(run, n)
  }
  if (run >= 3) for (let n = 3; n <= run; n++) out.push({ length: n, guesses: 40 * n, why: 'run' })

  // A year, or a whole date: 1995, 25111995, 2511, 251195.
  const digits = /^\d+/.exec(rest)?.[0] ?? ''
  if (/^(19[4-9]\d|20[0-4]\d)/.test(digits)) out.push({ length: 4, guesses: 110, why: 'year' })
  for (const n of [8, 6, 4]) {
    const d = digits.slice(0, n)
    if (d.length < n) continue
    const [day, month] = [Number(d.slice(0, 2)), Number(d.slice(2, 4))]
    const yearOk = n !== 8 || /^(19|20)\d\d$/.test(d.slice(4))
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && yearOk) out.push({ length: n, guesses: n === 4 ? 372 : 372 * 110, why: 'date' })
  }

  // A well-known password, or a word or name — also with capitals and with @ for a, 0 for o.
  const plain = Array.from(lower).map((c) => LEET[c] ?? c).join('')
  for (let n = Math.min(lower.length, LONGEST_WORD); n >= 2; n--) {
    const typed = rest.slice(0, n)
    const exact = lower.slice(0, n)
    const read = plain.slice(0, n)
    const dressed = (/[A-Z]/.test(unaccent(typed)) ? 2 : 1) * (read !== exact ? 2 : 1)
    const rank = COMMON_RANK.get(exact) ?? COMMON_RANK.get(read)
    if (rank && n >= 4) out.push({ length: n, guesses: rank * dressed, why: 'common' })
    if (n >= 3 && (WORDS.has(exact) || WORDS.has(read))) out.push({ length: n, guesses: WORDS.size * dressed, why: 'word' })
  }
  return out
}

export interface PasswordCheck {
  /** log2 of the guesses an informed attacker needs, on average. */
  bits: number
  weaknesses: Weakness[]
  /** Seconds to get in: one machine cracking a stolen database, and a website that slows guessing down. */
  offline: number
  online: number
}

/** Guesses per second: a rig of graphics cards against a fast hash, and a login form that throttles. */
export const OFFLINE_RATE = 1e10
export const ONLINE_RATE = 10

/** Cheapest way to cover the characters with pieces, in bits, and what the pieces were. */
function cut(chars: string[], pool: number): { bits: number; reasons: Weakness[] } {
  const best: { bits: number; reasons: Weakness[] }[] = [{ bits: 0, reasons: [] }]
  for (let k = 1; k <= chars.length; k++) best.push({ bits: Infinity, reasons: [] })
  for (let i = 0; i < chars.length; i++) {
    for (const piece of piecesAt(chars, i, pool)) {
      const end = i + piece.length
      if (end > chars.length) continue
      const bits = best[i].bits + log2(piece.guesses)
      if (bits < best[end].bits) best[end] = { bits, reasons: piece.why ? [...best[i].reasons, piece.why] : best[i].reasons }
    }
  }
  return best[chars.length]
}

/**
 * Words joined by one separator ("con-meo-leo-cay") are guessed word by word; the separator is picked once,
 * not once per gap. Null when the password is not built that way.
 */
function phraseBits(password: string, pool: number): number | null {
  const separators = password.match(/[-._ ]/g)
  if (!separators || separators.length < 2 || separators.some((x) => x !== separators[0])) return null
  const parts = password.split(separators[0])
  if (parts.some((part) => part === '')) return null
  return log2(4) + parts.reduce((sum, part) => sum + cut(Array.from(part), pool).bits, 0)
}

export function checkPassword(password: string): PasswordCheck | null {
  if (!password) return null
  const chars = Array.from(password).slice(0, 128)
  const pool = poolSize(password)
  const found = cut(chars, pool)
  const weaknesses = new Set<Weakness>(found.reasons)
  if (/^\d+$/.test(password)) weaknesses.add(/^(0|84)\d{9}$/.test(password) ? 'phone' : 'digits')
  if (chars.length < 12) weaknesses.add('short')
  // A phone number is one of a few hundred million, however it is cut.
  const bits = Math.min(found.bits, phraseBits(chars.join(''), pool) ?? Infinity, weaknesses.has('phone') ? log2(3e8) : Infinity)
  const guesses = 2 ** Math.min(bits, 1000) / 2
  return { bits, weaknesses: Array.from(weaknesses), offline: guesses / OFFLINE_RATE, online: guesses / ONLINE_RATE }
}

export const WEAKNESS_TEXT: Record<Weakness, string> = {
  common: 'Nằm trong nhóm mật khẩu bị thử đầu tiên',
  word: 'Dựa trên một từ hoặc cái tên quen thuộc',
  year: 'Có năm sinh hoặc một năm dễ đoán',
  date: 'Có ngày tháng, thứ kẻ gian thử rất sớm',
  run: 'Có dãy liền nhau như 123, abc, qwerty',
  repeat: 'Lặp một ký tự nhiều lần',
  short: 'Ngắn hơn 12 ký tự',
  digits: 'Chỉ toàn số',
  phone: 'Giống một số điện thoại',
}

const AGES: [seconds: number, name: string][] = [[31_556_952, 'năm'], [2_629_746, 'tháng'], [86_400, 'ngày'], [3600, 'giờ'], [60, 'phút'], [1, 'giây']]

/** "3 giờ", "khoảng 2 triệu năm", "lâu hơn tuổi vũ trụ". */
export function howLong(seconds: number): string {
  if (seconds < 1) return 'chưa tới 1 giây'
  const years = seconds / AGES[0][0]
  if (years >= 1.38e10) return 'lâu hơn tuổi vũ trụ'
  if (years >= 1e9) return `khoảng ${Math.round(years / 1e9)} tỷ năm`
  if (years >= 1e6) return `khoảng ${Math.round(years / 1e6)} triệu năm`
  if (years >= 1e4) return `khoảng ${Math.round(years / 1e3).toLocaleString('vi-VN')} nghìn năm`
  const [size, name] = AGES.find(([s]) => seconds >= s)!
  return `${Math.floor(seconds / size).toLocaleString('vi-VN')} ${name}`
}
