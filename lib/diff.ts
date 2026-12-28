// Line diff with word-level highlights (Myers' algorithm: fast when the two texts are mostly alike).

export type Op = { type: 'same' | 'del' | 'add'; a: number; b: number }

/** Past this many edits the middle part is reported as fully replaced instead of freezing the page. */
const MAX_EDITS = 1500

/** Shortest edit script between two lists; `a`/`b` are indexes into each (-1 where it doesn't apply). */
export function diffLists(a: string[], b: string[]): Op[] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB-- }

  const ops: Op[] = []
  for (let i = 0; i < start; i++) ops.push({ type: 'same', a: i, b: i })
  ops.push(...middle(a, b, start, endA, endB))
  for (let i = endA; i < a.length; i++) ops.push({ type: 'same', a: i, b: endB + i - endA })
  return ops
}

function middle(a: string[], b: string[], start: number, endA: number, endB: number): Op[] {
  const n = endA - start
  const m = endB - start
  const max = Math.min(n + m, MAX_EDITS)
  const mid = max + 1
  const v = new Int32Array(2 * max + 3)
  const trace: Int32Array[] = []
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(mid - d - 1, mid + d + 2))
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[mid + k - 1] < v[mid + k + 1]) ? v[mid + k + 1] : v[mid + k - 1] + 1
      let y = x - k
      while (x < n && y < m && a[start + x] === b[start + y]) { x++; y++ }
      v[mid + k] = x
      if (x >= n && y >= m) return walkBack(trace, d, start, n, m)
    }
  }
  const ops: Op[] = []
  for (let i = 0; i < n; i++) ops.push({ type: 'del', a: start + i, b: -1 })
  for (let i = 0; i < m; i++) ops.push({ type: 'add', a: -1, b: start + i })
  return ops
}

function walkBack(trace: Int32Array[], edits: number, start: number, n: number, m: number): Op[] {
  const ops: Op[] = []
  let x = n
  let y = m
  for (let d = edits; d > 0; d--) {
    const at = (k: number) => trace[d][k + d + 1]
    const k = x - y
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1))
    const prevK = down ? k + 1 : k - 1
    const prevX = at(prevK)
    const prevY = prevX - prevK
    while (x > prevX && y > prevY) { x--; y--; if (x < prevX || y < prevY) break; ops.push({ type: 'same', a: start + x, b: start + y }) }
    if (down) ops.push({ type: 'add', a: -1, b: start + prevY })
    else ops.push({ type: 'del', a: start + prevX, b: -1 })
    x = prevX
    y = prevY
  }
  while (x > 0 && y > 0) { x--; y--; ops.push({ type: 'same', a: start + x, b: start + y }) }
  return ops.reverse()
}

// ── Lines ────────────────────────────────────────────────────────

export interface Part {
  text: string
  changed: boolean
}

export interface DiffRow {
  type: Op['type']
  /** 1-based line numbers; null on the side where the line doesn't exist. */
  a: number | null
  b: number | null
  parts: Part[]
}

export interface DiffOptions {
  ignoreCase?: boolean
  ignoreSpace?: boolean
}

export const toLines = (text: string): string[] => (text === '' ? [] : text.replace(/\r\n?/g, '\n').split('\n'))

const WORDS = new RegExp('[\\p{L}\\p{N}\\p{M}_]+|\\s+|.', 'gu')
const MAX_LINE = 2000

/** Marks what changed inside one replaced line; null when the two lines have too little in common to be worth it. */
export function wordParts(a: string, b: string, key: (s: string) => string = (s) => s): [Part[], Part[]] | null {
  if (a.length > MAX_LINE || b.length > MAX_LINE) return null
  const ta = a.match(WORDS) ?? []
  const tb = b.match(WORDS) ?? []
  const ops = diffLists(ta.map(key), tb.map(key))
  const kept = ops.reduce((sum, o) => (o.type === 'same' ? sum + ta[o.a].trim().length : sum), 0)
  if (kept * 3 < Math.max(a.trim().length, b.trim().length)) return null
  const left: Part[] = []
  const right: Part[] = []
  const push = (list: Part[], text: string, changed: boolean) => {
    const last = list[list.length - 1]
    if (last && last.changed === changed) last.text += text
    else list.push({ text, changed })
  }
  for (const o of ops) {
    if (o.type !== 'add') push(left, ta[o.a], o.type === 'del')
    if (o.type !== 'del') push(right, tb[o.b], o.type === 'add')
  }
  return [left, right]
}

