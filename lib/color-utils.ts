export function isValidHex(hex: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!isValidHex(hex)) return null
  const h = hex.slice(1)
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  }
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
  else if (max === gn) h = ((bn - rn) / d + 2) / 6
  else h = ((rn - gn) / d + 4) / 6
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) }
}

export function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100, ln = l / 100
  const a = sn * Math.min(ln, 1 - ln)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const color = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } | null {
  const rgb = hexToRgb(hex)
  if (!rgb) return null
  return rgbToHsl(rgb.r, rgb.g, rgb.b)
}

export function generateShades(hex: string): string[] {
  const hsl = hexToHsl(hex)
  if (!hsl) return []
  return Array.from({ length: 10 }, (_, i) => {
    const l = 95 - i * 9
    return hslToHex(hsl.h, hsl.s, Math.max(5, Math.min(95, l)))
  })
}

export function generateComplementary(hex: string): string[] {
  const hsl = hexToHsl(hex)
  if (!hsl) return []
  const comp = (hsl.h + 180) % 360
  return [
    hslToHex(hsl.h, hsl.s, 70),
    hslToHex(hsl.h, hsl.s, hsl.l),
    hslToHex(hsl.h, hsl.s, 30),
    hslToHex(comp, hsl.s, 70),
    hslToHex(comp, hsl.s, hsl.l),
    hslToHex(comp, hsl.s, 30),
  ]
}

export function generateTriadic(hex: string): string[] {
  const hsl = hexToHsl(hex)
  if (!hsl) return []
  return [0, 120, 240].flatMap((offset) => [
    hslToHex((hsl.h + offset) % 360, hsl.s, 70),
    hslToHex((hsl.h + offset) % 360, hsl.s, hsl.l),
  ])
}

export function generateAnalogous(hex: string): string[] {
  const hsl = hexToHsl(hex)
  if (!hsl) return []
  return [-60, -30, 0, 30, 60].map((offset) =>
    hslToHex((hsl.h + offset + 360) % 360, hsl.s, hsl.l)
  )
}

export function generateMonochromatic(hex: string): string[] {
  const hsl = hexToHsl(hex)
  if (!hsl) return []
  return [90, 75, 60, 45, 30, 15].map((l) => hslToHex(hsl.h, hsl.s, l))
}

// ── Reading and measuring ────────────────────────────────────────

const toHex = (...rgb: number[]) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`

export const rgbToHex = (r: number, g: number, b: number): string => toHex(r, g, b)

/**
 * Any common way of writing a color → "#rrggbb", or null. Takes HEX with or without "#" (3, 4, 6 or 8 digits),
 * rgb(…), hsl(…) and a bare "124, 58, 237". Transparency is dropped.
 */
export function parseColor(input: string): string | null {
  const t = input.trim().toLowerCase().replace(/;$/, '')
  const hex = t.match(/^#?([0-9a-f]{3,8})$/)?.[1]
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    return `#${hex.length < 6 ? hex.slice(0, 3).split('').map((c) => c + c).join('') : hex.slice(0, 6)}`
  }
  const fn = t.match(/^(rgb|hsl)a?\(([^()]*)\)$/)
  const parts = (fn ? fn[2] : t).split(/[\s,/]+/).filter(Boolean)
  if (parts.length < 3 || parts.length > (fn ? 4 : 3)) return null
  const nums = parts.slice(0, 3).map((p) => (/^-?\d+(\.\d+)?(%|deg)?$/.test(p) ? parseFloat(p) : NaN))
  if (nums.some(Number.isNaN)) return null
  if (fn?.[1] === 'hsl') {
    const [h, s, l] = nums
    if (s < 0 || s > 100 || l < 0 || l > 100) return null
    return hslToHex(((h % 360) + 360) % 360, s, l)
  }
  const rgb = nums.map((n, i) => (parts[i].endsWith('%') ? n * 2.55 : n))
  return rgb.some((n) => n < 0 || n > 255) ? null : toHex(...rgb)
}

const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)

export function luminance(hex: string): number {
  const c = hexToRgb(hex)
  return c ? 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b) : 0
}

/** WCAG contrast ratio, 1–21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** The same hue made just light or dark enough to reach `target` on `background`; null if even black or white can't. */
export function readableOn(color: string, background: string, target = 4.5): string | null {
  const hsl = hexToHsl(color)
  if (!hsl) return null
  if (contrast(color, background) >= target) return color
  for (let step = 1; step <= 100; step++) {
    for (const l of [hsl.l + step, hsl.l - step]) {
      if (l < 0 || l > 100) continue
      const hex = hslToHex(hsl.h, hsl.s, l)
      if (contrast(hex, background) >= target) return hex
    }
  }
  return null
}

/** CSS oklch() text for a color. */
export function toOklch(hex: string): string {
  const c = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 }
  const [r, g, b] = [linear(c.r), linear(c.g), linear(c.b)]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const chroma = Math.hypot(A, B)
  const hue = chroma < 0.0005 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360
  return `oklch(${(L * 100).toFixed(2)}% ${chroma.toFixed(4)} ${hue.toFixed(2)})`
}

/** Main colors of an image, most common first. `data` is RGBA, as ImageData gives it. */
export function mainColors(data: Uint8ClampedArray, count = 6): string[] {
  const boxes = new Map<number, { n: number; r: number; g: number; b: number }>()
  let solid = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    solid++
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4)
    const box = boxes.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    box.n++; box.r += data[i]; box.g += data[i + 1]; box.b += data[i + 2]
    boxes.set(key, box)
  }
  // Anything under 0.3% of the picture is mostly the blurred edge between two real colors.
  const sorted = Array.from(boxes.values()).filter((x) => x.n >= solid * 0.003).sort((a, b) => b.n - a.n).map((x) => [x.r / x.n, x.g / x.n, x.b / x.n])
  const picked: number[][] = []
  // Skip near-duplicates; ask for less difference each round until there are enough.
  for (const gap of [70, 45, 25]) {
    for (const c of sorted) {
      if (picked.length === count) break
      if (picked.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) >= gap)) picked.push(c)
    }
  }
  return picked.map((c) => toHex(...c))
}
