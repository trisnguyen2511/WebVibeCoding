/** @jest-environment node */
import { createHmac } from 'crypto'
import { HS_ALGORITHMS, algKind, fromBase64Url, readJwt, readObject, relative, samplePayload, signJwt, span, splitJwt, toBase64Url, verifyJwt, withExpiry } from '@/lib/jwt'

const b64 = (o: unknown) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o), 'utf8').toString('base64url')
const make = (claims: unknown, header: unknown = { alg: 'HS256', typ: 'JWT' }, sig = 'c2ln') => `${b64(header)}.${b64(claims)}.${sig}`
const NOW = Date.UTC(2026, 11, 30, 3, 0, 0)
const sec = (ms: number) => Math.floor(ms / 1000)
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000

describe('span and relative', () => {
  it('uses the largest unit that fits, rounding down, never zero', () => {
    expect(span(0)).toBe('1 giây')
    expect(span(59_999)).toBe('59 giây')
    expect(span(MIN)).toBe('1 phút')
    expect(span(12 * MIN + 59_000)).toBe('12 phút')
    expect(span(HOUR - 1)).toBe('59 phút')
    expect(span(3 * HOUR + 59 * MIN)).toBe('3 giờ')
    expect(span(DAY)).toBe('1 ngày')
    expect(span(29 * DAY)).toBe('29 ngày')
    expect(span(45 * DAY)).toBe('1 tháng')
    expect(span(400 * DAY)).toBe('1 năm')
    expect(span(-3 * HOUR)).toBe('3 giờ')
  })
  it('says past and future differently', () => {
    expect(relative(NOW - 3 * HOUR, NOW)).toBe('3 giờ trước')
    expect(relative(NOW + 12 * MIN, NOW)).toBe('còn 12 phút')
    expect(relative(NOW, NOW)).toBe('ngay lúc này')
  })
})

describe('readJwt', () => {
  it('pretty-prints header and payload, Vietnamese included', () => {
    const jwt = readJwt(make({ sub: '42', name: 'Nguyễn Văn Án 🎉', roles: ['admin'], nested: { a: 1 } }), NOW)
    expect(jwt.header).toBe('{\n  "alg": "HS256",\n  "typ": "JWT"\n}')
    expect(JSON.parse(jwt.payload)).toEqual({ sub: '42', name: 'Nguyễn Văn Án 🎉', roles: ['admin'], nested: { a: 1 } })
    expect(jwt.payload).toContain('\n  "name": "Nguyễn Văn Án 🎉"')
    expect(jwt.alg).toBe('HS256')
    expect(jwt.unsigned).toBe(false)
  })

  it('reports an expired token with how long ago', () => {
    const jwt = readJwt(make({ iat: sec(NOW - 5 * HOUR), exp: sec(NOW - 3 * HOUR) }), NOW)
    expect(jwt.status).toBe('expired')
    expect(jwt.summary).toBe('Đã hết hạn 3 giờ trước')
    expect(jwt.times).toEqual([{ claim: 'iat', label: 'Cấp lúc', at: NOW - 5 * HOUR }, { claim: 'exp', label: 'Hết hạn lúc', at: NOW - 3 * HOUR }])
  })

  it('reports a live token with how long is left', () => {
    const jwt = readJwt(make({ exp: sec(NOW + 12 * MIN) }), NOW)
    expect([jwt.status, jwt.summary]).toEqual(['valid', 'Còn hạn, còn 12 phút'])
  })

  it('treats the exact expiry second as expired', () => {
    expect(readJwt(make({ exp: sec(NOW) }), NOW).status).toBe('expired')
    expect(readJwt(make({ exp: sec(NOW) + 1 }), NOW).status).toBe('valid')
  })

  it('reports a token that is not valid yet, and one with no expiry', () => {
    expect(readJwt(make({ nbf: sec(NOW + 2 * DAY), exp: sec(NOW + 3 * DAY) }), NOW)).toMatchObject({ status: 'not-yet', summary: 'Chưa có hiệu lực, còn 2 ngày nữa' })
    expect(readJwt(make({ sub: 'x' }), NOW)).toMatchObject({ status: 'no-expiry', summary: 'Không ghi ngày hết hạn', times: [] })
    expect(readJwt(make({ nbf: sec(NOW + DAY), exp: sec(NOW - DAY) }), NOW).status).toBe('expired')
  })

  it('reads times written in milliseconds and ignores ones that are not numbers', () => {
    expect(readJwt(make({ exp: NOW + HOUR }), NOW)).toMatchObject({ status: 'valid', times: [{ claim: 'exp', at: NOW + HOUR }] })
    for (const exp of ['1798599600', null, -5, 0, {}, [1], true]) expect(readJwt(make({ exp }), NOW)).toMatchObject({ status: 'no-expiry', times: [] })
  })

  it('accepts a pasted Authorization header and wrapped lines', () => {
    const token = make({ exp: sec(NOW + HOUR) })
    expect(readJwt(`Bearer ${token}`, NOW).status).toBe('valid')
    expect(readJwt(`  bearer   ${token.slice(0, 20)}\n${token.slice(20)}  `, NOW).status).toBe('valid')
  })

  it('flags tokens without a signature', () => {
    expect(readJwt(make({ a: 1 }, { alg: 'none' }, ''), NOW)).toMatchObject({ alg: 'none', unsigned: true })
    expect(readJwt(make({ a: 1 }, { alg: 'None' }), NOW).unsigned).toBe(true)
    expect(readJwt(make({ a: 1 }, { typ: 'JWT' }), NOW)).toMatchObject({ alg: '', unsigned: false })
  })

  it('explains what is wrong with something that is not a token', () => {
    expect(() => readJwt('abc', NOW)).toThrow('Không phải JWT: token phải có 3 phần ngăn bằng dấu chấm, chuỗi này có 1.')
    expect(() => readJwt('a.b.c.d', NOW)).toThrow('chuỗi này có 4')
    expect(() => readJwt('!!!.e30.x', NOW)).toThrow('phần đầu (header) không đọc được')
    expect(() => readJwt(`${b64({ alg: 'x' })}.${b64('not json')}.x`, NOW)).toThrow('phần giữa (payload) không đọc được')
    expect(() => readJwt(`${b64({ alg: 'x' })}.${b64([1, 2])}.x`, NOW)).toThrow('payload')
    expect(() => readJwt(`${b64('"text"')}.${b64({})}.x`, NOW)).toThrow('header')
    expect(() => readJwt(`${b64({})}.${Buffer.from([0xff, 0xfe]).toString('base64url')}.x`, NOW)).toThrow('payload')
    expect(() => readJwt('', NOW)).toThrow('Không phải JWT')
  })

  it('handles a very large payload', () => {
    const big = readJwt(make({ data: 'đ'.repeat(200_000) }), NOW)
    expect(big.payload.length).toBeGreaterThan(200_000)
  })
})

