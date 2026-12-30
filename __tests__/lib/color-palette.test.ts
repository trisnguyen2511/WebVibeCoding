import {
  MAX_SAVED, exportPalette, formatColor, generatePalette, generateScale, inkOn, randomSeed, sanitizePalettes, seedStep, slugName, PALETTE_KINDS,
} from '@/lib/color-palette'
import { contrast, hexToHsl, luminance } from '@/lib/color-utils'

const SEEDS = ['#7c3aed', '#ffffff', '#000000', '#fefce8', '#0a0a0a', '#ff0000', '#808080', '#22c55e', '#f5f5f4', '#1e3a8a']

describe('generateScale', () => {
  it('gives eleven steps named like Tailwind, with the seed itself at its own step', () => {
    for (const seed of SEEDS) {
      const scale = generateScale(seed)
      expect(scale.map((s) => s.label)).toEqual(['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'])
      expect([seed, scale.find((s) => s.label === String(seedStep(seed)))?.hex]).toEqual([seed, seed])
    }
  })

  it('always runs from light to dark, whatever the seed', () => {
    for (const seed of SEEDS) {
      const light = generateScale(seed).map((s) => luminance(s.hex))
      for (let i = 1; i < light.length; i++) expect([seed, i, light[i] <= light[i - 1] + 1e-9]).toEqual([seed, i, true])
    }
  })

  it('puts a mid-tone near the middle and extremes at the ends', () => {
    expect(seedStep('#7c3aed')).toBe(500)
    expect(seedStep('#ffffff')).toBe(50)
    expect(seedStep('#000000')).toBe(950)
  })

  it('reads the seed in any notation and refuses nonsense', () => {
    expect(generateScale('rgb(124, 58, 237)')).toEqual(generateScale('#7C3AED'))
    expect(generateScale('not a color')).toEqual([])
  })
})

