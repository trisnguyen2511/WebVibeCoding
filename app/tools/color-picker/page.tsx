'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ContrastCheck } from '@/components/color-picker/contrast-check'
import { ImageColors } from '@/components/color-picker/image-colors'
import { CopyLine, FIELD, FOCUS, Panel, SECONDARY } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { hexToHsl, hexToRgb, parseColor, toOklch } from '@/lib/color-utils'

const LS_KEY = 'wv-recent-colors'
const MAX_RECENT = 12

declare global {
  interface Window {
    /** Chromium on computers only. */
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> }
  }
}

export default function ColorPickerPage() {
  const [text, setText] = useState('#7C3AED')
  const [color, setColor] = useState('#7c3aed')
  /** False until the person chooses something, so the opening color never lands in Recent. */
  const [chosen, setChosen] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const [canDrop, setCanDrop] = useState(false)

  useEffect(() => {
    setCanDrop(!!window.EyeDropper)
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(LS_KEY) ?? '[]')
      if (Array.isArray(saved)) setRecent(saved.filter((c): c is string => typeof c === 'string' && parseColor(c) === c).slice(0, MAX_RECENT))
    } catch { /* nothing saved, or storage blocked */ }
  }, [])

  // Dragging in the browser's picker fires dozens of colors: remember the one it stops on.
  useEffect(() => {
    if (!chosen) return
    const timer = setTimeout(() => {
      setRecent((list) => {
        if (list[0] === color) return list
        const next = [color, ...list.filter((c) => c !== color)].slice(0, MAX_RECENT)
        try { localStorage.setItem(LS_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
        return next
      })
    }, 800)
    return () => clearTimeout(timer)
  }, [color, chosen])

  function pick(hex: string) {
    setChosen(true)
    setColor(hex)
    setText(hex.toUpperCase())
  }

  function type(value: string) {
    setText(value)
    const hex = parseColor(value)
    if (!hex) return
    setChosen(true)
    setColor(hex)
  }

  async function dropper() {
    if (!window.EyeDropper) return
    try {
      const hex = parseColor((await new window.EyeDropper().open()).sRGBHex)
      if (hex) pick(hex)
    } catch { /* closed with Esc */ }
  }

  const invalid = parseColor(text) === null
  const rgb = hexToRgb(color)
  const hsl = hexToHsl(color)
  const formats: [string, string][] = [
    ['HEX', color.toUpperCase()],
    ['RGB', rgb ? `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` : ''],
    ['HSL', hsl ? `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` : ''],
    ['OKLCH', toOklch(color)],
  ]

  return (
    <ToolShell name="Color Picker" icon="🎨" description="Convert, pick from images and check contrast">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <div className="mb-3 h-28 w-full rounded-xl border border-border" style={{ backgroundColor: color }} />
            <div className="flex gap-2">
              <input type="color" aria-label="Pick a color" value={color} onChange={(e) => pick(e.target.value)} className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-border bg-surface p-1" />
              <input
                type="text"
                aria-label="Color as HEX, RGB or HSL"
                aria-invalid={invalid}
                value={text}
                onChange={(e) => type(e.target.value)}
                onBlur={() => { if (invalid) setText(color.toUpperCase()) }}
                spellCheck={false}
                autoCapitalize="none"
                className={`${FIELD} font-mono ${invalid ? 'border-red-500/60' : ''}`}
              />
              {canDrop && <button type="button" onClick={dropper} className={`shrink-0 ${SECONDARY}`}>From screen</button>}
            </div>
            <p className="mt-2 text-xs text-fg/60">{invalid ? 'Try #7C3AED, rgb(124, 58, 237) or hsl(262, 83%, 58%).' : 'Accepts HEX, RGB and HSL.'}</p>
            <dl className="mt-3 divide-y divide-border border-y border-border">
              {formats.map(([label, value]) => <CopyLine key={label} label={label} value={value} copyText={value} />)}
            </dl>
            <Link href={`/tools/color-palette?color=${color.slice(1)}`} className={`mt-3 flex w-full items-center justify-center ${SECONDARY}`}>Make a palette from this color</Link>
          </section>

          {recent.length > 0 && (
            <Panel title="Recent">
              <div className="grid grid-cols-6 gap-2">
                {recent.map((hex) => (
                  <button key={hex} type="button" onClick={() => pick(hex)} aria-label={`Use ${hex}`} title={hex} className={`h-11 rounded-lg border border-overlay/15 ${FOCUS}`} style={{ backgroundColor: hex }} />
                ))}
              </div>
            </Panel>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <Panel title="From an image"><ImageColors onPick={pick} /></Panel>
          <Panel title="Contrast"><ContrastCheck color={color} onPick={pick} /></Panel>
        </div>
      </div>
    </ToolShell>
  )
}