export function diffText(a: string[], b: string[], { ignoreCase = false, ignoreSpace = false }: DiffOptions = {}): DiffRow[] {
  const key = (s: string) => {
    const spaced = ignoreSpace ? s.trim().replace(/\s+/g, ' ') : s
    return ignoreCase ? spaced.toLowerCase() : spaced
  }
  const ops = diffLists(a.map(key), b.map(key))
  const rows: DiffRow[] = []
  const whole = (text: string): Part[] => [{ text, changed: false }]
  for (let i = 0; i < ops.length;) {
    if (ops[i].type === 'same') {
      const { a: x, b: y } = ops[i++]
      rows.push({ type: 'same', a: x + 1, b: y + 1, parts: whole(b[y]) })
      continue
    }
    const dels: number[] = []
    const adds: number[] = []
    for (; i < ops.length && ops[i].type !== 'same'; i++) (ops[i].type === 'del' ? dels : adds).push(ops[i].type === 'del' ? ops[i].a : ops[i].b)
    // The nth removed line is most likely the old version of the nth added one.
    const pairs = dels.map((x, n) => (n < adds.length ? wordParts(a[x], b[adds[n]], key) : null))
    dels.forEach((x, n) => rows.push({ type: 'del', a: x + 1, b: null, parts: pairs[n]?.[0] ?? whole(a[x]) }))
    adds.forEach((y, n) => rows.push({ type: 'add', a: null, b: y + 1, parts: pairs[n]?.[1] ?? whole(b[y]) }))
  }
  return rows
}

export interface DiffBlock {
  hidden: boolean
  rows: DiffRow[]
}

/** Splits rows so long unchanged stretches can be folded, keeping a few lines around every change. */
export function foldRows(rows: DiffRow[], context = 3): DiffBlock[] {
  const keep = new Uint8Array(rows.length)
  rows.forEach((r, i) => { if (r.type !== 'same') keep.fill(1, Math.max(0, i - context), Math.min(rows.length, i + context + 1)) })
  // Folding one or two lines saves nothing: show them.
  for (let i = 0; i < rows.length;) {
    let end = i
    while (end < rows.length && !keep[end]) end++
    if (end > i && end - i < 3) keep.fill(1, i, end)
    i = Math.max(end, i + 1)
  }
  const blocks: DiffBlock[] = []
  rows.forEach((r, i) => {
    const last = blocks[blocks.length - 1]
    if (last && last.hidden === !keep[i]) last.rows.push(r)
    else blocks.push({ hidden: !keep[i], rows: [r] })
  })
  return blocks
}

const rowText = (r: DiffRow) => r.parts.map((p) => p.text).join('')

/** Unified patch, as `diff -u` prints it. */
export function toPatch(rows: DiffRow[], nameA = 'a', nameB = 'b'): string {
  const out = [`--- ${nameA}`, `+++ ${nameB}`]
  let nextA = 1
  let nextB = 1
  for (const block of foldRows(rows)) {
    const { rows: list } = block
    const countA = list.filter((r) => r.type !== 'add').length
    const countB = list.filter((r) => r.type !== 'del').length
    if (!block.hidden) {
      const span = (from: number, count: number) => (count === 1 ? `${from}` : `${count ? from : from - 1},${count}`)
      out.push(`@@ -${span(nextA, countA)} +${span(nextB, countB)} @@`)
      for (const r of list) out.push(`${r.type === 'same' ? ' ' : r.type === 'del' ? '-' : '+'}${rowText(r)}`)
    }
    nextA += countA
    nextB += countB
  }
  return out.join('\n') + '\n'
}
