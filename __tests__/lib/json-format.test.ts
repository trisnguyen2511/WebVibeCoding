import {
  byteSize, errorSpot, expandEmbedded, formatBytes, formatJson, jsonStats, JsonSyntaxError, parseJson, printJson, tokenText, tryParseJson, tryPrintJson,
} from '@/lib/json-format'

const accepts = (text: string) => tryParseJson(text).ok
const nativeAccepts = (text: string) => { try { JSON.parse(text); return true } catch { return false } }

/** Small generator with a fixed seed, so a failure can be replayed. */
function seeded(seed: number) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
}

describe('parseJson', () => {
  const VALID = [
    '{}', '[]', '0', '-0', '1.5e-3', '1E+2', '"a"', 'true', 'false', 'null', ' \t\r\n[ 1 , 2 ]\n', '{"a":{"b":[1,{"c":null}]}}',
    '"\\u00e9\\n\\t\\"\\\\\\/\\b\\f\\r"', '{"":1}', '{"a":1,"a":2}', '"Tiếng Việt có dấu 🇻🇳"', '[[[[[[]]]]]]', '1e400', '123456789012345678901234567890',
    '"\\ud83d"', '"\u2028\u2029"', '{"a" : [ ] , "b" : { } }',
  ]
  const INVALID = [
    '', ' ', '{', '}', '[', ']', '[1,]', '{"a":1,}', '{a:1}', "{'a':1}", '[1 2]', '{"a" 1}', '{"a":}', '{"a"}', '01', '1.', '.5', '+1', '-', '1e', '1e+', '0x10',
    'True', 'None', 'undefined', 'NaN', 'nul', 'truee', '"abc', '"a\nb"', '"a\tb"', '"\\x41"', '"\\u12g4"', '"\\', '[1] 2', '{} {}', '// c\n1', '/* c */ 1', '[,1]', '[1,,2]',
    '{"a":1 "b":2}', '{,}', '\ufeff{}', '\u00a0[]', '"a" "b"', '1 2', '-a', '[1.e2]', '{"a":1}}', '[[]', '{"a":[}', '\v1', '\f1',
  ]

  it.each(VALID)('accepts %j', (text) => {
    expect(nativeAccepts(text)).toBe(true)
    expect(accepts(text)).toBe(true)
  })

  it.each(INVALID)('refuses %j', (text) => {
    expect(nativeAccepts(text)).toBe(false)
    expect(accepts(text)).toBe(false)
  })

  it('gives the same verdict as JSON.parse on thousands of damaged documents', () => {
    const rand = seeded(20260628)
    const seeds = ['{"a":[1,2.5,-3e2,true,null,"x\\n\\u00e9"],"b":{"c":{}}, "d":[]}', '[{"id":1234567890123456789,"name":"Nguyễn Văn A"},{"id":2,"tags":["a","b"]}]', '"plain \\"string\\""', '-12.50e+3']
    const alphabet = '{}[],:"\\ \n\t0123456789.-+eEtrufalsn\'/*x'
    let checked = 0
    for (const seed of seeds) {
      for (let round = 0; round < 1500; round++) {
        let text = seed
        const edits = 1 + Math.floor(rand() * 3)
        for (let e = 0; e < edits; e++) {
          const at = Math.floor(rand() * (text.length + 1))
          const ch = alphabet[Math.floor(rand() * alphabet.length)]
          const kind = rand()
          text = kind < 0.4 ? text.slice(0, at) + text.slice(at + 1) : kind < 0.8 ? text.slice(0, at) + ch + text.slice(at) : text.slice(0, at) + ch + text.slice(at + 1)
        }
        if (accepts(text) !== nativeAccepts(text)) throw new Error(`verdicts differ on ${JSON.stringify(text)}`)
        checked++
      }
    }
    expect(checked).toBe(6000)
  })

  it('keeps tokens exactly as written', () => {
    const node = parseJson('{"id": 1234567890123456789, "v": 1.0, "s": "a\\u00e9"}')
    expect(node).toEqual({
      kind: 'object',
      keys: ['"id"', '"v"', '"s"'],
      values: [{ kind: 'number', raw: '1234567890123456789' }, { kind: 'number', raw: '1.0' }, { kind: 'string', raw: '"a\\u00e9"' }],
    })
    expect(tokenText('"a\\u00e9"')).toBe('aé')
    expect(tokenText('"plain"')).toBe('plain')
  })

  it('reads 100 000 levels of nesting without running out of stack', () => {
    const deep = '['.repeat(100_000) + ']'.repeat(100_000)
    const node = parseJson(deep)
    expect(jsonStats(node).depth).toBe(100_000)
    expect(printJson(node, 0)).toBe(deep)
  })
})

