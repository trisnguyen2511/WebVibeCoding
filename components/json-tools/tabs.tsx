'use client'
import { useDeferredValue, useMemo, type ReactNode } from 'react'
import { DiffView } from '@/components/diff-view'
import { Chip, FIELD, FOCUS, QUIET, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { diffText, toLines, toPatch } from '@/lib/diff'
import { toCsv, toJsonString, toQueryString, toTypeScript, toYaml, type Converted } from '@/lib/json-convert'
import { errorSpot, isContainer, jsonStats, tryParseJson, tryPrintJson, type Indent, type JsonNode } from '@/lib/json-format'
import { findTables, parsePath, PathError, resultNode, runQuery, suggestSteps } from '@/lib/json-query'
import { BigTextarea } from './big-textarea'
import { BAD_TEXT, Notice, OK_TEXT, Output, WARN_TEXT } from './output'

export interface JsonOptions {
  indent: Indent
  sortKeys: boolean
  wrap: boolean
  /** CSV: nested objects become `a.b` columns. */
  flatten: boolean
  /** Diff: the order of keys does not count as a difference. */
  ignoreOrder: boolean
}

export const DEFAULT_OPTIONS: JsonOptions = { indent: 2, sortKeys: false, wrap: false, flatten: true, ignoreOrder: true }

const INDENTS: readonly (readonly [Indent, string])[] = [[2, '2'], [4, '4'], ['tab', 'Tab'], [0, '1 dòng']]
const Code = ({ children }: { children: ReactNode }) => <code className="whitespace-nowrap rounded bg-background px-1 py-0.5 font-mono text-fg/85">{children}</code>
const stem = (name: string) => name.replace(/\.[^.]+$/, '') || 'data'

const TOO_DEEP = 'JSON này lồng quá sâu nên bản thụt lề sẽ quá lớn. Chọn “1 dòng” ở tab Format để xem.'

interface TabProps {
  doc: JsonNode
  options: JsonOptions
  onOptions: (next: Partial<JsonOptions>) => void
  /** File the document came from, for naming downloads. */
  name: string
}

// ── Format ───────────────────────────────────────────────────────

export function FormatTab({ doc, options, onOptions, name }: TabProps) {
  const text = useMemo(() => tryPrintJson(doc, options.indent, options.sortKeys), [doc, options.indent, options.sortKeys])
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2" role="group" aria-labelledby="json-indent">
          <span className="text-xs text-fg/70" id="json-indent">Thụt lề</span>
          {INDENTS.map(([value, label]) => <Chip key={label} on={options.indent === value} onClick={() => onOptions({ indent: value })}>{label}</Chip>)}
        </div>
        <div className="flex items-center gap-2">
          <Chip on={options.sortKeys} onClick={() => onOptions({ sortKeys: !options.sortKeys })}>Sắp khoá A→Z</Chip>
          <Chip on={options.wrap} onClick={() => onOptions({ wrap: !options.wrap })}>Xuống dòng</Chip>
        </div>
      </div>
      {text === null
        ? <Notice tone="warn">{TOO_DEEP}</Notice>
        : <Output text={text} file={`${stem(name)}${options.indent === 0 ? '.min' : ''}.json`} json wrap={options.wrap || options.indent === 0} />}
    </div>
  )
}

// ── Query ────────────────────────────────────────────────────────

type Picked = { ok: true; node: JsonNode; note: string } | { ok: false; message: string; at?: number }

/** What a path leads to in `doc`; an empty path is the whole document. */
function pickPath(doc: JsonNode, path: string): Picked {
  try {
    const r = runQuery(doc, parsePath(path))
    if (!r.ok) return r
    const node = resultNode(r)
    const note = r.many ? `${r.nodes.length.toLocaleString('vi-VN')} kết quả` : node.kind === 'object' ? `object, ${node.keys.length.toLocaleString('vi-VN')} khoá` : node.kind === 'array' ? `mảng, ${node.items.length.toLocaleString('vi-VN')} phần tử` : ''
    return { ok: true, node, note }
  } catch (e) {
    if (e instanceof PathError) return { ok: false, message: e.message, at: e.at }
    throw e
  }
}

