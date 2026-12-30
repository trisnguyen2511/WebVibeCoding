// Turns "almost JSON" (a JS object, a Python dict, a log line, a cut-off response) into real JSON
// and says what it changed. Text inside strings is never rewritten, only re-quoted and re-escaped.
import { expandEmbedded, isContainer, printJson, sizeOf, tryParseJson, type JsonArray, type JsonNode, type JsonObject, type JsonScalar } from './json-format'

export type FixKind =
  | 'escaped' | 'wrapped' | 'junk' | 'joined' | 'comment' | 'trailing-comma' | 'missing-comma' | 'single-quote' | 'smart-quote'
  | 'unquoted-key' | 'literal' | 'number' | 'string' | 'unclosed' | 'space'

export interface Fix {
  kind: FixKind
  count: number
}

export interface Repair {
  /** Valid JSON, indented with 2 spaces. */
  text: string
  fixes: Fix[]
}

/** Shown in this order. */
const KINDS: FixKind[] = ['escaped', 'wrapped', 'junk', 'joined', 'comment', 'unclosed', 'trailing-comma', 'missing-comma', 'unquoted-key', 'single-quote', 'smart-quote', 'literal', 'number', 'string', 'space']

export function fixLabel({ kind, count }: Fix): string {
  switch (kind) {
    case 'escaped': return 'Gỡ lớp escape bọc ngoài (\\" thành ")'
    case 'wrapped': return 'Bỏ cặp nháy bọc quanh JSON'
    case 'junk': return 'Bỏ phần chữ thừa trước và sau JSON'
    case 'joined': return `Gộp ${count} JSON đứng liền nhau thành một mảng`
    case 'comment': return `Bỏ ${count} chú thích`
    case 'unclosed': return `Đóng ${count} ngoặc hoặc nháy còn thiếu`
    case 'trailing-comma': return `Bỏ ${count} dấu phẩy thừa`
    case 'missing-comma': return `Thêm ${count} dấu phẩy còn thiếu`
    case 'unquoted-key': return `Thêm nháy kép cho ${count} tên khoá`
    case 'single-quote': return `Đổi ${count} chuỗi nháy đơn sang nháy kép`
    case 'smart-quote': return `Đổi ${count} chuỗi nháy cong sang nháy kép`
    case 'literal': return `Đổi ${count} giá trị kiểu True, None, undefined sang true, false, null`
    case 'number': return `Sửa ${count} số viết sai dạng`
    case 'string': return `Sửa ${count} chuỗi bị xuống dòng hoặc có ký tự thoát sai`
    case 'space': return 'Bỏ ký tự trắng lạ'
  }
}

type Counts = Map<FixKind, number>

/** Thrown (and caught here) when the text at hand can't be read even loosely. */
const GIVE_UP = { reason: 'not JSON-like' }
/** Thrown when the nesting is deeper than any real payload: nothing in the text is worth a second try. */
const TOO_DEEP = { reason: 'too deep' }
const MAX_DEPTH = 1500
const MAX_MISSES = 200
const MAX_LAYERS = 3

const LITERALS: Record<string, 'true' | 'false' | 'null'> = {
  true: 'true', false: 'false', null: 'null',
  True: 'true', TRUE: 'true', False: 'false', FALSE: 'false',
  None: 'null', NULL: 'null', Null: 'null', nil: 'null', undefined: 'null', NaN: 'null', Infinity: 'null',
}
const NUM = new RegExp('[+-]?(?:0[xX][0-9a-fA-F]+|(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)', 'y')
const WORD = new RegExp('[A-Za-z_$][\\w$]*', 'y')
const BARE_KEY = new RegExp('[A-Za-z_$\\u00c0-\\uffff][\\w$\\u00c0-\\uffff-]*|\\d+', 'y')
const ODD_SPACE = /[\v\f\u00a0\u1680\u2000-\u200b\u2028\u2029\u202f\u205f\u3000\ufeff]/
const hex4 = (code: number) => '\\u' + code.toString(16).padStart(4, '0')

interface Read {
  /** Null when the text is not JSON-like at all. */
  node: JsonNode | null
  /** Where reading stopped: past the value, or at the character it could not get over. */
  end: number
  counts: Counts
}

