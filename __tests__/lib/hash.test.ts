/**
 * @jest-environment node
 */
import { createHash, randomBytes } from 'crypto'
import { HASH_ALGORITHMS, hashAll, matchHash, md5 } from '@/lib/hash'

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
    for (const alg of HASH_ALGORITHMS) expect(set[alg]).toBe(ref(alg, data))
  })

  it('recognises a pasted checksum whatever its case or spacing', async () => {
    const set = await hashAll(new TextEncoder().encode('hello'))
    expect(matchHash(set, ` ${set.sha256.toUpperCase()}\n`)).toBe('sha256')
    expect(matchHash(set, 'abc')).toBeNull()
  })
})
