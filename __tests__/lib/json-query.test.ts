import { parseJson, printJson } from '@/lib/json-format'
import { findTables, formatPath, parsePath, PathError, resultNode, runQuery, suggestSteps } from '@/lib/json-query'

const DOC = parseJson(`{
  "data": {
    "items": [
      {"id": 1234567890123456789, "name": "Áo thun", "tags": ["a", "b"], "price": 1.50},
      {"id": 2, "name": "Quần", "tags": [], "price": 2},
      {"id": 3, "name": null}
    ],
    "total": 3,
    "a b": {"x.y": true, "0": "zero", "": "empty", "say \\"hi\\"": 1},
    "họ_tên": "Nguyễn Văn A"
  },
  "dup": 1, "dup": 2,
  "*": "star"
}`)

/** The result printed on one line, or the error message. */
function q(path: string, doc = DOC): string {
  const r = runQuery(doc, parsePath(path))
  return r.ok ? printJson(resultNode(r), 0) : `! ${r.message}`
}

describe('parsePath', () => {
  it('reads names, indexes, wildcards and quoted keys', () => {
    expect(parsePath('data.items[0].id')).toEqual([{ kind: 'key', key: 'data' }, { kind: 'key', key: 'items' }, { kind: 'index', index: 0 }, { kind: 'key', key: 'id' }])
    expect(parsePath('$.a[*].b.*[-1]')).toEqual([{ kind: 'key', key: 'a' }, { kind: 'all' }, { kind: 'key', key: 'b' }, { kind: 'all' }, { kind: 'index', index: -1 }])
    expect(parsePath(`["a b"]['x.y'][ "q\\"" ]`)).toEqual([{ kind: 'key', key: 'a b' }, { kind: 'key', key: 'x.y' }, { kind: 'key', key: 'q"' }])
    expect(parsePath('')).toEqual([])
    expect(parsePath('  $  ')).toEqual([])
    expect(parsePath('[0]')).toEqual([{ kind: 'index', index: 0 }])
    expect(parsePath('*.id')).toEqual([{ kind: 'all' }, { kind: 'key', key: 'id' }])
    expect(parsePath('họ_tên.user-id.$ref')).toEqual([{ kind: 'key', key: 'họ_tên' }, { kind: 'key', key: 'user-id' }, { kind: 'key', key: '$ref' }])
  })

  it('says where a path stops making sense', () => {
    const at = (text: string) => { try { parsePath(text) } catch (e) { if (e instanceof PathError) return [e.at, e.message] } return null }
    expect(at('data.')).toEqual([5, 'Thiếu tên khoá sau dấu chấm'])
    expect(at('data..x')?.[0]).toBe(5)
    expect(at('data[0')).toEqual([6, 'Thiếu dấu ] đóng ngoặc'])
    expect(at('data[abc]')).toEqual([5, 'Trong ngoặc vuông là số thứ tự, dấu * hoặc tên khoá trong nháy'])
    expect(at('data["abc]')).toEqual([5, 'Chuỗi trong ngoặc vuông chưa đóng nháy'])
    expect(at('a b')).toEqual([2, 'Chỗ này cần dấu chấm hoặc ngoặc vuông, không phải `b`'])
    expect(at('a]')?.[0]).toBe(1)
    expect(at('a["\\x"]')?.[1]).toBe('Chuỗi trong ngoặc vuông có ký tự thoát sai')
  })
})

describe('runQuery', () => {
  it('walks keys and indexes, keeping numbers as written', () => {
    expect(q('data.items[0].id')).toBe('1234567890123456789')
    expect(q('data.items[0].price')).toBe('1.50')
    expect(q('data.total')).toBe('3')
    expect(q('$.data.items[1].name')).toBe('"Quần"')
    expect(q('data.họ_tên')).toBe('"Nguyễn Văn A"')
    expect(q('')).toBe(printJson(DOC, 0))
  })

  it('counts negative indexes from the end and takes items.0 as an index', () => {
    expect(q('data.items[-1].id')).toBe('3')
    expect(q('data.items[-3].id')).toBe('1234567890123456789')
    expect(q('data.items.1.id')).toBe('2')
    expect(q('data.items.-1.id')).toBe('3')
  })

  it('reaches keys with spaces, dots, quotes, digits or nothing in them', () => {
    expect(q('data["a b"]["x.y"]')).toBe('true')
    expect(q(`data['a b']['x.y']`)).toBe('true')
    expect(q('data["a b"].0')).toBe('"zero"')
    expect(q('data["a b"][""]')).toBe('"empty"')
    expect(q('data["a b"]["say \\"hi\\""]')).toBe('1')
    expect(q('["*"]')).toBe('"star"')
  })

  it('takes the last of several equal keys, as JSON.parse does', () => {
    expect(q('dup')).toBe('2')
  })

  it('returns a list for a wildcard, skipping items where the rest is missing', () => {
    expect(q('data.items[*].id')).toBe('[1234567890123456789,2,3]')
    expect(q('data.items.*.name')).toBe('["Áo thun","Quần",null]')
    expect(q('data.items[*].tags')).toBe('[["a","b"],[]]')
    expect(q('data.items[*].tags[*]')).toBe('["a","b"]')
    expect(q('data.items[*].tags[0]')).toBe('["a"]')
    expect(q('data.items[*].nope')).toBe('[]')
    expect(q('data.total[*]')).toBe('[]')
    expect(q('data["a b"].*')).toBe('[true,"zero","empty",1]')
    expect(q('*.total')).toBe('[3]')
  })

  it('explains what is missing and where', () => {
    expect(q('data.nope')).toBe('! `data` không có khoá "nope"')
    expect(q('nope.x')).toBe('! Gốc không có khoá "nope"')
    expect(q('data.items[3]')).toBe('! `data.items` chỉ có 3 phần tử')
    expect(q('data.items[-4]')).toBe('! `data.items` chỉ có 3 phần tử')
    expect(q('data.items.name')).toBe('! `data.items` là mảng, cần số thứ tự hoặc [*] thay vì "name"')
    expect(q('data.total.x')).toBe('! `data.total` là số, không có khoá bên trong')
    expect(q('data.total[0]')).toBe('! `data.total` là số, không phải mảng')
    expect(q('data.items[2].name.x')).toBe('! `data.items[2].name` là null, không có khoá bên trong')
    expect(q('data["a b"].zz')).toBe('! `data["a b"]` không có khoá "zz"')
  })

  it('works on a document that is a lone value or a list', () => {
    expect(q('', parseJson('42'))).toBe('42')
    expect(q('[1]', parseJson('[1,2,3]'))).toBe('2')
    expect(q('[*]', parseJson('[]'))).toBe('[]')
    expect(q('a', parseJson('"text"'))).toBe('! Gốc là chuỗi, không có khoá bên trong')
  })
})

