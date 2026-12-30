import { isUnsafeInteger, parseJson, type JsonContainer } from '@/lib/json-format'
import { epochDate, findMatch, flattenTree, foldText, rowPath, searchTree, type TreeRow, type TreeView } from '@/lib/json-tree'

const DOC = parseJson(`{
  "data": {
    "items": [
      {"id": 1234567890123456789, "name": "Nguyễn Văn A"},
      {"id": 2, "name": "Trần Thị B", "tags": ["vip", "new"]}
    ],
    "total": 2
  },
  "status": "OK"
}`)

const view = (over: Partial<TreeView> = {}): TreeView => ({ isOpen: () => true, pageOf: () => 100, search: null, maxRows: 1000, ...over })
/** Rows as short text: indentation, label, and the token of plain values. */
const draw = (rows: TreeRow[]) => rows.map((r) => '  '.repeat(r.depth) + (r.kind === 'more' ? `(+${r.hidden})` : `${r.label ?? '$'}${'raw' in r.node ? `=${r.node.raw}` : r.open ? '' : ' …'}`))

describe('foldText', () => {
  it('drops case and Vietnamese accents without changing the length', () => {
    expect(foldText('Nguyễn Văn Đạt')).toBe('nguyen van dat')
    expect(foldText('ĐƯỜNG số 5 — Ổ CỨNG')).toBe('duong so 5 — o cung')
    expect(foldText('ABC xyz 123')).toBe('abc xyz 123')
    for (const s of ['Trần Thị Bé 🎉', 'İstanbul ß ﬁ', '\ud83d lone', '']) expect(foldText(s)).toHaveLength(s.length)
  })

  it('finds text whatever the accents', () => {
    expect(findMatch('Khách hàng Nguyễn', foldText('nguyen'))).toEqual([11, 17])
    expect(findMatch('abc', foldText('x'))).toBeNull()
    expect(findMatch('abc', '')).toBeNull()
  })
})

describe('flattenTree', () => {
  it('lists every node when everything is open', () => {
    expect(draw(flattenTree(DOC, view()).rows)).toEqual([
      '$',
      '  data',
      '    items',
      '      0',
      '        id=1234567890123456789',
      '        name="Nguyễn Văn A"',
      '      1',
      '        id=2',
      '        name="Trần Thị B"',
      '        tags',
      '          0="vip"',
      '          1="new"',
      '    total=2',
      '  status="OK"',
    ])
  })

  it('lists only what is open', () => {
    expect(draw(flattenTree(DOC, view({ isOpen: (_, depth) => depth < 1 })).rows)).toEqual(['$', '  data …', '  status="OK"'])
    expect(draw(flattenTree(DOC, view({ isOpen: () => false })).rows)).toEqual(['$ …'])
  })

  it('pages long lists and tells how much is left', () => {
    const doc = parseJson(JSON.stringify({ list: Array.from({ length: 250 }, (_, i) => i), after: 'x' }))
    const { rows } = flattenTree(doc, view())
    expect(rows).toHaveLength(2 + 100 + 1 + 1)
    expect(rows[102]).toMatchObject({ kind: 'more', hidden: 150, depth: 2 })
    expect(draw(rows).slice(-2)).toEqual(['    (+150)', '  after="x"'])
    const list = (doc as JsonContainer & { kind: 'object' }).values[0] as JsonContainer
    const wider = flattenTree(doc, view({ pageOf: (node) => (node === list ? 250 : 100) })).rows
    expect(wider).toHaveLength(2 + 250 + 1)
  })

  it('stops at the ceiling and says so', () => {
    const doc = parseJson(JSON.stringify(Array.from({ length: 50 }, () => Array.from({ length: 50 }, () => [1, 2, 3]))))
    const r = flattenTree(doc, view({ maxRows: 300 }))
    expect(r.cut).toBe(true)
    expect(r.rows.length).toBeLessThanOrEqual(301)
    expect(flattenTree(doc, view({ maxRows: 100_000 })).cut).toBe(false)
  })

  it('gives the path to any row', () => {
    const { rows } = flattenTree(DOC, view())
    expect(rowPath(rows, 0)).toEqual([])
    expect(rowPath(rows, 4)).toEqual(['data', 'items', 0, 'id'])
    expect(rowPath(rows, 11)).toEqual(['data', 'items', 1, 'tags', 1])
    expect(rowPath(rows, 13)).toEqual(['status'])
  })

  it('walks 5 000 levels without running out of stack', () => {
    const deep = parseJson('['.repeat(5000) + '1' + ']'.repeat(5000))
    const { rows } = flattenTree(deep, view({ maxRows: 10_000 }))
    expect(rows).toHaveLength(5001)
    expect(rowPath(rows, 5000)).toHaveLength(5000)
  })
})

