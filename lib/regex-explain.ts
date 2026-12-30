// Cuts a JavaScript regular expression into its pieces and says, in short Vietnamese, what each one does.
// The same pieces drive the code export, so every piece keeps its exact source text: joined back they give the pattern.

export type TokenKind =
  | 'literal' // a character that stands for itself
  | 'escaped' // \. \/ and the like: an escaped character that stands for itself
  | 'char' // \n \t \x41 \u00e1 \u{1F600} \cJ \0: one specific character written as a code
  | 'class' // \d \w \s and their opposites
  | 'property' // \p{L} \P{L}
  | 'any' // .
  | 'anchor' // ^ $ \b \B
  | 'set' // [...]
  | 'open' // ( (?: (?<name> (?= (?! (?<= (?<!
  | 'close' // )
  | 'or' // |
  | 'repeat' // * + ? {n,m}, lazy or not
  | 'backref' // \1 \k<name>
  | 'unknown'

export type GroupKind = 'capture' | 'named' | 'plain' | 'ahead' | 'not-ahead' | 'behind' | 'not-behind' | 'unknown'

/** One thing inside [...]. A dash that makes a range is its own item. */
export interface SetItem { raw: string; kind: 'literal' | 'escaped' | 'char' | 'class' | 'property' | 'dash'; codePoint?: number }

export interface RegexToken {
  kind: TokenKind
  raw: string
  start: number
  /** How many groups this piece sits inside. */
  depth: number
  note: string
  group?: GroupKind
  /** Group name, for (?<name> and \k<name>. */
  name?: string
  /** Capture number, for capturing groups and \1. */
  number?: number
  /** The character a `char` piece stands for. */
  codePoint?: number
  lazy?: boolean
  negated?: boolean
  items?: SetItem[]
}

const q = (s: string) => `«${s}»`

const CLASS_NOTE: Record<string, [one: string, inSet: string]> = {
  d: ['một chữ số (0–9)', 'chữ số'],
  D: ['một ký tự không phải chữ số', 'ký tự không phải chữ số'],
  w: ['một chữ cái không dấu, chữ số hoặc _', 'chữ không dấu, số, _'],
  W: ['một ký tự không phải chữ, số hay _', 'ký tự không phải chữ, số, _'],
  s: ['một khoảng trắng (dấu cách, tab, xuống dòng)', 'khoảng trắng'],
  S: ['một ký tự không phải khoảng trắng', 'ký tự không phải khoảng trắng'],
}

const CONTROL: Record<string, [code: number, name: string]> = {
  n: [10, 'xuống dòng'], r: [13, 'về đầu dòng (CR)'], t: [9, 'tab'], f: [12, 'sang trang (FF)'], v: [11, 'tab dọc'], '0': [0, 'ký tự rỗng (NUL)'],
}

const PROPERTY: Record<string, string> = {
  L: 'chữ cái của mọi ngôn ngữ, kể cả chữ có dấu', Letter: 'chữ cái của mọi ngôn ngữ, kể cả chữ có dấu',
  Lu: 'chữ cái in hoa', Uppercase_Letter: 'chữ cái in hoa', Ll: 'chữ cái thường', Lowercase_Letter: 'chữ cái thường',
  N: 'chữ số của mọi hệ chữ', Number: 'chữ số của mọi hệ chữ', Nd: 'chữ số thập phân', Decimal_Number: 'chữ số thập phân',
  P: 'dấu câu', Punctuation: 'dấu câu', S: 'ký hiệu', Symbol: 'ký hiệu', Sc: 'ký hiệu tiền tệ', Currency_Symbol: 'ký hiệu tiền tệ',
  Z: 'khoảng trắng', Separator: 'khoảng trắng', Zs: 'dấu cách các loại', M: 'dấu rời (dấu thanh gõ tách khỏi chữ)', Mark: 'dấu rời (dấu thanh gõ tách khỏi chữ)',
  Emoji: 'emoji', Emoji_Presentation: 'emoji', Extended_Pictographic: 'emoji và hình vẽ',
  Alphabetic: 'chữ cái', Uppercase: 'chữ in hoa', Lowercase: 'chữ thường', White_Space: 'khoảng trắng', ASCII: 'ký tự ASCII',
}

