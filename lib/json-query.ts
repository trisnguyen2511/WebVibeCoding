// A small path language for picking parts out of a JSON document. On purpose not JSONPath:
// few rules, all of them predictable.
//
//   path  := ["$"] step*
//   step  := "." name | name (first step only) | ".*" | "*" (first step only) | "[*]" | "[" integer "]" | "[" string "]"
//   name  := characters other than . [ ] and spaces        e.g. data, user-id, họ_tên
//   string := "…" with JSON escapes, or '…'                e.g. ["a b"], ['x.y']
//
// A negative integer counts from the end. `[*]` and `.*` take every item of an array or every value
// of an object, and make the result a list. A numeric name on an array (items.0) is an index.
import { isContainer, sizeOf, tokenText, type JsonNode } from './json-format'

export type Step = { kind: 'key'; key: string } | { kind: 'index'; index: number } | { kind: 'all' }

export class PathError extends Error {
  /** Index in the path text where it stops making sense. */
  at: number
  constructor(message: string, at: number) {
    super(message)
    Object.setPrototypeOf(this, PathError.prototype)
    this.name = 'PathError'
    this.at = at
  }
}

const NAME = new RegExp('[^\\s.\\[\\]]+', 'y')
const INTEGER = new RegExp('-?\\d+', 'y')
const DQ = new RegExp('"(?:[^"\\\\]|\\\\.)*"', 'y')
const SQ = new RegExp("'(?:[^'\\\\]|\\\\.)*'", 'y')