describe('error messages', () => {
  const error = (text: string) => {
    try { parseJson(text) } catch (e) { if (e instanceof JsonSyntaxError) return { message: e.message, at: e.offset } }
    throw new Error(`${text} was accepted`)
  }

  it('is a SyntaxError, as the browser throws', () => {
    expect(() => parseJson('{')).toThrow(SyntaxError)
  })

  it('says what is wrong in plain words, at the right place', () => {
    expect(error('[1,]')).toEqual({ message: 'Thừa dấu phẩy trước ]', at: 2 })
    expect(error('{"a":1,\n}')).toEqual({ message: 'Thừa dấu phẩy trước }', at: 6 })
    expect(error('{"a":1\n"b":2}')).toEqual({ message: 'Thiếu dấu phẩy (hoặc dấu }) trước chỗ này', at: 7 })
    expect(error('[1 2]')).toEqual({ message: 'Thiếu dấu phẩy (hoặc dấu ]) trước chỗ này', at: 3 })
    expect(error('{a:1}')).toEqual({ message: 'Tên khoá phải nằm trong nháy kép', at: 1 })
    expect(error("{'a':1}")).toEqual({ message: 'JSON dùng nháy kép " cho chuỗi, không dùng nháy đơn', at: 1 })
    expect(error('{"a" 1}')).toEqual({ message: 'Sau tên khoá phải là dấu : nhưng gặp `1`', at: 5 })
    expect(error('{"a":}')).toEqual({ message: 'Thiếu giá trị sau dấu :', at: 5 })
    expect(error('{"a":None}')).toEqual({ message: '`None` không phải JSON, viết là null', at: 5 })
    expect(error('[1] x')).toEqual({ message: 'Thừa nội dung sau khi JSON đã kết thúc', at: 4 })
    expect(error('// note\n{}')).toEqual({ message: 'JSON không cho phép chú thích', at: 0 })
    expect(error('{"a":"x\ny"}').message).toMatch(/xuống dòng/)
    expect(error('{"a":"x').at).toBe(5)
    expect(error('"\\x41"')).toEqual({ message: '\\x không phải ký tự thoát hợp lệ trong JSON', at: 1 })
    expect(error('[01]').message).toMatch(/^Số viết sai dạng/)
    expect(error('[@]')).toEqual({ message: 'Chỗ này cần một giá trị, nhưng gặp `@`', at: 1 })
  })

  it('points at the end of the text when the document is cut off', () => {
    expect(error('{"a":[1,2\n\n')).toEqual({ message: 'JSON bị cắt giữa chừng: thiếu ]}', at: 9 })
    expect(error('{"a":')).toEqual({ message: 'JSON bị cắt giữa chừng: thiếu giá trị', at: 5 })
    expect(error('{"a"')).toEqual({ message: 'JSON bị cắt giữa chừng: thiếu dấu : và giá trị sau tên khoá', at: 4 })
    expect(error('['.repeat(10)).message).toBe('JSON bị cắt giữa chừng: thiếu 10 dấu đóng ngoặc')
    expect(error('  \n ')).toEqual({ message: 'Chưa có nội dung JSON', at: 0 })
  })
})

describe('errorSpot', () => {
  it('gives line, column and the line itself', () => {
    const source = '{\n  "a": 1\n  "b": 2\n}'
    const spot = errorSpot(source, source.indexOf('"b"'))
    expect(spot).toEqual({ line: 3, column: 3, before: '  "a": 1', text: '  "b": 2', caret: 2, cutStart: false, cutEnd: false })
  })

  it('shows only the part around the error on a very long line', () => {
    const source = `[${'1,'.repeat(50_000)}x]`
    const at = source.indexOf('x')
    const spot = errorSpot(source, at)
    expect(spot.line).toBe(1)
    expect(spot.column).toBe(at + 1)
    expect(spot.text.length).toBeLessThanOrEqual(64)
    expect(spot.text[spot.caret]).toBe('x')
    expect(spot).toMatchObject({ before: null, cutStart: true, cutEnd: false })
  })

  it('keeps the caret under the right character when the line has tabs', () => {
    const spot = errorSpot('{\n\t\t"a": x\n}', 9)
    expect(spot.text[spot.caret]).toBe('x')
    expect(spot.text).not.toContain('\t')
  })

  it('handles an offset at or past the end', () => {
    expect(errorSpot('[1,', 3)).toMatchObject({ line: 1, column: 4, text: '[1,', caret: 3 })
    expect(errorSpot('', 10)).toMatchObject({ line: 1, column: 1, text: '', caret: 0 })
  })
})

