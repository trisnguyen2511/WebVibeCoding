import { contrast, hexToRgb, isValidHex, mainColors, parseColor, readableOn, rgbToHsl, toOklch } from '@/lib/color-utils'

describe('hexToRgb', () => {
  it('converts #ffffff to rgb(255,255,255)', () => {
    expect(hexToRgb('#ffffff')).toEqual({ r: 255, g: 255, b: 255 })
  })
  it('converts #000000', () => {
    expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 })
  })
  it('converts #7c3aed', () => {
    expect(hexToRgb('#7c3aed')).toEqual({ r: 124, g: 58, b: 237 })
  })
  it('returns null for invalid hex', () => {
    expect(hexToRgb('notahex')).toBeNull()
  })
})

describe('rgbToHsl', () => {
  it('converts white to hsl(0,0%,100%)', () => {
    expect(rgbToHsl(255, 255, 255)).toEqual({ h: 0, s: 0, l: 100 })
  })
  it('converts black to hsl(0,0%,0%)', () => {
    expect(rgbToHsl(0, 0, 0)).toEqual({ h: 0, s: 0, l: 0 })
  })
})

describe('isValidHex', () => {
  it('accepts #aabbcc', () => expect(isValidHex('#aabbcc')).toBe(true))
  it('accepts #abc', () => expect(isValidHex('#abc')).toBe(true))
  it('rejects invalid', () => expect(isValidHex('abc')).toBe(false))
})

describe('parseColor', () => {
  it('reads every common way of writing a color', () => {
    const same = ['#7c3aed', '7C3AED', ' #7C3AED; ', '#7c3aedff', 'rgb(124, 58, 237)', 'rgba(124 58 237 / 50%)', '124, 58, 237']
    expect(same.map(parseColor)).toEqual(same.map(() => '#7c3aed'))
    expect(['#abc', 'abcd', 'hsl(0, 100%, 50%)', 'hsl(-240deg 100% 50%)', 'rgb(100%, 0%, 0%)'].map(parseColor)).toEqual(['#aabbcc', '#aabbcc', '#ff0000', '#00ff00', '#ff0000'])
  })
  it('refuses the rest', () => {
    for (const t of ['', '#', '#12', '#12345', '#ggg', 'rgb(300,0,0)', 'rgb(1,2)', 'hsl(1,200%,5%)', 'red', '1 2 3 4', 'rgb(1,2,3']) expect([t, parseColor(t)]).toEqual([t, null])
  })
})

it('contrast matches the published WCAG values', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
  expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  expect(contrast('#7c3aed', '#7c3aed')).toBe(1)
})

it('suggests a readable shade of the same hue', () => {
  for (const [c, bg] of [['#7c3aed', '#08080e'], ['#ffff00', '#ffffff'], ['#777777', '#777777']]) {
    expect(contrast(readableOn(c, bg)!, bg)).toBeGreaterThanOrEqual(4.5)
  }
  expect(readableOn('#000000', '#ffffff')).toBe('#000000')
  expect(readableOn('#777777', '#777777', 7)).toBeNull()
})

it('writes oklch like browsers do', () => {
  expect(toOklch('#ff0000')).toBe('oklch(62.80% 0.2577 29.23)')
  expect(toOklch('#ffffff')).toBe('oklch(100.00% 0.0000 0.00)')
})

it('finds the main colors, most common first, ignoring transparent pixels', () => {
  const px = (n: number, c: number[]) => Array.from({ length: n }, () => c).flat()
  const data = new Uint8ClampedArray([...px(50, [255, 0, 0, 255]), ...px(30, [0, 0, 255, 255]), ...px(500, [0, 255, 0, 0]), ...px(20, [250, 4, 4, 255])])
  expect(mainColors(data)).toEqual(['#fe0101', '#0000ff'])
  expect(mainColors(new Uint8ClampedArray(0))).toEqual([])
})
