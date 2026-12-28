import { NESTED_ITEMS, TOOL_ITEMS, normalizeText, rankBy, searchItems } from '@/lib/tool-search'
import { getPinned, togglePinned } from '@/lib/pinned-tools'

const ALL = [...TOOL_ITEMS, ...NESTED_ITEMS]
const names = (q: string) => searchItems(ALL, q).map((i) => i.name)

describe('tool search', () => {
  it('ignores Vietnamese accents both ways', () => {
    expect(normalizeText('Đồ Hoạ Xì Dách')).toBe('do hoa xi dach')
    expect(names('xi dach')[0]).toBe('Xì Dách')
    expect(names('ma sói')[0]).toBe('Ma Sói')
  })

  it('finds English-named tools by Vietnamese keywords', () => {
    expect(names('may tinh')).toContain('Calculator')
    expect(names('nén ảnh')).toContain('Image Tools')
  })

  it('needs every word and puts name matches first', () => {
    expect(names('json')[0]).toBe('JSON Tools')
    expect(names('json zzz')).toEqual([])
    expect(searchItems(ALL, '   ')).toEqual(ALL)
  })

  it('has unique keys and links', () => {
    expect(new Set(ALL.map((i) => i.key)).size).toBe(ALL.length)
    expect(new Set(ALL.map((i) => i.href)).size).toBe(ALL.length)
  })

  it('ranks listed keys first and keeps the rest in order', () => {
    const ranked = rankBy(TOOL_ITEMS, ['hash', 'calculator'])
    expect(ranked.slice(0, 3).map((i) => i.key)).toEqual(['hash', 'calculator', 'color-picker'])
    expect(ranked).toHaveLength(TOOL_ITEMS.length)
  })
})

describe('pinned tools', () => {
  beforeEach(() => localStorage.clear())
  it('toggles and survives bad storage', () => {
    expect(togglePinned('hash')).toEqual(['hash'])
    expect(togglePinned('timeline')).toEqual(['hash', 'timeline'])
    expect(togglePinned('hash')).toEqual(['timeline'])
    localStorage.setItem('wv-pinned-tools', '{oops')
    expect(getPinned()).toEqual([])
  })
})
