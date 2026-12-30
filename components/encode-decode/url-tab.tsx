'use client'
import { useMemo } from 'react'
import { FOCUS, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { buildUrl, parseUrl, readable, type UrlParam, type UrlParts } from '@/lib/url-parts'

const ICON = `flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm text-fg/60 transition-colors hover:bg-overlay/[0.06] hover:text-fg ${FOCUS}`

/** A part of the address: its name above, the value under it at full width, copy at the side. */
function Line({ label, value }: { label: string; value: string }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <div className="flex items-center gap-2 py-1.5">
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-fg/60">{label}</dt>
        <dd className="break-all font-mono text-sm text-fg">{value}</dd>
      </div>
      <button type="button" onClick={() => copy(value)} aria-label={`Copy ${label.toLowerCase()}`} className={ICON}>{copied ? '✓' : '⧉'}</button>
    </div>
  )
}

function ParamRow({ index, param, onChange, onRemove }: { index: number; param: UrlParam; onChange: (p: UrlParam) => void; onRemove: () => void }) {
  const { copied, copy } = useCopyToClipboard()
  const n = index + 1
  return (
    <li className="rounded-xl border border-border bg-background p-2 sm:flex sm:items-start sm:gap-2">
      <div className="flex items-center gap-1 sm:w-2/5 sm:shrink-0">
        <span aria-hidden className="w-6 shrink-0 text-center font-mono text-xs text-fg/45">{n}</span>
        <input value={param.key} onChange={(e) => onChange({ ...param, key: e.target.value })} aria-label={`Tên tham số ${n}`} placeholder="tên" spellCheck={false} autoCapitalize="off" autoCorrect="off"
          className="h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 font-mono text-sm font-medium text-accent-soft outline-none placeholder:text-fg/45 focus:border-accent" />
        <button type="button" onClick={() => copy(param.value)} aria-label={`Copy giá trị ${param.key || n}`} className={`${ICON} sm:hidden`}>{copied ? '✓' : '⧉'}</button>
        <button type="button" onClick={onRemove} aria-label={`Xoá tham số ${param.key || n}`} className={`${ICON} sm:hidden`}>✕</button>
      </div>
      <textarea value={param.value} onChange={(e) => onChange({ ...param, value: e.target.value.replace(/\n/g, '') })} aria-label={`Giá trị ${param.key || n}`} placeholder="(trống)" spellCheck={false} autoCapitalize="off" autoCorrect="off"
        rows={Math.min(5, Math.max(1, Math.ceil(param.value.length / 30)))}
        className="mt-1 block w-full min-w-0 resize-none rounded-lg border border-border bg-surface px-2.5 py-2 font-mono text-sm leading-6 text-fg outline-none placeholder:text-fg/45 focus:border-accent sm:mt-0 sm:flex-1" />
      <button type="button" onClick={() => copy(param.value)} aria-label={`Copy giá trị ${param.key || n}`} className={`${ICON} hidden sm:flex`}>{copied ? '✓' : '⧉'}</button>
      <button type="button" onClick={onRemove} aria-label={`Xoá tham số ${param.key || n}`} className={`${ICON} hidden sm:flex`}>✕</button>
    </li>
  )
}

/** A link taken apart: where it goes, and each parameter decoded and editable. Editing rewrites the link. */
export function UrlTab({ input, onChange }: { input: string; onChange: (s: string) => void }) {
  const { copied, copy } = useCopyToClipboard()
  const { parts, error } = useMemo<{ parts: UrlParts | null; error: string }>(() => {
    if (!input.trim()) return { parts: null, error: '' }
    try { return { parts: parseUrl(input), error: '' } } catch (e) { return { parts: null, error: e instanceof Error ? e.message : 'Không đọc được URL này.' } }
  }, [input])

  const setParams = (params: UrlParam[]) => { if (parts) onChange(buildUrl({ ...parts, params })) }
  const rebuilt = parts ? buildUrl(parts) : ''

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-2 flex min-h-[40px] items-center justify-between gap-3">
          <label htmlFor="url-input" className="font-display text-base font-semibold text-fg">Đường link</label>
          <button type="button" onClick={() => onChange('')} disabled={!input} className={`-mr-2 ${QUIET} disabled:opacity-40`}>Xoá</button>
        </div>
        <textarea id="url-input" value={input} onChange={(e) => onChange(e.target.value)} rows={4} spellCheck={false} autoCapitalize="off" autoCorrect="off"
          placeholder="Dán link để tách: https://example.com/pay?amount=100000&desc=Thanh%20to%C3%A1n"
          className="block w-full resize-y break-all rounded-xl border border-border bg-background p-3.5 font-mono text-sm text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent" />
        {parts && rebuilt !== input.trim() && (
          <p className="mt-2 text-xs text-fg/60">Sửa một tham số là link được viết lại gọn: dấu cách thành %20, chữ có dấu được mã hoá.</p>
        )}
      </section>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400 [[data-theme=light]_&]:text-red-700">{error}</p>}

      {parts && (
        <>
          {(parts.origin || parts.path || parts.hash) && (
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
              <h2 className="mb-2 font-display text-base font-semibold text-fg">Địa chỉ</h2>
              <dl className="divide-y divide-border" data-testid="url-address">
                {parts.origin && <Line label="Gốc" value={parts.origin} />}
                {parts.path && <Line label="Đường dẫn" value={readable(parts.path)} />}
                {parts.hash && <Line label="Sau dấu #" value={readable(parts.hash)} />}
              </dl>
            </section>
          )}

          <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <div className="mb-3 flex min-h-[28px] items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-fg">Tham số</h2>
              <span className="font-mono text-xs text-fg/60">{parts.params.length}</span>
            </div>
            {parts.params.length === 0 && <p className="mb-3 text-sm text-fg/60">Link này không có tham số nào sau dấu ?.</p>}
            <ul className="space-y-2" data-testid="url-params">
              {parts.params.map((p, i) => (
                <ParamRow key={i} index={i} param={p}
                  onChange={(next) => setParams(parts.params.map((x, j) => (j === i ? next : x)))}
                  onRemove={() => setParams(parts.params.filter((_, j) => j !== i))} />
              ))}
            </ul>
            <button type="button" onClick={() => setParams([...parts.params, { key: `param${parts.params.length + 1}`, value: '' }])} className={`mt-3 w-full ${SECONDARY}`}>+ Thêm tham số</button>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <div className="mb-2 flex min-h-[40px] items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-fg">Link hoàn chỉnh</h2>
              <button type="button" onClick={() => copy(rebuilt)} className={`-mr-2 ${QUIET}`}>{copied ? '✓ Đã copy' : 'Copy link'}</button>
            </div>
            <p className="max-h-48 overflow-y-auto break-all rounded-xl border border-border bg-background p-3.5 font-mono text-sm text-fg" data-testid="url-rebuilt">{rebuilt}</p>
          </section>
        </>
      )}
    </div>
  )
}