function propertyNote(name: string): string {
  const script = /^(?:Script|sc|Script_Extensions|scx)=(\w+)$/.exec(name)
  if (script) return `chữ thuộc hệ chữ ${script[1]}`
  const general = /^(?:General_Category|gc)=(\w+)$/.exec(name)
  return PROPERTY[general ? general[1] : name] ?? `ký tự thuộc nhóm Unicode ${q(name)}`
}

/** How a single character is shown in an explanation. */
function charName(ch: string): string {
  if (ch === ' ') return 'dấu cách'
  if (ch === '\n') return 'xuống dòng'
  if (ch === '\t') return 'tab'
  if (ch === '\r') return 'CR'
  return q(ch)
}

const hex = (n: number) => `U+${n.toString(16).toUpperCase().padStart(4, '0')}`

function codeNote(code: number): string {
  if (code > 0x10ffff) return 'mã ký tự không hợp lệ'
  const control = Object.values(CONTROL).find(([c]) => c === code)
  if (control) return control[1]
  if (code < 32 || (code >= 0xd800 && code <= 0xdfff)) return `ký tự mã ${hex(code)}`
  return `ký tự ${q(String.fromCodePoint(code))} (${hex(code)})`
}

interface Escape { raw: string; kind: 'escaped' | 'char' | 'class' | 'property' | 'anchor' | 'backref' | 'unknown'; note: string; codePoint?: number; name?: string; number?: number; negated?: boolean }

/** Reads the escape that starts at pattern[at] === '\\'. */
function readEscape(pattern: string, at: number, unicode: boolean, inSet: boolean): Escape {
  const rest = pattern.slice(at)
  const c = pattern[at + 1]
  if (c === undefined) return { raw: '\\', kind: 'unknown', note: 'dấu \\ đứng cuối, thiếu ký tự theo sau' }
  if (c in CLASS_NOTE) return { raw: `\\${c}`, kind: 'class', note: CLASS_NOTE[c][inSet ? 1 : 0], negated: c === c.toUpperCase() }
  if (c === 'b' && inSet) return { raw: '\\b', kind: 'char', note: 'ký tự xoá lùi (backspace)', codePoint: 8 }
  if (c === 'b') return { raw: '\\b', kind: 'anchor', note: 'ranh giới từ: chỗ giáp giữa chữ/số và ký tự khác' }
  if (c === 'B' && !inSet) return { raw: '\\B', kind: 'anchor', note: 'không phải ranh giới từ' }
  const digits = /^\\([1-9]\d?)/.exec(rest)
  if (digits && !inSet) return { raw: digits[0], kind: 'backref', note: `lặp lại đúng đoạn mà nhóm ${digits[1]} đã khớp`, number: Number(digits[1]) }
  if (c in CONTROL && !(c === '0' && /^\\0\d/.test(rest))) return { raw: `\\${c}`, kind: 'char', note: CONTROL[c][1], codePoint: CONTROL[c][0] }
  const byName = /^\\k<([^>]+)>/.exec(rest)
  if (byName && !inSet) return { raw: byName[0], kind: 'backref', note: `lặp lại đúng đoạn mà nhóm ${q(byName[1])} đã khớp`, name: byName[1] }
  const coded = /^\\x([0-9a-fA-F]{2})/.exec(rest) ?? /^\\u([0-9a-fA-F]{4})/.exec(rest) ?? (unicode ? /^\\u\{([0-9a-fA-F]{1,6})\}/.exec(rest) : null)
  if (coded) {
    const code = parseInt(coded[1], 16)
    return { raw: coded[0], kind: 'char', note: codeNote(code), codePoint: code }
  }
  // Without the u flag \u{1F600} is the letter u followed by braces, which is never what was meant.
  const braced = /^\\u\{[0-9a-fA-F]{1,6}\}/.exec(rest)
  if (braced) return { raw: braced[0], kind: 'unknown', note: `cần bật cờ u thì ${braced[0]} mới là mã của một ký tự` }
  const ctrl = /^\\c([A-Za-z])/.exec(rest)
  if (ctrl) {
    const code = ctrl[1].toUpperCase().charCodeAt(0) - 64
    return { raw: ctrl[0], kind: 'char', note: `ký tự điều khiển Ctrl+${ctrl[1].toUpperCase()}`, codePoint: code }
  }
  const prop = /^\\([pP])\{([^}]*)\}/.exec(rest)
  if (prop && unicode) {
    const not = prop[1] === 'P'
    const what = propertyNote(prop[2])
    return { raw: prop[0], kind: 'property', note: inSet ? (not ? `không phải ${what}` : what) : `một ký tự ${not ? 'không phải ' : 'là '}${what}`, name: prop[2], negated: not }
  }
  if (prop) return { raw: prop[0], kind: 'unknown', note: `cần bật cờ u thì ${prop[0]} mới có nghĩa là nhóm ký tự Unicode` }
  if (/\d/.test(c)) return { raw: /^\\\d+/.exec(rest)?.[0] ?? `\\${c}`, kind: 'unknown', note: 'mã ký tự kiểu bát phân cũ, nên viết lại bằng \\x hoặc \\u' }
  if (/[a-zA-Z]/.test(c)) {
    // An escaped letter or digit with no meaning of its own: legal without the u flag, an error with it.
    return { raw: `\\${c}`, kind: unicode ? 'unknown' : 'escaped', note: unicode ? `\\${c} không có nghĩa khi bật cờ u` : `đúng ký tự ${q(c)}`, codePoint: c.codePointAt(0) }
  }
  const ch = String.fromCodePoint(pattern.codePointAt(at + 1) ?? 0)
  return { raw: `\\${ch}`, kind: 'escaped', note: inSet ? charName(ch) : `đúng ký tự ${charName(ch)}`, codePoint: ch.codePointAt(0) }
}

