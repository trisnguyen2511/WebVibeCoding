// Reads JSON into a tree that keeps every number, string and key exactly as written, and prints it back.
// Going through JSON.parse → stringify silently damages data: 19-digit IDs lose their last
// digits, 1.0 becomes 1 and duplicate keys disappear.

export interface JsonObject {
  kind: 'object'
  /** Keys as written, quotes included; duplicates stay. */
  keys: string[]
  values: JsonNode[]
}
export interface JsonArray {
  kind: 'array'
  items: JsonNode[]
}
export interface JsonScalar {
  kind: 'string' | 'number' | 'boolean' | 'null'
  /** The token as written: `"a\u00e9"`, `1.0`, `12345678901234567890`. */
  raw: string
}
export type JsonNode = JsonObject | JsonArray | JsonScalar
export type JsonContainer = JsonObject | JsonArray

export class JsonSyntaxError extends SyntaxError {
  /** Index in the source where reading stopped. */
  offset: number
  constructor(message: string, offset: number) {
    super(message)
    // Compiled to ES5 (as the tests are), a subclass of Error loses its prototype without this.
    Object.setPrototypeOf(this, JsonSyntaxError.prototype)
    this.name = 'JsonSyntaxError'
    this.offset = offset
  }
}

// Built with new RegExp: the project compiles to ES5, where a literal with the sticky flag is refused.
const NUMBER = new RegExp('-?(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?', 'y')
const HEX4 = new RegExp('[0-9a-fA-F]{4}', 'y')
const WORD = new RegExp('[A-Za-z_$][\\w$]*', 'y')
const NOT_JSON_WORDS: Record<string, string> = {
  True: 'true', False: 'false', None: 'null', undefined: 'null', NaN: 'null', Infinity: 'null', TRUE: 'true', FALSE: 'false', NULL: 'null', Null: 'null', nil: 'null',
}

/** What the reader expects next. */
const S = { Value: 0, FirstItem: 1, FirstKey: 2, Key: 3, Colon: 4, After: 5, End: 6 } as const

const show = (c: string) => (c === '\n' ? 'xuống dòng' : c === '\t' ? 'tab' : c === ' ' ? 'dấu cách' : `\`${c}\``)

