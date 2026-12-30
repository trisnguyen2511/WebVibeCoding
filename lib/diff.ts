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
  /** Lines holding nothing but spaces are left out of the comparison (line numbers still point at the original text). */
  ignoreBlank?: boolean
  /** Compares the lines as two unordered lists: both sides are sorted first. */
  sortLines?: boolean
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

export function diffText(a: string[], b: string[], { ignoreCase = false, ignoreSpace = false, ignoreBlank = false, sortLines = false }: DiffOptions = {}): DiffRow[] {
  const key = (s: string) => {
    const spaced = ignoreSpace ? s.trim().replace(/\s+/g, ' ') : s
    return ignoreCase ? spaced.toLowerCase() : spaced
  }
  // Which lines take part, and in which order: positions into the original text.
  const pick = (lines: string[]): number[] => {
    let at = lines.map((_, i) => i)
    if (ignoreBlank) at = at.filter((i) => lines[i].trim() !== '')
    if (sortLines) {
      const keys = lines.map(key)
      at.sort((x, y) => (keys[x] < keys[y] ? -1 : keys[x] > keys[y] ? 1 : x - y))
    }
    return at
  }
  const ia = pick(a)
  const ib = pick(b)
  const ops = diffLists(ia.map((i) => key(a[i])), ib.map((i) => key(b[i])))
  const rows: DiffRow[] = []
  const whole = (text: string): Part[] => [{ text, changed: false }]
  for (let i = 0; i < ops.length;) {
    if (ops[i].type === 'same') {
      const { a: x, b: y } = ops[i++]
      rows.push({ type: 'same', a: ia[x] + 1, b: ib[y] + 1, parts: whole(b[ib[y]]) })
      continue
    }
    const dels: number[] = []
    const adds: number[] = []
    for (; i < ops.length && ops[i].type !== 'same'; i++) (ops[i].type === 'del' ? dels : adds).push(ops[i].type === 'del' ? ia[ops[i].a] : ib[ops[i].b])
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

// ── Reading a comparison ─────────────────────────────────────────

/** Half-open range of positions in a list of rows. */
export interface Span {
  start: number
  end: number
}

/** Every stretch of changed rows: one entry per "place that differs". */
export function changeRuns(rows: DiffRow[]): Span[] {
  const runs: Span[] = []
  rows.forEach((r, i) => {
    if (r.type === 'same') return
    const last = runs[runs.length - 1]
    if (last && last.end === i) last.end = i + 1
    else runs.push({ start: i, end: i + 1 })
  })
  return runs
}

/** Changes with `context` unchanged rows around each; two changes whose context touches or overlaps become one hunk. */
export function hunkSpans(rows: DiffRow[], context = 3): Span[] {
  const around = Math.max(0, Math.floor(context))
  const hunks: Span[] = []
  for (const run of changeRuns(rows)) {
    const start = Math.max(0, run.start - around)
    const end = Math.min(rows.length, run.end + around)
    const last = hunks[hunks.length - 1]
    if (last && start <= last.end) last.end = end
    else hunks.push({ start, end })
  }
  return hunks
}

export interface DiffStats {
  added: number
  removed: number
  same: number
  /** 0–100: how much of the two texts is shared, counted in lines. */
  similarity: number
}

export function diffStats(rows: DiffRow[]): DiffStats {
  let added = 0
  let removed = 0
  let same = 0
  for (const r of rows) {
    if (r.type === 'add') added++
    else if (r.type === 'del') removed++
    else same++
  }
  const total = 2 * same + added + removed
  return { added, removed, same, similarity: total === 0 ? 100 : (200 * same) / total }
}

export interface RowPair {
  left: DiffRow | null
  right: DiffRow | null
}

/** Rows laid out for two columns: an unchanged line sits on both sides, a removed line faces the line that replaced it. */
export function pairRows(rows: DiffRow[]): RowPair[] {
  const pairs: RowPair[] = []
  for (let i = 0; i < rows.length;) {
    if (rows[i].type === 'same') { pairs.push({ left: rows[i], right: rows[i] }); i++; continue }
    const dels: DiffRow[] = []
    const adds: DiffRow[] = []
    for (; i < rows.length && rows[i].type !== 'same'; i++) (rows[i].type === 'del' ? dels : adds).push(rows[i])
    for (let n = 0; n < Math.max(dels.length, adds.length); n++) pairs.push({ left: dels[n] ?? null, right: adds[n] ?? null })
  }
  return pairs
}

/** True for what a binary file looks like once read as text: NUL bytes, or many bytes that are not valid UTF-8 / control codes. */
export function looksBinary(text: string): boolean {
  const head = text.slice(0, 8192)
  if (head.includes('\0')) return true
  let odd = 0
  for (let i = 0; i < head.length; i++) {
    const c = head.charCodeAt(i)
    if (c === 0xfffd || (c < 32 && c !== 9 && c !== 10 && c !== 12 && c !== 13 && c !== 27)) odd++
  }
  return head.length > 0 && odd / head.length > 0.1
}

const NO_NEWLINE = '\\ No newline at end of file'

/**
 * Unified patch between two whole texts, exactly as `diff -u` writes it: nothing is ignored, an empty file
 * is `-0,0` / `+0,0`, and a last line without a line break is followed by the "No newline" marker.
 * Returns '' when the texts are the same.
 */
export function unifiedPatch(textA: string, textB: string, nameA = 'a', nameB = 'b', context = 3): string {
  const split = (text: string) => {
    const lines = text === '' ? [] : text.replace(/\r\n?/g, '\n').split('\n')
    const ended = lines.length === 0 || lines[lines.length - 1] === ''
    if (lines.length && ended) lines.pop()
    return { lines, ended }
  }
  const a = split(textA)
  const b = split(textB)
  // A last line with no line break is a different line from the same words followed by one.
  const keys = ({ lines, ended }: { lines: string[]; ended: boolean }) => lines.map((l, i) => (!ended && i === lines.length - 1 ? `${l}\n\\` : l))
  const ops = diffLists(keys(a), keys(b))
  const rows: DiffRow[] = ops.map((o) => ({
    type: o.type,
    a: o.type === 'add' ? null : o.a + 1,
    b: o.type === 'del' ? null : o.b + 1,
    parts: [{ text: o.type === 'add' ? b.lines[o.b] : a.lines[o.a], changed: false }],
  }))
  const hunks = hunkSpans(rows, context)
  if (hunks.length === 0) return ''
  const out = [`--- ${nameA}`, `+++ ${nameB}`]
  let doneA = 0
  let doneB = 0
  let at = 0
  for (const hunk of hunks) {
    for (; at < hunk.start; at++) { doneA++; doneB++ }
    const list = rows.slice(hunk.start, hunk.end)
    const countA = list.filter((r) => r.type !== 'add').length
    const countB = list.filter((r) => r.type !== 'del').length
    // `diff` names the line before an empty range, and leaves out a count of one.
    const span = (done: number, count: number) => (count === 1 ? `${done + 1}` : `${count ? done + 1 : done},${count}`)
    out.push(`@@ -${span(doneA, countA)} +${span(doneB, countB)} @@`)
    for (const r of list) {
      out.push(`${r.type === 'same' ? ' ' : r.type === 'del' ? '-' : '+'}${rowText(r)}`)
      const lastA = r.a === a.lines.length && !a.ended
      const lastB = r.b === b.lines.length && !b.ended
      if ((r.type === 'del' && lastA) || (r.type === 'add' && lastB) || (r.type === 'same' && lastA)) out.push(NO_NEWLINE)
    }
    doneA += countA
    doneB += countB
    at = hunk.end
  }
  return out.join('\n') + '\n'
}
