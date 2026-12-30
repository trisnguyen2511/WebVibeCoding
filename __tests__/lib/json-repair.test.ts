import { fixLabel, repairJson, type FixKind } from '@/lib/json-repair'

/** The repaired document as a JS value plus the kinds of fixes, for short assertions. */
function fixed(source: string): { value: unknown; kinds: FixKind[] } {
  const r = repairJson(source)
  if (!r) throw new Error(`no repair for ${source}`)
  return { value: JSON.parse(r.text), kinds: r.fixes.map((f) => f.kind) }
}
const count = (source: string, kind: FixKind) => repairJson(source)?.fixes.find((f) => f.kind === kind)?.count

describe('repairJson', () => {
  it('has nothing to do on valid JSON or on nothing', () => {
    for (const ok of ['{"a":1}', '[]', '"x"', ' 12 ', '', '   \n']) expect(repairJson(ok)).toBeNull()
  })

  it('removes trailing and doubled commas', () => {
    expect(fixed('{"a":1,"b":[1,2,],}')).toEqual({ value: { a: 1, b: [1, 2] }, kinds: ['trailing-comma'] })
    expect(count('{"a":1,"b":[1,2,],}', 'trailing-comma')).toBe(2)
    expect(fixed('[1,,2]').value).toEqual([1, 2])
    expect(fixed('[,1]').value).toEqual([1])
  })

  it('turns single-quoted strings into double-quoted ones', () => {
    expect(fixed(`{'a': 'x', 'b': 'say "hi"', 'c': 'it\\'s'}`)).toEqual({ value: { a: 'x', b: 'say "hi"', c: "it's" }, kinds: ['single-quote'] })
    expect(count(`{'a': 'x'}`, 'single-quote')).toBe(2)
  })

  it('quotes bare keys, also Vietnamese, dashed and numeric ones', () => {
    expect(fixed('{a: 1, $b_2: 2, họ_tên: "A", content-type: "x", 404: "nf"}')).toEqual({
      value: { a: 1, $b_2: 2, 'họ_tên': 'A', 'content-type': 'x', 404: 'nf' },
      kinds: ['unquoted-key'],
    })
  })

  it('drops // and /* */ comments but never touches the same characters inside a string', () => {
    const source = `{
      // where to call
      "url": "https://example.com/a//b", /* keep */
      "note": "not /* a comment */ here", // done
      "path": "C:\\\\temp\\\\x"
    }`
    expect(fixed(source)).toEqual({
      value: { url: 'https://example.com/a//b', note: 'not /* a comment */ here', path: 'C:\\temp\\x' },
      kinds: ['comment'],
    })
    expect(count(source, 'comment')).toBe(3)
  })

  it('reads Python and JS literals', () => {
    expect(fixed('{"a": True, "b": False, "c": None, "d": undefined, "e": NaN, "f": -Infinity, "g": true}')).toEqual({
      value: { a: true, b: false, c: null, d: null, e: null, f: null, g: true },
      kinds: ['literal'],
    })
    expect(count('[True, None, null, false]', 'literal')).toBe(2)
  })

  it('does not take words inside strings for literals', () => {
    expect(fixed(`{'a': "None, True // undefined"}`).value).toEqual({ a: 'None, True // undefined' })
  })

  it('reads a whole Python dict / JS object as people paste them', () => {
    expect(fixed(`{'id': 12, 'ok': True, 'items': [{'n': None,},], }`).value).toEqual({ id: 12, ok: true, items: [{ n: null }] })
    expect(fixed('{name: "A", list: [1, 2, 3,], nested: {on: true}}').value).toEqual({ name: 'A', list: [1, 2, 3], nested: { on: true } })
  })

  it('unwraps escaped JSON from a log line', () => {
    expect(fixed('{\\"a\\":1,\\"b\\":\\"x\\"}')).toEqual({ value: { a: 1, b: 'x' }, kinds: ['escaped'] })
    expect(fixed('{\\"msg\\":\\"line1\\\\nline2\\",\\"q\\":\\"say \\\\\\"hi\\\\\\"\\"}').value).toEqual({ msg: 'line1\nline2', q: 'say "hi"' })
    // Pretty-printed, then escaped as a whole.
    expect(fixed('{\\n  \\"a\\": [1, 2]\\n}').value).toEqual({ a: [1, 2] })
    // Escaped twice.
    expect(fixed('{\\\\\\"a\\\\\\":1}').value).toEqual({ a: 1 })
  })

  it('prefers the reading that keeps more of the text', () => {
    // Escapes that belong to a string of an otherwise fixable document stay as they are.
    expect(fixed(`{'msg': "say \\"hi\\"", }`)).toEqual({ value: { msg: 'say "hi"' }, kinds: ['trailing-comma', 'single-quote'] })
    expect(fixed('log: [1] {\\"a\\":[2,3]}').value).toEqual({ a: [2, 3] })
  })

  it('opens JSON pasted with its shell quotes', () => {
    expect(fixed(`'{"a":1}'`)).toEqual({ value: { a: 1 }, kinds: ['wrapped', 'single-quote'] })
  })

  it('cuts the log prefix and whatever follows the JSON', () => {
    const line = '2024-05-01T10:00:00.123Z INFO [payment-service] [traceId=ab12] Response body: {"code":"00","data":{"id":1234567890123456789}} (took 12ms)'
    const r = repairJson(line)
    expect(r?.fixes.map((f) => f.kind)).toEqual(['junk'])
    expect(r?.text).toBe('{\n  "code": "00",\n  "data": {\n    "id": 1234567890123456789\n  }\n}')
    expect(fixed('var x = {"a":1};').value).toEqual({ a: 1 })
    expect(fixed('callback([1,2,3]);').value).toEqual([1, 2, 3])
    expect(fixed('{"a":1};')).toEqual({ value: { a: 1 }, kinds: ['junk'] })
    expect(fixed("curl -X POST https://x.test/pay -d '{\"amount\": 1000}'").value).toEqual({ amount: 1000 })
  })

  it('skips brackets that belong to the log prefix', () => {
    expect(fixed('[main] [2024-05-01 10:00:00] [12:30] {"a":1}').value).toEqual({ a: 1 })
    expect(fixed('[12345] {"a":1,"b":2}').value).toEqual({ a: 1, b: 2 })
    expect(fixed('handler() {} got {"a":1}').value).toEqual({ a: 1 })
  })

  it('does not pass a fragment from inside a broken document for the whole document', () => {
    expect(repairJson('{"a": {"b": 1}, "c": oops what}')).toBeNull()
  })

  it('joins several JSON documents (one per line) into an array', () => {
    expect(fixed('{"a":1}\n{"a":2}\n{"a":3}\n')).toEqual({ value: [{ a: 1 }, { a: 2 }, { a: 3 }], kinds: ['joined'] })
    expect(count('{"a":1}\n{"a":2}\n{"a":3}\n', 'joined')).toBe(3)
    expect(fixed('{"a":1},{"a":2}').value).toEqual([{ a: 1 }, { a: 2 }])
  })

  it('closes what a cut-off response left open', () => {
    expect(fixed('{"a":[1,2,{"b":"hel')).toEqual({ value: { a: [1, 2, { b: 'hel' }] }, kinds: ['unclosed'] })
    expect(count('{"a":[1,2,{"b":"hel', 'unclosed')).toBe(4)
    expect(fixed('{"a":1,"b":').value).toEqual({ a: 1, b: null })
    expect(fixed('{"a":1,"b"').value).toEqual({ a: 1, b: null })
    expect(fixed('[1,2,').value).toEqual([1, 2])
    expect(fixed('{"a":"x\\u00').value).toEqual({ a: 'x' })
    expect(fixed('{"a":"x\\').value).toEqual({ a: 'x' })
    expect(fixed('{"a":[1,2}').value).toEqual({ a: [1, 2] })
  })

  it('adds the commas someone forgot', () => {
    expect(fixed('{"a":1 "b":2\n"c":[1 2 "x"]}')).toEqual({ value: { a: 1, b: 2, c: [1, 2, 'x'] }, kinds: ['missing-comma'] })
    expect(count('{"a":1 "b":2\n"c":[1 2 "x"]}', 'missing-comma')).toBe(4)
  })

  it('fixes curly quotes from chat apps and documents', () => {
    expect(fixed('{“name”: “Nguyễn Văn A”, ‘k’: ‘v’}')).toEqual({ value: { name: 'Nguyễn Văn A', k: 'v' }, kinds: ['smart-quote'] })
  })

  it('escapes line breaks and tabs found inside strings', () => {
    expect(fixed('{"a":"line 1\nline 2\tend"}')).toEqual({ value: { a: 'line 1\nline 2\tend' }, kinds: ['string'] })
    expect(fixed('["\\x41\\q", "\\u00e9"]').value).toEqual(['Aq', 'é'])
  })

  it('normalises numbers without changing their value', () => {
    expect(fixed('[.5, 5., +1, -.25, 0x1F, 1.50, 1e5, 12345678901234567890]')).toEqual({ value: [0.5, 5, 1, -0.25, 31, 1.5, 1e5, 12345678901234567890], kinds: ['number'] })
    expect(repairJson('[+12345678901234567890, 1.0]')?.text).toBe('[\n  12345678901234567890,\n  1.0\n]')
  })

  it('keeps every digit of a number that starts with 0 by making it a string', () => {
    expect(fixed('{"code": 007, "x": 0.5, "y": 00.5}').value).toEqual({ code: '007', x: 0.5, y: 0.5 })
  })

  it('ignores odd whitespace such as a BOM or non-breaking spaces', () => {
    expect(fixed('\ufeff{"a":\u00a01}')).toEqual({ value: { a: 1 }, kinds: ['space'] })
  })

  it('keeps Vietnamese text, emoji and escapes inside strings byte for byte', () => {
    const tricky = { 'tên': 'Trần Thị Bé 🎉', url: 'http://a.b/c?d=//e', quote: 'He said "ờ" \\ ok', tab: 'a\tb', comma: 'x,}],y' }
    const source = JSON.stringify(tricky).replace(/}$/, ',}')
    expect(fixed(source).value).toEqual(tricky)
  })

  it('handles everything at once', () => {
    const source = `INFO 12:00 body= {
      // order
      id: 0012, 'customer': {name: “Lê Văn C”, vip: True, note: None,},
      items: [{sku: 'A-1' qty: 2}, {sku: 'B-2', qty: .5},],
      total: 1234567890123456789`
    const r = fixed(source)
    expect(r.value).toEqual({ id: '0012', customer: { name: 'Lê Văn C', vip: true, note: null }, items: [{ sku: 'A-1', qty: 2 }, { sku: 'B-2', qty: 0.5 }], total: 1234567890123456789 })
    expect(r.kinds).toEqual(['junk', 'comment', 'unclosed', 'trailing-comma', 'missing-comma', 'unquoted-key', 'single-quote', 'smart-quote', 'literal', 'number'])
    expect(repairJson(source)?.text).toContain('"total": 1234567890123456789')
  })

  it('gives up on text that is not JSON-like instead of inventing something', () => {
    for (const bad of ['hello world', 'a: 1', '{"a": hello}', '{a b}', '<xml><a>1</a></xml>', '{"a": "it"s"}', 'status=OK', 'Map {} and Set []', '{"a": 2024-05-01}']) {
      expect(repairJson(bad)).toBeNull()
    }
  })

  it('always returns valid JSON, whatever is thrown at it', () => {
    let s = 7
    const rand = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
    const base = `{a: 1, 'b': [True, None, .5,], "c": "x//y", /* c */ d: {e: "f"} // z\n}`
    const alphabet = `{}[],:"'\\ \n/*01.-+eTN“”x`
    let repaired = 0
    for (let round = 0; round < 3000; round++) {
      let text = base
      for (let e = 0; e < 1 + Math.floor(rand() * 4); e++) {
        const at = Math.floor(rand() * (text.length + 1))
        text = rand() < 0.5 ? text.slice(0, at) + text.slice(at + 1) : text.slice(0, at) + alphabet[Math.floor(rand() * alphabet.length)] + text.slice(at)
      }
      const r = repairJson(text)
      if (!r) continue
      repaired++
      expect(() => JSON.parse(r.text)).not.toThrow()
      expect(r.fixes.length).toBeGreaterThan(0)
    }
    expect(repaired).toBeGreaterThan(1000)
  })

  it('repairs a deeply nested document and a large one in reasonable time', () => {
    const deep = '{a:'.repeat(200) + '1' + '}'.repeat(200)
    expect(repairJson(deep)?.fixes).toEqual([{ kind: 'unquoted-key', count: 200 }])
    expect(repairJson('['.repeat(5000))).toBeNull() // too deep to be a real payload: refused, not crashed

    const rows = Array.from({ length: 8000 }, (_, i) => `{id: ${i}, 'name': 'Khách hàng ${i}', tags: ['a', 'b',], url: "https://x.test//p/${i}"},`).join('\n')
    const started = Date.now()
    const r = repairJson(`[\n${rows}\n]`)
    expect(Date.now() - started).toBeLessThan(3000)
    expect((JSON.parse(r?.text ?? 'null') as unknown[]).length).toBe(8000)

    // Broken beyond repair near the end: must not re-read the document once per bracket.
    const hopeless = `[\n${rows}\n oops what]`
    const began = Date.now()
    expect(repairJson(hopeless)).toBeNull()
    expect(Date.now() - began).toBeLessThan(3000)
  })
})

describe('fixLabel', () => {
  it('describes every fix for the person reading it', () => {
    expect(fixLabel({ kind: 'trailing-comma', count: 2 })).toBe('Bỏ 2 dấu phẩy thừa')
    expect(fixLabel({ kind: 'joined', count: 3 })).toBe('Gộp 3 JSON đứng liền nhau thành một mảng')
    expect(fixLabel({ kind: 'junk', count: 1 })).toBe('Bỏ phần chữ thừa trước và sau JSON')
    expect(fixLabel({ kind: 'unquoted-key', count: 1500 })).toBe('Thêm nháy kép cho 1.500 tên khoá')
    const kinds: FixKind[] = ['escaped', 'wrapped', 'junk', 'joined', 'comment', 'trailing-comma', 'missing-comma', 'single-quote', 'smart-quote', 'unquoted-key', 'literal', 'number', 'string', 'unclosed', 'space']
    for (const kind of kinds) expect(fixLabel({ kind, count: 4 }).length).toBeGreaterThan(5)
  })
})