// ── Signatures ────────────────────────────────────────────────

const enc = (s: string) => new TextEncoder().encode(s)
const NODE_HASH = { HS256: 'sha256', HS384: 'sha384', HS512: 'sha512' } as const
/** A token made by Node alone, nothing from the library under test. */
const nodeToken = (alg: keyof typeof NODE_HASH, claims: unknown, secret: string | Buffer, header: Record<string, unknown> = { typ: 'JWT' }) => {
  const body = `${b64({ alg, ...header })}.${b64(claims)}`
  return `${body}.${createHmac(NODE_HASH[alg], secret).update(body).digest('base64url')}`
}
const flip = (text: string, at: number) => text.slice(0, at) + (text[at] === 'A' ? 'B' : 'A') + text.slice(at + 1)

describe('base64url', () => {
  it('round-trips every length and matches Node', () => {
    for (let len = 0; len <= 70; len++) {
      const bytes = Uint8Array.from({ length: len }, (_, i) => (i * 37 + len * 11 + 250) & 0xff)
      const text = toBase64Url(bytes)
      expect(text).toBe(Buffer.from(bytes).toString('base64url'))
      expect(text).not.toMatch(/[+/=]/)
      expect(Array.from(fromBase64Url(text) ?? [])).toEqual(Array.from(bytes))
    }
  })
  it('uses - and _ where Base64 has + and /', () => {
    expect(toBase64Url(Uint8Array.from([0xfb, 0xff, 0xbf]))).toBe('-_-_')
    expect(Array.from(fromBase64Url('-_-_') ?? [])).toEqual([0xfb, 0xff, 0xbf])
  })
  it('refuses what a JWT part must not contain', () => {
    for (const bad of ['a+b/', 'YQ==', 'a b', 'YQ\n', 'A', 'AAAAA', 'đ', 'YR']) expect([bad, fromBase64Url(bad)]).toEqual([bad, null])
    expect(Array.from(fromBase64Url('') ?? [1])).toEqual([])
    expect(Array.from(fromBase64Url('YQ') ?? [])).toEqual([97])
  })
})

describe('algKind', () => {
  it('sorts algorithms into what can be checked here and what cannot', () => {
    expect(HS_ALGORITHMS.map(algKind)).toEqual(['hmac', 'hmac', 'hmac'])
    expect(['none', 'None', 'NONE'].map(algKind)).toEqual(['none', 'none', 'none'])
    expect(['RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512', 'PS256', 'PS512', 'EdDSA', 'ES256K'].map(algKind)).toEqual(Array(10).fill('public-key'))
    expect(['', 'hs256', 'HS128', 'A128KW', 'RS1', 'xRS256'].map(algKind)).toEqual(Array(6).fill('unknown'))
  })
})