/** Reads one value that starts at `start`, forgiving the usual mistakes. */
function readLoosely(src: string, start: number): Read {
  const n = src.length
  const counts: Counts = new Map()
  const fix = (kind: FixKind) => { counts.set(kind, (counts.get(kind) ?? 0) + 1) }
  /** Closers the open brackets are waiting for, innermost last. */
  const waiting: string[] = []
  let i = start

  function skipSpace() {
    for (;;) {
      const c = src.charCodeAt(i)
      if (c === 32 || c === 10 || c === 13 || c === 9) { i++; continue }
      if (c === 47 && src[i + 1] === '/') {
        const end = src.indexOf('\n', i)
        i = end === -1 ? n : end
        fix('comment')
      } else if (c === 47 && src[i + 1] === '*') {
        const end = src.indexOf('*/', i + 2)
        i = end === -1 ? n : end + 2
        fix('comment')
      } else if ((c === 11 || c === 12 || c > 127) && ODD_SPACE.test(src[i])) {
        i++
        fix('space')
      } else return
    }
  }

  /** True when a number or word may end right before `j`. */
  const boundary = (j: number) => j >= n || !(/[\w$.+-]/.test(src[j]) || (src.charCodeAt(j) > 127 && !ODD_SPACE.test(src[j])))

  /** Reads a string opened by any kind of quote and returns it as a JSON token. */
  function string(): string {
    const open = src[i]
    const smart = open === '“' || open === '”' ? '“”' : open === '‘' || open === '’' ? '‘’' : ''
    let out = '"'
    let run = ++i
    let odd = false
    const flush = (upTo: number) => { out += src.slice(run, upTo) }
    for (;;) {
      if (i >= n) { flush(n); fix('unclosed'); break }
      const ch = src[i]
      if (smart ? smart.includes(ch) : ch === open) { flush(i); i++; break }
      const c = src.charCodeAt(i)
      if (c === 92) {
        const e = src[i + 1]
        if (e === undefined) { flush(i); i = n; fix('unclosed'); break }
        if ('"\\/bfnrt'.includes(e)) { i += 2; continue }
        flush(i)
        if (e === 'u') {
          const hex = src.slice(i + 2, i + 6)
          if (/^[0-9a-fA-F]{4}$/.test(hex)) { out += '\\u' + hex; i += 6 }
          else if (i + 6 > n) { i = n; run = n; fix('unclosed'); break } // cut in the middle of \uXXXX
          else { out += '\\\\u'; i += 2; odd = true }
        } else if (e === 'x' && /^[0-9a-fA-F]{2}$/.test(src.slice(i + 2, i + 4))) {
          out += '\\u00' + src.slice(i + 2, i + 4)
          i += 4
          odd = true
        } else if (e === '\n' || e === '\r') {
          i += e === '\r' && src[i + 2] === '\n' ? 3 : 2 // JS line continuation
        } else {
          // JS reads \q as q; \' and \` are how other quote styles escape themselves.
          const code = e.charCodeAt(0)
          out += code < 32 ? hex4(code) : e
          i += 2
          if (e !== "'" && e !== '`') odd = true
        }
        run = i
      } else if (c === 34 || c < 32) {
        flush(i)
        out += c === 34 ? '\\"' : c === 10 ? '\\n' : c === 13 ? '\\r' : c === 9 ? '\\t' : hex4(c)
        if (c !== 34) odd = true
        run = ++i
      } else i++
    }
    if (odd) fix('string')
    return out + '"'
  }

  function quoted(): string {
    const ch = src[i]
    if (ch === "'" || ch === '`') fix('single-quote')
    else if (ch !== '"') fix('smart-quote')
    return string()
  }

  const isQuote = (ch: string) => ch === '"' || ch === "'" || ch === '`' || ch === '“' || ch === '”' || ch === '‘' || ch === '’'

  function number(): JsonScalar {
    NUM.lastIndex = i
    const written = NUM.exec(src)?.[0]
    if (written === undefined || !boundary(i + written.length)) throw GIVE_UP
    i += written.length
    const unsigned = written.replace(/^[+-]/, '')
    const sign = written[0] === '-' ? '-' : ''
    let body: string
    if (/^0[xX]/.test(unsigned)) body = BigInt(unsigned).toString()
    else {
      const [mantissa, exponent] = unsigned.split(/[eE]/)
      const [whole, fraction] = mantissa.split('.')
      // 007 is most likely a code, not the number 7: keep every digit.
      if (whole.length > 1 && whole[0] === '0' && fraction === undefined && exponent === undefined) {
        fix('number')
        return { kind: 'string', raw: `"${sign}${whole}"` }
      }
      body = (whole.replace(/^0+(?=\d)/, '') || '0') + (fraction ? '.' + fraction : '') + (exponent !== undefined ? unsigned.slice(mantissa.length) : '')
    }
    if (sign + body !== written) fix('number')
    return { kind: 'number', raw: sign + body }
  }

  function word(): JsonScalar {
    const signed = src[i] === '-' || src[i] === '+' ? 1 : 0
    WORD.lastIndex = i + signed
    const w = WORD.exec(src)?.[0]
    if (w === undefined || !boundary(i + signed + w.length)) throw GIVE_UP
    const to = LITERALS[w]
    if (!to || (signed && w !== 'Infinity')) throw GIVE_UP
    i += signed + w.length
    if (to !== w) fix('literal')
    return { kind: to === 'null' ? 'null' : 'boolean', raw: to }
  }

  function value(depth: number): JsonNode {
    if (depth > MAX_DEPTH) throw TOO_DEEP
    skipSpace()
    if (i >= n) throw GIVE_UP
    const ch = src[i]
    if (ch === '{') return object(depth)
    if (ch === '[') return array(depth)
    if (isQuote(ch)) return { kind: 'string', raw: quoted() }
    if (/[\d.]/.test(ch) || ((ch === '-' || ch === '+') && /[\d.]/.test(src[i + 1] ?? ''))) return number()
    return word()
  }

  /** What to do before the next item of an object or array; true when the container is finished. */
  function between(closer: string, seen: { item: boolean; comma: boolean }): boolean {
    for (;;) {
      skipSpace()
      if (i >= n) { fix('unclosed'); return true }
      const ch = src[i]
      if (ch === ',') {
        if (!seen.item || seen.comma) fix('trailing-comma')
        else seen.comma = true
        i++
        continue
      }
      if (ch === closer) {
        if (seen.comma) fix('trailing-comma')
        i++
        return true
      }
      // `[1, 2}`: this bracket was never closed, the one that closes belongs further out.
      if ((ch === '}' || ch === ']') && waiting.includes(ch)) {
        if (seen.comma) fix('trailing-comma')
        fix('unclosed')
        return true
      }
      if (seen.item && !seen.comma) fix('missing-comma')
      seen.comma = false
      return false
    }
  }

  function key(): string {
    const ch = src[i]
    if (isQuote(ch)) return quoted()
    BARE_KEY.lastIndex = i
    const name = BARE_KEY.exec(src)?.[0]
    if (name === undefined) throw GIVE_UP
    i += name.length
    fix('unquoted-key')
    return JSON.stringify(name)
  }

  function object(depth: number): JsonObject {
    const node: JsonObject = { kind: 'object', keys: [], values: [] }
    const seen = { item: false, comma: false }
    i++
    for (;;) {
      waiting.push('}')
      const done = between('}', seen)
      waiting.pop()
      if (done) return node
      node.keys.push(key())
      skipSpace()
      let cut = i >= n
      if (!cut) {
        if (src[i] !== ':') throw GIVE_UP
        i++
        skipSpace()
        cut = i >= n
      }
      if (cut) {
        // The text ends right after a key: keep the key so it is clear something was there.
        node.values.push({ kind: 'null', raw: 'null' })
        fix('unclosed')
        return node
      }
      waiting.push('}')
      node.values.push(value(depth + 1))
      waiting.pop()
      seen.item = true
    }
  }

  function array(depth: number): JsonArray {
    const node: JsonArray = { kind: 'array', items: [] }
    const seen = { item: false, comma: false }
    i++
    for (;;) {
      waiting.push(']')
      const done = between(']', seen)
      if (!done) node.items.push(value(depth + 1))
      waiting.pop()
      if (done) return node
      seen.item = true
    }
  }

  try {
    const node = value(0)
    return { node, end: i, counts }
  } catch (e) {
    if (e === GIVE_UP) return { node: null, end: i, counts }
    throw e
  }
}