/** The items between [ and ]. `end` is the index just past the closing bracket, or -1 when it never closes. */
function readSet(pattern: string, at: number, unicode: boolean): { items: SetItem[]; negated: boolean; end: number } {
  let i = at + 1
  const negated = pattern[i] === '^'
  if (negated) i++
  const items: SetItem[] = []
  while (i < pattern.length) {
    const c = pattern[i]
    if (c === ']') return { items, negated, end: i + 1 }
    if (c === '\\') {
      const e = readEscape(pattern, i, unicode, true)
      items.push({ raw: e.raw, kind: e.kind === 'class' || e.kind === 'property' || e.kind === 'char' ? e.kind : 'escaped', codePoint: e.codePoint })
      i += e.raw.length
      continue
    }
    const ch = String.fromCodePoint(pattern.codePointAt(i) ?? 0)
    // A dash between two single characters makes a range; first, last or next to \d it is just a dash.
    const prev = items[items.length - 1]
    const range = c === '-' && prev !== undefined && prev.kind !== 'class' && prev.kind !== 'property' && prev.kind !== 'dash' && pattern[i + 1] !== undefined && pattern[i + 1] !== ']' && items[items.length - 2]?.kind !== 'dash'
    items.push(range ? { raw: '-', kind: 'dash' } : { raw: ch, kind: 'literal', codePoint: ch.codePointAt(0) })
    i += ch.length
  }
  return { items, negated, end: -1 }
}

function itemName(item: SetItem, unicode: boolean): string {
  if (item.kind === 'literal') return charName(item.raw)
  return readEscape(item.raw, 0, unicode, true).note
}

