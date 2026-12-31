/** One-time codes for testing two-factor login: Base32 (RFC 4648), HOTP (RFC 4226), TOTP (RFC 6238), otpauth:// links. */

export const ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-512'] as const
export type TotpAlgorithm = (typeof ALGORITHMS)[number]
export const DIGITS = [6, 8] as const
export type TotpDigits = (typeof DIGITS)[number]
export const PERIODS = [30, 60] as const
export type TotpPeriod = (typeof PERIODS)[number]

export interface TotpOptions { algorithm: TotpAlgorithm; digits: TotpDigits; period: TotpPeriod }
export const DEFAULT_TOTP: TotpOptions = { algorithm: 'SHA-1', digits: 6, period: 30 }

/** What a QR code for an authenticator app holds. */
export interface OtpAccount extends TotpOptions { secret: string; issuer: string; account: string }

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string }

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
/** Lengths (mod 8) that a whole number of bytes can never produce. */
const BROKEN_TAIL = [1, 3, 6]
const MAX_SECRET = 1024
const MAX_LINK = 4096
const MAX_LABEL = 120
const NO_CRYPTO = 'Trình duyệt này không tính được mã (thiếu Web Crypto). Hãy mở bằng HTTPS.'

/** Letters in either case; spaces and trailing `=` are skipped. `at` is the 1-based place of the first wrong character. */
export function decodeBase32(text: string): Result<{ bytes: Uint8Array }> & { at?: number } {
  if (text.length > MAX_SECRET) return { ok: false, error: `Khoá quá dài (tối đa ${MAX_SECRET} ký tự).` }
  const values: number[] = []
  let padded = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (/\s/.test(c)) continue
    if (c === '=') { padded = true; continue }
    const v = ALPHABET.indexOf(c.toUpperCase())
    if (v < 0 || padded) {
      const why = padded && v >= 0 ? 'dấu = chỉ được nằm ở cuối' : 'Base32 chỉ gồm A–Z và 2–7'
      return { ok: false, at: i + 1, error: `Ký tự thứ ${i + 1} (“${c}”) không hợp lệ: ${why}.` }
    }
    values.push(v)
  }
  if (!values.length) return { ok: false, error: 'Chưa có khoá.' }
  if (BROKEN_TAIL.indexOf(values.length % 8) >= 0) return { ok: false, error: `Khoá thiếu hoặc thừa ký tự: ${values.length} ký tự không ghép thành byte trọn vẹn.` }
  const bytes = new Uint8Array(Math.floor((values.length * 5) / 8))
  let buffer = 0, bits = 0, at = 0
  for (let i = 0; i < values.length; i++) {
    buffer = (buffer << 5) | values[i]
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes[at++] = (buffer >> bits) & 0xff
      buffer &= (1 << bits) - 1
    }
  }
  return { ok: true, bytes }
}

/** Upper case, no padding: the form authenticator apps show. */
export function encodeBase32(bytes: Uint8Array): string {
  let out = '', buffer = 0, bits = 0
  for (let i = 0; i < bytes.length; i++) {
    buffer = (buffer << 8) | bytes[i]
    bits += 8
    while (bits >= 5) {
      bits -= 5
      out += ALPHABET[(buffer >> bits) & 31]
      buffer &= (1 << bits) - 1
    }
  }
  return bits ? out + ALPHABET[(buffer << (5 - bits)) & 31] : out
}

/** A fresh 160-bit secret (the size RFC 4226 recommends) from the secure random source. */
export function randomSecret(size = 20): string {
  return encodeBase32(crypto.getRandomValues(new Uint8Array(size)))
}

/** HOTP: the code for one counter value. */
export async function hotp(key: Uint8Array, counter: number, algorithm: TotpAlgorithm = 'SHA-1', digits: number = 6): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error(NO_CRYPTO)
  if (!Number.isSafeInteger(counter) || counter < 0) throw new Error('Bộ đếm không hợp lệ.')
  if (!key.length) throw new Error('Chưa có khoá.')
  const message = new Uint8Array(8)
  const view = new DataView(message.buffer)
  view.setUint32(0, Math.floor(counter / 0x100000000))
  view.setUint32(4, counter % 0x100000000)
  const hmacKey = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: algorithm }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, message as BufferSource))
  const from = mac[mac.length - 1] & 0x0f
  const number = (((mac[from] & 0x7f) << 24) | (mac[from + 1] << 16) | (mac[from + 2] << 8) | mac[from + 3]) >>> 0
  return String(number % Math.pow(10, digits)).padStart(digits, '0')
}

/** Which step a moment falls in. Moments before 1970 count as the first step. */
export function stepAt(nowMs: number, period: number): number {
  return Math.floor(Math.max(0, Number.isFinite(nowMs) ? nowMs : 0) / 1000 / period)
}

/** Whole seconds until the code changes: `period` right at a boundary, down to 1. */
export function secondsLeft(nowMs: number, period: number): number {
  const seconds = Math.floor(Math.max(0, Number.isFinite(nowMs) ? nowMs : 0) / 1000)
  return period - (seconds % period)
}

/** TOTP: the code at a moment. `shift` moves by whole steps (1 = the next code, -1 = the one before). */
export function totp(key: Uint8Array, nowMs: number, options: TotpOptions = DEFAULT_TOTP, shift = 0): Promise<string> {
  return hotp(key, Math.max(0, stepAt(nowMs, options.period) + shift), options.algorithm, options.digits)
}

