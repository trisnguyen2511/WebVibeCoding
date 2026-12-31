/**
 * @jest-environment node
 */
import { createHmac } from 'crypto'
import { hmacAll, writeDigest } from '@/lib/hash'
import {
  DEFAULT_OPTIONS, PRESETS, SIGNATURE_FIELDS, buildRawString, compareBytes, encodeValue, findSignature, isPreset, matchSignature,
  parseJsonParams, parseLineParams, parseParams, parseQueryParams, signatureFields, splitKeys, utf8Length,
  type SignOptions, type SignParam, type SignRow,
} from '@/lib/sign-params'

const rows = (params: SignParam[]): SignRow[] => params.map((p) => ({ ...p, on: true }))
const opt = (o: Partial<SignOptions> = {}): SignOptions => ({ ...DEFAULT_OPTIONS, ...o })
const bytes = (s: string) => new TextEncoder().encode(s)

describe('parseJsonParams', () => {
  it('keeps the order written and unescapes strings', () => {
    expect(parseJsonParams('{"b":"2","a":"x\\ny","c":"\\u0110\\u1ed3ng \\"A\\""}')).toEqual([
      { key: 'b', value: '2' }, { key: 'a', value: 'x\ny' }, { key: 'c', value: 'Đồng "A"' },
    ])
  })
  it('keeps numbers exactly as written', () => {
    const p = parseJsonParams('{ "amount": 50000.00, "big": 12345678901234567890, "exp": 1e3, "neg": -0.50, "zero": 0 }')
    expect(p.map((x) => x.value)).toEqual(['50000.00', '12345678901234567890', '1e3', '-0.50', '0'])
  })
  it('writes booleans as words and null as an empty value', () => {
    expect(parseJsonParams('{"a":true,"b":false,"c":null}')).toEqual([{ key: 'a', value: 'true' }, { key: 'b', value: 'false' }, { key: 'c', value: '' }])
  })
  it('writes nested values compactly', () => {
    const p = parseJsonParams('{\n  "items": [ { "id": 1, "name": "Áo, {x}" }, 2 ],\n  "extra": { "a": { "b": "]}" } },\n  "after": "ok"\n}')
    expect(p).toEqual([
      { key: 'items', value: '[{"id":1,"name":"Áo, {x}"},2]' },
      { key: 'extra', value: '{"a":{"b":"]}"}}' },
      { key: 'after', value: 'ok' },
    ])
  })
  it('handles braces, commas, colons and escaped quotes inside strings', () => {
    expect(parseJsonParams('{"k,:}":"a\\"}, \\\\","n":1}')).toEqual([{ key: 'k,:}', value: 'a"}, \\' }, { key: 'n', value: '1' }])
  })
  it('reads an empty object and Vietnamese', () => {
    expect(parseJsonParams(' {} ')).toEqual([])
    expect(parseJsonParams('{"orderInfo":"Thanh toán đơn hàng 🧧"}')).toEqual([{ key: 'orderInfo', value: 'Thanh toán đơn hàng 🧧' }])
  })
  it('throws on anything that is not an object', () => {
    for (const bad of ['[1,2]', '"x"', '{"a":1', '{a:1}', '{"a":1,}', 'null']) expect(() => parseJsonParams(bad)).toThrow()
  })
  it('copes with a large body', () => {
    const body = JSON.stringify(Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, `v${i}`])))
    const p = parseJsonParams(body)
    expect(p).toHaveLength(5000)
    expect(p[4999]).toEqual({ key: 'k4999', value: 'v4999' })
  })
})

