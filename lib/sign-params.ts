// The string a payment gateway or webhook signs is built from the request's parameters: pick the
// fields, put them in an order, write the values some way, join them. Every side does it slightly
// differently, which is why signatures disagree. Everything here is pure and runs on the device.

import { matchHash, type DigestFormat } from './hash'

export interface SignParam { key: string; value: string }
/** One line of the editable table. */
export interface SignRow extends SignParam { on: boolean }

export type InputKind = 'empty' | 'json' | 'query' | 'lines'
export interface ParsedInput {
  kind: InputKind
  params: SignParam[]
  /** Ready to show; set when the input looked like JSON but is not a valid object. */
  error: string
}

// ── Parsers ───────────────────────────────────────────────────

/** Index just past the JSON value starting at `i`. The text is already known to be valid JSON. */
function endOfValue(s: string, i: number): number {
  const c = s[i]
  if (c === '"') {
    for (let j = i + 1; j < s.length; j++) {
      if (s[j] === '\\') j++
      else if (s[j] === '"') return j + 1
    }
    return s.length
  }
  if (c === '{' || c === '[') {
    let depth = 0
    for (let j = i; j < s.length; j++) {
      if (s[j] === '"') j = endOfValue(s, j) - 1
      else if (s[j] === '{' || s[j] === '[') depth++
      else if ((s[j] === '}' || s[j] === ']') && --depth === 0) return j + 1
    }
    return s.length
  }
  let j = i
  while (j < s.length && !/[\s,}\]]/.test(s[j])) j++
  return j
}

const skipSpace = (s: string, i: number): number => {
  while (i < s.length && /\s/.test(s[i])) i++
  return i
}

/**
 * The top-level members of a JSON object, in the order written.
 * Strings are unescaped; numbers stay exactly as written (`1.50`, `1e3`, 20-digit ids); `true` / `false`
 * stay as words; `null` becomes an empty value; objects and arrays are written compactly with JSON.stringify.
 */
export function parseJsonParams(text: string): SignParam[] {
  const s = text.trim()
  const whole: unknown = JSON.parse(s)
  if (typeof whole !== 'object' || whole === null || Array.isArray(whole)) throw new Error('not an object')
  const out: SignParam[] = []
  let i = skipSpace(s, 1)
  while (i < s.length && s[i] !== '}') {
    const keyEnd = endOfValue(s, i)
    const key = JSON.parse(s.slice(i, keyEnd)) as string
    i = skipSpace(s, skipSpace(s, keyEnd) + 1) // past the colon
    const end = endOfValue(s, i)
    const raw = s.slice(i, end)
    const first = raw[0]
    const value = first === '"' ? (JSON.parse(raw) as string)
      : first === '{' || first === '[' ? JSON.stringify(JSON.parse(raw))
      : raw === 'null' ? ''
      : raw
    out.push({ key, value })
    i = skipSpace(s, end)
    if (s[i] === ',') i = skipSpace(s, i + 1)
  }
  return out
}

/** Percent-escapes and `+` undone; a broken escape leaves the text as it is rather than failing. */
function unescapeQuery(text: string): string {
  const spaced = text.replace(/\+/g, ' ')
  try { return decodeURIComponent(spaced) } catch { return spaced }
}

/**
 * `a=1&b=2`, with or without a leading `?`, or a whole URL. Values are decoded (`%20` and `+` become a space).
 * Repeated keys stay as separate parameters, in order.
 */
export function parseQueryParams(text: string): SignParam[] {
  let s = text.trim()
  const hash = s.indexOf('#')
  if (hash >= 0) s = s.slice(0, hash)
  const mark = s.indexOf('?')
  if (mark >= 0) s = s.slice(mark + 1)
  else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return [] // a URL with no query
  return s.split('&').filter((pair) => pair !== '').map((pair) => {
    const eq = pair.indexOf('=')
    return eq < 0 ? { key: unescapeQuery(pair), value: '' } : { key: unescapeQuery(pair.slice(0, eq)), value: unescapeQuery(pair.slice(eq + 1)) }
  })
}