interface Found {
  node: JsonNode
  counts: Counts
  /** Share of the text that ended up in the result. */
  kept: number
}

const blank = (text: string) => !/[^\s,;\ufeff\u00a0]/.test(text)

/** One value in the whole text, or the objects/arrays buried in other text (log prefix, `var x = …;`, several lines of JSON). */
function scan(src: string): Found | null {
  const lead = src.length - src.trimStart().length
  const whole = readLoosely(src, lead)
  if (whole.node) {
    const rest = src.slice(whole.end)
    if (blank(rest)) {
      // A stray comma or semicolon after the value is still something that was removed.
      if (rest.trim()) whole.counts.set('junk', 1)
      return { node: whole.node, counts: whole.counts, kept: 1 }
    }
  }

  const spans: { node: JsonNode; start: number; end: number; counts: Counts }[] = []
  let cursor = 0
  for (let misses = 0; misses < MAX_MISSES;) {
    const brace = src.indexOf('{', cursor)
    const bracket = src.indexOf('[', cursor)
    const at = brace === -1 ? bracket : bracket === -1 ? brace : Math.min(brace, bracket)
    if (at === -1) break
    const read = readLoosely(src, at)
    // An empty {} in the middle of prose is not the JSON someone is after.
    if (read.node && isContainer(read.node) && sizeOf(read.node) > 0) {
      spans.push({ node: read.node, start: at, end: read.end, counts: read.counts })
      cursor = read.end
    } else {
      // What was read before giving up is not searched again: a piece from inside a broken document
      // would pass for the whole of it, and every nested bracket would cost another full read.
      misses++
      cursor = Math.max(at + 1, read.node ? at + 1 : read.end)
    }
  }
  if (spans.length === 0) return null

  const gaps = spans.map((s, k) => src.slice(k === 0 ? 0 : spans[k - 1].end, s.start)).concat(src.slice(spans[spans.length - 1].end))
  if (spans.length > 1 && gaps.every(blank) && spans.every((s) => s.node.kind === spans[0].node.kind)) {
    const counts: Counts = new Map([['joined', spans.length]])
    spans.forEach((s) => s.counts.forEach((count, kind) => counts.set(kind, (counts.get(kind) ?? 0) + count)))
    return { node: { kind: 'array', items: spans.map((s) => s.node) }, counts, kept: 1 }
  }
  const best = spans.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a))
  if (!blank(src.slice(0, best.start)) || !blank(src.slice(best.end))) best.counts.set('junk', 1)
  return { node: best.node, counts: best.counts, kept: (best.end - best.start) / src.length }
}

