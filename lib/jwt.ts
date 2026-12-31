// Reads a JWT on the device. "Còn hạn" here means the dates say so, nothing more. A signature made with a
// shared secret (HS256 / HS384 / HS512) can be checked, and test tokens signed, with Web Crypto: the secret is
// passed in by the caller and is never stored or sent. Public-key algorithms are deliberately not handled.

import { decodeBase64 } from './base64'

export type JwtClaim = 'iat' | 'nbf' | 'exp'
export type JwtStatus = 'valid' | 'expired' | 'not-yet' | 'no-expiry'

export interface JwtTime { claim: JwtClaim; label: string; at: number }

export interface Jwt {
  header: string
  payload: string
  /** Signing algorithm from the header, as written. */
  alg: string
  /** True when the token carries no signature at all. */
  unsigned: boolean
  times: JwtTime[]
  status: JwtStatus
  /** One sentence for the status banner. */
  summary: string
}

const TIME_LABEL: Record<JwtClaim, string> = { iat: 'Cấp lúc', nbf: 'Có hiệu lực từ', exp: 'Hết hạn lúc' }

const UNITS: [limit: number, size: number, name: string][] = [
  [60_000, 1000, 'giây'], [3_600_000, 60_000, 'phút'], [86_400_000, 3_600_000, 'giờ'], [30 * 86_400_000, 86_400_000, 'ngày'], [365 * 86_400_000, 30 * 86_400_000, 'tháng'], [Infinity, 365 * 86_400_000, 'năm'],
]

/** A length of time in the largest unit that fits: "12 phút", "3 giờ", "2 ngày". */
export function span(ms: number): string {
  const abs = Math.abs(ms)
  const [, size, name] = UNITS.find(([limit]) => abs < limit) ?? UNITS[UNITS.length - 1]
  return `${Math.max(1, Math.floor(abs / size))} ${name}`
}

/** "3 giờ trước" for the past, "còn 12 phút" for the future. */
export const relative = (at: number, now: number): string => (Math.abs(at - now) < 1000 ? 'ngay lúc này' : at < now ? `${span(now - at)} trước` : `còn ${span(at - now)}`)

/** JWT times are seconds; some systems write milliseconds. Anything past the year 5000 as seconds is read as milliseconds. */
const toMs = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? (v > 1e11 ? v : v * 1000) : null)

function part(text: string): Record<string, unknown> {
  const value: unknown = JSON.parse(decodeBase64(text))
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('not an object')
  return value as Record<string, unknown>
}

/** Throws an Error whose message is ready to show. `now` in milliseconds. */
export function readJwt(token: string, now: number): Jwt {
  const parts = token.trim().replace(/^Bearer\s+/i, '').replace(/\s+/g, '').split('.')
  if (parts.length !== 3) throw new Error(`Không phải JWT: token phải có 3 phần ngăn bằng dấu chấm, chuỗi này có ${parts.length}.`)
  let header: Record<string, unknown>
  let claims: Record<string, unknown>
  try { header = part(parts[0]) } catch { throw new Error('Token hỏng: phần đầu (header) không đọc được.') }
  try { claims = part(parts[1]) } catch { throw new Error('Token hỏng: phần giữa (payload) không đọc được.') }

  const times = (['iat', 'nbf', 'exp'] as const).flatMap((claim) => {
    const at = toMs(claims[claim])
    return at === null ? [] : [{ claim, label: TIME_LABEL[claim], at }]
  })
  const at = (claim: JwtClaim) => times.find((t) => t.claim === claim)?.at
  const exp = at('exp')
  const nbf = at('nbf')
  const status: JwtStatus = exp !== undefined && now >= exp ? 'expired' : nbf !== undefined && now < nbf ? 'not-yet' : exp === undefined ? 'no-expiry' : 'valid'
  const summary = status === 'expired' ? `Đã hết hạn ${span(now - (exp ?? now))} trước`
    : status === 'not-yet' ? `Chưa có hiệu lực, còn ${span((nbf ?? now) - now)} nữa`
    : status === 'valid' ? `Còn hạn, còn ${span((exp ?? now) - now)}`
    : 'Không ghi ngày hết hạn'
  const alg = typeof header.alg === 'string' ? header.alg : ''
  return { header: JSON.stringify(header, null, 2), payload: JSON.stringify(claims, null, 2), alg, unsigned: alg.toLowerCase() === 'none' || parts[2] === '', times, status, summary }
}

// ── Signatures with a shared secret (HMAC) ────────────────────

export const HS_ALGORITHMS = ['HS256', 'HS384', 'HS512'] as const
export type HsAlgorithm = (typeof HS_ALGORITHMS)[number]
const HS_HASH: Record<HsAlgorithm, string> = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' }

