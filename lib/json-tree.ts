// The JSON tree as a flat list of rows: only what is open is listed, long lists come in pages and the
// whole list has a ceiling, so a 1 MB document costs the same to draw as a small one.
import { childrenOf, isContainer, sizeOf, tokenText, type JsonContainer, type JsonNode } from './json-format'

const FOLDED = new Map<number, string>()
const ASCII = /^[\x00-\x7f]*$/

/**
 * Lowercase without Vietnamese accents ("Nguyễn" → "nguyen"). One character out for each one in,
 * so a position in the result is the same position in the text.
 */
export function foldText(text: string): string {
  if (ASCII.test(text)) return text.toLowerCase()
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code < 128) { out += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : text[i]; continue }
    let folded = FOLDED.get(code)
    if (folded === undefined) {
      folded = code === 0x110 || code === 0x111 ? 'd' : text[i].normalize('NFD').charAt(0).toLowerCase().charAt(0) || text[i]
      FOLDED.set(code, folded)
    }
    out += folded
  }
  return out
}

/** Where `query` (already folded) sits in `text`, or null. */
export function findMatch(text: string, query: string): [number, number] | null {
  if (!query) return null
  const at = foldText(text).indexOf(query)
  return at === -1 ? null : [at, at + query.length]
}

/** What a value reads as: the text of a string, the token of anything else. */
export const valueText = (node: JsonNode): string => (isContainer(node) ? '' : node.kind === 'string' ? tokenText(node.raw) : node.raw)

export interface TreeSearch {
  query: string
  /** Nodes whose key or value has the text. */
  hits: Set<JsonNode>
  /** Objects and arrays with a hit somewhere inside. */
  within: Set<JsonNode>
}

/** Null when there is nothing to search for. */
export function searchTree(root: JsonNode, text: string): TreeSearch | null {
  const query = foldText(text.trim())
  if (!query) return null
  const hits = new Set<JsonNode>()
  const within = new Set<JsonNode>()
  const has = (s: string) => foldText(s).includes(query)
  if (!isContainer(root)) {
    if (has(valueText(root))) hits.add(root)
    return { query, hits, within }
  }
  const path: JsonContainer[] = [root]
  const at: number[] = [0]
  while (path.length) {
    const top = path[path.length - 1]
    const k = at[at.length - 1]++
    if (k >= sizeOf(top)) { path.pop(); at.pop(); continue }
    const child = top.kind === 'object' ? top.values[k] : top.items[k]
    if ((top.kind === 'object' && has(tokenText(top.keys[k]))) || (!isContainer(child) && has(valueText(child)))) {
      hits.add(child)
      for (let d = path.length - 1; d >= 0 && !within.has(path[d]); d--) within.add(path[d])
    }
    if (isContainer(child)) { path.push(child); at.push(0) }
  }
  return { query, hits, within }
}

export interface NodeRow {
  kind: 'node'
  node: JsonNode
  depth: number
  /** Key, position in the parent array, or null for the document itself. */
  label: string | number | null
  /** Index of the parent's row, -1 for the document itself. */
  parent: number
  open: boolean
}
export interface MoreRow {
  kind: 'more'
  /** The object or array that has more to show, and how many of its children are still hidden. */
  of: JsonContainer
  hidden: number
  depth: number
}
export type TreeRow = NodeRow | MoreRow

export interface TreeView {
  isOpen: (node: JsonContainer, depth: number) => boolean
  /** How many children of this object or array are listed before a "show more" row. */
  pageOf: (node: JsonContainer) => number
  /** With a search, only the branches that lead to a hit are listed (and everything under a hit). */
  search: TreeSearch | null
  maxRows: number
}

interface Frame {
  node: JsonContainer
  row: number
  depth: number
  next: number
  shown: number
  /** Under a hit everything is listed. */
  all: boolean
}

export function flattenTree(root: JsonNode, view: TreeView): { rows: TreeRow[]; cut: boolean } {
  const { search } = view
  const rows: TreeRow[] = []
  const frames: Frame[] = []
  const visible = (node: JsonNode, all: boolean) => all || !search || search.hits.has(node) || search.within.has(node)
  const add = (node: JsonNode, depth: number, label: NodeRow['label'], parent: number, all: boolean) => {
    const open = isContainer(node) && sizeOf(node) > 0 && view.isOpen(node, depth)
    rows.push({ kind: 'node', node, depth, label, parent, open })
    if (open) frames.push({ node: node as JsonContainer, row: rows.length - 1, depth: depth + 1, next: 0, shown: 0, all: all || !search || search.hits.has(node) })
  }

  if (search && !search.hits.has(root) && !search.within.has(root)) return { rows, cut: false }
  add(root, 0, null, -1, false)
  while (frames.length) {
    if (rows.length >= view.maxRows) return { rows, cut: true }
    const f = frames[frames.length - 1]
    const children = childrenOf(f.node)
    let k = f.next
    while (k < children.length && !visible(children[k], f.all)) k++
    if (k >= children.length) { frames.pop(); continue }
    if (f.shown >= view.pageOf(f.node)) {
      let hidden = 0
      for (let j = k; j < children.length; j++) if (visible(children[j], f.all)) hidden++
      rows.push({ kind: 'more', of: f.node, hidden, depth: f.depth })
      frames.pop()
      continue
    }
    f.next = k + 1
    f.shown++
    add(children[k], f.depth, f.node.kind === 'object' ? tokenText(f.node.keys[k]) : k, f.row, f.all)
  }
  return { rows, cut: false }
}

/** Keys and indexes from the document down to the row. */
export function rowPath(rows: readonly TreeRow[], index: number): (string | number)[] {
  const steps: (string | number)[] = []
  for (let i = index; i >= 0;) {
    const row = rows[i]
    if (row.kind !== 'node' || row.label === null) break
    steps.push(row.label)
    i = row.parent
  }
  return steps.reverse()
}

const YEAR_2001 = 978_307_200
const YEAR_2100 = 4_102_444_800

/** The moment a number most likely stands for when it looks like a Unix timestamp (seconds or milliseconds). */
export function epochDate(raw: string): Date | null {
  if (!/^\d{10}$|^\d{13}$/.test(raw)) return null
  const seconds = raw.length === 10 ? Number(raw) : Number(raw) / 1000
  return seconds >= YEAR_2001 && seconds < YEAR_2100 ? new Date(seconds * 1000) : null
}
