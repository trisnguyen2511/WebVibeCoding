// JSON → TypeScript interfaces, YAML, CSV, URL query strings and escaped strings. Everything works on the token tree,
// so numbers reach the output as they were written.
import { isContainer, printJson, tokenText, type JsonNode, type JsonObject } from './json-format'

// ── TypeScript ───────────────────────────────────────────────────

type Primitive = 'string' | 'number' | 'boolean' | 'null'

/** Everything seen at one place of the document: the lists and objects found there are merged into one shape each. */
interface Union {
  prims: Set<Primitive>
  /** Null until an array is seen. */
  items: Union | null
  object: Shape | null
}
interface Shape {
  fields: Map<string, { type: Union; seen: number }>
  /** How many objects were merged: a field seen in fewer of them is optional. */
  count: number
}

const emptyUnion = (): Union => ({ prims: new Set(), items: null, object: null })

function learn(union: Union, node: JsonNode) {
  if (node.kind === 'array') {
    const items = union.items ?? (union.items = emptyUnion())
    node.items.forEach((item) => learn(items, item))
  } else if (node.kind === 'object') {
    const shape = union.object ?? (union.object = { fields: new Map(), count: 0 })
    shape.count++
    const mine = new Set<string>()
    node.keys.forEach((raw, k) => {
      const key = tokenText(raw)
      let field = shape.fields.get(key)
      if (!field) shape.fields.set(key, (field = { type: emptyUnion(), seen: 0 }))
      if (!mine.has(key)) { mine.add(key); field.seen++ }
      learn(field.type, node.values[k])
    })
  } else {
    union.prims.add(node.kind)
  }
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/

/** `order_items` → `OrderItem`, `họ tên` → `HoTen`. */
export function typeName(key: string, singular = false): string {
  const plain = Array.from(key.normalize('NFC')).map((c) => (c === 'đ' ? 'd' : c === 'Đ' ? 'D' : c.normalize('NFD').charAt(0))).join('')
  let name = plain.split(/[^A-Za-z0-9]+/).filter(Boolean).map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('')
  if (singular) {
    if (/ies$/.test(name)) name = name.slice(0, -3) + 'y'
    else if (/(ch|sh|ss|x|z|us)es$/.test(name)) name = name.slice(0, -2)
    else if (/[^s]s$/.test(name) && !/(us|is)$/.test(name)) name = name.slice(0, -1)
  }
  if (!name) return 'Item'
  return /^\d/.test(name) ? `_${name}` : name
}

export function toTypeScript(root: JsonNode, rootName = 'Root'): string {
  const union = emptyUnion()
  learn(union, root)

  const blocks: string[] = []
  /** Body → name, so two places with the same shape and the same name share one interface. */
  const byBody = new Map<string, string>()
  const taken = new Set<string>()

  function declare(shape: Shape, hint: string): string {
    const slot = blocks.push('') - 1 // parents are listed before what they contain
    const lines: string[] = []
    shape.fields.forEach((field, key) => {
      const name = IDENTIFIER.test(key) ? key : JSON.stringify(key)
      lines.push(`  ${name}${field.seen < shape.count ? '?' : ''}: ${typeOf(field.type, typeName(key), typeName(key, true))}`)
    })
    const body = lines.length ? `{\n${lines.join('\n')}\n}` : '{}'
    const same = byBody.get(`${hint}\n${body}`)
    if (same) { blocks.splice(slot, 1); return same }
    let name = hint
    for (let n = 2; taken.has(name); n++) name = `${hint}${n}`
    taken.add(name)
    byBody.set(`${hint}\n${body}`, name)
    blocks[slot] = `export interface ${name} ${body}`
    return name
  }

  function typeOf(u: Union, objectName: string, itemName: string): string {
    const parts: string[] = []
    if (u.object) parts.push(declare(u.object, objectName))
    if (u.items) {
      const inner = typeOf(u.items, itemName, itemName)
      parts.push(inner.includes(' | ') ? `(${inner})[]` : `${inner}[]`)
    }
    for (const p of ['string', 'number', 'boolean', 'null'] as const) if (u.prims.has(p)) parts.push(p)
    return parts.length ? parts.join(' | ') : 'unknown'
  }

  const type = typeOf(union, rootName, `${rootName}Item`)
  // A document that is one object needs no alias on top of its interface.
  if (type !== rootName) blocks.unshift(`export type ${rootName} = ${type}`)
  return blocks.join('\n\n') + '\n'
}

// ── YAML ─────────────────────────────────────────────────────────

const YAML_PLAIN = /^[A-Za-z_\u00c0-\uffff][\w\u00c0-\uffff ./@()+-]*$/
const YAML_WORDS = /^(?:true|false|null|yes|no|on|off|y|n|~|nan|inf)$/i

/** A string as YAML: bare when that cannot be misread, quoted otherwise. */
function yamlString(text: string): string {
  if (YAML_PLAIN.test(text) && !YAML_WORDS.test(text) && !/\s$/.test(text) && !/[\u2028\u2029\ufeff\ud800-\udfff]/.test(text)) return text
  return JSON.stringify(text).replace(/[\u007f-\u009f\u2028\u2029\ufeff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
}

/** Multi-line text reads best as a block (`|`); null when the text needs quoting to survive. */
function yamlBlock(text: string, pad: string): string | null {
  if (!text.includes('\n') || /^[ \n]/.test(text) || /[^\n\t\u0020-\u007e\u00a1-\u2027\u202a-\ud7ff\ue000-\ufefe\uff00-\ufffd]/.test(text) || /[ \t]\n/.test(text) || /[ \t]$/.test(text)) return null
  const tail = /\n*$/.exec(text)?.[0].length ?? 0
  const body = tail ? text.slice(0, -tail) : text
  if (!body) return null
  const lines = body.split('\n').map((line) => (line ? pad + line : ''))
  return `${tail === 0 ? '|-' : tail === 1 ? '|' : '|+'}\n${lines.join('\n')}${'\n'.repeat(Math.max(0, tail - 1))}`
}

export function toYaml(root: JsonNode): string {
  const out: string[] = []
  const scalar = (node: JsonNode, pad: string): string => {
    if (node.kind === 'string') {
      const text = tokenText(node.raw)
      return yamlBlock(text, pad) ?? yamlString(text)
    }
    if (node.kind === 'object') return '{}'
    if (node.kind === 'array') return '[]'
    return node.raw
  }
  const empty = (node: JsonNode) => !isContainer(node) || (node.kind === 'object' ? node.keys.length === 0 : node.items.length === 0)

  /** Writes `node` whose first line continues `lead` (a key, a dash or nothing). */
  function write(node: JsonNode, depth: number, lead: string) {
    const pad = '  '.repeat(depth)
    if (empty(node)) { out.push(lead + scalar(node, pad + '  ')); return }
    if (node.kind === 'object') {
      node.keys.forEach((raw, k) => {
        const key = yamlString(tokenText(raw))
        const value = node.values[k]
        // After "- " the first key sits on the dash's line; the others line up under it.
        const start = (k === 0 && lead ? lead : pad) + key + ':'
        if (empty(value)) out.push(`${start} ${scalar(value, pad + '  ')}`)
        else { out.push(start); write(value, depth + 1, '') }
      })
    } else if (node.kind === 'array') {
      node.items.forEach((item, k) => {
        const dash = (k === 0 && lead ? lead : pad) + '- '
        if (empty(item)) out.push(dash + scalar(item, pad + '  '))
        else write(item, depth + 1, dash)
      })
    }
  }
  write(root, 0, '')
  return out.join('\n') + '\n'
}

// ── CSV ──────────────────────────────────────────────────────────

export type Converted = { ok: true; text: string; note: string } | { ok: false; reason: string }

const csvCell = (text: string) => (/[",\n\r]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text)

/** What goes in a cell: text as is, nothing for null, JSON for a list or object. */
const cellText = (node: JsonNode) => (node.kind === 'string' ? tokenText(node.raw) : node.kind === 'null' ? '' : isContainer(node) ? printJson(node, 0) : node.raw)

function flatRow(node: JsonObject, flatten: boolean, prefix: string, row: Map<string, string>) {
  node.keys.forEach((raw, k) => {
    const name = prefix + tokenText(raw)
    const value = node.values[k]
    if (flatten && value.kind === 'object' && value.keys.length > 0) flatRow(value, true, name + '.', row)
    else row.set(name, cellText(value))
  })
}

/** A list of objects becomes a table: one column per key found anywhere, in the order first seen. */
export function toCsv(root: JsonNode, flatten = true): Converted {
  if (root.kind !== 'array') return { ok: false, reason: root.kind === 'object' ? 'CSV cần một danh sách (mảng), còn đây là một object.' : 'CSV cần một danh sách (mảng), còn đây chỉ là một giá trị.' }
  if (root.items.length === 0) return { ok: false, reason: 'Mảng rỗng, không có dòng nào để xuất.' }
  const objects = root.items.filter((item) => item.kind === 'object').length
  let lines: string[]
  let columns: number
  if (objects === root.items.length) {
    const rows = root.items.map((item) => { const row = new Map<string, string>(); flatRow(item as JsonObject, flatten, '', row); return row })
    const header: string[] = []
    const known = new Set<string>()
    rows.forEach((row) => row.forEach((_, name) => { if (!known.has(name)) { known.add(name); header.push(name) } }))
    if (header.length === 0) return { ok: false, reason: 'Các object trong mảng đều rỗng, không có cột nào.' }
    lines = [header.map(csvCell).join(','), ...rows.map((row) => header.map((name) => csvCell(row.get(name) ?? '')).join(','))]
    columns = header.length
  } else if (objects > 0) {
    return { ok: false, reason: 'Mảng này trộn object với giá trị khác nên không xếp thành bảng được.' }
  } else if (root.items.every((item) => item.kind === 'array')) {
    const rows = root.items.map((item) => (item.kind === 'array' ? item.items.map(cellText) : []))
    columns = rows.reduce((max, row) => Math.max(max, row.length), 0)
    lines = rows.map((row) => row.map(csvCell).join(','))
  } else {
    lines = ['value', ...root.items.map((item) => csvCell(cellText(item)))]
    columns = 1
  }
  return { ok: true, text: lines.join('\n') + '\n', note: `${root.items.length.toLocaleString('vi-VN')} dòng × ${columns} cột` }
}

// ── JSON inside a string ─────────────────────────────────────────

/** The document on one line, escaped as a JSON string: what goes into a field such as `"extraData": "{\"a\":1}"`. */
export const toJsonString = (root: JsonNode): string => JSON.stringify(printJson(root, 0))

// ── URL query string ─────────────────────────────────────────────

/** `a=1&b=x%20y` from a flat object; a list of plain values repeats its key. */
export function toQueryString(root: JsonNode): Converted {
  if (root.kind !== 'object') return { ok: false, reason: 'Query string cần một object dạng {"khoá": giá trị}.' }
  const pairs: string[] = []
  const text = (node: JsonNode) => (node.kind === 'string' ? tokenText(node.raw) : node.kind === 'null' ? '' : isContainer(node) ? null : node.raw)
  // A lone surrogate cannot be percent-encoded.
  const enc = (s: string) => { try { return encodeURIComponent(s) } catch { return encodeURIComponent(s.replace(/[\ud800-\udfff]/g, '\ufffd')) } }
  for (let k = 0; k < root.keys.length; k++) {
    const key = tokenText(root.keys[k])
    const value = root.values[k]
    const values = value.kind === 'array' ? value.items.map(text) : [text(value)]
    for (const v of values) {
      if (v === null) return { ok: false, reason: `Khoá "${key}" chứa object hoặc mảng lồng nhau. Query string chỉ dùng được cho object phẳng.` }
      pairs.push(`${enc(key)}=${enc(v)}`)
    }
  }
  if (pairs.length === 0) return { ok: false, reason: 'Object rỗng, không có tham số nào.' }
  return { ok: true, text: pairs.join('&'), note: `${pairs.length} tham số` }
}