describe('parseQueryParams', () => {
  it('reads a plain query string, with or without the question mark', () => {
    expect(parseQueryParams('a=1&b=2')).toEqual([{ key: 'a', value: '1' }, { key: 'b', value: '2' }])
    expect(parseQueryParams('?a=1&b=2')).toEqual([{ key: 'a', value: '1' }, { key: 'b', value: '2' }])
  })
  it('takes the query out of a whole URL and drops the fragment', () => {
    expect(parseQueryParams('https://pay.example.vn/return?orderId=A1&amount=50000#done')).toEqual([{ key: 'orderId', value: 'A1' }, { key: 'amount', value: '50000' }])
    expect(parseQueryParams('https://pay.example.vn/return')).toEqual([])
  })
  it('keeps repeated keys, in order', () => {
    expect(parseQueryParams('id=3&id=1&x=&id=2')).toEqual([{ key: 'id', value: '3' }, { key: 'id', value: '1' }, { key: 'x', value: '' }, { key: 'id', value: '2' }])
  })
  it('decodes plus signs, percent-escapes and Vietnamese', () => {
    expect(parseQueryParams('info=Thanh+to%C3%A1n+%C4%91%C6%A1n+h%C3%A0ng&math=1%2B1%3D2&k%5B0%5D=v')).toEqual([
      { key: 'info', value: 'Thanh toán đơn hàng' }, { key: 'math', value: '1+1=2' }, { key: 'k[0]', value: 'v' },
    ])
  })
  it('keeps everything after the first equals sign, and keys without a value', () => {
    expect(parseQueryParams('sig=YWJj==&flag&=lost')).toEqual([{ key: 'sig', value: 'YWJj==' }, { key: 'flag', value: '' }, { key: '', value: 'lost' }])
  })
  it('leaves a broken escape as it is instead of failing', () => {
    expect(parseQueryParams('a=100%&b=%E0%A4%A')).toEqual([{ key: 'a', value: '100%' }, { key: 'b', value: '%E0%A4%A' }])
  })
  it('ignores empty pairs', () => {
    expect(parseQueryParams('&&a=1&&')).toEqual([{ key: 'a', value: '1' }])
    expect(parseQueryParams('')).toEqual([])
  })
})

describe('parseLineParams', () => {
  it('reads one pair per line exactly as written', () => {
    expect(parseLineParams('amount=50000\r\n\n  orderId = A 1\ninfo=a=b&c%20d\nflag\n=nokey')).toEqual([
      { key: 'amount', value: '50000' }, { key: 'orderId', value: ' A 1' }, { key: 'info', value: 'a=b&c%20d' }, { key: 'flag', value: '' },
    ])
  })
})

describe('parseParams', () => {
  it('recognises each kind of input', () => {
    expect(parseParams('  ').kind).toBe('empty')
    expect(parseParams(' {"a":1} ')).toEqual({ kind: 'json', params: [{ key: 'a', value: '1' }], error: '' })
    expect(parseParams('a=1&b=2').kind).toBe('query')
    expect(parseParams('https://x.vn/cb?a=1').params).toEqual([{ key: 'a', value: '1' }])
    expect(parseParams('a=1\nb=x+y')).toEqual({ kind: 'lines', params: [{ key: 'a', value: '1' }, { key: 'b', value: 'x+y' }], error: '' })
  })
  it('explains broken JSON instead of guessing', () => {
    expect(parseParams('{"a":1,').error).toMatch(/JSON chưa hợp lệ/)
    expect(parseParams('{"a":1,').params).toEqual([])
    expect(parseParams('[{"a":1}]').error).toMatch(/mảng/)
  })
})

