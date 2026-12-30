// Reads a JWT on the device. The signature is never checked: that needs the secret or the public key,
// which this page does not have and must not ask for. So "còn hạn" here means the dates say so, nothing more.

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