describe('printJson', () => {
  it('matches JSON.stringify on ordinary documents', () => {
    const v = { a: [1, 2, { b: null, c: 'x' }], d: {}, e: [], f: 'Tiếng Việt', g: true }
    expect(formatJson(JSON.stringify(v))).toBe(JSON.stringify(v, null, 2))
    expect(formatJson(JSON.stringify(v), 4)).toBe(JSON.stringify(v, null, 4))
    expect(formatJson(JSON.stringify(v), 'tab')).toBe(JSON.stringify(v, null, '\t'))
    expect(formatJson(JSON.stringify(v, null, 4), 0)).toBe(JSON.stringify(v))
  })

  it('never touches big numbers, decimals or duplicate keys', () => {
    const text = '{"id":1234567890123456789,"v":1.0,"v":2e400,"n":-0.10}'
    expect(formatJson(text, 0)).toBe(text)
    expect(formatJson(text)).toContain('"id": 1234567890123456789')
  })

  it('sorts keys A→Z at every level, leaving arrays in order and values untouched', () => {
    const text = '{"b":1234567890123456789,"a":{"z":1.0,"y":[{"k":2,"c":1}]},"B":0}'
    expect(formatJson(text, 0, true)).toBe('{"B":0,"a":{"y":[{"c":1,"k":2}],"z":1.0},"b":1234567890123456789}')
  })

  it('refuses to indent a document so deep that the result would not fit in memory', () => {
    const deep = parseJson('['.repeat(20_000) + ']'.repeat(20_000))
    expect(() => printJson(deep, 2)).toThrow(RangeError)
    expect(tryPrintJson(deep, 2)).toBeNull()
    expect(tryPrintJson(deep, 0)).toHaveLength(40_000)
    expect(printJson(deep, 0)).toHaveLength(40_000)
    const fine = parseJson('['.repeat(2_000) + '1' + ']'.repeat(2_000))
    expect(printJson(fine, 2).length).toBeGreaterThan(4_000_000)
  })

  it('sorts by the key text, not by how it was escaped, and keeps duplicates in order', () => {
    expect(formatJson('{"\\u0062":1,"a":2,"a":3}', 0, true)).toBe('{"a":2,"a":3,"\\u0062":1}')
  })
})

describe('jsonStats', () => {
  it('counts what is inside', () => {
    expect(jsonStats(parseJson('{"a":[1,2,{"b":null}],"c":"x"}'))).toEqual({ objects: 2, arrays: 1, values: 4, keys: 3, depth: 3, bigNumbers: 0 })
    expect(jsonStats(parseJson('42'))).toEqual({ objects: 0, arrays: 0, values: 1, keys: 0, depth: 0, bigNumbers: 0 })
    expect(jsonStats(parseJson('[]'))).toEqual({ objects: 0, arrays: 1, values: 0, keys: 0, depth: 1, bigNumbers: 0 })
  })

  it('counts the whole numbers JavaScript would round', () => {
    expect(jsonStats(parseJson('{"id":1234567890123456789,"ids":[9007199254740993,12,"1234567890123456789"],"f":1234567890123456.789}')).bigNumbers).toBe(2)
  })
})

describe('sizes', () => {
  it('counts UTF-8 bytes', () => {
    for (const s of ['', 'abc', 'Tiếng Việt', '🇻🇳 emoji', '\ud83d']) expect(byteSize(s)).toBe(Buffer.byteLength(s, 'utf8'))
  })

  it('writes sizes the Vietnamese way', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1023)).toBe('1023 B')
    expect(formatBytes(1536)).toBe('1,5 KB')
    expect(formatBytes(250 * 1024)).toBe('250 KB')
    expect(formatBytes(1024 * 1024 * 1.25)).toBe('1,3 MB')
  })
})

describe('expandEmbedded', () => {
  const expand = (text: string) => { const r = expandEmbedded(parseJson(text)); return { text: printJson(r.node, 0), count: r.count } }

  it('opens JSON carried as a string, also several layers deep', () => {
    const inner = JSON.stringify({ id: 1, list: [1, 2] })
    expect(expand(JSON.stringify({ body: inner, n: 1 }))).toEqual({ text: '{"body":{"id":1,"list":[1,2]},"n":1}', count: 1 })
    expect(expand(JSON.stringify(inner))).toEqual({ text: inner, count: 1 })
    const twice = JSON.stringify({ a: JSON.stringify({ b: JSON.stringify([1]) }) })
    expect(expand(twice)).toEqual({ text: '{"a":{"b":[1]}}', count: 2 })
  })

  it('keeps big numbers inside the opened string', () => {
    expect(expand('{"body":"{\\"id\\":1234567890123456789}"}').text).toBe('{"body":{"id":1234567890123456789}}')
  })

  it('leaves ordinary strings alone', () => {
    const text = '{"a":"[INFO] started","b":"{not json}","c":"12","d":"true","e":"","f":" {\\"x\\":1}"}'
    const r = expand(text)
    expect(r.count).toBe(1)
    expect(r.text).toBe('{"a":"[INFO] started","b":"{not json}","c":"12","d":"true","e":"","f":{"x":1}}')
  })

  it('returns the same tree when there is nothing to open', () => {
    const node = parseJson('{"a":[1,"x"]}')
    expect(expandEmbedded(node)).toEqual({ node, count: 0 })
    expect(expandEmbedded(node).node).toBe(node)
  })
})
