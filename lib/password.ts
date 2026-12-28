import { VI_WORDS } from './vi-words'

/** Passwords, pass phrases, PINs and UUIDs from the browser's secure random source. Nothing leaves the page. */

/** Even over 0..n-1: values that would favour the low numbers are drawn again. */
export function randomInt(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n
  const box = new Uint32Array(1)
  do crypto.getRandomValues(box)
  while (box[0] >= limit)
  return box[0] % n
}

const pick = <T,>(list: ArrayLike<T>): T => list[randomInt(list.length)]

export interface PasswordOptions { length: number; upper: boolean; digits: boolean; symbols: boolean; clear: boolean }
export const DEFAULT_PASSWORD: PasswordOptions = { length: 16, upper: true, digits: true, symbols: true, clear: true }
export const MIN_LENGTH = 8
export const MAX_LENGTH = 64

const LOOKALIKES = /[Il1O0o]/g

export function characterSets(o: PasswordOptions): string[] {
  const sets = ['abcdefghijklmnopqrstuvwxyz', o.upper ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '', o.digits ? '0123456789' : '', o.symbols ? '!@#$%&*-_=+?.' : '']
  return sets.map((s) => (o.clear ? s.replace(LOOKALIKES, '') : s)).filter(Boolean)
}

/** Has at least one character of every chosen kind. Redrawn whole until it does, so no position is predictable. */
export function makePassword(o: PasswordOptions): string {
  const sets = characterSets(o)
  const all = sets.join('')
  for (;;) {
    const out = Array.from({ length: o.length }, () => pick(all)).join('')
    if (sets.every((s) => Array.from(out).some((c) => s.includes(c)))) return out
  }
}

export interface PhraseOptions { words: number; capital: boolean; number: boolean; separator: string }
export const DEFAULT_PHRASE: PhraseOptions = { words: 6, capital: true, number: true, separator: '-' }
export const SEPARATORS = ['-', '.', '_', ' '] as const

export function makePhrase(o: PhraseOptions): string {
  const words = Array.from({ length: o.words }, () => pick(VI_WORDS)).map((w) => (o.capital ? w[0].toUpperCase() + w.slice(1) : w))
  if (o.number) words[randomInt(words.length)] += String(randomInt(10))
  return words.join(o.separator)
}

export const makePin = (length: number): string => Array.from({ length }, () => randomInt(10)).join('')

/** Version 4 is fully random; version 7 starts with the time, so ids sort by when they were made. */
export function makeUuid(version: 4 | 7, now = Date.now()): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  if (version === 7) for (let i = 0; i < 6; i++) b[i] = Math.floor(now / 2 ** (8 * (5 - i))) % 256
  b[6] = (b[6] & 0x0f) | (version << 4)
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

/** Bits of randomness, for someone who knows exactly which settings were used. */
export const passwordBits = (o: PasswordOptions) => o.length * Math.log2(characterSets(o).join('').length)
export const phraseBits = (o: PhraseOptions) => o.words * Math.log2(VI_WORDS.length) + (o.number ? Math.log2(10 * o.words) : 0)

export function strength(bits: number): { level: 1 | 2 | 3 | 4; label: string } {
  if (bits < 45) return { level: 1, label: 'Yếu' }
  if (bits < 60) return { level: 2, label: 'Tạm được' }
  if (bits < 80) return { level: 3, label: 'Mạnh' }
  return { level: 4, label: 'Rất mạnh' }
}