describe('generatePalette', () => {
  it('keeps the seed in every harmony and never repeats a label', () => {
    for (const [kind] of PALETTE_KINDS) {
      const shades = generatePalette('#7c3aed', kind)
      expect(shades.length).toBeGreaterThanOrEqual(5)
      expect(new Set(shades.map((s) => s.label)).size).toBe(shades.length)
      for (const s of shades) expect(s.hex).toMatch(/^#[0-9a-f]{6}$/)
      if (kind !== 'mono') expect([kind, shades.some((s) => s.hex === '#7c3aed')]).toEqual([kind, true])
    }
  })

  it('turns the hue by the angle each harmony is named for', () => {
    const hue = (hex: string) => Math.round(hexToHsl(hex)!.h)
    const mains = (kind: 'complementary' | 'triadic' | 'tetradic' | 'split') => generatePalette('#ff0000', kind).filter((s) => /^\d$/.test(s.label)).map((s) => hue(s.hex))
    expect(mains('complementary')).toEqual([0, 180])
    expect(mains('triadic')).toEqual([0, 120, 240])
    expect(mains('tetradic')).toEqual([0, 90, 180, 270])
    expect(mains('split')).toEqual([0, 150, 210])
    expect(generatePalette('#ff0000', 'analogous').map((s) => hue(s.hex))).toEqual([300, 330, 0, 30, 60])
  })

  it('returns nothing for a color it cannot read', () => {
    for (const [kind] of PALETTE_KINDS) expect(generatePalette('', kind)).toEqual([])
  })
})

it('picks the ink that reads on a color', () => {
  expect(inkOn('#ffffff')).toBe('#000000')
  expect(inkOn('#000000')).toBe('#ffffff')
  expect(inkOn('#facc15')).toBe('#000000')
  for (const seed of SEEDS) for (const s of generateScale(seed)) expect(contrast(s.hex, inkOn(s.hex))).toBeGreaterThanOrEqual(4.5)
})

it('writes a color in each notation', () => {
  expect(formatColor('#7c3aed', 'hex')).toBe('#7C3AED')
  expect(formatColor('#7c3aed', 'rgb')).toBe('rgb(124, 58, 237)')
  expect(formatColor('#7c3aed', 'hsl')).toBe('hsl(262, 83%, 58%)')
  expect(formatColor('#7c3aed', 'oklch')).toMatch(/^oklch\(\d+\.\d+% \d\.\d+ \d+\.\d+\)$/)
})

describe('exportPalette', () => {
  const shades = [{ label: '50', hex: '#f5f3ff' }, { label: '500', hex: '#7c3aed' }]

  it('writes CSS variables, SCSS, a Tailwind block and JSON', () => {
    expect(exportPalette(shades, 'brand', 'css')).toBe(':root {\n  --brand-50: #F5F3FF;\n  --brand-500: #7C3AED;\n}')
    expect(exportPalette(shades, 'brand', 'scss')).toBe('$brand-50: #F5F3FF;\n$brand-500: #7C3AED;')
    expect(exportPalette(shades, 'brand', 'tailwind')).toBe("// tailwind.config.js → theme.extend.colors\nbrand: {\n  50: '#F5F3FF',\n  500: '#7C3AED',\n},")
    expect(JSON.parse(exportPalette(shades, 'brand', 'json'))).toEqual({ brand: { 50: '#F5F3FF', 500: '#7C3AED' } })
  })

  it('uses the chosen notation and quotes keys that need it', () => {
    expect(exportPalette(shades, 'brand', 'css', 'rgb')).toContain('--brand-500: rgb(124, 58, 237);')
    expect(exportPalette([{ label: '1-nhat', hex: '#ffffff' }], 'Màu Chủ Đạo', 'tailwind')).toBe("// tailwind.config.js → theme.extend.colors\n'mau-chu-dao': {\n  '1-nhat': '#FFFFFF',\n},")
  })
})

it('turns any name into one that is safe in code', () => {
  expect(slugName('Màu Chủ Đạo!')).toBe('mau-chu-dao')
  expect(slugName('  Brand  Primary ')).toBe('brand-primary')
  expect(slugName('2024')).toBe('mau-2024')
  expect(slugName('')).toBe('brand')
  expect(slugName('}; body{display:none')).toBe('body-display-none')
  expect(slugName('x'.repeat(200))).toHaveLength(30)
})

it('draws a mid-tone seed for every roll', () => {
  for (const pick of [() => 0, (n: number) => n - 1, (n: number) => Math.floor(n / 2)]) {
    const hsl = hexToHsl(randomSeed(pick))!
    expect(hsl.s).toBeGreaterThanOrEqual(50)
    expect(hsl.l).toBeGreaterThanOrEqual(40)
    expect(hsl.l).toBeLessThanOrEqual(62)
  }
})

describe('sanitizePalettes', () => {
  it('keeps what is sound and drops the rest', () => {
    const raw = [
      { id: 'a', name: '  Thương hiệu ', seed: '#7C3AED', kind: 'scale' },
      { id: 'a', name: 'trùng id', seed: '#000000', kind: 'scale' },
      { id: 'b', name: '', seed: 'rgb(255, 0, 0)', kind: 'triadic' },
      { id: 'c', name: 'kiểu lạ', seed: '#000000', kind: 'rainbow' },
      { id: 'd', name: 'màu hỏng', seed: 'javascript:alert(1)', kind: 'scale' },
      { id: '', name: 'không id', seed: '#000000', kind: 'scale' },
      null, 'text', 42, { id: 5, name: 'x', seed: '#000000', kind: 'scale' },
    ]
    expect(sanitizePalettes(raw)).toEqual([
      { id: 'a', name: 'Thương hiệu', seed: '#7c3aed', kind: 'scale' },
      { id: 'b', name: '#FF0000', seed: '#ff0000', kind: 'triadic' },
    ])
  })

  it('survives garbage and caps the list', () => {
    for (const raw of [null, undefined, 'x', 3, {}, { length: 2 }]) expect(sanitizePalettes(raw)).toEqual([])
    const many = Array.from({ length: 100 }, (_, i) => ({ id: `p${i}`, name: `n${i}`, seed: '#123456', kind: 'mono' }))
    expect(sanitizePalettes(many)).toHaveLength(MAX_SAVED)
  })
})
