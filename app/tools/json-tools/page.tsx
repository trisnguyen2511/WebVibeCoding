'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Notice } from '@/components/json-tools/output'
import { SourcePanel } from '@/components/json-tools/source-panel'
import { CONVERT_KINDS, ConvertTab, DEFAULT_OPTIONS, DiffTab, FormatTab, QueryTab, type ConvertKind, type JsonOptions } from '@/components/json-tools/tabs'
import { TreeTab } from '@/components/json-tools/tree-tab'
import { useDebounced } from '@/components/json-tools/use-debounced'
import { Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { byteSize, expandEmbedded, jsonStats, tryParseJson, type JsonNode } from '@/lib/json-format'
import { repairJson } from '@/lib/json-repair'

const TABS = [['format', 'Format'], ['tree', 'Cây'], ['query', 'Lọc'], ['convert', 'Đổi'], ['diff', 'Diff']] as const
type Tab = (typeof TABS)[number][0]

const OPTIONS_KEY = 'wv-json-options'
/** The pasted text stays in sessionStorage only: payloads can hold tokens and customer data, and it goes away with the tab. */
const SESSION_KEY = 'wv-json-session'
const MAX_SESSION_CHARS = 2_000_000

const HINTS: Record<Exclude<Tab, 'diff'>, string> = {
  format: 'Dán JSON vào ô nhập để làm đẹp, kiểm tra lỗi, sắp khoá hoặc thu về một dòng.',
  tree: 'Xem JSON dạng cây, tìm khoá hay giá trị, chạm một dòng để lấy đường dẫn.',
  query: 'Lấy riêng một phần của JSON bằng đường dẫn như data.items[*].id.',
  convert: 'Đổi JSON sang interface TypeScript, YAML, CSV hoặc query string.',
}

/** Saved options come from storage, so every field is checked before use. */
function readOptions(): JsonOptions {
  try {
    const s = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') as Record<string, unknown> | null
    const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
    const indent = s?.indent
    return {
      indent: indent === 0 || indent === 2 || indent === 4 || indent === 'tab' ? indent : DEFAULT_OPTIONS.indent,
      sortKeys: flag(s?.sortKeys, DEFAULT_OPTIONS.sortKeys),
      wrap: flag(s?.wrap, DEFAULT_OPTIONS.wrap),
      flatten: flag(s?.flatten, DEFAULT_OPTIONS.flatten),
      ignoreOrder: flag(s?.ignoreOrder, DEFAULT_OPTIONS.ignoreOrder),
    }
  } catch {
    return DEFAULT_OPTIONS
  }
}

interface Session {
  text: string
  name: string
  other: string
  query: string
  convertPath: string
  convertKind: ConvertKind
}

const EMPTY: Session = { text: '', name: '', other: '', query: '', convertPath: '', convertKind: 'ts' }

function readSession(): Session {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? '{}') as Record<string, unknown> | null
    const str = (v: unknown) => (typeof v === 'string' ? v : '')
    return {
      text: str(s?.text), name: str(s?.name), other: str(s?.other), query: str(s?.query), convertPath: str(s?.convertPath),
      convertKind: CONVERT_KINDS.find(([id]) => id === s?.convertKind)?.[0] ?? 'ts',
    }
  } catch {
    return EMPTY
  }
}

const isTab = (v: string | null): v is Tab => TABS.some(([id]) => id === v)

