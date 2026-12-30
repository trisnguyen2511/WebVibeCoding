'use client'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Chip, FIELD, FOCUS, Field, Panel, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  COLOR_FORMATS, EXPORT_FORMATS, MAX_SAVED, NAME_MAX, PALETTES_KEY, PALETTE_KINDS,
  exportPalette, formatColor, generatePalette, generateScale, inkOn, isPaletteKind, randomSeed, sanitizePalettes, seedStep,
  type ColorFormat, type ExportFormat, type PaletteKind, type SavedPalette, type Shade,
} from '@/lib/color-palette'
import { contrast, parseColor } from '@/lib/color-utils'
import { randomInt } from '@/lib/password'

const ERROR = 'text-red-400 [[data-theme=light]_&]:text-red-700'

function readSaved(): SavedPalette[] {
  try { return sanitizePalettes(JSON.parse(localStorage.getItem(PALETTES_KEY) ?? '[]')) } catch { return [] }
}

/** One color: a row on phones, a column from sm up. Pressing it copies it in the chosen format. */
function Swatch({ shade, format, seed }: { shade: Shade; format: ColorFormat; seed: boolean }) {
  const { copied, copy } = useCopyToClipboard(1000)
  const ink = inkOn(shade.hex)
  const text = formatColor(shade.hex, format)
  return (
    <button
      type="button"
      onClick={() => copy(text)}
      aria-label={`Copy ${text}`}
      title={text}
      style={{ backgroundColor: shade.hex, color: ink }}
      className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 text-left transition-transform hover:z-10 hover:scale-[1.03] motion-reduce:hover:scale-100 sm:h-28 sm:flex-col sm:items-start sm:justify-end sm:px-2 sm:pb-2 ${FOCUS}`}
    >
      <span className="flex items-center gap-1.5 text-xs font-semibold">
        {shade.label.replace('-nhat', ' nhạt').replace('-dam', ' đậm')}
        {seed && <span className="rounded-full border border-current px-1.5 text-[10px] font-medium leading-4">gốc</span>}
      </span>
      <span className="font-mono text-xs sm:text-[11px]">{copied ? 'Đã copy' : shade.hex.toUpperCase()}</span>
    </button>
  )
}

/** A small screen painted with the palette, to judge it in use and not as stripes. */
function Preview({ seed, shades }: { seed: string; shades: Shade[] }) {
  const scale = useMemo(() => generateScale(seed), [seed])
  if (scale.length === 0) return null
  const at = (step: number) => scale.find((s) => s.label === String(step))?.hex ?? seed
  // One button per hue of the palette: the middle shade of each group, or the seed alone for a scale.
  const hues = shades.filter((s) => /^\d$/.test(s.label)).map((s) => s.hex)
  const buttons = hues.length > 0 ? hues.slice(0, 4) : [seed]
  const ratio = contrast(seed, inkOn(seed))
  return (
    <div className="overflow-hidden rounded-xl border border-border" style={{ backgroundColor: at(50), color: at(900) }}>
      <div className="flex items-center justify-between gap-3 px-4 py-2.5" style={{ backgroundColor: seed, color: inkOn(seed) }}>
        <span className="font-display text-sm font-semibold">Tên sản phẩm</span>
        <span className="font-mono text-xs">{ratio.toFixed(1)}:1 {ratio >= 4.5 ? '✓ AA' : ratio >= 3 ? 'chữ to' : 'khó đọc'}</span>
      </div>
      <div className="space-y-3 p-4">
        <div className="rounded-lg border p-3.5" style={{ backgroundColor: '#ffffff', borderColor: at(200) }}>
          <p className="font-display text-base font-semibold" style={{ color: at(900) }}>Tiêu đề thẻ</p>
          <p className="mt-1 text-sm" style={{ color: at(700) }}>Đoạn chữ thường nằm trên nền sáng. <span className="font-medium underline" style={{ color: at(600) }}>Một đường link</span>.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {buttons.map((hex) => (
              <span key={hex} className="rounded-lg px-3.5 py-2 text-sm font-semibold" style={{ backgroundColor: hex, color: inkOn(hex) }}>Nút bấm</span>
            ))}
            <span className="rounded-lg border px-3.5 py-2 text-sm font-medium" style={{ borderColor: at(300), color: at(700) }}>Để sau</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: at(100), color: at(800) }}>Nhãn</span>
          <span className="rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: at(800), color: at(50) }}>Nhãn đậm</span>
          <span className="h-2 min-w-[80px] flex-1 overflow-hidden rounded-full" style={{ backgroundColor: at(200) }}>
            <span className="block h-full w-2/3 rounded-full" style={{ backgroundColor: at(500) }} />
          </span>
        </div>
      </div>
    </div>
  )
}

export default function ColorPalettePage() {
  const [text, setText] = useState('#7C3AED')
  const [kind, setKind] = useState<PaletteKind>('scale')
  const [format, setFormat] = useState<ColorFormat>('hex')
  const [output, setOutput] = useState<ExportFormat>('css')
  const [name, setName] = useState('brand')
  const [saved, setSaved] = useState<SavedPalette[]>([])
  const { copied, copy } = useCopyToClipboard()
  const { copied: linkCopied, copy: copyLink } = useCopyToClipboard()

  const seed = parseColor(text)
  const shades = useMemo(() => (seed ? generatePalette(seed, kind) : []), [seed, kind])
  const code = useMemo(() => exportPalette(shades, name, output, format), [shades, name, output, format])
  const about = PALETTE_KINDS.find(([id]) => id === kind)

  // Opened from Color Picker, the search box or a shared link, with the color in the address.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const hex = parseColor(query.get('color') ?? '')
    if (hex) setText(hex.toUpperCase())
    const asked = query.get('kind')
    if (isPaletteKind(asked)) setKind(asked)
    setSaved(readSaved())
  }, [])

  function store(next: SavedPalette[]) {
    setSaved(next)
    try { localStorage.setItem(PALETTES_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
  }

  function save() {
    if (!seed) return
    const entry: SavedPalette = { id: `${Date.now().toString(36)}${randomInt(1296).toString(36)}`, name: name.trim().slice(0, NAME_MAX) || seed.toUpperCase(), seed, kind }
    // Saving the same thing twice moves it to the top instead of piling up.
    store([entry, ...saved.filter((p) => !(p.seed === seed && p.kind === kind && p.name === entry.name))].slice(0, MAX_SAVED))
  }

  function open(p: SavedPalette) {
    setText(p.seed.toUpperCase())
    setKind(p.kind)
    setName(p.name)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const link = () => copyLink(`${window.location.origin}/tools/color-palette?color=${encodeURIComponent(seed ?? '')}&kind=${kind}`)
  const alreadySaved = saved.some((p) => p.seed === seed && p.kind === kind && p.name === (name.trim().slice(0, NAME_MAX) || seed?.toUpperCase()))

  return (
    <ToolShell name="Color Palette" icon="🖌️" description="Bảng màu từ một màu gốc, xuất thẳng ra CSS hay Tailwind">
      <div className="mx-auto max-w-3xl space-y-4">
        {/* Seed */}
        <div className="flex items-center gap-2.5">
          <input
            type="color"
            aria-label="Chọn màu gốc"
            value={seed ?? '#7c3aed'}
            onChange={(e) => setText(e.target.value.toUpperCase())}
            className={`h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-border bg-surface p-1 ${FOCUS}`}
          />
          <input
            type="text"
            aria-label="Màu gốc: HEX, RGB hoặc HSL"
            aria-invalid={!seed}
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            className={`${FIELD} min-w-0 flex-1 font-mono ${seed ? '' : 'border-red-500/60 focus:border-red-500/60'}`}
          />
          <button type="button" onClick={() => setText(randomSeed(randomInt).toUpperCase())} aria-label="Màu ngẫu nhiên" title="Màu ngẫu nhiên" className={`${SECONDARY} shrink-0 px-3.5 text-base`}>🎲</button>
        </div>
        {!seed && <p role="alert" className={`text-xs ${ERROR}`}>Chưa đọc được màu. Thử #7C3AED, rgb(124, 58, 237) hoặc hsl(262, 83%, 58%).</p>}

        {/* Kind */}
        <div>
          <div role="group" aria-label="Kiểu bảng màu" className="flex flex-wrap gap-2">
            {PALETTE_KINDS.map(([id, label]) => <Chip key={id} on={kind === id} onClick={() => setKind(id)}>{label}</Chip>)}
          </div>
          {about && <p className="mt-2 text-xs text-fg/60">{about[2]}{kind === 'scale' && seed ? `. Màu gốc nằm ở bậc ${seedStep(seed)}.` : '.'}</p>}
        </div>

        {shades.length > 0 && seed && (
          <>
            {/* Swatches */}
            <div
              className="grid overflow-hidden rounded-2xl border border-border sm:grid-cols-[repeat(var(--count),minmax(0,1fr))]"
              style={{ '--count': shades.length } as CSSProperties}
            >
              {shades.map((s) => <Swatch key={s.label} shade={s} format={format} seed={s.hex === seed} />)}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-[250px] flex-1"><Switch label="Bấm vào màu thì copy dạng" value={format} options={COLOR_FORMATS} onChange={setFormat} /></div>
              <button type="button" onClick={link} className={QUIET}>{linkCopied ? '✓ Đã copy link' : '🔗 Copy link bảng màu'}</button>
            </div>

            <Panel title="Xem thử trên giao diện">
              <Preview seed={seed} shades={shades} />
            </Panel>

            <Panel title="Xuất ra code" aside={<button type="button" onClick={() => copy(code)} className={`${QUIET} border border-border`}>{copied ? '✓ Đã copy' : 'Copy'}</button>}>
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr] sm:items-end">
                  <Field label="Tên màu trong code">
                    <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder="brand" spellCheck={false} autoCapitalize="none" autoComplete="off" className={`${FIELD} font-mono`} />
                  </Field>
                  <Switch label="Định dạng xuất" value={output} options={EXPORT_FORMATS} onChange={setOutput} />
                </div>
                <pre className="max-h-80 overflow-auto rounded-xl border border-border bg-background p-3.5 font-mono text-xs leading-relaxed text-fg/90">{code}</pre>
              </div>
            </Panel>

            <Panel
              title={`Bảng màu đã lưu${saved.length ? ` (${saved.length})` : ''}`}
              aside={<button type="button" onClick={save} disabled={alreadySaved} className={`${QUIET} border border-border`}>{alreadySaved ? '✓ Đã lưu' : '＋ Lưu bảng này'}</button>}
            >
              {saved.length === 0 ? (
                <p className="text-sm text-fg/60">Chưa lưu bảng nào. Bảng đã lưu nằm trên máy này, mở lại chỉ một chạm.</p>
              ) : (
                <ul className="space-y-2">
                  {saved.map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <button type="button" onClick={() => open(p)} className={`flex min-h-[48px] min-w-0 flex-1 items-center gap-3 rounded-xl border border-border bg-background px-3 text-left transition-colors hover:border-accent/50 ${FOCUS}`}>
                        <span aria-hidden className="flex h-7 w-20 shrink-0 overflow-hidden rounded-md border border-overlay/10">
                          {generatePalette(p.seed, p.kind).map((s) => <span key={s.label} className="h-full flex-1" style={{ backgroundColor: s.hex }} />)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-fg">{p.name}</span>
                          <span className="block truncate font-mono text-xs text-fg/60">{p.seed.toUpperCase()} · {PALETTE_KINDS.find(([id]) => id === p.kind)?.[1]}</span>
                        </span>
                      </button>
                      <button type="button" onClick={() => store(saved.filter((x) => x.id !== p.id))} aria-label={`Xoá bảng ${p.name}`} className={`h-11 w-11 shrink-0 rounded-lg text-sm text-fg/60 hover:text-fg ${FOCUS}`}>✕</button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        )}
      </div>
    </ToolShell>
  )
}