/** One `key=value` per line, taken exactly as written (nothing is decoded). Lines without a key are dropped. */
export function parseLineParams(text: string): SignParam[] {
  return text.split(/\r?\n/).flatMap((line) => {
    if (line.trim() === '') return []
    const eq = line.indexOf('=')
    const key = (eq < 0 ? line : line.slice(0, eq)).trim()
    return key === '' ? [] : [{ key, value: eq < 0 ? '' : line.slice(eq + 1) }]
  })
}

/** Works out what was pasted: a JSON object, `key=value` lines, or a query string / URL. */
export function parseParams(input: string): ParsedInput {
  const s = input.trim()
  if (s === '') return { kind: 'empty', params: [], error: '' }
  if (s[0] === '{' || s[0] === '[') {
    try {
      return { kind: 'json', params: parseJsonParams(s), error: '' }
    } catch {
      return { kind: 'json', params: [], error: s[0] === '[' ? 'JSON này là một mảng, cần một object dạng { "key": "value" }.' : 'JSON chưa hợp lệ, kiểm tra lại dấu ngoặc, dấu phẩy và dấu nháy kép.' }
    }
  }
  if (s.split(/\r?\n/).filter((line) => line.trim() !== '').length > 1) return { kind: 'lines', params: parseLineParams(s), error: '' }
  return { kind: 'query', params: parseQueryParams(s), error: '' }
}

// ── Building the string to sign ───────────────────────────────

export const ORDERS = [['given', 'Như đã dán'], ['sorted', 'Key A→Z'], ['custom', 'Tự xếp']] as const
export type SignOrder = (typeof ORDERS)[number][0]
export const ENCODINGS = [['raw', 'Để nguyên'], ['url', 'URL-encode'], ['form', 'Form (+)']] as const
export type SignEncoding = (typeof ENCODINGS)[number][0]

export interface SignOptions {
  order: SignOrder
  /** Keys separated by commas, for `order: 'custom'`. */
  customOrder: string
  /** Keys left out of the string, compared without regard to case. */
  exclude: string[]
  skipEmpty: boolean
  encoding: SignEncoding
  /** Between a key and its value. */
  pairSep: string
  /** Between two parameters. */
  fieldSep: string
  /** Join the values alone, no keys. */
  valuesOnly: boolean
}

export const DEFAULT_OPTIONS: SignOptions = { order: 'sorted', customOrder: '', exclude: [], skipEmpty: false, encoding: 'raw', pairSep: '=', fieldSep: '&', valuesOnly: false }

/** Fields that carry the signature itself, or describe it, and so are never part of what is signed. */
export const SIGNATURE_FIELDS = ['signature', 'sign', 'vnp_SecureHash', 'vnp_SecureHashType', 'checksum', 'hash', 'mac'] as const
const SIGNATURE_SET = SIGNATURE_FIELDS.map((f) => f.toLowerCase())
/** Describes the signature but is not one. */
const NOT_A_VALUE = ['vnp_securehashtype']

/** The usual signature fields that this input really has, spelled as the input spells them. */
export function signatureFields(params: SignParam[]): string[] {
  const seen: string[] = []
  params.forEach((p) => { if (SIGNATURE_SET.includes(p.key.toLowerCase()) && !seen.includes(p.key)) seen.push(p.key) })
  return seen
}

/** The signature the input came with, if any. */
export function findSignature(params: SignParam[]): SignParam | null {
  return params.find((p) => SIGNATURE_SET.includes(p.key.toLowerCase()) && !NOT_A_VALUE.includes(p.key.toLowerCase()) && p.value.trim() !== '') ?? null
}