export default function JsonToolsPage() {
  const [tab, setTab] = useState<Tab>('format')
  const [session, setSession] = useState<Session>(EMPTY)
  const [options, setOptions] = useState<JsonOptions>(DEFAULT_OPTIONS)
  /** Whether JSON carried inside strings is shown opened; null until the person chooses. */
  const [expand, setExpand] = useState<boolean | null>(null)
  const loaded = useRef(false)

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab')
    if (isTab(wanted)) setTab(wanted)
    setOptions(readOptions())
    setSession(readSession())
    loaded.current = true
  }, [])

  // Written a moment after the last change, so typing in a big document is not slowed by it.
  useEffect(() => {
    if (!loaded.current) return
    const timer = setTimeout(() => {
      try {
        const fits = session.text.length + session.other.length <= MAX_SESSION_CHARS
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(fits ? session : { ...session, text: '', other: '' }))
      } catch { /* storage full or blocked */ }
    }, 400)
    return () => clearTimeout(timer)
  }, [session])

  function changeTab(next: Tab) {
    setTab(next)
    const url = new URL(window.location.href)
    if (next === 'format') url.searchParams.delete('tab')
    else url.searchParams.set('tab', next)
    window.history.replaceState(window.history.state, '', url)
  }

  function changeOptions(next: Partial<JsonOptions>) {
    const merged = { ...options, ...next }
    setOptions(merged)
    try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(merged)) } catch { /* storage full or blocked */ }
  }

  const set = (next: Partial<Session>) => setSession((s) => ({ ...s, ...next }))

  const { text } = session
  // A big document is read once typing pauses, so every keystroke does not wait for it.
  const settled = useDebounced(text, text.length > 300_000 ? 350 : text.length > 30_000 ? 120 : 0)
  const parsed = useMemo(() => (settled.trim() ? tryParseJson(settled) : null), [settled])
  const repair = useMemo(() => (parsed && !parsed.ok ? repairJson(settled) : null), [parsed, settled])
  const embedded = useMemo(() => {
    if (!parsed?.ok) return null
    try { return expandEmbedded(parsed.node) } catch { return null } // nested too deep to walk
  }, [parsed])
  // A document that is nothing but a string holding JSON ("{\"a\":1}" from a log) is opened without asking.
  const expanded = expand ?? (parsed?.ok === true && parsed.node.kind === 'string')
  const doc: JsonNode | null = parsed?.ok ? (expanded && embedded?.count ? embedded.node : parsed.node) : null
  const stats = useMemo(() => (doc ? jsonStats(doc) : null), [doc])
  const bytes = useMemo(() => byteSize(text), [text])
  const stale = settled !== text

  return (
    <ToolShell name="JSON Tools" icon="{ }" description="Làm đẹp, sửa lỗi, xem cây, lọc, đổi và so sánh JSON" wide>
      <div className="space-y-4">
        <Switch label="Chức năng" value={tab} options={TABS} onChange={changeTab} />

        {tab === 'diff' ? (
          <DiffTab a={text} b={session.other} onA={(v) => set({ text: v })} onB={(v) => set({ other: v })} ignoreOrder={options.ignoreOrder} onIgnoreOrder={(on) => changeOptions({ ignoreOrder: on })} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <SourcePanel
              text={text}
              name={session.name}
              onChange={(next, name = '') => set({ text: next, name })}
              parsed={parsed}
              parsedText={settled}
              bytes={bytes}
              stats={stats}
              repair={repair}
              embedded={embedded?.count ?? 0}
              expand={expanded}
              onExpand={setExpand}
              compact={tab !== 'format' && doc !== null}
            />
            <div className={`min-w-0 transition-opacity ${stale ? 'opacity-60' : ''}`} aria-busy={stale}>
              {!doc ? (
                <Notice>{parsed && !parsed.ok ? 'JSON chưa hợp lệ. Xem chỗ lỗi ở ô nhập, sửa xong kết quả sẽ hiện ở đây.' : HINTS[tab]}</Notice>
              ) : tab === 'format' ? (
                <FormatTab doc={doc} options={options} onOptions={changeOptions} name={session.name} />
              ) : tab === 'tree' ? (
                <TreeTab doc={doc} indent={options.indent} onQuery={(path) => { set({ query: path }); changeTab('query') }} />
              ) : tab === 'query' ? (
                <QueryTab doc={doc} options={options} onOptions={changeOptions} name={session.name} query={session.query} onQuery={(query) => set({ query })} />
              ) : (
                <ConvertTab doc={doc} options={options} onOptions={changeOptions} name={session.name} kind={session.convertKind} onKind={(convertKind) => set({ convertKind })} path={session.convertPath} onPath={(convertPath) => set({ convertPath })} />
              )}
            </div>
          </div>
        )}

        <p className="text-center text-xs text-fg/60">Dữ liệu chỉ nằm trên máy bạn: không gửi đi đâu, đóng tab là hết.</p>
      </div>
    </ToolShell>
  )
}
