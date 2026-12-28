'use client'
import { useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { hexToRgb, rgbToHsl, isValidHex } from '@/lib/color-utils'

export default function ColorPickerPage() {
  const [hex, setHex] = useState('#7C3AED')
  const [lastLabel, setLabel] = useState<string | null>(null)
  const { copied: isCopied, copy: write } = useCopyToClipboard()
  const copied = isCopied ? lastLabel : null

  const rgb = isValidHex(hex) ? hexToRgb(hex) : null
  const hsl = rgb ? rgbToHsl(rgb.r, rgb.g, rgb.b) : null

  const copy = (text: string, label: string) => {
    void write(text)
    setLabel(label)
  }

  const row = (label: string, value: string) => (
    <div key={label} className="flex items-center justify-between rounded-lg border border-border bg-surface p-3">
      <span className="text-xs uppercase tracking-widest text-fg/60">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-mono text-sm text-fg">{value}</span>
        <button
          onClick={() => copy(value, label)}
          aria-label={`Copy ${label}`}
          className="-my-2 min-h-[40px] w-14 text-xs text-fg/70 transition-colors hover:text-accent-soft"
        >
          {copied === label ? '✓' : 'Copy'}
        </button>
      </div>
    </div>
  )

  return (
    <ToolShell name="Color Picker" icon="🎨">
      <div className="mx-auto max-w-sm space-y-4">
        <div
          className="h-40 w-full rounded-2xl border border-border transition-colors"
          style={{ backgroundColor: isValidHex(hex) ? hex : '#08080E' }}
        />
        <div className="flex items-center gap-3">
          <input
            type="color"
            aria-label="Pick a color"
            value={isValidHex(hex) ? hex : '#000000'}
            onChange={e => setHex(e.target.value)}
            className="h-10 w-10 cursor-pointer rounded-lg border border-border bg-surface"
          />
          <input
            type="text"
            aria-label="HEX color"
            value={hex}
            onChange={e => setHex(e.target.value)}
            placeholder="#000000"
            className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-fg outline-none focus:border-accent"
          />
        </div>
        <div className="space-y-2">
          {row('HEX', hex.toUpperCase())}
          {rgb && row('RGB', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`)}
          {hsl && row('HSL', `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`)}
        </div>
      </div>
    </ToolShell>
  )
}
