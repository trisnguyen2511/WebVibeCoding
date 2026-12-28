'use client'
import { useState } from 'react'
import { FIELD, FOCUS, QUIET } from '@/components/tool-ui'
import { contrast, parseColor, readableOn } from '@/lib/color-utils'

const LEVELS = [
  { label: 'Large text', need: 3 },
  { label: 'Body text (AA)', need: 4.5 },
  { label: 'Strict (AAA)', need: 7 },
]

/** Is the picked color readable as text on a given background? */
export function ContrastCheck({ color, onPick }: { color: string; onPick: (hex: string) => void }) {
  const [text, setText] = useState('#FFFFFF')
  const background = parseColor(text)
  const ratio = background ? contrast(color, background) : 0
  const better = background && ratio < 4.5 ? readableOn(color, background) : null

  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-xs text-fg/70">Background behind {color.toUpperCase()} text</span>
        <span className="flex gap-2">
          <input type="color" aria-label="Pick the background" value={background ?? '#ffffff'} onChange={(e) => setText(e.target.value.toUpperCase())} className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-border bg-surface p-1" />
          <input value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="none" aria-invalid={!background} className={`${FIELD} font-mono ${background ? '' : 'border-red-500/60'}`} />
        </span>
      </label>
      {background && (
        <>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-4" style={{ backgroundColor: background, color }}>
            <span className="min-w-0 truncate text-base">Chữ mẫu, sample text</span>
            <span className="shrink-0 font-mono text-xl font-bold">{(Math.floor(ratio * 100) / 100).toFixed(2)}</span>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-fg/80">
            {LEVELS.map((l) => (
              <li key={l.label}>
                <span className={`font-mono font-semibold ${ratio >= l.need ? 'text-green-400 [[data-theme=light]_&]:text-green-700' : 'text-red-400 [[data-theme=light]_&]:text-red-700'}`}>{ratio >= l.need ? '✓ Pass' : '✕ Fail'}</span> {l.label}
              </li>
            ))}
          </ul>
          {better && (
            <button type="button" onClick={() => onPick(better)} className={`mt-2 inline-flex items-center gap-2 ${QUIET} -ml-3 ${FOCUS}`}>
              <span aria-hidden className="h-4 w-4 rounded border border-overlay/20" style={{ backgroundColor: better }} />
              Use closest readable shade <span className="font-mono">{better.toUpperCase()}</span>
            </button>
          )}
        </>
      )}
    </div>
  )
}
