// Hashes computed on this device — text and files never leave the browser.
// SHA-* come from Web Crypto; MD5 isn't offered there, so it is implemented here
// (RFC 1321). MD5 / SHA-1 are for checksums only, not for security.

export const HASH_ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha384', 'sha512', 'crc32'] as const
export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number]
/** Every digest as lowercase hex. */
export type HashSet = Record<HashAlgorithm, string>

/** Keyed hashes: CRC-32 has no keyed form. */
export const HMAC_ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha384', 'sha512'] as const
export type HmacAlgorithm = (typeof HMAC_ALGORITHMS)[number]
export type HmacSet = Record<HmacAlgorithm, string>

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

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

/** CRC-32 as zip, gzip and PNG use it: eight hex digits. */
export function crc32(data: Uint8Array): string {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}

const WEB_NAME = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' } as const
const HTTPS_ONLY = 'Trình duyệt chỉ cho tính hash trên trang HTTPS'

export async function hashAll(data: Uint8Array): Promise<HashSet> {
  if (!globalThis.crypto?.subtle) throw new Error(HTTPS_ONLY)
  const sha = async (name: string) => toHex(new Uint8Array(await crypto.subtle.digest(name, data as BufferSource)))
  const [sha1, sha256, sha384, sha512] = await Promise.all([sha('SHA-1'), sha('SHA-256'), sha('SHA-384'), sha('SHA-512')])
  return { md5: md5(data), sha1, sha256, sha384, sha512, crc32: crc32(data) }
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function join(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length)
  out.set(a)
  out.set(b, a.length)
  return out
}

/** HMAC-MD5 (RFC 2104) on top of the MD5 above; Web Crypto has no MD5. */
export function hmacMd5(key: Uint8Array, data: Uint8Array): string {
  const block = new Uint8Array(64)
  block.set(key.length > 64 ? fromHex(md5(key)) : key)
  const inner = md5(join(block.map((b) => b ^ 0x36), data))
  return md5(join(block.map((b) => b ^ 0x5c), fromHex(inner)))
}

/** The message signed with a secret key, in every algorithm. The key must not be empty. */
export async function hmacAll(key: Uint8Array, data: Uint8Array): Promise<HmacSet> {
  if (!globalThis.crypto?.subtle) throw new Error(HTTPS_ONLY)
  if (key.length === 0) throw new Error('Chưa có khoá bí mật')
  const sign = async (hash: string) => {
    const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash }, false, ['sign'])
    return toHex(new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource)))
  }
  const [sha1, sha256, sha384, sha512] = await Promise.all([sign(WEB_NAME.sha1), sign(WEB_NAME.sha256), sign(WEB_NAME.sha384), sign(WEB_NAME.sha512)])
  return { md5: hmacMd5(key, data), sha1, sha256, sha384, sha512 }
}

// ── Keys and how a digest is written ─────────────────────────────

export const KEY_FORMATS = [['text', 'Chữ'], ['hex', 'Hex'], ['base64', 'Base64']] as const
export type KeyFormat = (typeof KEY_FORMATS)[number][0]

/** The key's bytes, or null when it is not valid hex / Base64. Text is taken as UTF-8, exactly as typed. */
export function readKey(text: string, format: KeyFormat): Uint8Array | null {
  if (format === 'text') return new TextEncoder().encode(text)
  const t = text.replace(/\s+/g, '')
  if (format === 'hex') return /^(?:[0-9a-f]{2})+$/i.test(t) ? fromHex(t) : null
  // Base64 and its URL-safe form, padded or not.
  const b64 = t.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  if (!b64 || !/^[A-Za-z0-9+/]+$/.test(b64) || b64.length % 4 === 1) return null
  try {
    const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
    return Uint8Array.from(raw, (c) => c.charCodeAt(0))
  } catch {
    return null
  }
}

export const DIGEST_FORMATS = [['hex', 'hex'], ['HEX', 'HEX'], ['base64', 'Base64']] as const
export type DigestFormat = (typeof DIGEST_FORMATS)[number][0]

/** A hex digest written the way the other side expects it. */
export function writeDigest(hex: string, format: DigestFormat): string {
  if (format === 'hex') return hex
  if (format === 'HEX') return hex.toUpperCase()
  return btoa(String.fromCharCode(...Array.from(fromHex(hex))))
}

/** Which algorithm produced `expected`, if any: hex in either case, or Base64 (URL-safe and unpadded too). */
export function matchHash<A extends string>(set: Record<A, string>, expected: string): A | null {
  const want = expected.replace(/\s+/g, '')
  if (!want) return null
  const b64 = want.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  const algorithms = Object.keys(set) as A[]
  return algorithms.find((a) => set[a] === want.toLowerCase() || writeDigest(set[a], 'base64').replace(/=+$/, '') === b64) ?? null
}
