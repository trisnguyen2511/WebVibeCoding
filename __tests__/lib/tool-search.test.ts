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

describe('freshTag', () => {
  const { freshTag } = jest.requireActual<typeof import('@/lib/tool-search')>('@/lib/tool-search')
  const at = (day: string) => Date.parse(`${day}T05:00:00Z`)

  it('announces a new tool or an upgrade for two weeks, then goes quiet', () => {
    expect(freshTag({ added: '2026-12-30' }, at('2026-12-30'))).toBe('Mới')
    expect(freshTag({ updated: '2026-12-30' }, at('2027-01-12'))).toBe('Nâng cấp')
    expect(freshTag({ updated: '2026-12-30' }, at('2027-01-13'))).toBeNull()
    expect(freshTag({ added: '2026-12-01', updated: '2026-12-30' }, at('2026-12-31'))).toBe('Nâng cấp')
    expect(freshTag({ added: '2026-12-30', updated: '2026-12-30' }, at('2026-12-31'))).toBe('Mới')
  })

  it('stays quiet without a date, with a bad one, or before the day comes', () => {
    expect(freshTag({}, at('2026-12-30'))).toBeNull()
    expect(freshTag({ updated: 'soon' }, at('2026-12-30'))).toBeNull()
    expect(freshTag({ updated: '2027-06-01' }, at('2026-12-30'))).toBeNull()
    // A device a few hours behind the release day still sees it.
    expect(freshTag({ updated: '2026-12-30' }, Date.parse('2026-12-29T18:00:00Z'))).toBe('Nâng cấp')
  })

  it('only real dates are written in the registry', () => {
    const { tools } = jest.requireActual<typeof import('@/lib/tools-registry')>('@/lib/tools-registry')
    for (const t of tools) for (const day of [t.added, t.updated]) if (day !== undefined) expect([t.slug, /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day))]).toEqual([t.slug, true])
  })
})
