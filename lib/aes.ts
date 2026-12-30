// Password encryption on this device: text and password never leave the browser.
// The key comes from scrypt, which Web Crypto lacks, so its core (RFC 7914) is implemented here on top of PBKDF2.

const N = 16384
const R = 8

function salsa(b: Uint32Array, x: Uint32Array, w: Uint32Array): void {
  // x ^= b, then x += Salsa20/8(x)
  for (let i = 0; i < 16; i++) { x[i] ^= b[i]; w[i] = x[i] }
  const mix = (to: number, a: number, c: number, s: number) => {
    const v = (w[a] + w[c]) | 0
    w[to] ^= (v << s) | (v >>> (32 - s))
  }
  for (let round = 0; round < 4; round++) {
    mix(4, 0, 12, 7); mix(8, 4, 0, 9); mix(12, 8, 4, 13); mix(0, 12, 8, 18)
    mix(9, 5, 1, 7); mix(13, 9, 5, 9); mix(1, 13, 9, 13); mix(5, 1, 13, 18)
    mix(14, 10, 6, 7); mix(2, 14, 10, 9); mix(6, 2, 14, 13); mix(10, 6, 2, 18)
    mix(3, 15, 11, 7); mix(7, 3, 15, 9); mix(11, 7, 3, 13); mix(15, 11, 7, 18)
    mix(1, 0, 3, 7); mix(2, 1, 0, 9); mix(3, 2, 1, 13); mix(0, 3, 2, 18)
    mix(6, 5, 4, 7); mix(7, 6, 5, 9); mix(4, 7, 6, 13); mix(5, 4, 7, 18)
    mix(11, 10, 9, 7); mix(8, 11, 10, 9); mix(9, 8, 11, 13); mix(10, 9, 8, 18)
    mix(12, 15, 14, 7); mix(13, 12, 15, 9); mix(14, 13, 12, 13); mix(15, 14, 13, 18)
  }
  for (let i = 0; i < 16; i++) x[i] += w[i]
}

const WORDS = 32 * R

function blockMix(b: Uint32Array, out: Uint32Array, x: Uint32Array, w: Uint32Array): void {
  x.set(b.subarray(WORDS - 16))
  for (let i = 0; i < 2 * R; i++) {
    salsa(b.subarray(i * 16, i * 16 + 16), x, w)
    out.set(x, ((i & 1) * R + (i >> 1)) * 16)
  }
}

async function pbkdf2(password: BufferSource, salt: BufferSource, bytes: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveBits'])
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1 }, key, bytes * 8)
}

/** scrypt with N = 16384, r = 8, p = 1: 32 bytes. */
export async function scrypt(password: string, salt: Uint8Array): Promise<ArrayBuffer> {
  const secret = new TextEncoder().encode(password)
  const block = await pbkdf2(secret, salt as BufferSource, WORDS * 4)
  const view = new DataView(block)
  let b = new Uint32Array(WORDS)
  let next = new Uint32Array(WORDS)
  for (let i = 0; i < WORDS; i++) b[i] = view.getUint32(i * 4, true)
  const x = new Uint32Array(16)
  const w = new Uint32Array(16)
  const memory = new Uint32Array(N * WORDS)
  const step = () => { blockMix(b, next, x, w); [b, next] = [next, b] }
  for (let i = 0; i < N; i++) { memory.set(b, i * WORDS); step() }
  for (let i = 0; i < N; i++) {
    const at = (b[WORDS - 16] & (N - 1)) * WORDS
    for (let k = 0; k < WORDS; k++) b[k] ^= memory[at + k]
    step()
  }
  for (let i = 0; i < WORDS; i++) view.setUint32(i * 4, b[i], true)
  return pbkdf2(secret, block, 32)
}

// ── Format ───────────────────────────────────────────────────────
// Now: "wv2:" + Base64(16-byte salt, 12-byte IV, AES-256-GCM output).
// Before: hex IV ":" hex AES-256-CBC output, one salt for everybody. Still readable, no longer written.

const PREFIX = 'wv2:'
const OLD = /^([0-9a-f]{32}):((?:[0-9a-f]{32})+)$/i
const OLD_SALT = 'webvibe-static-salt'

function needSubtle(): void {
  if (!globalThis.crypto?.subtle) throw new Error('Trình duyệt chỉ cho mã hoá trên trang HTTPS')
}

async function key(password: string, salt: Uint8Array, name: 'AES-GCM' | 'AES-CBC', use: 'encrypt' | 'decrypt') {
  return crypto.subtle.importKey('raw', await scrypt(password, salt), name, false, [use])
}

const fromHex = (hex: string) => Uint8Array.from({ length: hex.length / 2 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16))

export async function encrypt(text: string, password: string): Promise<string> {
  needSubtle()
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt, 'AES-GCM', 'encrypt'), new TextEncoder().encode(text)))
  let bin = ''
  for (const part of [salt, iv, data]) for (let i = 0; i < part.length; i++) bin += String.fromCharCode(part[i])
  return PREFIX + btoa(bin)
}

export const NOT_ENCRYPTED = 'Đây không phải văn bản đã mã hoá bằng công cụ này'
export const WRONG_PASSWORD = 'Sai mật khẩu, hoặc văn bản đã bị sửa'

export async function decrypt(text: string, password: string): Promise<string> {
  needSubtle()
  const code = text.replace(/\s+/g, '')
  const old = OLD.exec(code)
  let algorithm: AesCbcParams | AesGcmParams
  let salt: Uint8Array
  let data: Uint8Array
  if (old) {
    algorithm = { name: 'AES-CBC', iv: fromHex(old[1]) }
    salt = new TextEncoder().encode(OLD_SALT)
    data = fromHex(old[2])
  } else {
    let bytes: Uint8Array
    try {
      if (!code.startsWith(PREFIX)) throw new Error()
      bytes = Uint8Array.from(atob(code.slice(PREFIX.length)), (c) => c.charCodeAt(0))
      if (bytes.length < 44) throw new Error()
    } catch {
      throw new Error(NOT_ENCRYPTED)
    }
    salt = bytes.slice(0, 16)
    algorithm = { name: 'AES-GCM', iv: bytes.slice(16, 28) }
    data = bytes.slice(28)
  }
  const secret = await key(password, salt, old ? 'AES-CBC' : 'AES-GCM', 'decrypt')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await crypto.subtle.decrypt(algorithm, secret, data as BufferSource))
  } catch {
    throw new Error(WRONG_PASSWORD)
  }
}

/** Where a decrypt link keeps the encrypted text: after the #, which browsers never send to a server. */
export const decryptLink = (origin: string, code: string): string => `${origin}/tools/decrypt#${encodeURIComponent(code)}`

/** The encrypted text a decrypt link carries, or '' when the address has none. */
export function fromDecryptHash(hash: string): string {
  let code = hash.replace(/^#/, '')
  try { code = decodeURIComponent(code) } catch { /* not ours: checked below */ }
  code = code.trim()
  return OLD.test(code) || /^wv2:[A-Za-z0-9+/]+={0,2}$/.test(code) ? code : ''
}