/** "123 456" / "1234 5678": easier to read out and type. */
export function groupCode(code: string): string {
  const half = Math.ceil(code.length / 2)
  return code.length < 6 ? code : `${code.slice(0, half)} ${code.slice(half)}`
}

export const looksLikeOtpauth = (text: string) => /^\s*otpauth:/i.test(text)

const ALGORITHM_NAME: Record<string, TotpAlgorithm> = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' }

function decodePart(text: string): string | null {
  try { return decodeURIComponent(text) } catch { return null }
}

/** Reads `otpauth://totp/Issuer:account?secret=…&issuer=…&algorithm=…&digits=…&period=…`. Every field is checked. */
export function parseOtpauth(text: string): Result<{ account: OtpAccount }> {
  const link = text.trim()
  if (link.length > MAX_LINK) return { ok: false, error: `Link quá dài (tối đa ${MAX_LINK} ký tự).` }
  const m = /^otpauth:\/\/([^/?#]*)\/?([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(link)
  if (!m) return { ok: false, error: 'Không phải link otpauth://. Link đúng có dạng otpauth://totp/Tên?secret=…' }
  const type = m[1].toLowerCase()
  if (type === 'hotp') return { ok: false, error: 'Đây là link HOTP (mã theo bộ đếm). Ở đây chỉ tính mã theo thời gian (TOTP).' }
  if (type !== 'totp') return { ok: false, error: `Loại “${m[1].slice(0, 20)}” không được hỗ trợ. Link cần bắt đầu bằng otpauth://totp/` }

  const label = decodePart(m[2])
  if (label === null) return { ok: false, error: 'Tên tài khoản trong link bị mã hoá sai.' }
  // URLSearchParams would turn "+" into a space; a pair is split by hand so nothing is guessed.
  const params: Record<string, string> = {}
  const pairs = (m[3] ?? '').split('&')
  for (let i = 0; i < pairs.length; i++) {
    if (!pairs[i]) continue
    const cut = pairs[i].indexOf('=')
    const name = decodePart(cut < 0 ? pairs[i] : pairs[i].slice(0, cut))
    const value = decodePart(cut < 0 ? '' : pairs[i].slice(cut + 1))
    if (name === null || value === null) return { ok: false, error: 'Tham số trong link bị mã hoá sai.' }
    const key = name.toLowerCase()
    if (!Object.prototype.hasOwnProperty.call(params, key)) params[key] = value
  }
  const get = (name: string): string | undefined => (Object.prototype.hasOwnProperty.call(params, name) ? params[name] : undefined)

  const rawSecret = get('secret')
  if (!rawSecret || !rawSecret.trim()) return { ok: false, error: 'Link thiếu khoá (secret=…).' }
  const decoded = decodeBase32(rawSecret)
  if (!decoded.ok) return { ok: false, error: `Khoá trong link không đọc được. ${decoded.error}` }

  let algorithm: TotpAlgorithm = DEFAULT_TOTP.algorithm
  const rawAlgorithm = get('algorithm')
  if (rawAlgorithm !== undefined) {
    const name = rawAlgorithm.toUpperCase().replace(/-/g, '')
    const found = Object.prototype.hasOwnProperty.call(ALGORITHM_NAME, name) ? ALGORITHM_NAME[name] : undefined
    if (!found) return { ok: false, error: `Thuật toán “${rawAlgorithm.slice(0, 20)}” không được hỗ trợ. Chỉ nhận SHA1, SHA256, SHA512.` }
    algorithm = found
  }

  let digits: TotpDigits = DEFAULT_TOTP.digits
  const rawDigits = get('digits')
  if (rawDigits !== undefined) {
    const found = DIGITS.find((d) => String(d) === rawDigits)
    if (!found) return { ok: false, error: `Số chữ số “${rawDigits.slice(0, 20)}” không được hỗ trợ. Chỉ nhận 6 hoặc 8.` }
    digits = found
  }

  let period: TotpPeriod = DEFAULT_TOTP.period
  const rawPeriod = get('period')
  if (rawPeriod !== undefined) {
    const found = PERIODS.find((p) => String(p) === rawPeriod)
    if (!found) return { ok: false, error: `Chu kỳ “${rawPeriod.slice(0, 20)}” không được hỗ trợ. Chỉ nhận 30 hoặc 60 giây.` }
    period = found
  }

  // Control characters (a pasted line break, a NUL) never reach the screen.
  const clean = (s: string) => Array.from(s).map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c)).join('').trim().slice(0, MAX_LABEL)
  const colon = label.indexOf(':')
  const issuer = clean(get('issuer') ?? (colon >= 0 ? label.slice(0, colon) : ''))
  const account = clean(colon >= 0 ? label.slice(colon + 1) : label)
  return { ok: true, account: { secret: encodeBase32(decoded.bytes), issuer, account, algorithm, digits, period } }
}

/** The link a phone authenticator reads from a QR code. */
export function buildOtpauth(a: OtpAccount): string {
  const label = a.issuer ? `${encodeURIComponent(a.issuer)}:${encodeURIComponent(a.account)}` : encodeURIComponent(a.account)
  const query = [`secret=${a.secret}`]
  if (a.issuer) query.push(`issuer=${encodeURIComponent(a.issuer)}`)
  query.push(`algorithm=${a.algorithm.replace('-', '')}`, `digits=${a.digits}`, `period=${a.period}`)
  return `otpauth://totp/${label}?${query.join('&')}`
}