/** Strict JSON (RFC 8259), same verdict as JSON.parse. Throws JsonSyntaxError with the place it stopped. */
export function parseJson(source: string): JsonNode {
  const n = source.length
  const stack: JsonContainer[] = []
  let root: JsonNode | null = null
  let state: number = S.Value
  let i = 0
  let lastComma = -1

  const fail = (message: string, at = i): never => { throw new JsonSyntaxError(message, at) }

  function place(node: JsonNode) {
    const top = stack[stack.length - 1]
    if (!top) root = node
    else if (top.kind === 'array') top.items.push(node)
    else top.values.push(node)
  }

  /** Index just past the closing quote of the string that opens at `start`. */
  function stringEnd(start: number): number {
    for (let j = start + 1; j < n; j++) {
      const c = source.charCodeAt(j)
      if (c === 34) return j + 1
      if (c === 92) {
        const e = source[++j]
        if (e === 'u') {
          HEX4.lastIndex = j + 1
          if (!HEX4.test(source)) fail('Sau \\u phải là đúng 4 chữ số hex, ví dụ \\u00e9', j - 1)
          j += 4
        } else if (e === undefined) {
          break
        } else if (!'"\\/bfnrt'.includes(e)) {
          fail(`\\${e} không phải ký tự thoát hợp lệ trong JSON`, j - 1)
        }
      } else if (c < 32) {
        fail(c === 10 || c === 13 ? 'Chuỗi bị xuống dòng trước khi đóng nháy (trong chuỗi phải viết \\n)' : c === 9 ? 'Trong chuỗi, tab phải viết là \\t' : 'Chuỗi có ký tự điều khiển chưa được thoát', j)
      }
    }
    return fail('Chuỗi chưa đóng nháy kép', start)
  }

  function unexpectedEnd(): never {
    let end = n
    while (end > 0 && ' \t\n\r'.includes(source[end - 1])) end--
    if (end === 0) fail('Chưa có nội dung JSON', 0)
    if (state === S.Colon) fail('JSON bị cắt giữa chừng: thiếu dấu : và giá trị sau tên khoá', end)
    const closers = stack.map((c) => (c.kind === 'object' ? '}' : ']')).reverse().join('')
    const what = state === S.Value && stack.length && lastComma < 0 ? 'thiếu giá trị' : `thiếu ${closers.length > 6 ? `${closers.length} dấu đóng ngoặc` : closers}`
    return fail(`JSON bị cắt giữa chừng: ${what}`, end)
  }

  function unexpected(c: string): never {
    const top = stack[stack.length - 1]
    if (state === S.End) fail('Thừa nội dung sau khi JSON đã kết thúc')
    if (c === '/' && (source[i + 1] === '/' || source[i + 1] === '*')) fail('JSON không cho phép chú thích')
    if (state === S.After) fail(top.kind === 'object' ? 'Thiếu dấu phẩy (hoặc dấu }) trước chỗ này' : 'Thiếu dấu phẩy (hoặc dấu ]) trước chỗ này')
    if (state === S.Colon) fail(`Sau tên khoá phải là dấu : nhưng gặp ${show(c)}`)
    if ((c === '}' || c === ']') && lastComma >= 0 && (state === S.Key || state === S.Value)) fail(`Thừa dấu phẩy trước ${c}`, lastComma)
    if (c === "'") fail('JSON dùng nháy kép " cho chuỗi, không dùng nháy đơn')
    if (state === S.Key || state === S.FirstKey) fail(/[\w$]/.test(c) ? 'Tên khoá phải nằm trong nháy kép' : `Chỗ này cần tên khoá trong nháy kép, nhưng gặp ${show(c)}`)
    if (c === ',') fail('Thừa dấu phẩy')
    if (c === '}' && top?.kind === 'object') fail('Thiếu giá trị sau dấu :')
    WORD.lastIndex = i
    const word = WORD.exec(source)?.[0]
    if (word && NOT_JSON_WORDS[word]) fail(`\`${word}\` không phải JSON, viết là ${NOT_JSON_WORDS[word]}`)
    if (/[-+.\d]/.test(c)) fail('Số viết sai dạng (JSON không nhận số bắt đầu bằng 0, dấu +, hay thiếu chữ số quanh dấu chấm)')
    return fail(`Chỗ này cần một giá trị, nhưng gặp ${show(c)}`)
  }

  for (;;) {
    let c = source.charCodeAt(i)
    while (c === 32 || c === 10 || c === 13 || c === 9) c = source.charCodeAt(++i)
    if (i >= n) {
      if (state === S.End) return root as unknown as JsonNode
      unexpectedEnd()
    }

    if (state === S.After) {
      const top = stack[stack.length - 1]
      if (c === 44) {
        lastComma = i++
        state = top.kind === 'object' ? S.Key : S.Value
      } else if (c === (top.kind === 'object' ? 125 : 93)) {
        i++
        stack.pop()
        state = stack.length ? S.After : S.End
      } else unexpected(source[i])
      continue
    }
    if (state === S.FirstKey || state === S.Key) {
      if (c === 34) {
        const end = stringEnd(i)
        ;(stack[stack.length - 1] as JsonObject).keys.push(source.slice(i, end))
        i = end
        state = S.Colon
      } else if (c === 125 && state === S.FirstKey) {
        i++
        stack.pop()
        state = stack.length ? S.After : S.End
      } else unexpected(source[i])
      continue
    }
    if (state === S.Colon) {
      if (c !== 58) unexpected(source[i])
      i++
      lastComma = -1
      state = S.Value
      continue
    }
    if (state === S.End) unexpected(source[i])

    // A value (or the end of an empty array).
    if (c === 93 && state === S.FirstItem) {
      i++
      stack.pop()
      state = stack.length ? S.After : S.End
      continue
    }
    if (c === 123 || c === 91) {
      const node: JsonContainer = c === 123 ? { kind: 'object', keys: [], values: [] } : { kind: 'array', items: [] }
      place(node)
      stack.push(node)
      i++
      lastComma = -1
      state = c === 123 ? S.FirstKey : S.FirstItem
      continue
    }
    let node: JsonScalar
    if (c === 34) {
      const end = stringEnd(i)
      node = { kind: 'string', raw: source.slice(i, end) }
      i = end
    } else if (c === 45 || (c >= 48 && c <= 57)) {
      NUMBER.lastIndex = i
      const m = NUMBER.exec(source)
      const next = m ? source[i + m[0].length] : ''
      if (!m || (next !== undefined && /[\w.+]/.test(next))) unexpected(source[i])
      node = { kind: 'number', raw: (m as RegExpExecArray)[0] }
      i += node.raw.length
    } else if (source.startsWith('true', i)) {
      node = { kind: 'boolean', raw: 'true' }
      i += 4
    } else if (source.startsWith('false', i)) {
      node = { kind: 'boolean', raw: 'false' }
      i += 5
    } else if (source.startsWith('null', i)) {
      node = { kind: 'null', raw: 'null' }
      i += 4
    } else {
      node = unexpected(source[i])
    }
    place(node)
    lastComma = -1
    state = stack.length ? S.After : S.End
  }
}