describe('ordering', () => {
  const data = rows([{ key: 'b', value: '2' }, { key: 'a', value: '1' }, { key: 'C', value: '3' }, { key: 'a_b', value: '4' }, { key: 'aB', value: '5' }, { key: '1x', value: '6' }])
  it('keeps the order given', () => {
    expect(buildRawString(data, opt({ order: 'given' })).raw).toBe('b=2&a=1&C=3&a_b=4&aB=5&1x=6')
  })
  it('sorts by byte order: digits, capitals, underscore, small letters', () => {
    expect(buildRawString(data, opt({ order: 'sorted' })).raw).toBe('1x=6&C=3&a=1&aB=5&a_b=4&b=2')
    expect(buildRawString(data, opt({ order: 'sorted' })).used.map((p) => p.key)).toEqual([...data.map((r) => r.key)].sort())
  })
  it('sorts repeated keys without reordering them among themselves', () => {
    const rep = rows([{ key: 'id', value: '3' }, { key: 'a', value: 'x' }, { key: 'id', value: '1' }, { key: 'id', value: '2' }])
    expect(buildRawString(rep, opt({ order: 'sorted' })).raw).toBe('a=x&id=3&id=1&id=2')
  })
  it('compares UTF-8 bytes, not UTF-16 units', () => {
    // U+FF5E sorts after U+1F600 in UTF-16 but before it in UTF-8.
    expect(compareBytes('～', '😀')).toBeLessThan(0)
    expect('～' < '😀').toBe(false)
    expect(compareBytes('a', 'ab')).toBeLessThan(0)
    expect(compareBytes('đ', 'z')).toBeGreaterThan(0)
    expect(compareBytes('x', 'x')).toBe(0)
  })
  it('follows a custom order and reports what is missing or not mentioned', () => {
    const r = buildRawString(data, opt({ order: 'custom', customOrder: ' C, a ,nope, b ,C, missing2' }))
    expect(r.raw).toBe('C=3&a=1&b=2&C=3')
    expect(r.missing).toEqual(['nope', 'missing2'])
    expect(r.unlisted).toEqual(['a_b', 'aB', '1x'])
  })
  it('custom order is case-sensitive and empty means nothing to sign', () => {
    expect(buildRawString(data, opt({ order: 'custom', customOrder: 'c' }))).toMatchObject({ raw: '', missing: ['c'] })
    expect(buildRawString(data, opt({ order: 'custom', customOrder: ' , ' })).raw).toBe('')
    expect(splitKeys('a,, b ,')).toEqual(['a', 'b'])
  })
  it('custom order puts every repeat of a key together', () => {
    const rep = rows([{ key: 'id', value: '3' }, { key: 'a', value: 'x' }, { key: 'id', value: '1' }])
    expect(buildRawString(rep, opt({ order: 'custom', customOrder: 'id,a' })).raw).toBe('id=3&id=1&a=x')
  })
})

describe('choosing fields', () => {
  const data = rows([{ key: 'amount', value: '100' }, { key: 'Signature', value: 'abc' }, { key: 'note', value: '' }, { key: 'vnp_SecureHashType', value: 'HMACSHA512' }])
  it('leaves out excluded keys whatever their case', () => {
    expect(buildRawString(data, opt({ order: 'given', exclude: ['SIGNATURE', ' vnp_securehashtype '] })).raw).toBe('amount=100&note=')
    expect(buildRawString(data, opt({ order: 'given', exclude: [] })).raw).toBe('amount=100&Signature=abc&note=&vnp_SecureHashType=HMACSHA512')
  })
  it('skips empty values only when asked', () => {
    expect(buildRawString(data, opt({ order: 'given', exclude: ['signature'], skipEmpty: true })).raw).toBe('amount=100&vnp_SecureHashType=HMACSHA512')
    // A space is a value.
    expect(buildRawString(rows([{ key: 'a', value: ' ' }]), opt({ skipEmpty: true })).raw).toBe('a= ')
  })
  it('skips rows switched off and rows without a key', () => {
    const r: SignRow[] = [{ key: 'a', value: '1', on: true }, { key: 'b', value: '2', on: false }, { key: '', value: '3', on: true }]
    expect(buildRawString(r, opt()).raw).toBe('a=1')
    expect(buildRawString(r, opt({ order: 'custom', customOrder: 'b,a' }))).toMatchObject({ raw: 'a=1', missing: ['b'] })
  })
  it('finds the usual signature fields as the input spells them', () => {
    const params = [{ key: 'a', value: '1' }, { key: 'SIGN', value: 'x' }, { key: 'vnp_securehash', value: 'y' }, { key: 'Checksum', value: '' }, { key: 'SIGN', value: 'z' }, { key: 'signed', value: 'no' }]
    expect(signatureFields(params)).toEqual(['SIGN', 'vnp_securehash', 'Checksum'])
    expect(signatureFields([{ key: 'a', value: '1' }])).toEqual([])
    expect(SIGNATURE_FIELDS).toEqual(['signature', 'sign', 'vnp_SecureHash', 'vnp_SecureHashType', 'checksum', 'hash', 'mac'])
  })
  it('finds the signature value, never the field that only names the algorithm', () => {
    expect(findSignature([{ key: 'vnp_SecureHashType', value: 'HMACSHA512' }, { key: 'checksum', value: ' ' }, { key: 'vnp_SecureHash', value: 'abc' }])).toEqual({ key: 'vnp_SecureHash', value: 'abc' })
    expect(findSignature([{ key: 'vnp_SecureHashType', value: 'HMACSHA512' }, { key: 'a', value: '1' }])).toBeNull()
    expect(findSignature([])).toBeNull()
  })
})

