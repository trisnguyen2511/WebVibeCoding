// Everyday text chores: accents off, letter case, identifiers, lines — and amounts written out in words.

// Built with RegExp(): the compile target has no /u literals.
const SEGMENT = new RegExp("\\p{L}[\\p{L}\\p{M}\\p{N}'’]*", 'gu')
const SENTENCE_START = new RegExp('(^|[.!?…]\\s+|\\n\\s*)(\\p{L})', 'gu')
const WORD = new RegExp("[\\p{L}\\p{N}][\\p{L}\\p{M}\\p{N}'’.,-]*", 'gu')

/** "Tiếng Việt" → "Tieng Viet". Works on text typed with composed or decomposed accents. */
export function removeAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC')
}

const upperFirst = (word: string) => word.charAt(0).toLocaleUpperCase('vi') + word.slice(1)

/** Every word with a capital: "nguyễn văn an" → "Nguyễn Văn An". */
export const titleCase = (text: string): string => text.toLocaleLowerCase('vi').replace(SEGMENT, upperFirst)

/** A capital after each full stop, question mark, exclamation mark or new line. */
export function sentenceCase(text: string): string {
  return text.toLocaleLowerCase('vi').replace(SENTENCE_START, (_, before: string, letter: string) => before + letter.toLocaleUpperCase('vi'))
}

/** The words of a phrase or an identifier, lowercase and without accents: "Tên Người_dùngMới" → ten, nguoi, dung, moi. */
export function words(text: string): string[] {
  return removeAccents(text)
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .filter(Boolean)
}

/** Applied line by line, so a list of names becomes a list of identifiers. */
const perLine = (fn: (line: string) => string) => (text: string) => text.split('\n').map((line) => (line.trim() ? fn(line) : line)).join('\n')

export const slug = perLine((line) => words(line).join('-'))
export const snakeCase = perLine((line) => words(line).join('_'))
export const constantCase = perLine((line) => words(line).join('_').toUpperCase())
export const camelCase = perLine((line) => words(line).map((w, i) => (i === 0 ? w : upperFirst(w))).join(''))
export const pascalCase = perLine((line) => words(line).map(upperFirst).join(''))

const lines = (text: string) => text.split('\n')
const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

export const sortLines = (text: string): string => lines(text).sort(collator.compare).join('\n')
export const reverseLines = (text: string): string => lines(text).reverse().join('\n')
/** Keeps the first of each; lines differing only in spaces at the ends count as the same. */
export function uniqueLines(text: string): string {
  const seen = new Set<string>()
  return lines(text).filter((line) => { const key = line.trim(); if (seen.has(key)) return false; seen.add(key); return true }).join('\n')
}
export const dropEmptyLines = (text: string): string => lines(text).filter((line) => line.trim() !== '').join('\n')
/** Spaces at the ends of each line go, runs of spaces inside become one. */
export const tidySpaces = (text: string): string => lines(text).map((line) => line.trim().replace(/[ \t\u00a0]+/g, ' ')).join('\n')
export const numberLines = (text: string): string => (text === '' ? '' : lines(text).map((line, i) => `${i + 1}. ${line}`).join('\n'))
export const joinLines = (text: string): string => lines(text).map((line) => line.trim()).filter(Boolean).join(', ')
export const splitToLines = (text: string): string => text.split(/\s*[,;]\s*|\n/).map((part) => part.trim()).filter(Boolean).join('\n')

export const TRANSFORMS = [
  { group: 'Chữ', items: [
    ['accents', 'Bỏ dấu', removeAccents], ['upper', 'CHỮ HOA', (t: string) => t.toLocaleUpperCase('vi')], ['lower', 'chữ thường', (t: string) => t.toLocaleLowerCase('vi')],
    ['title', 'Hoa Đầu Từ', titleCase], ['sentence', 'Hoa đầu câu', sentenceCase],
  ] },
  { group: 'Tên trong code', items: [
    ['slug', 'ten-khong-dau', slug], ['snake', 'snake_case', snakeCase], ['camel', 'camelCase', camelCase], ['pascal', 'PascalCase', pascalCase], ['constant', 'CONSTANT_CASE', constantCase],
  ] },
  { group: 'Dòng', items: [
    ['sort', 'Sắp xếp A→Z', sortLines], ['reverse', 'Đảo thứ tự', reverseLines], ['unique', 'Bỏ dòng trùng', uniqueLines], ['empty', 'Bỏ dòng trống', dropEmptyLines],
    ['tidy', 'Dọn khoảng trắng', tidySpaces], ['number', 'Đánh số', numberLines], ['join', 'Gộp một dòng', joinLines], ['split', 'Tách thành dòng', splitToLines],
  ] },
] as const satisfies readonly { group: string; items: readonly (readonly [string, string, (text: string) => string])[] }[]

