/** @jest-environment node */
import { buildUrl, parseUrl, readable } from '@/lib/url-parts'

describe('parseUrl', () => {
  it('splits a payment link into origin, path, decoded parameters and hash', () => {
    expect(parseUrl('https://pay.example.vn:8443/v2/thanh%20to%C3%A1n?amount=100000&desc=Thanh%20to%C3%A1n+%C4%91%C6%A1n+%23123&returnUrl=https%3A%2F%2Fshop.vn%2Fok%3Fid%3D1#k%E1%BA%BFt-qu%E1%BA%A3')).toEqual({
      origin: 'https://pay.example.vn:8443',
      path: '/v2/thanh%20to%C3%A1n',
      params: [{ key: 'amount', value: '100000' }, { key: 'desc', value: 'Thanh toán đơn #123' }, { key: 'returnUrl', value: 'https://shop.vn/ok?id=1' }],
      hash: 'k%E1%BA%BFt-qu%E1%BA%A3',
    })
    expect(readable('/v2/thanh%20to%C3%A1n')).toBe('/v2/thanh toán')
    expect(readable('k%E1%BA%BFt-qu%E1%BA%A3')).toBe('kết-quả')
    expect(readable('/a%zz')).toBe('/a%zz')
  })
  it('keeps order, duplicates, empty values and keys without a value', () => {
    expect(parseUrl('http://x.vn/?b=2&a=1&b=3&empty=&flag&=novalue').params).toEqual([
      { key: 'b', value: '2' }, { key: 'a', value: '1' }, { key: 'b', value: '3' }, { key: 'empty', value: '' }, { key: 'flag', value: '' }, { key: '', value: 'novalue' },
    ])
  })
  it('reads a bare query string, with or without ? and a path', () => {
    expect(parseUrl('a=1&b=hai%20ba')).toEqual({ origin: '', path: '', params: [{ key: 'a', value: '1' }, { key: 'b', value: 'hai ba' }], hash: '' })
    expect(parseUrl('?a=1').params).toEqual([{ key: 'a', value: '1' }])
    expect(parseUrl('/api/pay?a=1#top')).toEqual({ origin: '', path: '/api/pay', params: [{ key: 'a', value: '1' }], hash: 'top' })
    expect(parseUrl('example.com/path')).toEqual({ origin: '', path: 'example.com/path', params: [], hash: '' })
  })
  it('keeps user info, and other schemes', () => {
    expect(parseUrl('https://an:secret@example.com/a').origin).toBe('https://an:secret@example.com')
    expect(parseUrl('myapp://open/screen?id=5')).toMatchObject({ origin: 'myapp://open', path: '/screen', params: [{ key: 'id', value: '5' }] })
  })
  it('does not crash on broken percent signs', () => {
    expect(parseUrl('https://x.vn/a%zz?b=100%&c=%E1%BB').params).toEqual([{ key: 'b', value: '100%' }, { key: 'c', value: '\ufffd' }])
    expect(parseUrl('https://x.vn/a%zz?b=1').path).toBe('/a%zz')
  })
  it('explains what it cannot read', () => {
    expect(() => parseUrl('')).toThrow('Chưa có gì để phân tích.')
    expect(() => parseUrl('   ')).toThrow('Chưa có gì')
    expect(() => parseUrl('xin chào các bạn')).toThrow('có dấu cách')
    expect(() => parseUrl('hello')).toThrow('Không thấy URL hay tham số nào')
    expect(() => parseUrl('https://')).toThrow('Không đọc được URL này')
    expect(() => parseUrl('http://exa mple.com')).toThrow()
  })
})

describe('buildUrl', () => {
  it('gives back an address that parses to the same parts', () => {
    for (const url of [
      'https://pay.example.vn:8443/v2/thanh%20to%C3%A1n?amount=100000&desc=Thanh%20to%C3%A1n%20%C4%91%C6%A1n%20%23123&returnUrl=https%3A%2F%2Fshop.vn%2Fok%3Fid%3D1#k%E1%BA%BFt-qu%E1%BA%A3',
      'http://x.vn/?b=2&a=1&b=3&empty=&=novalue', 'https://example.com', 'https://example.com/', 'a=1&b=hai%20ba', '/api/pay?a=1#top', 'myapp://open/screen?id=5', 'https://x.vn/?q=%F0%9F%98%80%20%26%20%3D%20%2B',
    ]) {
      const parts = parseUrl(url)
      expect(parseUrl(buildUrl(parts))).toEqual(parts)
    }
  })
  it('encodes edited values, spaces as %20, and leaves the rest of the address untouched', () => {
    const parts = parseUrl('https://x.vn/a%2Fb/%C4%91%C6%A1n?a=1#m%E1%BB%A5c')
    parts.params[0].value = 'Tiền & phí = 100% + thuế'
    parts.params.push({ key: 'ghi chú', value: 'a b' }, { key: '', value: '' })
    expect(buildUrl(parts)).toBe('https://x.vn/a%2Fb/%C4%91%C6%A1n?a=Ti%E1%BB%81n%20%26%20ph%C3%AD%20%3D%20100%25%20%2B%20thu%E1%BA%BF&ghi%20ch%C3%BA=a%20b&=#m%E1%BB%A5c')
    expect(parseUrl(buildUrl(parts))).toEqual(parts)
  })
  it('keeps a typed space, ? or # from breaking the path', () => {
    expect(buildUrl({ origin: 'https://x.vn', path: '/thanh toán/đơn #1?', params: [{ key: 'a', value: '1' }], hash: 'mục 2' })).toBe('https://x.vn/thanh%20toán/đơn%20%231%3F?a=1#mục%202')
    expect(parseUrl('https://x.vn/thanh%20toán/đơn%20%231%3F?a=1#mục%202').params).toEqual([{ key: 'a', value: '1' }])
  })
  it('drops the ? and # when there is nothing after them, and survives a broken character', () => {
    expect(buildUrl({ origin: 'https://x.vn', path: '/a', params: [], hash: '' })).toBe('https://x.vn/a')
    expect(buildUrl({ origin: 'https://x.vn', path: 'a', params: [], hash: '' })).toBe('https://x.vn/a')
    expect(buildUrl({ origin: '', path: '', params: [{ key: 'a', value: '\ud83d' }], hash: '' })).toBe('a=\ud83d')
  })
})
