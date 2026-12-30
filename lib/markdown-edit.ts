/**
 * What the toolbar and the keyboard do to the text of the Markdown editor.
 * Every function takes the whole text with the selection and gives back the
 * new text with the new selection; nothing here touches the page.
 */
export interface Edit { text: string; start: number; end: number }

export type InlineStyle = 'bold' | 'italic' | 'strike' | 'code'
export type LineStyle = 'bullet' | 'number' | 'task' | 'quote' | 'h1' | 'h2' | 'h3'

interface Inline {
  /** What is written on both sides. */
  mark: string
  /** Characters that can make this style: italics are written _so_ or *so*. */
  chars: string[]
  /** Whether that many of the character on each side mean the style is on. */
  on: (lead: number, trail: number) => boolean
  /** What is selected when there was nothing to wrap. */
  sample: string
}

const INLINE: Record<InlineStyle, Inline> = {
  // *** is bold and italic at once, so bold needs two or more and italic an odd number.
  bold: { mark: '**', chars: ['*'], on: (a, b) => a >= 2 && b >= 2, sample: 'chữ đậm' },
  italic: { mark: '_', chars: ['_', '*'], on: (a, b) => a % 2 === 1 && b % 2 === 1, sample: 'chữ nghiêng' },
  strike: { mark: '~~', chars: ['~'], on: (a, b) => a >= 2 && b >= 2, sample: 'chữ gạch' },
  code: { mark: '`', chars: ['`'], on: (a, b) => a >= 1 && b >= 1, sample: 'code' },
}

/** How many times `ch` repeats from `at`, forwards (1) or backwards (-1). */
function run(text: string, at: number, step: 1 | -1, ch: string): number {
  let n = 0
  for (let i = at; i >= 0 && i < text.length && text[i] === ch; i += step) n++
  return n
}

/** Start of the line `at` is on, and the place of its line break (or the end of the text). */
function lineBounds(text: string, start: number, end: number): [number, number] {
  // A selection that ends right after a line break does not reach into the next line.
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end
  const from = text.lastIndexOf('\n', start - 1) + 1
  const to = text.indexOf('\n', last)
  return [from, to === -1 ? text.length : to]
}

/** Quote marks, heading marks and list marks at the start of a line. */
const BLOCK_PREFIX = /^\s*(?:>\s?)*(?:#{1,6}\s+|(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?)?/

interface Span { s: number; e: number; where: 'in' | 'out' | null }

/** The stretch without the spaces around it, and where its marks are. Null if there is nothing but spaces. */
function findSpan(text: string, start: number, end: number, style: Inline): Span | null {
  let s = start
  let e = end
  while (s < e && /\s/.test(text[s])) s++
  while (e > s && /\s/.test(text[e - 1])) e--
  if (s === e) return null
  const size = style.mark.length
  for (const ch of style.chars) {
    // The marks are inside the selection: [**word**]
    const [lead, trail] = [run(text, s, 1, ch), run(text, e - 1, -1, ch)]
    if (e - s > 2 * size && lead + trail < e - s && style.on(lead, trail)) return { s, e, where: 'in' }
    // The marks are just outside it: **[word]**
    if (style.on(run(text, s - 1, -1, ch), run(text, e, 1, ch))) return { s, e, where: 'out' }
  }
  return { s, e, where: null }
}

/** Takes the marks of a span away, or writes them around it. The selection is the words, never the marks. */
function flipSpan(text: string, { s, e, where }: Span, style: Inline): Edit {
  const size = style.mark.length
  if (where === 'in') return { text: text.slice(0, s) + text.slice(s + size, e - size) + text.slice(e), start: s, end: e - 2 * size }
  if (where === 'out') return { text: text.slice(0, s - size) + text.slice(s, e) + text.slice(e + size), start: s - size, end: e - size }
  return { text: text.slice(0, s) + style.mark + text.slice(s, e) + style.mark + text.slice(e), start: s + size, end: e + size }
}

/**
 * Bold, italic, strikethrough, inline code. With nothing selected it writes
 * the marks around a sample word (or removes an empty pair the cursor is in);
 * over several lines each line gets its own marks, after its list or quote mark.
 */
export function toggleInline(text: string, start: number, end: number, kind: InlineStyle): Edit {
  const style = INLINE[kind]
  const { mark } = style
  if (start === end) {
    const size = mark.length
    if (text.slice(start - size, start) === mark && text.slice(start, start + size) === mark) {
      return { text: text.slice(0, start - size) + text.slice(start + size), start: start - size, end: start - size }
    }
    return { text: text.slice(0, start) + mark + style.sample + mark + text.slice(start), start: start + size, end: start + size + style.sample.length }
  }
  if (!text.slice(start, end).includes('\n')) {
    const span = findSpan(text, start, end, style)
    return span ? flipSpan(text, span, style) : { text, start, end }
  }

  // Several lines: the selected part of each line, without its list mark.
  const spans: Span[] = []
  let at = start
  for (const line of text.slice(start, end).split('\n')) {
    const lineStart = text.lastIndexOf('\n', at - 1) + 1
    const prefix = at === lineStart ? (BLOCK_PREFIX.exec(line)?.[0].length ?? 0) : 0
    const span = findSpan(text, at + prefix, at + line.length, style)
    if (span) spans.push(span)
    at += line.length + 1
  }
  // Off only when every line has it; otherwise the lines without it get it.
  const allOn = spans.every((x) => x.where !== null)
  let next = text
  let first = start
  // Last line first, so the places of the lines before it don't move.
  for (let i = spans.length - 1; i >= 0; i--) {
    if (!allOn && spans[i].where !== null) continue
    const done = flipSpan(next, spans[i], style)
    next = done.text
    if (i === 0) first = Math.min(start, done.start)
  }
  return { text: next, start: first, end: end + next.length - text.length }
}

interface Line { indent: string; quote: string; mark: string; body: string }

/** A line taken apart: spaces, quote marks, heading or list mark, the rest. */
function parseLine(line: string): Line {
  const m = /^(\s*)((?:>\s?)*)(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d{1,9}[.)]\s+)?(.*)$/.exec(line)
  return m ? { indent: m[1], quote: m[2], mark: m[3] ?? '', body: m[4] } : { indent: '', quote: '', mark: '', body: line }
}

