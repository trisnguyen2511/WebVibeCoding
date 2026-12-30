'use client'
import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { FIELD, FOCUS, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { isContainer, isUnsafeInteger, printJson, sizeOf, tryPrintJson, type Indent, type JsonContainer, type JsonNode } from '@/lib/json-format'
import { formatPath } from '@/lib/json-query'
import { epochDate, findMatch, flattenTree, rowPath, searchTree, valueText, type NodeRow, type TreeRow } from '@/lib/json-tree'
import { TOKEN_TONE } from './output'
import { WARN_TEXT } from './source-panel'
import { useDebounced } from './use-debounced'

/** Children listed per object or array before "Hiện thêm", and rows drawn in all. */
const PAGE = 100
const MAX_ROWS = 1500
const SHOWN_CHARS = 120
const INDENT_PX = 14

interface Picked {
  node: JsonNode
  path: (string | number)[]
}

interface View {
  doc: JsonNode
  /** auto: the first two levels are open. */
  mode: 'auto' | 'all' | 'none'
  /** What the person opened or closed by hand. */
  toggled: Map<JsonNode, boolean>
  pages: Map<JsonNode, number>
  maxRows: number
  picked: Picked | null
}

const fresh = (doc: JsonNode): View => ({ doc, mode: 'auto', toggled: new Map(), pages: new Map(), maxRows: MAX_ROWS, picked: null })

/** Line breaks and tabs as visible marks, one for one, so a value stays on its row. */
const oneLine = (text: string) => text.replace(/[\u0000-\u001f\u2028\u2029]/g, (c) => (c === '\n' ? '↵' : c === '\t' ? '→' : '·'))

/** `text`, cut to what fits a row, with the searched part marked. */
function Marked({ text, query }: { text: string; query: string }): ReactNode {
  const match = findMatch(text, query)
  let from = 0
  if (match && match[1] > SHOWN_CHARS - 10) from = Math.max(0, match[0] - 30)
  const to = Math.min(text.length, from + SHOWN_CHARS)
  const cut = oneLine(text.slice(from, to))
  const lead = from > 0 ? '…' : ''
  const tail = to < text.length ? '…' : ''
  if (!match || match[0] >= to) return <>{lead}{cut}{tail}</>
  const a = match[0] - from
  const b = Math.min(match[1], to) - from
  return <>{lead}{cut.slice(0, a)}<mark className="rounded-sm bg-accent/45 text-inherit">{cut.slice(a, b)}</mark>{cut.slice(b)}{tail}</>
}

const count = (n: number) => n.toLocaleString('vi-VN')

interface RowProps {
  row: NodeRow
  index: number
  picked: boolean
  query: string
  onToggle: (node: JsonContainer, open: boolean) => void
  onPick: (index: number) => void
}

const Row = memo(function Row({ row, index, picked, query, onToggle, onPick }: RowProps) {
  const { node, label, open } = row
  const size = isContainer(node) ? sizeOf(node) : 0
  const name = label === null ? 'gốc' : String(label)
  return (
    <div className={`flex w-max min-w-full items-stretch font-mono text-xs leading-5 ${picked ? 'bg-accent/15' : 'hover:bg-overlay/[0.05]'}`} style={{ paddingLeft: row.depth * INDENT_PX }}>
      {size > 0 ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${open ? 'Thu gọn' : 'Mở'} ${name}`}
          onClick={() => onToggle(node as JsonContainer, !open)}
          className={`w-10 shrink-0 text-sm text-fg/60 hover:text-fg [@media(pointer:fine)]:w-7 ${FOCUS}`}
        >
          {open ? '▾' : '▸'}
        </button>
      ) : <span className="w-10 shrink-0 [@media(pointer:fine)]:w-7" />}
      <button
        type="button"
        aria-pressed={picked}
        onClick={() => { onPick(index); if (size > 0 && !open) onToggle(node as JsonContainer, true) }}
        className={`flex min-h-[40px] flex-1 items-center gap-1.5 whitespace-pre pr-4 text-left [@media(pointer:fine)]:min-h-[26px] ${FOCUS}`}
      >
        {label !== null && (
          <span className={typeof label === 'number' ? 'text-fg/50' : TOKEN_TONE.key}>
            {typeof label === 'number' ? label : <Marked text={label} query={query} />}<span className="text-fg/40">:</span>
          </span>
        )}
        {isContainer(node)
          ? <span className="text-fg/60">{node.kind === 'object' ? `{${size ? count(size) : ''}}` : `[${size ? count(size) : ''}]`}</span>
          : node.kind === 'string'
            ? <span className={TOKEN_TONE.string}>&quot;<Marked text={valueText(node)} query={query} />&quot;</span>
            : <span className={TOKEN_TONE[node.kind]}><Marked text={node.raw} query={query} /></span>}
      </button>
    </div>
  )
})

function Detail({ picked, indent, onQuery }: { picked: Picked; indent: Indent; onQuery: (path: string) => void }) {
  const pathCopy = useCopyToClipboard()
  const valueCopy = useCopyToClipboard()
  const { node } = picked
  const path = formatPath(picked.path)
  const text = isContainer(node) ? '' : valueText(node)
  const date = node.kind === 'number' ? epochDate(node.raw) : null

  let what: ReactNode
  if (node.kind === 'object') what = <>object · <span className="font-mono">{count(node.keys.length)}</span> khoá</>
  else if (node.kind === 'array') what = <>mảng · <span className="font-mono">{count(node.items.length)}</span> phần tử</>
  else if (node.kind === 'string') what = <>chuỗi · <span className="font-mono">{count(Array.from(text).length)}</span> ký tự</>
  else what = node.kind === 'number' ? 'số' : node.kind === 'boolean' ? 'true/false' : 'null'

  return (
    <div className="space-y-2">
      <p className="break-all font-mono text-sm text-fg">{path || <span className="font-sans text-fg/60">Gốc của tài liệu</span>}</p>
      <p className="text-xs text-fg/60">{what}</p>
      {!isContainer(node) && text.length > 60 && (
        <p className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg bg-background/60 px-3 py-2 font-mono text-xs leading-5 text-fg/85 [overflow-wrap:anywhere]">{text.length > 4000 ? text.slice(0, 4000) + '…' : text}</p>
      )}
      {node.kind === 'number' && isUnsafeInteger(node.raw) && (
        <p className={`text-xs leading-relaxed ${WARN_TEXT}`}>Số này lớn hơn 2^53: JavaScript sẽ đọc thành <span className="font-mono">{String(Number(node.raw))}</span>.</p>
      )}
      {date && <p className="text-xs text-fg/70">Nếu là mốc thời gian: <span className="font-mono text-fg/90">{date.toLocaleString('vi-VN')}</span> (giờ máy bạn)</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" disabled={!path} onClick={() => pathCopy.copy(path)} className={`${SECONDARY} flex-1 px-3 sm:flex-none`}>{pathCopy.copied ? 'Đã copy' : 'Copy đường dẫn'}</button>
        <button type="button" onClick={() => valueCopy.copy(isContainer(node) ? tryPrintJson(node, indent === 0 ? 2 : indent) ?? printJson(node, 0) : text)} className={`${SECONDARY} flex-1 px-3 sm:flex-none`}>{valueCopy.copied ? 'Đã copy' : 'Copy giá trị'}</button>
        {isContainer(node) && path && <button type="button" onClick={() => onQuery(path)} className={`${QUIET} min-h-[44px]`}>Lọc từ đây</button>}
      </div>
    </div>
  )
}

/** The document as a tree: open and close, search, and tap a row for its path and value. */
export function TreeTab({ doc, indent, onQuery }: { doc: JsonNode; indent: Indent; onQuery: (path: string) => void }) {
  const [find, setFind] = useState('')
  const [stored, setView] = useState<View>(() => fresh(doc))
  // A new document starts from a fresh tree.
  const view = stored.doc === doc ? stored : fresh(doc)
  const needle = useDebounced(find, 180)
  const search = useMemo(() => searchTree(doc, needle), [doc, needle])

  const { rows, cut } = useMemo(() => flattenTree(doc, {
    isOpen: (node, depth) => view.toggled.get(node) ?? (view.mode === 'all' ? true : view.mode === 'none' ? depth === 0 : search ? search.within.has(node) : depth < 2),
    pageOf: (node) => view.pages.get(node) ?? PAGE,
    search,
    maxRows: view.maxRows,
  }), [doc, view, search])

  const latest = useRef({ rows, doc })
  latest.current = { rows, doc }
  /** Changes on top of what is stored, or of a fresh tree when the stored one belongs to an earlier document. */
  const change = useCallback((next: (v: View) => Partial<View>) => setView((prev) => {
    const base = prev.doc === latest.current.doc ? prev : fresh(latest.current.doc)
    return { ...base, ...next(base) }
  }), [])
  const toggle = useCallback((node: JsonContainer, open: boolean) => change((v) => ({ toggled: new Map(v.toggled).set(node, open) })), [change])
  const pick = useCallback((index: number) => {
    const row: TreeRow | undefined = latest.current.rows[index]
    if (row?.kind === 'node') change(() => ({ picked: { node: row.node, path: rowPath(latest.current.rows, index) } }))
  }, [change])

  const hits = search ? search.hits.size : 0

  return (
    <section aria-label="Cây JSON" className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="space-y-1 border-b border-border p-3">
        <input
          type="search"
          value={find}
          onChange={(e) => { setFind(e.target.value); change(() => ({ mode: 'auto', toggled: new Map(), maxRows: MAX_ROWS })) }}
          placeholder="Tìm khoá hoặc giá trị"
          aria-label="Tìm trong cây"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className={FIELD}
        />
        <div className="flex items-center justify-between gap-2">
          <p role="status" className="min-w-0 truncate text-xs text-fg/60">
            {!search ? 'Chạm một dòng để lấy đường dẫn và giá trị' : hits ? <><span className="font-mono">{count(hits)}</span> chỗ khớp</> : `Không thấy “${needle.trim()}”`}
          </p>
          <div className="-mr-1.5 flex shrink-0">
            <button type="button" onClick={() => change(() => ({ mode: 'all', toggled: new Map() }))} className={QUIET}>Mở hết</button>
            <button type="button" onClick={() => change(() => ({ mode: 'none', toggled: new Map() }))} className={QUIET}>Thu gọn</button>
          </div>
        </div>
      </div>

      <div className="max-h-[60vh] overflow-auto py-1">
        {rows.map((row, i) => (row.kind === 'node' ? (
          <Row key={i} row={row} index={i} picked={view.picked?.node === row.node} query={search?.query ?? ''} onToggle={toggle} onPick={pick} />
        ) : (
          <div key={i} style={{ paddingLeft: row.depth * INDENT_PX }}>
            <button
              type="button"
              onClick={() => change((v) => ({ pages: new Map(v.pages).set(row.of, (v.pages.get(row.of) ?? PAGE) * 2) }))}
              className={`ml-10 min-h-[40px] whitespace-nowrap rounded-lg px-2 text-xs text-accent-soft hover:text-fg [@media(pointer:fine)]:ml-7 [@media(pointer:fine)]:min-h-[28px] ${FOCUS}`}
            >
              Hiện thêm <span className="text-fg/60">· còn <span className="font-mono">{count(row.hidden)}</span> mục</span>
            </button>
          </div>
        )))}
        {rows.length === 0 && <p className="px-4 py-6 text-center text-sm text-fg/60">Không có khoá hay giá trị nào khớp.</p>}
      </div>
      {cut && (
        <button type="button" onClick={() => change((v) => ({ maxRows: v.maxRows + MAX_ROWS }))} className={`min-h-[44px] w-full border-t border-border text-sm text-accent-soft hover:text-fg ${FOCUS}`}>
          Hiện thêm dòng <span className="text-xs text-fg/60">(đang hiện {count(rows.length)} dòng đầu)</span>
        </button>
      )}

      {view.picked && (
        <div className="border-t border-border p-3 sm:p-4">
          <Detail key={formatPath(view.picked.path)} picked={view.picked} indent={indent} onQuery={onQuery} />
        </div>
      )}
    </section>
  )
}