describe('writing values', () => {
  const tricky = 'Thanh toán đơn #1 (50%) a+b=c&d ~!*\'/?'
  it('raw leaves the value alone', () => {
    expect(encodeValue(tricky, 'raw')).toBe(tricky)
  })
  it('url is encodeURIComponent', () => {
    expect(encodeValue(tricky, 'url')).toBe(encodeURIComponent(tricky))
    expect(encodeValue('a b', 'url')).toBe('a%20b')
  })
  it('form matches URLSearchParams: plus for spaces, and !\'()~ escaped', () => {
    for (const v of [tricky, 'a b', '', 'đồng 🧧', "-_.*!~'()", 'x%20y', 'https://a.vn/cb?x=1&y=2']) {
      expect(encodeValue(v, 'form')).toBe(new URLSearchParams({ k: v }).toString().slice(2))
    }
    expect(encodeValue('a b', 'form')).toBe('a+b')
  })
  it('does not throw on a lone surrogate', () => {
    expect(encodeValue('\ud83d', 'url')).toBe('\ud83d')
  })
  it('encodes values only, keys stay as they are', () => {
    const r = rows([{ key: 'return url', value: 'https://a.vn/cb?x=1 2' }])
    expect(buildRawString(r, opt({ encoding: 'url' })).raw).toBe('return url=https%3A%2F%2Fa.vn%2Fcb%3Fx%3D1%202')
    expect(buildRawString(r, opt({ encoding: 'form' })).raw).toBe('return url=https%3A%2F%2Fa.vn%2Fcb%3Fx%3D1+2')
  })
})

describe('separators and values only', () => {
  const data = rows([{ key: 'b', value: '2' }, { key: 'a', value: '1' }, { key: 'c', value: '' }])
  it('uses the separators given, empty ones too', () => {
    expect(buildRawString(data, opt({ order: 'given', pairSep: ':', fieldSep: ';' })).raw).toBe('b:2;a:1;c:')
    expect(buildRawString(data, opt({ order: 'given', pairSep: '', fieldSep: '' })).raw).toBe('b2a1c')
    expect(buildRawString(data, opt({ order: 'given', fieldSep: '\n' })).raw).toBe('b=2\na=1\nc=')
  })
  it('joins values alone', () => {
    expect(buildRawString(data, opt({ order: 'given', valuesOnly: true, fieldSep: '|' })).raw).toBe('2|1|')
    expect(buildRawString(data, opt({ order: 'sorted', valuesOnly: true, fieldSep: '' })).raw).toBe('12')
    expect(buildRawString(data, opt({ order: 'sorted', valuesOnly: true, fieldSep: '|', skipEmpty: true })).raw).toBe('1|2')
  })
  it('gives an empty string for an empty table', () => {
    expect(buildRawString([], opt())).toEqual({ raw: '', used: [], missing: [], unlisted: [] })
  })
})

describe('presets', () => {
  it('only set the controls they name', () => {
    expect(PRESETS.map((p) => p.label)).toEqual(['Sắp xếp A→Z, nối key=value&…', 'Giữ nguyên thứ tự'])
    const custom = opt({ order: 'custom', pairSep: ':', valuesOnly: true, skipEmpty: true, encoding: 'url', exclude: ['x'] })
    const next = { ...custom, ...PRESETS[1].set }
    expect(next).toMatchObject({ order: 'given', pairSep: '=', fieldSep: '&', valuesOnly: false, skipEmpty: true, encoding: 'url', exclude: ['x'] })
    expect(isPreset(next, 'given')).toBe(true)
    expect(isPreset(next, 'sorted')).toBe(false)
    expect(isPreset(DEFAULT_OPTIONS, 'sorted')).toBe(true)
    expect(isPreset(DEFAULT_OPTIONS, 'nope')).toBe(false)
  })
})

