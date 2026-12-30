/**
 * @jest-environment node
 */
import { createHash, createHmac, randomBytes } from 'crypto'
import { crc32 as nodeCrc32 } from 'zlib'
import { HASH_ALGORITHMS, HMAC_ALGORITHMS, crc32, hashAll, hmacAll, hmacMd5, matchHash, md5, readKey, writeDigest } from '@/lib/hash'

const ref = (alg: string, data: Uint8Array) => createHash(alg).update(data).digest('hex')

describe('client-side hashing', () => {
  it('md5 matches Node for every length around block boundaries', () => {
    for (let len = 0; len <= 200; len++) {
      const data = new Uint8Array(randomBytes(len))
      expect(md5(data)).toBe(ref('md5', data))
    }
  })

  it('md5 handles a view into a larger buffer', () => {
    const big = new Uint8Array(randomBytes(500))
    const view = big.subarray(37, 37 + 300)
    expect(md5(view)).toBe(ref('md5', view))
  })

  it('all algorithms match Node on Vietnamese text', async () => {
    const data = new TextEncoder().encode('Xin chào, tiếng Việt 🇻🇳')
    const set = await hashAll(data)
    for (const alg of HASH_ALGORITHMS) if (alg !== 'crc32') expect([alg, set[alg]]).toEqual([alg, ref(alg, data)])
    expect(set.crc32).toBe(nodeCrc32(data).toString(16).padStart(8, '0'))
  })

  it('recognises a pasted checksum whatever its case or spacing', async () => {
    const set = await hashAll(new TextEncoder().encode('hello'))
    expect(matchHash(set, ` ${set.sha256.toUpperCase()}\n`)).toBe('sha256')
    expect(matchHash(set, 'abc')).toBeNull()
  })

  it('crc32 matches zlib, leading zeros kept', () => {
    expect(crc32(new Uint8Array(0))).toBe('00000000')
    expect(crc32(new TextEncoder().encode('123456789'))).toBe('cbf43926')
    for (let len = 1; len <= 300; len += 7) {
      const data = new Uint8Array(randomBytes(len))
      expect(crc32(data)).toBe(nodeCrc32(data).toString(16).padStart(8, '0'))
    }
  })

  it('recognises a checksum pasted as Base64, URL-safe or unpadded too', async () => {
    const data = new TextEncoder().encode('hello')
    const set = await hashAll(data)
    const b64 = createHash('sha256').update(data).digest('base64')
    expect(matchHash(set, b64)).toBe('sha256')
    expect(matchHash(set, b64.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'))).toBe('sha256')
    expect(matchHash(set, createHash('md5').update(data).digest('base64'))).toBe('md5')
    expect(matchHash(set, '')).toBeNull()
    expect(matchHash(set, '   ')).toBeNull()
  })
})

describe('HMAC', () => {
  const text = (s: string) => new TextEncoder().encode(s)

  it('matches Node for every algorithm, with short, block-sized and long keys', async () => {
    const data = text('accessKey=F8BBA842ECF85&amount=50000&orderId=MM1540456472575&ghi chú tiếng Việt')
    for (const size of [1, 16, 63, 64, 65, 128, 129, 300]) {
      const key = new Uint8Array(randomBytes(size))
      const set = await hmacAll(key, data)
      for (const alg of HMAC_ALGORITHMS) expect([size, alg, set[alg]]).toEqual([size, alg, createHmac(alg, key).update(data).digest('hex')])
    }
  })

  it('passes the RFC 2202 and RFC 4231 vectors', async () => {
    expect(hmacMd5(text('Jefe'), text('what do ya want for nothing?'))).toBe('750c783e6ab0b503eaa86e310a5db738')
    const set = await hmacAll(text('Jefe'), text('what do ya want for nothing?'))
    expect(set.sha1).toBe('effcdf6ae5eb2fa2d27416d5f184df9c259a7c79')
    expect(set.sha256).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843')
  })

  it('signs an empty message but refuses an empty key', async () => {
    const set = await hmacAll(text('k'), new Uint8Array(0))
    expect(set.sha256).toBe(createHmac('sha256', 'k').update('').digest('hex'))
    await expect(hmacAll(new Uint8Array(0), text('x'))).rejects.toThrow('Chưa có khoá')
  })
})

describe('keys and digests in other notations', () => {
  it('reads a key as text, hex or Base64', () => {
    expect(Array.from(readKey('Việt', 'text')!)).toEqual(Array.from(new TextEncoder().encode('Việt')))
    expect(Array.from(readKey('00 FF a1', 'hex')!)).toEqual([0, 255, 161])
    expect(Array.from(readKey('AP+h', 'base64')!)).toEqual([0, 255, 161])
    expect(Array.from(readKey('AP-h', 'base64')!)).toEqual([0, 255, 161])
    expect(Array.from(readKey('AP8=', 'base64')!)).toEqual([0, 255])
    expect(Array.from(readKey('AP8', 'base64')!)).toEqual([0, 255])
  })

  it('refuses keys that are not what they claim to be', () => {
    for (const bad of ['', 'abc', 'zz', '0x12']) expect([bad, readKey(bad, 'hex')]).toEqual([bad, null])
    for (const bad of ['', 'a', '@@@@', 'AP8=x', 'tiếng']) expect([bad, readKey(bad, 'base64')]).toEqual([bad, null])
    expect(readKey('', 'text')).toHaveLength(0)
  })

  it('writes a digest as hex, HEX or Base64', () => {
    const hex = createHash('sha256').update('hello').digest('hex')
    expect(writeDigest(hex, 'hex')).toBe(hex)
    expect(writeDigest(hex, 'HEX')).toBe(hex.toUpperCase())
    expect(writeDigest(hex, 'base64')).toBe(createHash('sha256').update('hello').digest('base64'))
    expect(writeDigest('00000000', 'base64')).toBe('AAAAAA==')
  })
})
