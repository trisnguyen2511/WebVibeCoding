/** @jest-environment node */
import { readJwt, relative, span } from '@/lib/jwt'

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