/** How a token says it is signed: with a shared secret, not at all, with a private key, or something else. */
export type AlgKind = 'hmac' | 'none' | 'public-key' | 'unknown'

export function algKind(alg: string): AlgKind {
  if ((HS_ALGORITHMS as readonly string[]).includes(alg)) return 'hmac'
  if (alg.toLowerCase() === 'none') return 'none'
  return /^(RS|ES|PS)(256|384|512)$/.test(alg) || alg === 'ES256K' || alg === 'EdDSA' ? 'public-key' : 'unknown'
}

/** Bytes → Base64URL without padding, as JWT writes every part. */
export function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Strict Base64URL → bytes; null for anything a JWT part must not contain (padding, `+`, `/`, spaces, stray bits). */
export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null
  let bytes: Uint8Array
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  } catch {
    return null
  }
  // The last character may carry bits that belong to no byte; only the canonical spelling is accepted.
  return toBase64Url(bytes) === text ? bytes : null
}

const NO_CRYPTO = 'Trình duyệt chỉ cho ký và kiểm tra chữ ký trên trang HTTPS'
const NO_SECRET = 'Chưa có khoá bí mật'

async function hmacKey(secret: Uint8Array, alg: HsAlgorithm, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) throw new Error(NO_CRYPTO)
  if (secret.length === 0) throw new Error(NO_SECRET)
  return crypto.subtle.importKey('raw', secret as BufferSource, { name: 'HMAC', hash: HS_HASH[alg] }, false, [usage])
}

/** The three parts of a token as received, after the same tidying `readJwt` does. Null when it is not three parts. */
export function splitJwt(token: string): [string, string, string] | null {
  const parts = token.trim().replace(/^Bearer\s+/i, '').replace(/\s+/g, '').split('.')
  return parts.length === 3 ? [parts[0], parts[1], parts[2]] : null
}

/**
 * True when the signature is the HMAC of `header.payload`, byte for byte as received, under this secret.
 * The algorithm is the one the header names and must be HS256 / HS384 / HS512; anything else throws.
 * Says nothing about expiry.
 */
export async function verifyJwt(token: string, secret: Uint8Array): Promise<boolean> {
  const parts = splitJwt(token)
  if (!parts) throw new Error('Không phải JWT: token phải có 3 phần ngăn bằng dấu chấm.')
  let alg = ''
  try {
    const value = part(parts[0]).alg
    if (typeof value === 'string') alg = value
  } catch {
    throw new Error('Token hỏng: phần đầu (header) không đọc được.')
  }
  if (algKind(alg) !== 'hmac') throw new Error(`Chỉ kiểm tra được HS256, HS384, HS512; token này ghi ${alg ? `alg: ${alg}` : 'không rõ thuật toán'}.`)
  const key = await hmacKey(secret, alg as HsAlgorithm, 'verify')
  const signature = fromBase64Url(parts[2])
  if (!signature || signature.length === 0) return false
  return crypto.subtle.verify('HMAC', key, signature as BufferSource, new TextEncoder().encode(`${parts[0]}.${parts[1]}`) as BufferSource)
}

/**
 * A signed token for testing. `alg` in the header is set to the algorithm used, whatever the header said;
 * both parts are written compactly, keys in the order given.
 */
export async function signJwt(header: Record<string, unknown>, payload: Record<string, unknown>, secret: Uint8Array, alg: HsAlgorithm): Promise<string> {
  const key = await hmacKey(secret, alg, 'sign')
  const encode = (value: unknown) => toBase64Url(new TextEncoder().encode(JSON.stringify(value)))
  const body = `${encode({ ...header, alg })}.${encode(payload)}`
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body) as BufferSource)
  return `${body}.${toBase64Url(new Uint8Array(signature))}`
}

/** JSON text → object, with a message ready to show. `name` is "Header" or "Payload". */
export function readObject(text: string, name: string): Record<string, unknown> {
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new Error(`${name} chưa phải JSON hợp lệ.`) }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${name} phải là một object dạng { "key": "value" }.`)
  return value as Record<string, unknown>
}

/** The payload with `iat` set to now and `exp` that many seconds later, pretty-printed. Throws like `readObject`. */
export function withExpiry(payloadText: string, seconds: number, now: number): string {
  const payload = readObject(payloadText.trim() === '' ? '{}' : payloadText, 'Payload')
  const iat = Math.floor(now / 1000)
  return JSON.stringify({ ...payload, iat, exp: iat + seconds }, null, 2)
}

/** A small payload to start from. */
export function samplePayload(now: number): string {
  const iat = Math.floor(now / 1000)
  return JSON.stringify({ sub: 'user-123', name: 'Nguyễn Văn A', role: 'tester', iat, exp: iat + 3600 }, null, 2)
}