/** The path without its last step. */
const stepBack = (path: string) => path.trim().replace(/(\.[^.[\]]*|\[[^\]]*\]?|^[^.[\]]+)$/, '')

function PathNotice({ path, error }: { path: string; error: Extract<Picked, { ok: false }> }) {
  return (
    <Notice tone="warn">
      {error.at !== undefined && path && (
        <pre aria-hidden className="mb-2 overflow-x-auto font-mono text-xs leading-5">{path}{'\n'}{' '.repeat(error.at)}▲</pre>
      )}
      {error.message}
    </Notice>
  )
}

export function QueryTab({ doc, options, name, query, onQuery }: TabProps & { query: string; onQuery: (path: string) => void }) {
  const picked = useMemo(() => pickPath(doc, query), [doc, query])
  const suggestions = useMemo(() => suggestSteps(doc, query), [doc, query])
  const text = useMemo(() => (picked.ok ? tryPrintJson(picked.node, options.indent, options.sortKeys) : ''), [picked, options.indent, options.sortKeys])

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-end gap-1">
          <label className="block min-w-0 flex-1">
            <span className="mb-1.5 block text-xs text-fg/70">Đường dẫn</span>
            <input
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="data.items[*].id"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              aria-invalid={!picked.ok}
              className={`${FIELD} font-mono`}
            />
          </label>
          <button type="button" disabled={!query.trim()} onClick={() => onQuery(stepBack(query))} aria-label="Lùi một bước" className={`${QUIET} min-h-[44px] shrink-0 text-base disabled:opacity-40`}>⌫</button>
        </div>
        {suggestions.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Gợi ý bước tiếp theo">
            {suggestions.map((s) => (
              <button key={s.path} type="button" onClick={() => onQuery(s.path)} className={`min-h-[40px] max-w-full truncate rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-fg/80 transition-colors hover:border-accent/50 hover:text-fg ${FOCUS}`}>
                {s.label}
              </button>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs leading-6 text-fg/60">
          <Code>a.b</Code> vào khoá con · <Code>[0]</Code> phần tử đầu · <Code>[-1]</Code> phần tử cuối · <Code>[*]</Code> mọi phần tử · <Code>[&quot;khoá có dấu cách&quot;]</Code>
        </p>
      </div>

      {!picked.ok ? <PathNotice path={query} error={picked} />
        : text === null ? <Notice tone="warn">{TOO_DEEP}</Notice>
        : <Output text={text} note={picked.note} file={`${stem(name)}.part.json`} json wrap={options.wrap || options.indent === 0} />}
    </div>
  )
}

// ── Convert ──────────────────────────────────────────────────────

export const CONVERT_KINDS = [['ts', 'TS'], ['yaml', 'YAML'], ['csv', 'CSV'], ['url', 'URL'], ['string', 'Chuỗi']] as const
export type ConvertKind = (typeof CONVERT_KINDS)[number][0]

interface ConvertProps extends TabProps {
  kind: ConvertKind
  onKind: (kind: ConvertKind) => void
  /** The part of the document to convert; empty for all of it. */
  path: string
  onPath: (path: string) => void
}

export function ConvertTab({ doc, options, onOptions, name, kind, onKind, path, onPath }: ConvertProps) {
  const picked = useMemo(() => pickPath(doc, path), [doc, path])
  const node = picked.ok ? picked.node : null
  const result = useMemo((): Converted | null => {
    if (!node) return null
    try {
      if (kind === 'ts') return { ok: true, text: toTypeScript(node), note: '' }
      if (kind === 'yaml') return { ok: true, text: toYaml(node), note: '' }
      if (kind === 'csv') return toCsv(node, options.flatten)
      if (kind === 'string') return { ok: true, text: toJsonString(node), note: 'Đã escape thành chuỗi' }
      return toQueryString(node)
    } catch (e) {
      if (e instanceof RangeError) return { ok: false, reason: 'JSON lồng quá sâu nên không đổi được.' }
      throw e
    }
  }, [node, kind, options.flatten])
  const tables = useMemo(() => (kind === 'csv' && result && !result.ok && isContainer(doc) ? findTables(doc).filter((t) => t.path && t.path !== path.trim()) : []), [kind, result, doc, path])
  const rounds = useMemo(() => (kind === 'ts' && node ? jsonStats(node).bigNumbers > 0 : false), [kind, node])
  const base = stem(name)

  return (
    <div className="space-y-3">
      <Switch label="Đổi sang" value={kind} options={CONVERT_KINDS} onChange={onKind} />
      <div className="rounded-2xl border border-border bg-surface p-4">
        <label className="block">
          <span className="mb-1.5 block text-xs text-fg/70">Chỉ đổi một phần <span className="text-fg/50">(bỏ trống = toàn bộ)</span></span>
          <input
            value={path}
            onChange={(e) => onPath(e.target.value)}
            placeholder="data.items"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            aria-invalid={!picked.ok}
            className={`${FIELD} font-mono`}
          />
        </label>
        {kind === 'csv' && (
          <div className="mt-3">
            <Chip on={options.flatten} onClick={() => onOptions({ flatten: !options.flatten })}>Tách object con thành cột</Chip>
          </div>
        )}
      </div>

      {!picked.ok && <PathNotice path={path} error={picked} />}
      {result && !result.ok && (
        <Notice tone="warn">
          {result.reason}
          {tables.length > 0 && (
            <div className="mt-3 flex flex-col items-start gap-2">
              <span className="text-xs text-fg/70">Trong JSON này có danh sách xuất được:</span>
              {tables.map((t) => (
                <button key={t.path} type="button" onClick={() => onPath(t.path)} className={`min-h-[40px] max-w-full truncate rounded-lg border border-border bg-background px-3 text-xs text-fg/85 transition-colors hover:border-accent/50 hover:text-fg ${FOCUS}`}>
                  <span className="font-mono">{t.path}</span> · {t.rows.toLocaleString('vi-VN')} dòng
                </button>
              ))}
            </div>
          )}
        </Notice>
      )}
      {result?.ok && (
        <>
          {rounds && <p className={`text-xs leading-relaxed ${WARN_TEXT}`}>Có số nguyên lớn hơn 2^53: kiểu <span className="font-mono">number</span> của JavaScript sẽ làm tròn chúng, nên nhận các trường đó dạng chuỗi.</p>}
          {kind === 'ts' && <Output text={result.text} file={`${base}.ts`} mime="text/plain" />}
          {kind === 'yaml' && <Output text={result.text} file={`${base}.yaml`} mime="text/yaml" />}
          {kind === 'csv' && <Output text={result.text} note={result.note} file={`${base}.csv`} mime="text/csv" />}
          {kind === 'url' && <Output text={result.text} note={result.note} file={`${base}.txt`} mime="text/plain" wrap />}
          {kind === 'string' && <Output text={result.text} note={result.note} file={`${base}.escaped.txt`} mime="text/plain" wrap />}
        </>
      )}
    </div>
  )
}

// ── Diff ─────────────────────────────────────────────────────────

/** Lines to compare, or where the JSON breaks. */
function diffSide(text: string, sortKeys: boolean): { lines: string[]; error: string } {
  if (!text.trim()) return { lines: [], error: '' }
  const parsed = tryParseJson(text)
  if (parsed.ok) {
    const text = tryPrintJson(parsed.node, 2, sortKeys)
    return text === null ? { lines: [], error: 'JSON lồng quá sâu nên không so sánh được.' } : { lines: toLines(text), error: '' }
  }
  const spot = errorSpot(text, parsed.offset)
  return { lines: [], error: `Dòng ${spot.line.toLocaleString('vi-VN')}, cột ${spot.column.toLocaleString('vi-VN')}: ${parsed.message}` }
}

function DiffEditor({ label, text, onChange, error }: { label: string; text: string; onChange: (text: string) => void; error: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex min-h-[40px] items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-fg">{label}</h2>
        {text && <button type="button" onClick={() => onChange('')} aria-label={`Xoá ${label.toLowerCase()}`} className={QUIET}>Xoá</button>}
      </div>
      <BigTextarea
        value={text}
        onChange={onChange}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        placeholder={'{"id": 1}'}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={`block h-44 w-full resize-y rounded-xl border bg-surface p-3 font-mono text-xs leading-5 text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent md:h-64 ${error ? 'border-red-500/60' : 'border-border'}`}
      />
      <p role="alert" className={`text-xs leading-relaxed ${BAD_TEXT} ${error ? 'mt-1.5' : ''}`}>{error}</p>
    </div>
  )
}

interface DiffProps {
  a: string
  b: string
  onA: (text: string) => void
  onB: (text: string) => void
  ignoreOrder: boolean
  onIgnoreOrder: (on: boolean) => void
}

/** Two documents side by side; both are re-indented first so only real differences show. */
export function DiffTab({ a, b, onA, onB, ignoreOrder, onIgnoreOrder }: DiffProps) {
  const { copied, copy } = useCopyToClipboard()
  // Typing stays smooth while a long comparison catches up.
  const textA = useDeferredValue(a)
  const textB = useDeferredValue(b)
  const sideA = useMemo(() => diffSide(textA, ignoreOrder), [textA, ignoreOrder])
  const sideB = useMemo(() => diffSide(textB, ignoreOrder), [textB, ignoreOrder])
  const ready = Boolean(textA.trim() && textB.trim() && !sideA.error && !sideB.error)
  const rows = useMemo(() => (ready ? diffText(sideA.lines, sideB.lines) : null), [ready, sideA, sideB])
  const added = rows?.filter((r) => r.type === 'add').length ?? 0
  const removed = rows?.filter((r) => r.type === 'del').length ?? 0

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-2">
        <DiffEditor label="Bản A" text={a} onChange={onA} error={sideA.error} />
        <DiffEditor label="Bản B" text={b} onChange={onB} error={sideB.error} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Chip on={ignoreOrder} onClick={() => onIgnoreOrder(!ignoreOrder)}>Bỏ qua thứ tự khoá</Chip>
        <button type="button" disabled={!a && !b} onClick={() => { onA(b); onB(a) }} className={`${QUIET} disabled:opacity-40`}>Đổi chỗ hai bản</button>
      </div>

      <section aria-label="Kết quả so sánh" className="mt-4 overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex min-h-[48px] items-center justify-between gap-3 border-b border-border px-4">
          <p role="status" className="text-sm text-fg/80">
            {!rows ? (sideA.error || sideB.error ? 'Sửa JSON bị lỗi để so sánh.' : 'Nhập cả hai bản để so sánh.')
              : added + removed === 0 ? <span className={OK_TEXT}>Hai bản giống nhau{ignoreOrder ? ' (không tính thứ tự khoá)' : ''}.</span>
              : <span className="font-mono"><span className={OK_TEXT}>+{added}</span> <span className={BAD_TEXT}>−{removed}</span> <span className="font-sans text-fg/70">dòng</span></span>}
          </p>
          {rows && added + removed > 0 && (
            <button type="button" onClick={() => copy(toPatch(rows, 'a.json', 'b.json'))} className={`shrink-0 ${QUIET}`}>{copied ? 'Đã copy' : 'Copy dạng patch'}</button>
          )}
        </div>
        {rows && added + removed > 0 && <DiffView rows={rows} />}
      </section>
    </div>
  )
}
