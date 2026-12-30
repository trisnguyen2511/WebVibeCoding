import { contrast, hexToHsl, hexToRgb, hslToHex, parseColor, toOklch } from './color-utils'

// Palettes built from one seed color: a 50–950 scale and the classic harmonies, ready to paste into a project.

export interface Shade { label: string; hex: string }

export const PALETTE_KINDS = [
  ['scale', 'Thang 50–950', 'Một màu từ nhạt tới đậm, đặt tên như Tailwind'],
  ['complementary', 'Bổ sung', 'Màu đối diện trên vòng màu'],
  ['split', 'Bổ sung xẻ đôi', 'Hai màu nằm hai bên màu đối diện'],
  ['triadic', 'Bộ ba', 'Ba màu cách đều 120°'],
  ['tetradic', 'Bộ bốn', 'Bốn màu cách đều 90°'],
  ['analogous', 'Tương đồng', 'Các màu nằm cạnh nhau'],
  ['mono', 'Đơn sắc', 'Cùng màu, khác độ sáng'],
] as const
export type PaletteKind = (typeof PALETTE_KINDS)[number][0]
export const isPaletteKind = (v: unknown): v is PaletteKind => PALETTE_KINDS.some(([id]) => id === v)

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
/** Lightness each step has when the seed is a plain mid-tone. */
const LIGHTNESS = [97, 93, 86, 76, 65, 54, 45, 37, 29, 22, 13]

/** The step whose usual lightness is nearest the seed's, so the seed itself is in the scale. */
export function seedStep(hex: string): number {
  const l = hexToHsl(hex)?.l ?? 50
  let best = 0
  LIGHTNESS.forEach((target, i) => { if (Math.abs(target - l) < Math.abs(LIGHTNESS[best] - l)) best = i })
  return STEPS[best]
}

/**
 * Eleven steps, 50 to 950. The seed keeps its exact color at its own step; lighter steps spread from it up to
 * near white and darker ones down to near black, so a very light or very dark seed still gives a usable scale.
 */
export function generateScale(hex: string): Shade[] {
  const seed = parseColor(hex)
  const hsl = seed && hexToHsl(seed)
  if (!seed || !hsl) return []
  const at = STEPS.indexOf(seedStep(seed))
  return STEPS.map((step, i) => {
    if (i === at) return { label: String(step), hex: seed }
    const l = i < at
      ? LIGHTNESS[0] - ((LIGHTNESS[0] - hsl.l) * (LIGHTNESS[0] - LIGHTNESS[i])) / (LIGHTNESS[0] - LIGHTNESS[at] || 1)
      : hsl.l - ((hsl.l - LIGHTNESS[10]) * (LIGHTNESS[at] - LIGHTNESS[i])) / (LIGHTNESS[at] - LIGHTNESS[10] || 1)
    // Near white a full-strength hue looks like neon; ease it off a little.
    const s = i < 2 ? hsl.s * 0.9 : hsl.s
    return { label: String(step), hex: hslToHex(hsl.h, s, Math.min(98, Math.max(4, l))) }
  })
}

const turn = (h: number, by: number) => (((h + by) % 360) + 360) % 360

/** Each hue of a harmony as a light, a main and a dark shade. */
function harmony(hex: string, offsets: number[]): Shade[] {
  const hsl = hexToHsl(hex)
  if (!hsl) return []
  const light = Math.min(88, hsl.l + 22)
  const dark = Math.max(14, hsl.l - 22)
  return offsets.flatMap((offset, n) => {
    const h = turn(hsl.h, offset)
    const main = offset === 0 ? hex : hslToHex(h, hsl.s, hsl.l)
    return [{ label: `${n + 1}-nhat`, hex: hslToHex(h, hsl.s, light) }, { label: String(n + 1), hex: main }, { label: `${n + 1}-dam`, hex: hslToHex(h, hsl.s, dark) }]
  })
}