describe('searchTree', () => {
  const found = (text: string) => { const s = searchTree(DOC, text); return s ? draw(flattenTree(DOC, view({ search: s, isOpen: (node) => s.within.has(node) })).rows) : null }

  it('has nothing to do without text', () => {
    expect(searchTree(DOC, '')).toBeNull()
    expect(searchTree(DOC, '   ')).toBeNull()
  })

  it('keeps only the branches that lead to a matching key or value', () => {
    expect(found('tran')).toEqual(['$', '  data', '    items', '      1', '        name="Trần Thị B"'])
    expect(found('TOTAL')).toEqual(['$', '  data', '    total=2'])
    expect(found('123456789')).toEqual(['$', '  data', '    items', '      0', '        id=1234567890123456789'])
    expect(found('name')).toEqual(['$', '  data', '    items', '      0', '        name="Nguyễn Văn A"', '      1', '        name="Trần Thị B"'])
  })

  it('counts the hits', () => {
    expect(searchTree(DOC, 'name')?.hits.size).toBe(2)
    expect(searchTree(DOC, 'i')?.hits.size).toBe(5) // items, id, id, "Trần Thị B", "vip"
    expect(searchTree(DOC, 'zzz')?.hits.size).toBe(0)
  })

  it('shows nothing when nothing matches', () => {
    expect(found('zzz')).toEqual([])
  })

  it('shows everything under a matching key once it is opened', () => {
    const s = searchTree(DOC, 'tags')
    if (!s) throw new Error('no search')
    const rows = flattenTree(DOC, view({ search: s, isOpen: () => true })).rows
    expect(draw(rows).slice(-3)).toEqual(['        tags', '          0="vip"', '          1="new"'])
  })

  it('matches a document that is one value', () => {
    const doc = parseJson('"Xin chào"')
    expect(searchTree(doc, 'chao')?.hits.has(doc)).toBe(true)
    expect(searchTree(doc, 'x')?.hits.size).toBe(1)
  })

  it('pages the matches of a long list', () => {
    const doc = parseJson(JSON.stringify(Array.from({ length: 500 }, (_, i) => (i % 2 ? 'odd' : 'even'))))
    const s = searchTree(doc, 'odd')
    if (!s) throw new Error('no search')
    const { rows } = flattenTree(doc, view({ search: s }))
    expect(rows).toHaveLength(1 + 100 + 1)
    expect(rows[101]).toMatchObject({ kind: 'more', hidden: 150 })
  })
})

describe('reading numbers', () => {
  it('knows which whole numbers JavaScript would round', () => {
    expect(isUnsafeInteger('1234567890123456789')).toBe(true)
    expect(isUnsafeInteger('-9007199254740993')).toBe(true)
    expect(isUnsafeInteger('9007199254740992')).toBe(false) // even: still exact
    expect(isUnsafeInteger('9007199254740991')).toBe(false)
    expect(isUnsafeInteger('1000000000000000000')).toBe(false) // exact as a double
    expect(isUnsafeInteger('123')).toBe(false)
    expect(isUnsafeInteger('1.5')).toBe(false)
    expect(isUnsafeInteger('9'.repeat(400))).toBe(true)
  })

  it('reads plausible Unix timestamps, in seconds or milliseconds', () => {
    expect(epochDate('1714557600')?.toISOString()).toBe('2024-05-01T10:00:00.000Z')
    expect(epochDate('1714557600123')?.toISOString()).toBe('2024-05-01T10:00:00.123Z')
    expect(epochDate('0123456789')).toBeNull() // 1973: more likely an ID
    expect(epochDate('9999999999')).toBeNull()
    expect(epochDate('12345')).toBeNull()
    expect(epochDate('1714557600.5')).toBeNull()
    expect(epochDate('-1714557600')).toBeNull()
  })
})