function setNote(items: SetItem[], negated: boolean, unicode: boolean): string {
  if (items.length === 0) return negated ? 'một ký tự bất kỳ, kể cả xuống dòng' : 'không khớp với ký tự nào'
  const parts: string[] = []
  for (let i = 0; i < items.length; i++) {
    const a = items[i]
    const b = items[i + 2]
    if (items[i + 1]?.kind === 'dash' && b) {
      const side = (x: SetItem) => (x.kind === 'literal' ? (x.raw === ' ' ? 'dấu cách' : x.raw) : x.kind === 'escaped' ? x.raw.slice(1) : x.raw)
      parts.push(`${side(a)} đến ${side(b)}`)
      i += 2
    } else {
      parts.push(itemName(a, unicode))
    }
  }
  const shown = parts.length > 8 ? [...parts.slice(0, 8), `… (${parts.length - 8} mục nữa)`] : parts
  return `một ký tự ${negated ? 'không thuộc' : 'thuộc'}: ${shown.join(', ')}`
}

const OPEN_NOTE: Record<Exclude<GroupKind, 'capture' | 'named'>, string> = {
  plain: 'mở nhóm chỉ để gom lại, không ghi nhớ',
  ahead: 'nhìn trước: ngay sau chỗ này phải là…',
  'not-ahead': 'nhìn trước: ngay sau chỗ này không được là…',
  behind: 'nhìn sau: ngay trước chỗ này phải là…',
  'not-behind': 'nhìn sau: ngay trước chỗ này không được là…',
  unknown: 'nhóm viết theo cú pháp chưa nhận ra',
}

const CLOSE_NOTE: Record<GroupKind, string> = {
  capture: 'hết nhóm', named: 'hết nhóm', plain: 'hết nhóm gom', ahead: 'hết phần nhìn trước', 'not-ahead': 'hết phần nhìn trước', behind: 'hết phần nhìn sau', 'not-behind': 'hết phần nhìn sau', unknown: 'hết nhóm',
}

function repeatNote(raw: string): string {
  const lazy = raw.length > 1 && raw.endsWith('?')
  const core = lazy ? raw.slice(0, -1) : raw
  const range = /^\{(\d+)(,(\d*))?\}$/.exec(core)
  const base = core === '*' ? 'lặp 0 lần trở lên' : core === '+' ? 'lặp 1 lần trở lên' : core === '?' ? 'có hoặc không (0 hoặc 1 lần)'
    : !range ? '' : range[2] === undefined ? `lặp đúng ${range[1]} lần` : range[3] === '' ? `lặp ${range[1]} lần trở lên` : `lặp ${range[1]} đến ${range[3]} lần`
  return lazy ? `${base}, lấy ít nhất có thể` : base
}