describe('verifyJwt', () => {
  const SECRET = 'bí-mật-của-tôi-2026'
  const claims = { sub: '42', name: 'Nguyễn Thị Ánh 🧧', exp: sec(NOW + HOUR) }

  it('accepts tokens signed by Node in every HMAC algorithm', async () => {
    for (const alg of HS_ALGORITHMS) expect([alg, await verifyJwt(nodeToken(alg, claims, SECRET), enc(SECRET))]).toEqual([alg, true])
  })

  it('verifies the RFC 7515 A.1 example exactly as published', async () => {
    // The header and payload of this token contain line breaks and spaces; they must be signed as received.
    const token = 'eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const key = fromBase64Url('AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow')
    expect(key).not.toBeNull()
    expect(await verifyJwt(token, key ?? new Uint8Array(1))).toBe(true)
    expect(JSON.parse(readJwt(token, NOW).payload)).toEqual({ iss: 'joe', exp: 1300819380, 'http://example.com/is_root': true })
    expect(readJwt(token, NOW).status).toBe('expired')
  })

  it('rejects a wrong secret', async () => {
    const token = nodeToken('HS256', claims, SECRET)
    expect(await verifyJwt(token, enc(SECRET + ' '))).toBe(false)
    expect(await verifyJwt(token, enc(SECRET.toUpperCase()))).toBe(false)
    expect(await verifyJwt(token, enc('x'))).toBe(false)
  })

  it('rejects a tampered payload, header or signature', async () => {
    const token = nodeToken('HS256', claims, SECRET)
    const [h, p, s] = token.split('.')
    const forged = b64({ ...claims, sub: '1', role: 'admin' })
    expect(await verifyJwt(`${h}.${forged}.${s}`, enc(SECRET))).toBe(false)
    expect(await verifyJwt(`${b64({ alg: 'HS256', typ: 'JWT', kid: 'x' })}.${p}.${s}`, enc(SECRET))).toBe(false)
    for (let i = 0; i < s.length; i++) expect([i, await verifyJwt(`${h}.${p}.${flip(s, i)}`, enc(SECRET))]).toEqual([i, false])
    expect(await verifyJwt(`${h}.${p}.${s.slice(0, -2)}`, enc(SECRET))).toBe(false)
    expect(await verifyJwt(`${h}.${p}.`, enc(SECRET))).toBe(false)
    expect(await verifyJwt(`${h}.${p}.${s}=`, enc(SECRET))).toBe(false)
    expect(await verifyJwt(`${h}.${p}.!!!`, enc(SECRET))).toBe(false)
  })

  it('does not accept one algorithm\'s signature under another', async () => {
    const [, p, s] = nodeToken('HS256', claims, SECRET).split('.')
    expect(await verifyJwt(`${b64({ alg: 'HS512', typ: 'JWT' })}.${p}.${s}`, enc(SECRET))).toBe(false)
  })

  it('signs the parts as received, so re-encoding the same JSON differently still verifies only with its own signature', async () => {
    const spaced = `${b64('{ "alg" : "HS256" }')}.${b64('{ "sub" : "42" }')}`
    const token = `${spaced}.${createHmac('sha256', SECRET).update(spaced).digest('base64url')}`
    expect(await verifyJwt(token, enc(SECRET))).toBe(true)
    const compact = `${b64({ alg: 'HS256' })}.${b64({ sub: '42' })}.${token.split('.')[2]}`
    expect(await verifyJwt(compact, enc(SECRET))).toBe(false)
  })

  it('accepts a pasted Authorization header, wrapped lines and a binary secret', async () => {
    const secret = Buffer.from('00ff10807f', 'hex')
    const token = nodeToken('HS384', claims, secret)
    expect(await verifyJwt(`Bearer ${token.slice(0, 30)}\n${token.slice(30)}  `, new Uint8Array(secret))).toBe(true)
  })

  it('throws, with a message to show, for what it cannot check', async () => {
    const rs = `${b64({ alg: 'RS256' })}.${b64(claims)}.c2ln`
    await expect(verifyJwt(rs, enc(SECRET))).rejects.toThrow('Chỉ kiểm tra được HS256, HS384, HS512; token này ghi alg: RS256.')
    await expect(verifyJwt(make(claims, { alg: 'none' }, ''), enc(SECRET))).rejects.toThrow('alg: none')
    await expect(verifyJwt(make(claims, { typ: 'JWT' }), enc(SECRET))).rejects.toThrow('không rõ thuật toán')
    await expect(verifyJwt('abc', enc(SECRET))).rejects.toThrow('Không phải JWT')
    await expect(verifyJwt('a.b.c.d', enc(SECRET))).rejects.toThrow('Không phải JWT')
    await expect(verifyJwt('!!!.e30.x', enc(SECRET))).rejects.toThrow('header')
    await expect(verifyJwt(nodeToken('HS256', claims, SECRET), new Uint8Array(0))).rejects.toThrow('Chưa có khoá bí mật')
  })

  it('splitJwt tidies the same way readJwt does', () => {
    expect(splitJwt(' Bearer a.b.c\n')).toEqual(['a', 'b', 'c'])
    expect(splitJwt('a.b.')).toEqual(['a', 'b', ''])
    expect(splitJwt('a.b')).toBeNull()
    expect(splitJwt('')).toBeNull()
  })
})