export type ParseResult = { ok: true; node: JsonNode } | { ok: false; message: string; offset: number }

export function tryParseJson(source: string): ParseResult {
  try {
    return { ok: true, node: parseJson(source) }
  } catch (e) {
    if (e instanceof JsonSyntaxError) return { ok: false, message: e.message, offset: e.offset }
    throw e
  }
}

// ── Reading tokens ───────────────────────────────────────────────

/** The text a key or string token stands for. */
export function tokenText(raw: string): string {
  return raw.includes('\\') ? (JSON.parse(raw) as string) : raw.slice(1, -1)
}

export const isContainer = (node: JsonNode): node is JsonContainer => node.kind === 'object' || node.kind === 'array'
export const sizeOf = (node: JsonContainer): number => (node.kind === 'object' ? node.keys.length : node.items.length)
export const childrenOf = (node: JsonContainer): JsonNode[] => (node.kind === 'object' ? node.values : node.items)

// ── Printing ─────────────────────────────────────────────────────

/** Spaces per level, 'tab', or 0 for one line. */
export type Indent = number | 'tab'

/** Key positions in A→Z order (by code unit, like `jq -S`); equal keys keep their order. */
function sortedOrder(node: JsonObject): number[] {
  const names = node.keys.map(tokenText)
  return names.map((_, i) => i).sort((a, b) => (names[a] < names[b] ? -1 : names[a] > names[b] ? 1 : a - b))
}

/** Longest text printJson will build. Indenting a document nested thousands of levels deep grows with the square of its depth. */
export const MAX_PRINT_CHARS = 100_000_000

/** Throws RangeError when the result would be longer than MAX_PRINT_CHARS. */
export function printJson(root: JsonNode, indent: Indent = 2, sortKeys = false): string {
  const unit = indent === 'tab' ? '\t' : ' '.repeat(Math.max(0, indent))
  const pretty = unit !== ''
  const colon = pretty ? ': ' : ':'
  const pads = ['\n']
  let padded = 0
  const pad = (depth: number) => {
    while (pads.length <= depth) pads.push(pads[pads.length - 1] + unit)
    padded += pads[depth].length
    if (padded > MAX_PRINT_CHARS) throw new RangeError('JSON too deep to indent')
    return pads[depth]
  }
  const out: string[] = []
  const nodes: JsonContainer[] = []
  const at: number[] = []
  const orders: (number[] | null)[] = []

  let cur: JsonNode | null = root
  for (;;) {
    if (cur) {
      if (!isContainer(cur)) out.push(cur.raw)
      else if (sizeOf(cur) === 0) out.push(cur.kind === 'object' ? '{}' : '[]')
      else {
        out.push(cur.kind === 'object' ? '{' : '[')
        nodes.push(cur)
        at.push(0)
        orders.push(sortKeys && cur.kind === 'object' ? sortedOrder(cur) : null)
      }
      cur = null
    }
    const depth = nodes.length
    if (depth === 0) break
    const top = nodes[depth - 1]
    const k = at[depth - 1]
    if (k === sizeOf(top)) {
      nodes.pop()
      at.pop()
      orders.pop()
      if (pretty) out.push(pad(depth - 1))
      out.push(top.kind === 'object' ? '}' : ']')
      continue
    }
    if (k > 0) out.push(',')
    if (pretty) out.push(pad(depth))
    at[depth - 1] = k + 1
    if (top.kind === 'object') {
      const j = orders[depth - 1]?.[k] ?? k
      out.push(top.keys[j], colon)
      cur = top.values[j]
    } else {
      cur = top.items[k]
    }
  }
  return out.join('')
}

/** printJson, or null when the indented result would be too long to build (nesting thousands of levels deep). */
export function tryPrintJson(root: JsonNode, indent: Indent = 2, sortKeys = false): string | null {
  try {
    return printJson(root, indent, sortKeys)
  } catch (e) {
    if (e instanceof RangeError) return null
    throw e
  }
}

/** Throws JsonSyntaxError when `source` isn't valid JSON. indent 0 = minified. */
export function formatJson(source: string, indent: Indent = 2, sortKeys = false): string {
  return printJson(parseJson(source), indent, sortKeys)
}

// ── Facts about a document ───────────────────────────────────────