/** The pattern as a flat list of pieces. Joining every `raw` gives the pattern back, whatever was typed. */
export function tokenizeRegex(pattern: string, flags = ''): RegexToken[] {
  const unicode = flags.includes('u')
  const out: RegexToken[] = []
  const open: { group: GroupKind; number?: number }[] = []
  let captures = 0
  let i = 0
  const push = (t: Omit<RegexToken, 'start' | 'depth'>, depth = open.length) => { out.push({ ...t, start: i, depth }); i += t.raw.length }

  while (i < pattern.length) {
    const c = pattern[i]
    const rest = pattern.slice(i)
    if (c === '\\') {
      const e = readEscape(pattern, i, unicode, false)
      push({ kind: e.kind, raw: e.raw, note: e.note, codePoint: e.codePoint, name: e.name, number: e.number, negated: e.negated })
    } else if (c === '[') {
      const set = readSet(pattern, i, unicode)
      if (set.end < 0) push({ kind: 'unknown', raw: rest, note: 'thiếu dấu ] để đóng nhóm ký tự' })
      else push({ kind: 'set', raw: pattern.slice(i, set.end), note: setNote(set.items, set.negated, unicode), items: set.items, negated: set.negated })
    } else if (c === '(') {
      const named = /^\(\?<([^>=!][^>]*)>/.exec(rest)
      const special = /^\(\?(<[=!]|[:=!])/.exec(rest)
      if (named) {
        captures++
        push({ kind: 'open', raw: named[0], note: `mở nhóm ${captures}, tên ${q(named[1])}: ghi nhớ phần khớp bên trong`, group: 'named', name: named[1], number: captures })
        open.push({ group: 'named', number: captures })
      } else if (special) {
        const group: GroupKind = ({ ':': 'plain', '=': 'ahead', '!': 'not-ahead', '<=': 'behind', '<!': 'not-behind' } as const)[special[1] as ':' | '=' | '!' | '<=' | '<!']
        push({ kind: 'open', raw: special[0], note: OPEN_NOTE[group], group })
        open.push({ group })
      } else if (rest.startsWith('(?')) {
        const odd = /^\(\?[a-zA-Z-]*:?/.exec(rest)
        push({ kind: 'open', raw: odd ? odd[0] : '(?', note: OPEN_NOTE.unknown, group: 'unknown' })
        open.push({ group: 'unknown' })
      } else {
        captures++
        push({ kind: 'open', raw: '(', note: `mở nhóm ${captures}: ghi nhớ phần khớp bên trong`, group: 'capture', number: captures })
        open.push({ group: 'capture', number: captures })
      }
    } else if (c === ')') {
      const group = open.pop()
      if (!group) push({ kind: 'unknown', raw: ')', note: 'dấu ) thừa, không có nhóm nào đang mở' })
      else push({ kind: 'close', raw: ')', note: group.number ? `hết nhóm ${group.number}` : CLOSE_NOTE[group.group], group: group.group, number: group.number })
    } else if (c === '|') {
      push({ kind: 'or', raw: '|', note: 'hoặc' })
    } else if (c === '^') {
      push({ kind: 'anchor', raw: '^', note: flags.includes('m') ? 'đầu mỗi dòng' : 'đầu chuỗi' })
    } else if (c === '$') {
      push({ kind: 'anchor', raw: '$', note: flags.includes('m') ? 'cuối mỗi dòng' : 'cuối chuỗi' })
    } else if (c === '.') {
      push({ kind: 'any', raw: '.', note: flags.includes('s') ? 'một ký tự bất kỳ, kể cả xuống dòng' : 'một ký tự bất kỳ, trừ xuống dòng' })
    } else {
      const repeat = /^(?:[*+?]|\{\d+(?:,\d*)?\})\??/.exec(rest)
      const before = out[out.length - 1]
      if (repeat) {
        // Something must come before it, and that something cannot be another repeat or the start of a group.
        const lone = !before || before.kind === 'repeat' || before.kind === 'open' || before.kind === 'or'
        if (lone) push({ kind: 'unknown', raw: repeat[0], note: 'không có gì đứng trước để lặp' })
        else push({ kind: 'repeat', raw: repeat[0], note: repeatNote(repeat[0]), lazy: repeat[0].length > 1 && repeat[0].endsWith('?') })
      } else {
        const ch = String.fromCodePoint(pattern.codePointAt(i) ?? 0)
        push({ kind: 'literal', raw: ch, note: `đúng ký tự ${charName(ch)}`, codePoint: ch.codePointAt(0) })
      }
    }
  }
  // \3 with only two groups, or \k<x> with no group named x, is not a reference to anything.
  const names = out.filter((t) => t.kind === 'open' && t.group === 'named').map((t) => t.name)
  return out.map((t) => {
    if (t.kind !== 'backref') return t
    if (t.number !== undefined && t.number > captures) return { ...t, kind: 'unknown' as const, note: `không có nhóm ${t.number} để lặp lại` }
    if (t.name !== undefined && !names.includes(t.name)) return { ...t, kind: 'unknown' as const, note: `không có nhóm nào tên «${t.name}» để lặp lại` }
    return t
  })
}

/** What the explanation shows: the same pieces, with runs of plain characters read as one word. */
export function explainRegex(pattern: string, flags = ''): RegexToken[] {
  const tokens = tokenizeRegex(pattern, flags)
  const out: RegexToken[] = []
  const plain = (t: RegexToken | undefined) => t !== undefined && (t.kind === 'literal' || t.kind === 'escaped')
  const text = (t: RegexToken) => (t.kind === 'literal' ? t.raw : String.fromCodePoint(t.codePoint ?? 0))
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (!plain(t)) { out.push(t); continue }
    // A repeat only applies to the character right before it, so that one stays on its own.
    let end = i
    while (plain(tokens[end + 1]) && tokens[end + 1].depth === t.depth && tokens[end + 2]?.kind !== 'repeat') end++
    if (end === i || tokens[i + 1]?.kind === 'repeat') { out.push(t); continue }
    const run = tokens.slice(i, end + 1)
    out.push({ kind: 'literal', raw: run.map((x) => x.raw).join(''), start: t.start, depth: t.depth, note: `đúng chuỗi ${q(run.map(text).join(''))}` })
    i = end
  }
  return out
}

export const FLAG_NOTES: Record<string, { label: string; note: string }> = {
  g: { label: 'Tìm tất cả', note: 'tìm mọi chỗ khớp, không dừng ở chỗ đầu tiên' },
  i: { label: 'Bỏ qua hoa thường', note: 'không phân biệt chữ hoa và chữ thường' },
  m: { label: '^ $ từng dòng', note: '^ và $ tính theo từng dòng thay vì cả chuỗi' },
  s: { label: 'Dấu . qua dòng', note: 'dấu . khớp cả ký tự xuống dòng' },
  u: { label: 'Unicode, \\p{L}', note: 'hiểu đúng Unicode: emoji là một ký tự, dùng được \\p{L}' },
  y: { label: 'Khớp liền nhau', note: 'chỉ khớp ngay tại vị trí đang đứng, không nhảy cóc (sticky)' },
}

// Engines report a bad pattern in English, each in its own words. The usual ones are said in Vietnamese;
// anything else is passed on as the engine wrote it, without the "Invalid regular expression: /…/:" lead-in.
const ERRORS: [RegExp, string][] = [
  [/unterminated group|missing \)|unterminated parenthetical/i, 'thiếu dấu ) để đóng nhóm'],
  [/unmatched '?\)'?|unmatched \) /i, 'thừa dấu ), không có nhóm nào đang mở'],
  [/unterminated character class|missing closing ']'|unterminated \[/i, 'thiếu dấu ] để đóng nhóm ký tự'],
  [/nothing to repeat/i, 'có dấu lặp (* + ? {n}) mà trước nó không có gì để lặp'],
  [/numbers out of order|out of order in quantifier/i, 'trong {n,m} số đầu phải nhỏ hơn hoặc bằng số sau'],
  [/range out of order/i, 'khoảng trong [ ] bị ngược, ví dụ [z-a]'],
  [/\\ at end of pattern/i, 'dấu \\ đứng cuối, thiếu ký tự theo sau'],
  [/duplicate capture group name|duplicate group name/i, 'có hai nhóm trùng tên'],
  [/invalid capture group name|invalid group name/i, 'tên nhóm không hợp lệ'],
  [/invalid named (capture )?reference/i, '\\k<tên> trỏ tới một nhóm không có'],
  [/invalid property name/i, 'tên trong \\p{…} không đúng'],
  [/invalid unicode escape/i, '\\u viết chưa đủ, cần \\u kèm 4 chữ số hex hoặc \\u{…}'],
  [/lone quantifier brackets|incomplete quantifier/i, 'dấu { } dùng làm ký tự thường phải viết là \\{ \\} khi bật cờ u'],
  [/invalid escape|invalid identity escape/i, 'có \\ đứng trước một ký tự không cần thoát (không hợp lệ khi bật cờ u)'],
  [/invalid lookbehind|invalid regexp group|invalid group/i, 'nhóm (?…) viết sai cú pháp, hoặc trình duyệt này chưa hỗ trợ'],
  [/invalid flags/i, 'cờ không hợp lệ'],
  [/too large|too big|stack overflow|too much recursion/i, 'mẫu quá lớn hoặc lồng quá sâu'],
]

export function friendlyRegexError(message: string): string {
  const known = ERRORS.find(([re]) => re.test(message))
  if (known) return `Mẫu chưa đúng: ${known[1]}.`
  const tail = message.replace(/^(?:SyntaxError: )?Invalid regular expression: (?:\/[\s\S]*\/[a-z]*: )?/i, '')
  return `Mẫu chưa đúng: ${tail || message}`
}