/** Undoes one layer of string escaping, the way a JSON string is read. */
function unescapeOnce(text: string): string {
  const PLAIN: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' }
  return text.replace(/\\(u[0-9a-fA-F]{4}|[^])/g, (all, e: string) => (e.length === 5 ? String.fromCharCode(parseInt(e.slice(1), 16)) : PLAIN[e] ?? (e === '"' || e === '\\' || e === '/' ? e : all)))
}

function find(src: string, layer: number): Found | null {
  let best = scan(src)
  if (layer < MAX_LAYERS && (!best || best.kept < 1) && src.includes('\\"')) {
    const inner = find(unescapeOnce(src), layer + 1)
    if (inner && (!best || inner.kept > best.kept)) {
      inner.counts.set('escaped', 1)
      best = inner
    }
  }
  return best
}

/** Null when the text is already valid JSON, or too far from JSON to be fixed safely. */
export function repairJson(source: string): Repair | null {
  if (!source.trim() || tryParseJson(source).ok) return null
  let found: Found | null
  try {
    found = find(source, 0)
  } catch (e) {
    if (e === TOO_DEEP || e instanceof RangeError) return null
    throw e
  }
  if (!found) return null
  let node = found.node
  if (node.kind === 'string') {
    // '{"a":1}' pasted with its shell quotes.
    const opened = expandEmbedded(node)
    if (opened.count) { node = opened.node; found.counts.set('wrapped', 1) }
  }
  const text = printJson(node, 2)
  if (!tryParseJson(text).ok) return null
  const fixes = KINDS.filter((kind) => found.counts.has(kind)).map((kind) => ({ kind, count: found.counts.get(kind) ?? 0 }))
  return fixes.length ? { text, fixes } : null
}