describe('formatPath', () => {
  it('writes paths the way people type them', () => {
    expect(formatPath([])).toBe('')
    expect(formatPath(['data', 'items', 0, 'id'])).toBe('data.items[0].id')
    expect(formatPath([0, 'a'])).toBe('[0].a')
    expect(formatPath(['a b', 'x.y', '', '0', '$x', '*', 'say "hi"', '-1'])).toBe('["a b"]["x.y"][""]["0"]["$x"]["*"]["say \\"hi\\""]["-1"]')
    expect(formatPath(['họ_tên', 'user-id', 'a*b'])).toBe('họ_tên.user-id.a*b')
  })

  it('always gives a path that leads back to the same node', () => {
    const paths: (string | number)[][] = [['data', 'items', 0, 'tags', 1], ['data', 'a b', 'x.y'], ['data', 'a b', '0'], ['data', 'a b', ''], ['data', 'a b', 'say "hi"'], ['*'], ['data', 'họ_tên']]
    for (const steps of paths) {
      const viaPath = runQuery(DOC, parsePath(formatPath(steps)))
      const direct = runQuery(DOC, steps.map((s) => (typeof s === 'number' ? { kind: 'index' as const, index: s } : { kind: 'key' as const, key: s })))
      expect(viaPath.ok && direct.ok && viaPath.nodes[0] === direct.nodes[0]).toBe(true)
    }
  })
})

describe('suggestSteps', () => {
  const labels = (text: string) => suggestSteps(DOC, text).map((s) => s.label)
  const paths = (text: string) => suggestSteps(DOC, text).map((s) => s.path)

  it('offers the keys at the start', () => {
    expect(labels('')).toEqual(['.data', '.dup', '["*"]'])
    expect(paths('')).toEqual(['data', 'dup', '["*"]'])
  })

  it('offers what is under the path typed so far', () => {
    expect(paths('data')).toEqual(['data.items', 'data.total', 'data["a b"]', 'data.họ_tên'])
    expect(paths('data.')).toEqual(paths('data'))
    expect(paths('data.items')).toEqual(['data.items[*]', 'data.items[0]', 'data.items[-1]'])
    expect(paths('data.items[')).toEqual(paths('data.items'))
    expect(paths('data.items[*]')).toEqual(['data.items[*].id', 'data.items[*].name', 'data.items[*].tags', 'data.items[*].price'])
  })

  it('completes a half-typed key, whatever the case', () => {
    expect(paths('data.IT')).toEqual(['data.items'])
    expect(paths('da')).toEqual(['data'])
    expect(paths('data.items[0].n')).toEqual(['data.items[0].name'])
  })

  it('has nothing to offer on a value, a wrong path or a broken one', () => {
    expect(paths('data.total')).toEqual([])
    expect(paths('nope.x')).toEqual([])
    expect(paths('data[[')).toEqual([])
  })
})

describe('findTables', () => {
  it('finds the lists of objects, biggest first', () => {
    const doc = parseJson('{"meta":{"page":1},"data":{"items":[{"a":1},{"a":2}],"logs":[{"m":1},{"m":2},{"m":3}],"tags":["x"]},"wrap":[{"rows":[{"r":1}]}]}')
    expect(findTables(doc)).toEqual([{ path: 'data.logs', rows: 3 }, { path: 'data.items', rows: 2 }, { path: 'wrap', rows: 1 }])
    expect(findTables(parseJson('[{"a":1}]'))).toEqual([{ path: '', rows: 1 }])
    expect(findTables(parseJson('{"a":[1,2],"b":"x"}'))).toEqual([])
  })
})