export function parsePath(text: string): Step[] {
  const steps: Step[] = []
  const n = text.length
  let i = 0
  const space = () => { while (i < n && /\s/.test(text[i])) i++ }
  const take = (re: RegExp) => { re.lastIndex = i; const m = re.exec(text); if (m) i += m[0].length; return m ? m[0] : null }
  const name = () => {
    const word = take(NAME)
    if (word === null) throw new PathError(i >= n ? 'Thiếu tên khoá sau dấu chấm' : `Tên khoá không được có \`${text[i]}\` (khoá đặc biệt viết trong ["…"])`, i)
    if (word === '*') steps.push({ kind: 'all' })
    else steps.push({ kind: 'key', key: word })
  }

  space()
  if (text[i] === '$' && (i + 1 >= n || /[.\[\s]/.test(text[i + 1]))) i++
  else if (i < n && text[i] !== '.' && text[i] !== '[') name()
  for (;;) {
    space()
    if (i >= n) return steps
    const ch = text[i]
    if (ch === '.') {
      i++
      name()
    } else if (ch === '[') {
      const open = i++
      space()
      const quoted = take(DQ) ?? take(SQ)
      if (quoted !== null) {
        let key: string
        try {
          key = quoted[0] === '"' ? (JSON.parse(quoted) as string) : quoted.slice(1, -1).replace(/\\(.)/g, '$1')
        } catch {
          throw new PathError('Chuỗi trong ngoặc vuông có ký tự thoát sai', open)
        }
        steps.push({ kind: 'key', key })
      } else if (text[i] === '*') {
        i++
        steps.push({ kind: 'all' })
      } else {
        const index = take(INTEGER)
        if (index === null) throw new PathError(text[i] === '"' || text[i] === "'" ? 'Chuỗi trong ngoặc vuông chưa đóng nháy' : 'Trong ngoặc vuông là số thứ tự, dấu * hoặc tên khoá trong nháy', Math.min(i, n))
        steps.push({ kind: 'index', index: Number(index) })
      }
      space()
      if (text[i] !== ']') throw new PathError('Thiếu dấu ] đóng ngoặc', Math.min(i, n))
      i++
    } else {
      throw new PathError(`Chỗ này cần dấu chấm hoặc ngoặc vuông, không phải \`${ch}\``, i)
    }
  }
}

const SIMPLE_NAME = /^[^\s.[\]"'$*\d-][^\s.[\]]*$/

/** `data.items[0].id`: the path to a node, in the form parsePath reads back. */
export function formatPath(steps: readonly (string | number)[]): string {
  let out = ''
  for (const step of steps) {
    if (typeof step === 'number') out += `[${step}]`
    else if (SIMPLE_NAME.test(step)) out += out ? `.${step}` : step
    else out += `[${JSON.stringify(step)}]`
  }
  return out
}

function describe(node: JsonNode): string {
  if (node.kind === 'object') return 'object'
  if (node.kind === 'array') return `mảng ${node.items.length} phần tử`
  return node.kind === 'string' ? 'chuỗi' : node.kind === 'number' ? 'số' : node.raw
}

/** The child one step away, or why there is none. */
function child(node: JsonNode, step: Exclude<Step, { kind: 'all' }>): JsonNode | string {
  if (node.kind === 'object' && step.kind === 'key') {
    // Like JSON.parse, the last of several equal keys wins.
    for (let k = node.keys.length - 1; k >= 0; k--) if (tokenText(node.keys[k]) === step.key) return node.values[k]
    return `không có khoá "${step.key}"`
  }
  if (node.kind === 'array') {
    const index = step.kind === 'index' ? step.index : /^-?\d+$/.test(step.key) ? Number(step.key) : null
    if (index === null) return `là mảng, cần số thứ tự hoặc [*] thay vì "${step.kind === 'key' ? step.key : ''}"`
    const item = node.items[index < 0 ? node.items.length + index : index]
    return item ?? `chỉ có ${node.items.length} phần tử`
  }
  if (step.kind === 'index') return `là ${describe(node)}, không phải mảng`
  return `là ${describe(node)}, không có khoá bên trong`
}

export type QueryResult =
  /** `many` is true when the path had a wildcard: `nodes` may then hold any number of matches. */
  | { ok: true; many: boolean; nodes: JsonNode[] }
  | { ok: false; message: string }

export function runQuery(root: JsonNode, steps: readonly Step[]): QueryResult {
  const many = steps.some((s) => s.kind === 'all')
  let nodes = [root]
  const walked: (string | number)[] = []
  for (const step of steps) {
    const next: JsonNode[] = []
    let why = ''
    for (const node of nodes) {
      if (step.kind === 'all') {
        if (isContainer(node)) for (const c of node.kind === 'object' ? node.values : node.items) next.push(c)
        continue
      }
      const found = child(node, step)
      if (typeof found === 'string') why = why || found
      else next.push(found)
    }
    if (next.length === 0 && !many) {
      const where = formatPath(walked)
      return { ok: false, message: `${where ? `\`${where}\`` : 'Gốc'} ${why}` }
    }
    walked.push(step.kind === 'key' ? step.key : step.kind === 'index' ? step.index : '*')
    nodes = next
  }
  return { ok: true, many, nodes }
}

/** The result as one JSON node: the node itself, or a list when the path had a wildcard. */
export const resultNode = (r: Extract<QueryResult, { ok: true }>): JsonNode => (r.many ? { kind: 'array', items: r.nodes } : r.nodes[0])

export interface Suggestion {
  /** What the chip shows: `.name`, `[*]`. */
  label: string
  /** The whole path once the chip is taken. */
  path: string
}

const MAX_SUGGESTIONS = 14

/** What could come next in a half-typed path, read from the document itself. */
export function suggestSteps(root: JsonNode, text: string): Suggestion[] {
  let base = text.trim().replace(/\[\s*$/, '')
  let partial = ''
  let nodes: JsonNode[] | null = null
  const at = (path: string) => {
    try {
      const r = runQuery(root, parsePath(path))
      return r.ok && r.nodes.length ? r.nodes : null
    } catch {
      return null
    }
  }
  nodes = at(base)
  if (!nodes) {
    // `data.it` → everything under `data` that starts with "it".
    const m = /^(.*?)\.?([^\s.[\]]*)$/.exec(base)
    if (!m) return []
    base = m[1]
    partial = m[2].toLowerCase()
    nodes = at(base)
    if (!nodes) return []
  }
  const out: Suggestion[] = []
  const seen = new Set<string>()
  for (const node of nodes.slice(0, 20)) {
    if (node.kind === 'array' && !partial && !seen.has('[')) {
      seen.add('[')
      if (node.items.length > 0) out.push({ label: '[*]', path: `${base}[*]` }, { label: '[0]', path: `${base}[0]` })
      if (node.items.length > 1) out.push({ label: '[-1]', path: `${base}[-1]` })
    }
    if (node.kind !== 'object') continue
    for (const raw of node.keys) {
      const key = tokenText(raw)
      if (seen.has(key) || !key.toLowerCase().startsWith(partial)) continue
      seen.add(key)
      const step = formatPath([key])
      const path = step.startsWith('[') ? base + step : base ? `${base}.${step}` : step
      out.push({ label: step.startsWith('[') ? step : `.${step}`, path })
    }
  }
  return out.slice(0, MAX_SUGGESTIONS)
}

/** Paths to the lists of objects in a document, biggest first: the parts worth turning into a table. */
export function findTables(root: JsonNode, limit = 4): { path: string; rows: number }[] {
  const found: { path: string; rows: number }[] = []
  const walk = (node: JsonNode, steps: (string | number)[], depth: number) => {
    if (!isContainer(node) || depth > 6) return
    if (node.kind === 'array') {
      if (node.items.length > 0 && node.items.every((item) => item.kind === 'object')) { found.push({ path: formatPath(steps), rows: sizeOf(node) }); return }
      if (node.items[0]) walk(node.items[0], [...steps, 0], depth + 1)
      return
    }
    node.values.forEach((value, k) => walk(value, [...steps, tokenText(node.keys[k])], depth + 1))
  }
  walk(root, [], 0)
  return found.sort((a, b) => b.rows - a.rows).slice(0, limit)
}