export function generatePalette(input: string, kind: PaletteKind): Shade[] {
  const seed = parseColor(input)
  const hsl = seed && hexToHsl(seed)
  if (!seed || !hsl) return []
  switch (kind) {
    case 'scale': return generateScale(seed)
    case 'complementary': return harmony(seed, [0, 180])
    case 'split': return harmony(seed, [0, 150, 210])
    case 'triadic': return harmony(seed, [0, 120, 240])
    case 'tetradic': return harmony(seed, [0, 90, 180, 270])
    case 'analogous': return [-60, -30, 0, 30, 60].map((offset, i) => ({ label: String(i + 1), hex: offset === 0 ? seed : hslToHex(turn(hsl.h, offset), hsl.s, hsl.l) }))
    case 'mono': return [92, 80, 68, 56, 44, 32, 20].map((l, i) => ({ label: String(i + 1), hex: hslToHex(hsl.h, hsl.s, l) }))
  }
}

/** Black or white, whichever reads better on the color. */
export const inkOn = (hex: string): '#000000' | '#ffffff' => (contrast(hex, '#000000') >= contrast(hex, '#ffffff') ? '#000000' : '#ffffff')

// ── Writing a color down ─────────────────────────────────────────

export const COLOR_FORMATS = [['hex', 'HEX'], ['rgb', 'RGB'], ['hsl', 'HSL'], ['oklch', 'OKLCH']] as const
export type ColorFormat = (typeof COLOR_FORMATS)[number][0]

export function formatColor(hex: string, format: ColorFormat): string {
  const rgb = hexToRgb(hex)
  const hsl = hexToHsl(hex)
  if (!rgb || !hsl) return hex
  if (format === 'rgb') return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`
  if (format === 'hsl') return `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)`
  if (format === 'oklch') return toOklch(hex)
  return hex.toUpperCase()
}

export const EXPORT_FORMATS = [['css', 'CSS'], ['tailwind', 'Tailwind'], ['scss', 'SCSS'], ['json', 'JSON']] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number][0]

/** A name safe in CSS, SCSS and as a JS key: "Màu Chủ Đạo!" → "mau-chu-dao". */
export function slugName(name: string): string {
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)
  return /^[a-z]/.test(slug) ? slug : slug ? `mau-${slug}` : 'brand'
}

export function exportPalette(shades: Shade[], name: string, format: ExportFormat, color: ColorFormat = 'hex'): string {
  const key = slugName(name)
  const value = (s: Shade) => formatColor(s.hex, color)
  if (format === 'css') return `:root {\n${shades.map((s) => `  --${key}-${s.label}: ${value(s)};`).join('\n')}\n}`
  if (format === 'scss') return shades.map((s) => `$${key}-${s.label}: ${value(s)};`).join('\n')
  const quote = (label: string) => (/^\d+$/.test(label) ? label : `'${label}'`)
  if (format === 'tailwind') {
    return `// tailwind.config.js → theme.extend.colors\n${/^[a-z][a-z0-9]*$/.test(key) ? key : `'${key}'`}: {\n${shades.map((s) => `  ${quote(s.label)}: '${value(s)}',`).join('\n')}\n},`
  }
  return JSON.stringify({ [key]: Object.fromEntries(shades.map((s) => [s.label, value(s)])) }, null, 2)
}

// ── A pleasant random seed ───────────────────────────────────────

/** `pick(n)` gives a whole number from 0 to n − 1. Mid-tones only: no mud, no neon. */
export function randomSeed(pick: (n: number) => number): string {
  return hslToHex(pick(360), 55 + pick(31), 42 + pick(19))
}

// ── Kept palettes ────────────────────────────────────────────────

export interface SavedPalette { id: string; name: string; seed: string; kind: PaletteKind }
export const PALETTES_KEY = 'wv-color-palettes'
export const MAX_SAVED = 30
export const NAME_MAX = 40

/** Whatever was in storage → palettes that are safe to show. */
export function sanitizePalettes(raw: unknown): SavedPalette[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: SavedPalette[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const { id, name, seed, kind } = item as Record<string, unknown>
    const hex = typeof seed === 'string' ? parseColor(seed) : null
    if (typeof id !== 'string' || !id || seen.has(id) || typeof name !== 'string' || !hex || !isPaletteKind(kind)) continue
    seen.add(id)
    out.push({ id: id.slice(0, 40), name: name.trim().slice(0, NAME_MAX) || hex.toUpperCase(), seed: hex, kind })
    if (out.length === MAX_SAVED) break
  }
  return out
}
