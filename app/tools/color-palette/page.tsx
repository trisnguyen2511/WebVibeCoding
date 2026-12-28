'use client'
import { useEffect, useMemo, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { parseColor, generateShades, generateComplementary, generateTriadic, generateAnalogous, generateMonochromatic } from '@/lib/color-utils'

type PaletteType = 'shades' | 'complementary' | 'triadic' | 'analogous' | 'monochromatic'

const PALETTE_TYPES: { id: PaletteType; label: string; desc: string }[] = [
  { id: 'shades', label: 'Shades', desc: 'Light → Dark' },
  { id: 'complementary', label: 'Complementary', desc: 'Opposite hues' },
  { id: 'triadic', label: 'Triadic', desc: '120° apart' },
  { id: 'analogous', label: 'Analogous', desc: '±30° neighbors' },
  { id: 'monochromatic', label: 'Mono', desc: 'Same hue, varied L' },
]

function Swatch({ hex }: { hex: string }) {
  const { copied, copy } = useCopyToClipboard(1000)
  return (
    <button
      onClick={() => copy(hex)}
      title={hex}
      className="group relative flex flex-col items-center gap-1.5"
    >
      <div
        className="w-full rounded-xl border border-overlay/10 transition-transform group-hover:scale-105"
        style={{ backgroundColor: hex, aspectRatio: '1' }}
      />
      <span className="font-mono text-[11px] text-fg/70 group-hover:text-fg transition-colors">
        {copied ? '✓' : hex}
      </span>
    </button>
  )
}

export default function ColorPalettePage() {
  const [text, setText] = useState('#7C3AED')
  const seed = parseColor(text)
  const [active, setActive] = useState<PaletteType>('shades')
  const { copied: cssCopied, copy } = useCopyToClipboard()

  const palette = useMemo(() => {
    if (!seed) return []
    switch (active) {
      case 'shades': return generateShades(seed)
      case 'complementary': return generateComplementary(seed)
      case 'triadic': return generateTriadic(seed)
      case 'analogous': return generateAnalogous(seed)
      case 'monochromatic': return generateMonochromatic(seed)
    }
  }, [seed, active])

  // Opened from Color Picker with a color in the address.
  useEffect(() => {
    const hex = parseColor(new URLSearchParams(window.location.search).get('color') ?? '')
    if (hex) setText(hex.toUpperCase())
  }, [])

  const exportCss = () => {
    const vars = palette.map((hex, i) => `  --color-${active}-${(i + 1) * 100}: ${hex};`).join('\n')
    copy(`:root {\n${vars}\n}`)
  }

  return (
    <ToolShell name="Color Palette" icon="🖌️" description="Generate palettes from any seed color">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Seed input */}
        <div className="flex gap-3 items-center">
          <input
            type="color"
            aria-label="Pick a seed color"
            value={seed ?? '#7c3aed'}
            onChange={(e) => setText(e.target.value.toUpperCase())}
            className="h-12 w-12 shrink-0 cursor-pointer rounded-xl border border-border bg-surface p-1"
          />
          <input
            type="text"
            aria-label="Seed color as HEX, RGB or HSL"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoCapitalize="none"
            className={`min-w-0 flex-1 rounded-xl border bg-surface px-4 py-2.5 font-mono text-sm text-fg outline-none transition-colors ${seed ? 'border-border focus:border-accent' : 'border-red-500/60'}`}
          />
          <div
            className="h-12 w-12 rounded-xl border border-overlay/10 shrink-0"
            style={{ backgroundColor: seed ?? '#7C3AED' }}
          />
        </div>

        {/* Palette type tabs */}
        <div className="flex gap-2 flex-wrap">
          {PALETTE_TYPES.map((t) => (
            <button key={t.id} onClick={() => setActive(t.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${active === t.id ? 'border-accent bg-accent/20 text-accent-soft' : 'border-border bg-surface text-fg/70 hover:text-fg'}`}>
              {t.label}
              <span className="ml-1 opacity-80">{t.desc}</span>
            </button>
          ))}
        </div>

        {/* Swatches */}
        {palette.length > 0 && (
          <div>
            {/* Rows of 5 on phones so every swatch stays tappable and its code readable */}
            <div className={`grid gap-x-2 gap-y-3 sm:gap-3 ${palette.length > 5 ? 'grid-cols-5 sm:grid-cols-10' : ''}`} style={palette.length > 5 ? undefined : { gridTemplateColumns: `repeat(${palette.length}, minmax(0, 1fr))` }}>
              {palette.map((hex, i) => (
                <Swatch key={`${i}-${hex}`} hex={hex} />
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button onClick={exportCss}
                className="rounded-lg border border-border bg-surface px-4 py-2 text-xs text-fg/70 hover:text-fg transition-colors">
                {cssCopied ? '✓ Copied' : 'Copy as CSS variables'}
              </button>
            </div>
          </div>
        )}

        {!seed && (
          <p className="text-xs text-red-400 [[data-theme=light]_&]:text-red-700">Try #7C3AED, rgb(124, 58, 237) or hsl(262, 83%, 58%).</p>
        )}
      </div>
    </ToolShell>
  )
}
