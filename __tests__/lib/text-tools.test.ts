/**
 * @jest-environment node
 */
import { decodeBase64, encodeBase64 } from '@/lib/base64'
import { fitWithin, outputName, targetFormat, uniqueNames } from '@/lib/image-process'
import { formatJson } from '@/lib/json-format'

describe('formatJson', () => {
  const samples: unknown[] = [
    {}, [], [[]], { a: {} }, [1, [2, { b: [] }]], 'x', null, true, -1.5e10,
    { 'key "quoted" {,}:[]': 'va\\l\n{"a":1}', vi: 'Tiếng Việt 🇻🇳', n: [1, null, false, { x: [{}, []] }] },
  ]
  it.each(samples)('matches JSON.stringify for %j', (v) => {
    expect(formatJson(JSON.stringify(v))).toBe(JSON.stringify(v, null, 2))
    expect(formatJson(JSON.stringify(v, null, 4), 0)).toBe(JSON.stringify(v))
  })

  it('keeps digits JavaScript numbers would lose, and duplicate keys', () => {
    expect(formatJson('{"id":1234567890123456789,"v":1.0,"v":2e400}', 0)).toBe('{"id":1234567890123456789,"v":1.0,"v":2e400}')
  })

  it('rejects invalid JSON', () => {
    for (const bad of ['{a:1}', '[1,]', '', "{'a':1}"]) expect(() => formatJson(bad)).toThrow()
  })
})

describe('base64', () => {
  it('round-trips Unicode and accepts unpadded Base64URL', () => {
    const text = 'Nguyễn Văn A 👋 ???>>>'
    expect(encodeBase64(text)).toBe(Buffer.from(text).toString('base64'))
    expect(decodeBase64(encodeBase64(text))).toBe(text)
    expect(decodeBase64(Buffer.from(text).toString('base64url'))).toBe(text)
  })
  it('throws on junk and on binary that is not text', () => {
    expect(() => decodeBase64('***')).toThrow()
    expect(() => decodeBase64('/////w==')).toThrow()
  })
})

describe('image helpers', () => {
  it('fits without enlarging or distorting', () => {
    expect(fitWithin(4000, 3000, 1920)).toEqual({ w: 1920, h: 1440 })
    expect(fitWithin(800, 600, 1920)).toEqual({ w: 800, h: 600 })
    expect(fitWithin(5000, 2, 100)).toEqual({ w: 100, h: 1 })
    expect(fitWithin(10, 10, 0)).toEqual({ w: 10, h: 10 })
  })
  it('keeps JPEG as JPEG and falls back to PNG', () => {
    expect(targetFormat('keep', 'image/jpeg')).toBe('image/jpeg')
    expect(targetFormat('keep', 'image/gif')).toBe('image/png')
    expect(targetFormat('image/webp', 'image/png')).toBe('image/webp')
  })
  it('names outputs without clashes', () => {
    expect(outputName('ảnh.chụp.HEIC', 'image/jpeg')).toBe('ảnh.chụp.jpg')
    expect(uniqueNames(['a.jpg', 'a.jpg', 'a-2.jpg', 'a.jpg'])).toEqual(['a.jpg', 'a-2.jpg', 'a-2-2.jpg', 'a-3.jpg'])
  })
})