describe('signJwt', () => {
  const SECRET = 'khoá thử 🔑'
  const payload = { sub: 'user-1', name: 'Trần Thị Bích Ngọc', note: 'đã thanh toán 50.000 ₫ 🧧', exp: sec(NOW + HOUR) }

  it('produces exactly what Node produces, in every algorithm', async () => {
    for (const alg of HS_ALGORITHMS) {
      const token = await signJwt({ alg: 'whatever', typ: 'JWT' }, payload, enc(SECRET), alg)
      expect(token).toBe(nodeToken(alg, payload, SECRET))
      const [h, p, s] = token.split('.')
      expect(JSON.parse(Buffer.from(h, 'base64url').toString('utf8'))).toEqual({ alg, typ: 'JWT' })
      expect(JSON.parse(Buffer.from(p, 'base64url').toString('utf8'))).toEqual(payload)
      expect(s).toBe(createHmac(NODE_HASH[alg], SECRET).update(`${h}.${p}`).digest('base64url'))
      expect(await verifyJwt(token, enc(SECRET))).toBe(true)
      expect(await verifyJwt(token, enc('khác'))).toBe(false)
    }
  })

  it('keeps non-ASCII claims readable after a round trip', async () => {
    const token = await signJwt({ typ: 'JWT' }, payload, enc(SECRET), 'HS256')
    const jwt = readJwt(token, NOW)
    expect(JSON.parse(jwt.payload)).toEqual(payload)
    expect(jwt).toMatchObject({ alg: 'HS256', unsigned: false, status: 'valid' })
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/)
  })

  it('adds alg when the header has none and keeps the other header fields', async () => {
    const token = await signJwt({ kid: 'key-7' }, {}, enc(SECRET), 'HS512')
    expect(JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString())).toEqual({ kid: 'key-7', alg: 'HS512' })
    expect(token.split('.')[2]).toHaveLength(86)
  })

  it('refuses an empty secret', async () => {
    await expect(signJwt({}, {}, new Uint8Array(0), 'HS256')).rejects.toThrow('Chưa có khoá bí mật')
  })
})

describe('editing helpers', () => {
  it('readObject explains what is wrong', () => {
    expect(readObject('{"a":1}', 'Payload')).toEqual({ a: 1 })
    expect(() => readObject('{a:1}', 'Payload')).toThrow('Payload chưa phải JSON hợp lệ.')
    expect(() => readObject('', 'Header')).toThrow('Header chưa phải JSON hợp lệ.')
    for (const bad of ['[1]', '"x"', 'null', '3']) expect(() => readObject(bad, 'Header')).toThrow('Header phải là một object')
  })
  it('withExpiry sets iat and exp in seconds and keeps the other claims', () => {
    const out = JSON.parse(withExpiry('{"sub":"1","exp":5,"name":"Ánh"}', 300, NOW + 999))
    expect(out).toEqual({ sub: '1', exp: sec(NOW) + 300, name: 'Ánh', iat: sec(NOW) })
    expect(JSON.parse(withExpiry('  ', 86_400, NOW))).toEqual({ iat: sec(NOW), exp: sec(NOW) + 86_400 })
    expect(() => withExpiry('{oops', 300, NOW)).toThrow('Payload chưa phải JSON hợp lệ.')
    expect(readJwt(make(JSON.parse(withExpiry('{}', 300, NOW))), NOW).summary).toBe('Còn hạn, còn 5 phút')
  })
  it('the sample payload is a live token for an hour', () => {
    const sample = JSON.parse(samplePayload(NOW))
    expect(sample).toMatchObject({ sub: 'user-123', iat: sec(NOW), exp: sec(NOW) + 3600 })
    expect(readJwt(make(sample), NOW).status).toBe('valid')
  })
})