const kindOf = (mark: string): LineStyle | null => {
  if (/^#/.test(mark)) return (['h1', 'h2', 'h3'] as const)[mark.trim().length - 1] ?? null
  if (/^[-*+]\s+\[/.test(mark)) return 'task'
  if (/^[-*+]/.test(mark)) return 'bullet'
  if (/^\d/.test(mark)) return 'number'
  return null
}

/**
 * Headings, lists, checklists and quotes work on whole lines. Pressing the
 * same one again takes the mark away; pressing another one replaces it.
 */
export function toggleLines(text: string, start: number, end: number, kind: LineStyle): Edit {
  const [from, to] = lineBounds(text, start, end)
  const lines = text.slice(from, to).split('\n')
  const single = lines.length === 1
  const parsed = lines.map(parseLine)
  const filled = parsed.filter((_, i) => single || lines[i].trim() !== '')
  const allOn = filled.length > 0 && filled.every((l) => (kind === 'quote' ? l.quote !== '' : kindOf(l.mark) === kind))
  let n = 0
  const out = parsed.map((l, i) => {
    const blank = lines[i].trim() === ''
    if (kind === 'quote') {
      if (allOn) return l.indent + l.quote.replace(/^>\s?/, '') + l.mark + l.body
      // Blank lines inside the selection are quoted too, or the quote would fall apart.
      return `${l.indent}> ${l.quote}${l.mark}${l.body}`.replace(/\s+$/, blank && !single ? '' : '$&')
    }
    if (blank && !single) return lines[i]
    if (allOn) return l.indent + l.quote + l.body
    const mark = kind === 'bullet' ? '- ' : kind === 'task' ? '- [ ] ' : kind === 'number' ? `${++n}. ` : `${'#'.repeat(Number(kind[1]))} `
    return l.indent + l.quote + mark + l.body
  })
  const next = text.slice(0, from) + out.join('\n') + text.slice(to)
  if (start !== end) return { text: next, start: from, end: from + out.join('\n').length }
  // Only a cursor: it stays where it was in the words of its line.
  const oldMark = lines[0].length - parsed[0].body.length
  const newMark = out[0].length - parsed[0].body.length
  const at = from + Math.max(0, newMark) + Math.max(0, start - from - oldMark)
  return { text: next, start: at, end: at }
}

/** Puts a block on lines of its own, with an empty line before and after where text touches it. */
function insertBlock(text: string, at: number, block: string): { text: string; from: number } {
  const before = text.slice(0, at)
  const after = text.slice(at)
  const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const trail = after === '' ? '\n' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  return { text: before + lead + block + trail + after, from: before.length + lead.length }
}

const FENCE = '```'

/** A fenced code block around the selected lines; again to take the fences away. */
export function toggleCodeBlock(text: string, start: number, end: number): Edit {
  const [from, to] = lineBounds(text, start, end)
  const lines = text.slice(from, to).split('\n')
  // The fences are part of the selection.
  if (lines.length >= 2 && lines[0].trim().startsWith(FENCE) && lines[lines.length - 1].trim() === FENCE) {
    const inner = lines.slice(1, -1).join('\n')
    return { text: text.slice(0, from) + inner + text.slice(to), start: from, end: from + inner.length }
  }
  // The fences are the lines just outside it.
  if (from > 0 && to < text.length) {
    const aboveStart = text.lastIndexOf('\n', from - 2) + 1
    const belowEnd = text.indexOf('\n', to + 1) === -1 ? text.length : text.indexOf('\n', to + 1)
    if (aboveStart < from && text.slice(aboveStart, from - 1).trim().startsWith(FENCE) && text.slice(to + 1, belowEnd).trim() === FENCE) {
      const gone = from - aboveStart
      return { text: text.slice(0, aboveStart) + text.slice(from, to) + text.slice(belowEnd), start: start - gone, end: end - gone }
    }
  }
  if (start === end && text.slice(from, to).trim() === '') {
    const done = insertBlock(text.slice(0, from) + text.slice(to), from, `${FENCE}\n\n${FENCE}`)
    return { text: done.text, start: done.from + 4, end: done.from + 4 }
  }
  const body = text.slice(from, to)
  const done = insertBlock(text.slice(0, from) + text.slice(to), from, `${FENCE}\n${body}\n${FENCE}`)
  return { text: done.text, start: done.from + 4, end: done.from + 4 + body.length }
}

const LINK_LABEL = 'tên liên kết'
const LINK_URL = 'https://'

/** [text](address). Selected text becomes the label, a selected address becomes the address; a selected link is undone. */
export function toggleLink(text: string, start: number, end: number): Edit {
  const selected = text.slice(start, end)
  const whole = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(selected)
  if (whole) return { text: text.slice(0, start) + whole[1] + text.slice(end), start, end: start + whole[1].length }
  if (/^(https?:\/\/|www\.|mailto:)\S+$/i.test(selected.trim())) {
    const url = selected.trim()
    return { text: `${text.slice(0, start)}[${LINK_LABEL}](${url})${text.slice(end)}`, start: start + 1, end: start + 1 + LINK_LABEL.length }
  }
  if (selected.includes('\n')) return { text, start, end }
  const label = selected || LINK_LABEL
  const next = `${text.slice(0, start)}[${label}](${LINK_URL})${text.slice(end)}`
  // With words selected the address is what is still missing; with nothing selected, the label comes first.
  return selected
    ? { text: next, start: start + label.length + 3, end: start + label.length + 3 + LINK_URL.length }
    : { text: next, start: start + 1, end: start + 1 + label.length }
}

const cell = (s: string) => s.trim().replace(/\|/g, '\\|')

/**
 * A table. Rows copied from a spreadsheet (cells apart by tabs) become the
 * table, first row as the header; otherwise an empty three-column table goes
 * in below the line the cursor is on.
 */
export function insertTable(text: string, start: number, end: number): Edit {
  const selected = text.slice(start, end)
  if (selected.includes('\t')) {
    const rows = selected.split('\n').filter((r) => r.trim()).map((r) => r.split('\t').map(cell))
    const width = Math.max(...rows.map((r) => r.length))
    const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`
    const block = [line(rows[0]), `| ${Array.from({ length: width }, () => '---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n')
    const done = insertBlock(text.slice(0, start) + text.slice(end), start, block)
    return { text: done.text, start: done.from, end: done.from + block.length }
  }
  const [from, to] = lineBounds(text, start, end)
  const block = '| Cột 1 | Cột 2 | Cột 3 |\n| --- | --- | --- |\n| Ô 1 | Ô 2 | Ô 3 |'
  // On an empty line the table takes its place; otherwise it goes below the line.
  const done = text.slice(from, to).trim() === '' ? insertBlock(text.slice(0, from) + text.slice(to), from, block) : insertBlock(text, to, block)
  return { text: done.text, start: done.from + 2, end: done.from + 7 }
}

/** A horizontal rule on a line of its own, cursor after it. */
export function insertRule(text: string, start: number, end: number): Edit {
  const [from, to] = lineBounds(text, start, end)
  const empty = text.slice(from, to).trim() === ''
  const done = insertBlock(empty ? text.slice(0, from) + text.slice(to) : text, empty ? from : to, '---')
  let at = done.from + 3
  while (at < done.from + 5 && done.text[at] === '\n') at++
  return { text: done.text, start: at, end: at }
}

const LIST_LINE = /^(\s*)((?:>\s?)*)([-*+]|\d{1,9}[.)])(\s+)(\[[ xX]\]\s+)?/

/** How far a list item moves in or out: as wide as the mark of the item it goes under ("- " is 2, "10. " is 4). */
function step(lines: string[], i: number, inward: boolean): number {
  const own = /^\s*/.exec(lines[i])?.[0].length ?? 0
  for (let j = i - 1; j >= 0; j--) {
    const m = LIST_LINE.exec(lines[j])
    if (!m) { if (lines[j].trim() === '') continue; break }
    if (inward ? m[1].length <= own : m[1].length < own) return m[3].length + 1
  }
  return 2
}

/**
 * Tab and Shift+Tab on list items (or on several selected lines) move them in
 * and out. Null when the cursor is on an ordinary line, so Tab still leaves the editor.
 */
export function indentLines(text: string, start: number, end: number, by: 1 | -1): Edit | null {
  const [from, to] = lineBounds(text, start, end)
  const lines = text.slice(from, to).split('\n')
  if (lines.length === 1 && !LIST_LINE.test(lines[0])) return null
  const before = text.slice(0, from).split('\n').slice(0, -1)
  const all = [...before, ...lines]
  let first = 0
  let total = 0
  const out = lines.map((line, i) => {
    if (line.trim() === '') return line
    const width = step(all, before.length + i, by === 1)
    const lead = /^ */.exec(line)?.[0].length ?? 0
    const delta = by === 1 ? width : -(line.startsWith('\t') ? 1 : Math.min(lead, width))
    if (i === 0) first = delta
    total += delta
    return delta > 0 ? ' '.repeat(delta) + line : line.slice(-delta)
  })
  if (total === 0) return { text, start, end }
  const next = text.slice(0, from) + out.join('\n') + text.slice(to)
  if (start === end) return { text: next, start: Math.max(from, start + first), end: Math.max(from, start + first) }
  // A selection from the start of a line still starts there, so the lines stay selected whole.
  const newStart = start === from ? from : Math.max(from, start + first)
  return { text: next, start: newStart, end: Math.max(newStart, end + total) }
}

/**
 * Enter inside a list, checklist or quote starts the next item with the same
 * mark (numbers count on, a new checkbox is empty). On an item with no words
 * it ends the list instead. Null anywhere else.
 */
export function continueList(text: string, start: number, end: number): Edit | null {
  if (start !== end) return null
  const from = text.lastIndexOf('\n', start - 1) + 1
  const lineEnd = text.indexOf('\n', start) === -1 ? text.length : text.indexOf('\n', start)
  const line = text.slice(from, lineEnd)
  const list = LIST_LINE.exec(line)
  const quote = list ? null : /^(\s*)((?:>\s?)+)/.exec(line)
  const prefix = list?.[0] ?? quote?.[0]
  if (prefix === undefined || start - from < prefix.length) return null
  if (line.slice(prefix.length).trim() === '') {
    // Nothing written in this item: Enter ends the list here.
    return { text: text.slice(0, from) + text.slice(lineEnd), start: from, end: from }
  }
  let mark = prefix
  if (list) {
    const number = /^(\d+)([.)])$/.exec(list[3])
    const bullet = number ? `${Number(number[1]) + 1}${number[2]}` : list[3]
    mark = list[1] + list[2] + bullet + list[4] + (list[5] ? '[ ] ' : '')
  }
  const next = `${text.slice(0, start)}\n${mark}${text.slice(start)}`
  return { text: next, start: start + 1 + mark.length, end: start + 1 + mark.length }
}

/**
 * The smallest replacement that turns one text into the other: where it
 * starts, how much of the old text goes, and what comes in its place. The
 * editor types this into the field, so the browser's own undo still works.
 */
export function replacement(before: string, after: string): { from: number; to: number; insert: string } {
  let from = 0
  const max = Math.min(before.length, after.length)
  while (from < max && before[from] === after[from]) from++
  let tail = 0
  while (tail < max - from && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++
  return { from, to: before.length - tail, insert: after.slice(from, after.length - tail) }
}