describe('end to end against Node crypto', () => {
  const SECRET = 'test-secret-Khoá#1'
  const node = (alg: string, raw: string, enc: 'hex' | 'base64' | 'base64url' = 'hex') => createHmac(alg, SECRET).update(raw, 'utf8').digest(enc)

  it('JSON body: sorted, signature left out, HMAC-SHA256 hex', async () => {
    const expectedRaw = 'amount=50000.00&extra={"items":[{"id":1,"name":"Áo dài"}]}&orderId=DH-2026-001&orderInfo=Thanh toán đơn hàng Tết'
    const signature = node('sha256', expectedRaw)
    const body = `{ "orderId": "DH-2026-001", "amount": 50000.00, "orderInfo": "Thanh toán đơn hàng Tết", "extra": { "items": [ { "id": 1, "name": "Áo dài" } ] }, "signature": "${signature}" }`
    const parsed = parseParams(body)
    expect(parsed.kind).toBe('json')
    const { raw } = buildRawString(rows(parsed.params), opt({ exclude: signatureFields(parsed.params) }))
    expect(raw).toBe(expectedRaw)
    const set = await hmacAll(bytes(SECRET), bytes(raw))
    expect(set.sha256).toBe(signature)
    expect(matchSignature(set, findSignature(parsed.params)?.value ?? '')).toEqual({ algorithm: 'sha256', format: 'hex' })
  })

  it('query string: sorted, form-encoded, HMAC-SHA512 written in capitals', async () => {
    const expectedRaw = 'vnp_Amount=1000000&vnp_OrderInfo=Thanh+toan+don+hang+%2312&vnp_ReturnUrl=https%3A%2F%2Fshop.example.vn%2Fcb%3Fa%3D1&vnp_TxnRef=12'
    const signature = node('sha512', expectedRaw).toUpperCase()
    const url = `https://pay.example.vn/pay?vnp_TxnRef=12&vnp_Amount=1000000&vnp_OrderInfo=Thanh+toan+don+hang+%2312&vnp_ReturnUrl=https%3A%2F%2Fshop.example.vn%2Fcb%3Fa%3D1&vnp_SecureHashType=HMACSHA512&vnp_SecureHash=${signature}`
    const parsed = parseParams(url)
    expect(signatureFields(parsed.params)).toEqual(['vnp_SecureHashType', 'vnp_SecureHash'])
    const { raw } = buildRawString(rows(parsed.params), opt({ exclude: signatureFields(parsed.params), encoding: 'form' }))
    expect(raw).toBe(expectedRaw)
    const set = await hmacAll(bytes(SECRET), bytes(raw))
    expect(matchSignature(set, findSignature(parsed.params)?.value ?? '')).toEqual({ algorithm: 'sha512', format: 'HEX' })
  })

  it('values only joined with a bar, Base64 signature', async () => {
    const parsed = parseParams('merchant=M01\norder=A1\namount=120000\nmac=x')
    const { raw } = buildRawString(rows(parsed.params), opt({ order: 'custom', customOrder: 'merchant,amount,order', valuesOnly: true, fieldSep: '|' }))
    expect(raw).toBe('M01|120000|A1')
    const set = await hmacAll(bytes(SECRET), bytes(raw))
    expect(writeDigest(set.sha256, 'base64')).toBe(node('sha256', raw, 'base64'))
    expect(matchSignature(set, node('sha256', raw, 'base64'))).toEqual({ algorithm: 'sha256', format: 'base64' })
    expect(matchSignature(set, node('sha1', raw, 'base64url'))).toEqual({ algorithm: 'sha1', format: 'base64' })
    expect(matchSignature(set, node('md5', raw))).toEqual({ algorithm: 'md5', format: 'hex' })
  })

  it('a different order does not match', async () => {
    const params = parseQueryParams('b=2&a=1')
    const signature = node('sha256', 'a=1&b=2')
    const given = await hmacAll(bytes(SECRET), bytes(buildRawString(rows(params), opt({ order: 'given' })).raw))
    const sorted = await hmacAll(bytes(SECRET), bytes(buildRawString(rows(params), opt({ order: 'sorted' })).raw))
    expect(matchSignature(given, signature)).toBeNull()
    expect(matchSignature(sorted, signature)).toEqual({ algorithm: 'sha256', format: 'hex' })
    expect(matchSignature(sorted, '')).toBeNull()
    expect(matchSignature(sorted, ` ${signature.slice(0, 32)}\n${signature.slice(32)} `)).toEqual({ algorithm: 'sha256', format: 'hex' })
  })

  it('counts bytes, not characters', () => {
    expect(utf8Length('')).toBe(0)
    expect(utf8Length('đơn 🧧')).toBe(Buffer.byteLength('đơn 🧧'))
  })
})
