// Hashes computed on this device — text and files never leave the browser.
// SHA-* come from Web Crypto; MD5 isn't offered there, so it is implemented here
// (RFC 1321). MD5 / SHA-1 are for checksums only, not for security.

export const HASH_ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha512'] as const
export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number]
export type HashSet = Record<HashAlgorithm, string>

const SHIFT = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
const SINE = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0)

function toHex(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0')
  return out
}

export function md5(data: Uint8Array): string {
  // Whole 64-byte blocks are read straight from the input; only the padded tail is copied.
  const fullLen = data.length - (data.length % 64)
  const rest = data.length - fullLen
  const tail = new Uint8Array(rest < 56 ? 64 : 128)
  tail.set(data.subarray(fullLen))
  tail[rest] = 0x80
  const tailView = new DataView(tail.buffer)
  tailView.setUint32(tail.length - 8, (data.length * 8) >>> 0, true)
  tailView.setUint32(tail.length - 4, Math.floor(data.length / 2 ** 29), true)

  let a0 = 0x67452301
  let b0 = 0xefcdab89 | 0
  let c0 = 0x98badcfe | 0
  let d0 = 0x10325476
  const m = new Int32Array(16)

  const blocks = (view: DataView, length: number) => {
    for (let off = 0; off < length; off += 64) {
      for (let i = 0; i < 16; i++) m[i] = view.getInt32(off + i * 4, true)
      let a = a0
      let b = b0
      let c = c0
      let d = d0
      for (let i = 0; i < 64; i++) {
        const round = i >> 4
        let f: number
        let g: number
        if (round === 0) { f = (b & c) | (~b & d); g = i }
        else if (round === 1) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15 }
        else if (round === 2) { f = b ^ c ^ d; g = (3 * i + 5) & 15 }
        else { f = c ^ (b | ~d); g = (7 * i) & 15 }
        const x = (a + f + SINE[i] + m[g]) | 0
        const s = SHIFT[round * 4 + (i & 3)]
        a = d
        d = c
        c = b
        b = (b + ((x << s) | (x >>> (32 - s)))) | 0
      }
      a0 = (a0 + a) | 0
      b0 = (b0 + b) | 0
      c0 = (c0 + c) | 0
      d0 = (d0 + d) | 0
    }
  }
  blocks(new DataView(data.buffer, data.byteOffset, fullLen), fullLen)
  blocks(tailView, tail.length)

  const out = new DataView(new ArrayBuffer(16))
  ;[a0, b0, c0, d0].forEach((v, i) => out.setInt32(i * 4, v, true))
  return toHex(new Uint8Array(out.buffer))
}

export async function hashAll(data: Uint8Array): Promise<HashSet> {
  if (!globalThis.crypto?.subtle) throw new Error('Trình duyệt chỉ cho tính hash trên trang HTTPS')
  const sha = async (name: string) => toHex(new Uint8Array(await crypto.subtle.digest(name, data as BufferSource)))
  const [sha1, sha256, sha512] = await Promise.all([sha('SHA-1'), sha('SHA-256'), sha('SHA-512')])
  return { md5: md5(data), sha1, sha256, sha512 }
}

/** Which algorithm produced `expected`, if any (spaces and letter case ignored). */
export function matchHash(set: HashSet, expected: string): HashAlgorithm | null {
  const want = expected.replace(/\s+/g, '').toLowerCase()
  return HASH_ALGORITHMS.find((a) => set[a] === want) ?? null
}