export type TransformId = (typeof TRANSFORMS)[number]['items'][number][0]
export const transformOf = (id: string) => TRANSFORMS.flatMap((g) => g.items as readonly (readonly [string, string, (text: string) => string])[]).find(([key]) => key === id)

/** `letters` leaves spaces and line breaks out. */
export interface TextCount { characters: number; letters: number; words: number; lines: number; bytes: number }

/** Characters are counted as people see them: an emoji or an accented letter is one. */
export function countText(text: string): TextCount {
  const graphemes = typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter('vi', { granularity: 'grapheme' }).segment(text)).length : Array.from(text.normalize('NFC')).length
  return {
    characters: graphemes,
    letters: Array.from(text.normalize('NFC').replace(/\s/g, '')).length,
    words: text.match(WORD)?.length ?? 0,
    lines: text === '' ? 0 : lines(text).length,
    bytes: new TextEncoder().encode(text).length,
  }
}

// ── Numbers in words ─────────────────────────────────────────────

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
const SCALES = ['', 'nghìn', 'triệu']
export const MAX_WORD_DIGITS = 21

/** One group of three digits. `full` says "không trăm" and "linh", as groups after the first must. */
function triple(n: number, full: boolean): string {
  const [h, t, u] = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10]
  const out: string[] = []
  if (h > 0 || full) out.push(DIGITS[h], 'trăm')
  if (t === 0) { if (u > 0 && (h > 0 || full)) out.push('linh') }
  else if (t === 1) out.push('mười')
  else out.push(DIGITS[t], 'mươi')
  if (u === 1) out.push(t >= 2 ? 'mốt' : 'một')
  else if (u === 5) out.push(t >= 1 ? 'lăm' : 'năm')
  else if (u > 0) out.push(DIGITS[u])
  return out.join(' ')
}

/**
 * A whole number read aloud: "1250000" → "một triệu hai trăm năm mươi nghìn".
 * Takes digits with dots, commas or spaces between groups; null for anything else or beyond 21 digits.
 */
export function numberToWords(input: string): string | null {
  const text = input.trim().replace(/[₫đ]|vnd|đồng/gi, '').trim()
  const negative = /^[-−]/.test(text)
  const digits = text.replace(/^[-−]\s*/, '').replace(/[\s.,\u202f\u00a0]/g, '')
  if (!/^\d+$/.test(digits) || !/^\d{1,3}([\s.,\u202f\u00a0]?\d{3})*$|^\d+$/.test(text.replace(/^[-−]\s*/, ''))) return null
  const clean = digits.replace(/^0+(?=\d)/, '')
  if (clean.length > MAX_WORD_DIGITS) return null
  if (clean === '0') return 'không'
  return `${negative ? 'âm ' : ''}${say(clean, false)}`
}

/** Below a billion the groups are nghìn and triệu; what stands above is read as a number of its own, then "tỷ". */
function say(digits: string, full: boolean): string {
  if (digits.length > 9) {
    const low = digits.slice(-9)
    return [`${say(digits.slice(0, -9), full)} tỷ`, /^0+$/.test(low) ? '' : say(low, true)].filter(Boolean).join(' ')
  }
  const groups: number[] = []
  for (let end = digits.length; end > 0; end -= 3) groups.unshift(Number(digits.slice(Math.max(0, end - 3), end)))
  return groups
    .map((n, i) => (n === 0 ? '' : `${triple(n, full || i > 0)} ${SCALES[groups.length - 1 - i]}`.trim()))
    .filter(Boolean)
    .join(' ')
}

/** As written on invoices and contracts: "Một triệu hai trăm năm mươi nghìn đồng". */
export function moneyInWords(input: string, even = false): string | null {
  const said = numberToWords(input)
  return said === null ? null : `${said.charAt(0).toLocaleUpperCase('vi')}${said.slice(1)} đồng${even ? ' chẵn' : ''}`
}
