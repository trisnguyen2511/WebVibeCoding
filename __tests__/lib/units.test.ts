import { readConversion, showNumber } from '@/lib/units'

const ask = (q: string) => { const c = readConversion(q); return c && `${showNumber(c.result)} ${c.to}` }

it('converts what is asked in words, with or without accents', () => {
  const cases: [string, string][] = [
    ['5 inch sang cm', '12.7 cm'], ['5inch=cm', '12.7 cm'], ['70 kg sang lb', '154.324 lb'], ['5 km bằng bao nhiêu dặm', '3.10686 dặm'], ['1 inch bao nhiêu cm?', '2.54 cm'],
    ['đổi 5 dặm sang km', '8.04672 km'], ['1,5 tấn ra kg', '1500 kg'], ['1.5 GB sang MB', '1536 MB'], ['1 GB to byte', '1073741824 byte'], ['90 phút sang giờ', '1.5 giờ'],
    ['100 km/h sang mph', '62.1371 mph'], ['1 ha sang m2', '10000 m²'], ['2 lượng vàng sang chỉ', '20 chỉ'], ['1 cây vàng sang g', '37.5 g'], ['3 lạng sang g', '300 g'],
    ['1.234,5 m sang km', '1.2345 km'], ['1,234.5 m sang km', '1.2345 km'], ['2 tuan sang ngay', '14 ngày'], ['1 gallon sang lít', '3.78541 lít'],
  ]
  for (const [q, want] of cases) expect([q, ask(q)]).toEqual([q, want])
})

it('handles temperature, which is not a plain ratio', () => {
  expect(ask('100°F')).toBe('37.7778 °C')
  expect(ask('100 độ f sang độ c')).toBe('37.7778 °C')
  expect(ask('-40 c sang f')).toBe('-40 °F')
  expect(ask('0 c sang kelvin')).toBe('273.15 K')
  expect(ask('37 độ c sang độ f')).toBe('98.6 °F')
  expect(readConversion('100 f sang c')?.rate).toBeNull()
  // Colder than absolute zero does not exist.
  expect(ask('-300 c sang f')).toBeNull()
})

it('turns a bare imperial amount into the unit used here', () => {
  expect(ask('5 inch')).toBe('12.7 cm')
  expect(ask('6 ft')).toBe('1.8288 m')
  expect(ask('5 lb')).toBe('2.26796 kg')
  expect(ask('2 chỉ vàng')).toBe('7.5 g')
  expect(ask('26 miles')).toBe('41.8429 km')
})

it('stays quiet when the text is not a conversion', () => {
  for (const q of ['', '5', '5 m', '5 in', '5 mi', '2 chi', '100 f', '3d', '12 tran', 'km sang m', '5 km sang kg', '5 km sang km', '5 xyz sang cm', '1.2.3 m sang cm', '5, m sang cm', '-5 km sang m', `${'9'.repeat(70)} m sang km`]) {
    expect([q, readConversion(q)]).toEqual([q, null])
  }
})

it('shows numbers without float noise', () => {
  expect(showNumber(0.1 + 0.2)).toBe('0.3')
  expect(showNumber(1 / 3)).toBe('0.333333')
  expect(showNumber(1234567.891)).toBe('1234568')
  expect(showNumber(1073741824)).toBe('1073741824')
  expect(showNumber(0)).toBe('0')
  expect(showNumber(1.5e-9)).toBe('1.5e-9')
  expect(showNumber(2e21)).toBe('2e21')
})

describe('for the converter page', () => {
  const { UNIT_GROUPS, convert } = jest.requireActual<typeof import('@/lib/units')>('@/lib/units')

  it('lists eight groups whose units all convert to each other and back', () => {
    expect(UNIT_GROUPS.map((g) => g.label)).toEqual(['Độ dài', 'Khối lượng', 'Diện tích', 'Thể tích', 'Dữ liệu', 'Thời gian', 'Tốc độ', 'Nhiệt độ'])
    const signs = UNIT_GROUPS.flatMap((g) => g.units.map((u) => u.sign))
    expect(new Set(signs).size).toBe(signs.length)
    for (const g of UNIT_GROUPS) {
      for (const a of g.units) for (const b of g.units) {
        const there = convert(300, a.sign, b.sign)
        expect([a.sign, b.sign, there !== null]).toEqual([a.sign, b.sign, true])
        expect(convert(there!, b.sign, a.sign)).toBeCloseTo(300, 6)
      }
    }
  })

  it('refuses units of different kinds and amounts that cannot exist', () => {
    expect(convert(1, 'km', 'kg')).toBeNull()
    expect(convert(1, 'km', 'nope')).toBeNull()
    expect(convert(-1, 'km', 'm')).toBeNull()
    expect(convert(-500, '°C', '°F')).toBeNull()
    expect(convert(NaN, 'km', 'm')).toBeNull()
    expect(convert(-40, '°C', '°F')).toBeCloseTo(-40, 9)
  })

  it('tells which group a sentence belongs to', () => {
    expect(readConversion('5 inch sang cm')?.group).toBe(0)
    expect(readConversion('100°F')?.group).toBe(7)
  })
})