/** `encodeURIComponent`, or the form flavour browsers and most server libraries write: space as `+`, and `!'()~` escaped too. */
export function encodeValue(value: string, encoding: SignEncoding): string {
  if (encoding === 'raw') return value
  let out: string
  try { out = encodeURIComponent(value) } catch { return value } // a lone surrogate cannot be encoded
  if (encoding === 'url') return out
  return out.replace(/%20/g, '+').replace(/[!'()~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}

/** Order of the UTF-8 bytes, which is what `sort()` / `ksort` / `TreeMap` give for ASCII keys: digits, then A-Z, then `_`, then a-z. */
export function compareBytes(a: string, b: string): number {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  const n = Math.min(x.length, y.length)
  for (let i = 0; i < n; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return x.length - y.length
}

export const splitKeys = (list: string): string[] => list.split(',').map((k) => k.trim()).filter((k) => k !== '')

export interface RawString {
  raw: string
  /** The parameters that went in, in order. */
  used: SignParam[]
  /** Keys asked for in a custom order that the table does not have (or that are switched off). */
  missing: string[]
  /** Keys the table has that a custom order does not mention. */
  unlisted: string[]
}

export function buildRawString(rows: SignRow[], o: SignOptions): RawString {
  const out = new Set(o.exclude.map((k) => k.trim().toLowerCase()))
  const kept = rows.filter((r) => r.on && r.key !== '' && !out.has(r.key.toLowerCase()) && !(o.skipEmpty && r.value === ''))
  let used: SignParam[] = kept
  let missing: string[] = []
  let unlisted: string[] = []
  if (o.order === 'sorted') {
    // Stable: parameters with the same key keep the order they came in.
    used = kept.map((r, i) => ({ r, i })).sort((a, b) => compareBytes(a.r.key, b.r.key) || a.i - b.i).map((x) => x.r)
  } else if (o.order === 'custom') {
    const wanted = splitKeys(o.customOrder)
    used = wanted.flatMap((k) => kept.filter((r) => r.key === k))
    missing = wanted.filter((k, i) => wanted.indexOf(k) === i && !kept.some((r) => r.key === k))
    unlisted = kept.map((r) => r.key).filter((k, i, all) => all.indexOf(k) === i && !wanted.includes(k))
  }
  const raw = used
    .map((p) => (o.valuesOnly ? encodeValue(p.value, o.encoding) : `${p.key}${o.pairSep}${encodeValue(p.value, o.encoding)}`))
    .join(o.fieldSep)
  return { raw, used: used.map(({ key, value }) => ({ key, value })), missing, unlisted }
}

// ── Presets and comparing ─────────────────────────────────────

export const PRESETS: { id: string; label: string; set: Pick<SignOptions, 'order' | 'pairSep' | 'fieldSep' | 'valuesOnly'> }[] = [
  { id: 'sorted', label: 'Sắp xếp A→Z, nối key=value&…', set: { order: 'sorted', pairSep: '=', fieldSep: '&', valuesOnly: false } },
  { id: 'given', label: 'Giữ nguyên thứ tự', set: { order: 'given', pairSep: '=', fieldSep: '&', valuesOnly: false } },
]

export const isPreset = (o: SignOptions, id: string): boolean => {
  const p = PRESETS.find((x) => x.id === id)
  return !!p && o.order === p.set.order && o.pairSep === p.set.pairSep && o.fieldSep === p.set.fieldSep && o.valuesOnly === p.set.valuesOnly
}

/** HMAC-SHA256 and SHA512 are what nearly everyone uses, so they come first. */
export const SIGN_ALGORITHMS = ['sha256', 'sha512', 'sha384', 'sha1', 'md5'] as const

/** Which algorithm produced `expected`, and how `expected` is written. `set` holds lowercase hex digests. */
export function matchSignature<A extends string>(set: Record<A, string>, expected: string): { algorithm: A; format: DigestFormat } | null {
  const want = expected.replace(/\s+/g, '')
  const algorithm = matchHash(set, want)
  if (!algorithm) return null
  const format: DigestFormat = want.toLowerCase() !== set[algorithm] ? 'base64' : /[A-F]/.test(want) && !/[a-f]/.test(want) ? 'HEX' : 'hex'
  return { algorithm, format }
}

export const utf8Length = (text: string): number => new TextEncoder().encode(text).length