/** True for a whole number JavaScript cannot hold exactly: JSON.parse would round it. */
export function isUnsafeInteger(raw: string): boolean {
  if (!/^-?\d{16,}$/.test(raw)) return false
  const n = Number(raw)
  return !isFinite(n) || BigInt(n) !== BigInt(raw)
}

export interface JsonStats {
  objects: number
  arrays: number
  /** Strings, numbers, true/false/null. */
  values: number
  keys: number
  /** 0 for a lone value, 1 for a flat object or array. */
  depth: number
  /** Whole numbers too big for a JS number (they are kept as written here, but JSON.parse rounds them). */
  bigNumbers: number
}

export function jsonStats(root: JsonNode): JsonStats {
  const stats: JsonStats = { objects: 0, arrays: 0, values: 0, keys: 0, depth: 0, bigNumbers: 0 }
  const nodes: JsonNode[] = [root]
  const depths: number[] = [0]
  while (nodes.length) {
    const node = nodes.pop() as JsonNode
    const depth = depths.pop() as number
    if (!isContainer(node)) {
      stats.values++
      if (node.kind === 'number' && node.raw.length > 15 && isUnsafeInteger(node.raw)) stats.bigNumbers++
      continue
    }
    if (node.kind === 'object') { stats.objects++; stats.keys += node.keys.length } else stats.arrays++
    if (depth + 1 > stats.depth) stats.depth = depth + 1
    for (const child of childrenOf(node)) { nodes.push(child); depths.push(depth + 1) }
  }
  return stats
}

/** Size in bytes once saved as UTF-8. */
export function byteSize(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 0x80) bytes += 1
    else if (c < 0x800) bytes += 2
    else if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length) { bytes += 4; i++ }
    else bytes += 3
  }
  return bytes
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  const [value, unit] = kb < 1024 ? [kb, 'KB'] : [kb / 1024, 'MB']
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: value < 100 ? 1 : 0 })} ${unit}`
}

// ── Where an error is ────────────────────────────────────────────

export interface ErrorSpot {
  /** Both 1-based. */
  line: number
  column: number
  /** The line before, when it helps to see it (a missing comma is usually up there). */
  before: string | null
  /** The offending line, or the part of it around the error when the line is long. */
  text: string
  /** Index in `text` the caret goes under. */
  caret: number
  cutStart: boolean
  cutEnd: boolean
}

export function errorSpot(source: string, offset: number, width = 64): ErrorSpot {
  const at = Math.max(0, Math.min(offset, source.length))
  let line = 1
  let lineStart = 0
  for (let i = source.indexOf('\n'); i !== -1 && i < at; i = source.indexOf('\n', i + 1)) { line++; lineStart = i + 1 }
  let lineEnd = source.indexOf('\n', at)
  if (lineEnd === -1) lineEnd = source.length
  const from = at - lineStart > width - 16 ? at - (width - 16) : lineStart
  const to = Math.min(lineEnd, from + width)
  const flat = (s: string) => s.replace(/[\t\r]/g, ' ')
  let before: string | null = null
  if (from === lineStart && lineStart > 0) {
    const prevStart = source.lastIndexOf('\n', lineStart - 2) + 1
    const prev = source.slice(prevStart, lineStart - 1)
    if (prev.trim()) before = flat(prev.length > width ? prev.slice(0, width - 1) + '…' : prev)
  }
  return { line, column: at - lineStart + 1, before, text: flat(source.slice(from, to)), caret: at - from, cutStart: from > lineStart, cutEnd: to < lineEnd }
}

// ── JSON hidden inside strings ───────────────────────────────────

/**
 * Log payloads often carry JSON as a string: `{"body":"{\"id\":1}"}`. This turns every such string into
 * the object or array it holds (also when that one holds another). `count` is how many were opened.
 */
export function expandEmbedded(root: JsonNode): { node: JsonNode; count: number } {
  let count = 0
  const open = (node: JsonNode): JsonNode => {
    if (node.kind === 'object') return { kind: 'object', keys: node.keys, values: node.values.map(open) }
    if (node.kind === 'array') return { kind: 'array', items: node.items.map(open) }
    if (node.kind !== 'string' || node.raw.length < 4) return node
    const first = node.raw[1] === ' ' || node.raw[1] === '\\' ? tokenText(node.raw).trimStart()[0] : node.raw[1]
    if (first !== '{' && first !== '[') return node
    const inner = tryParseJson(tokenText(node.raw))
    if (!inner.ok) return node
    count++
    return open(inner.node)
  }
  const node = open(root)
  return count ? { node, count } : { node: root, count: 0 }
}
