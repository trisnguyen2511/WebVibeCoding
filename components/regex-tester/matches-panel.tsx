'use client'
import { useState } from 'react'
import { QUIET } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { MAX_MATCHES, type RegexMatch } from '@/lib/regex-run'
import { matchesAsJson, matchesAsLines } from '@/lib/regex-share'

const SHOWN = 200
// A cell is as wide as its text up to a limit, then wraps; with many groups the table scrolls sideways inside its frame.
const CELL = 'w-max max-w-[11rem] whitespace-pre-wrap break-all sm:max-w-[18rem]'
const MARKS: Record<string, string> = { ' ': '␣', '\n': '↵', '\t': '⇥', '\r': '␍' }

/** A match made only of spaces or line breaks would look like an empty cell, so it is drawn with marks. */
function Value({ value }: { value: string | null }) {
  if (value === null) return <span className="text-fg/45">—</span>
  if (value === '') return <span className="text-fg/45">(rỗng)</span>
  if (/^\s+$/.test(value)) return <span className="text-fg/60" title="khoảng trắng">{Array.from(value, (c) => MARKS[c] ?? '␣').join('')}</span>
  return <>{value}</>
}

/** Every match with where it is and what each group caught. */
export function MatchesPanel({ matches, more, waiting }: { matches: RegexMatch[]; more: boolean; waiting: string | null }) {
  const [what, setWhat] = useState<'lines' | 'json' | null>(null)
  const { copied, copy } = useCopyToClipboard()
  if (waiting) return <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-fg/60">{waiting}</p>

  const groups = matches[0]?.groups ?? []
  const send = (kind: 'lines' | 'json') => { setWhat(kind); void copy(kind === 'lines' ? matchesAsLines(matches) : matchesAsJson(matches)) }

  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-2 flex min-h-[40px] flex-wrap items-center justify-between gap-x-3">
        <h2 className="font-display text-base font-semibold text-fg" role="status">
          {more ? `${MAX_MATCHES} kết quả đầu tiên` : `${matches.length} kết quả`}
        </h2>
        <div className="-mr-2 flex">
          <button type="button" onClick={() => send('lines')} className={QUIET}>{copied && what === 'lines' ? '✓ Đã copy' : 'Copy tất cả'}</button>
          <button type="button" onClick={() => send('json')} className={QUIET}>{copied && what === 'json' ? '✓ Đã copy' : 'Copy JSON'}</button>
        </div>
      </div>
      <div className="max-h-80 overflow-auto rounded-xl border border-border">
        <table className="w-full border-collapse text-left font-mono text-xs">
          <thead className="sticky top-0 bg-surface text-fg/60">
            <tr>
              <th scope="col" className="w-9 px-2 py-2 text-right font-normal">#</th>
              <th scope="col" className="px-2 py-2 font-sans font-medium">Khớp</th>
              <th scope="col" className="px-2 py-2 font-sans font-medium">Vị trí</th>
              {groups.map((g) => (
                <th key={g.name} scope="col" className="whitespace-nowrap px-2 py-2 font-medium text-fg/70">{/^\d+$/.test(g.name) ? `Nhóm ${g.name}` : g.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matches.slice(0, SHOWN).map((m, i) => (
              <tr key={i} className="border-t border-border align-top">
                <td className="px-2 py-2 text-right text-fg/60">{i + 1}</td>
                <td className="px-2 py-2 text-accent-soft"><div className={CELL}><Value value={m.value} /></div></td>
                <td className="whitespace-nowrap px-2 py-2 text-fg/60">{m.value ? `${m.index}–${m.index + m.value.length}` : m.index}</td>
                {m.groups.map((g) => <td key={g.name} className="px-2 py-2 text-fg"><div className={CELL}><Value value={g.value} /></div></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {matches.length > SHOWN && <p className="mt-2 text-xs text-fg/60">Bảng hiện {SHOWN} kết quả đầu. Copy thì lấy đủ {matches.length}.</p>}
    </section>
  )
}
