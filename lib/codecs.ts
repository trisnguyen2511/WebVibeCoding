// Text converters for the Encode / Decode tool, and the guess at what a pasted string is.
// Everything works on UTF-8, so Vietnamese accents and emoji survive a round trip.
// Bad input throws a CodecError whose message is ready to show to the person; nothing here throws anything else.

import { decodeBase64, encodeBase64 } from './base64'

/** Told apart by name, not instanceof: a subclass of Error loses its prototype when compiled for old targets. */
export class CodecError extends Error {
  constructor(message: string) { super(message); this.name = 'CodecError' }
}
const isCodecError = (e: unknown): e is Error => e instanceof Error && e.name === 'CodecError'

export const CODECS = [['base64', 'Base64'], ['base64url', 'Base64URL'], ['url', 'URL'], ['hex', 'Hex'], ['html', 'HTML'], ['unicode', 'Unicode']] as const
export type CodecId = (typeof CODECS)[number][0]
export type Mode = 'encode' | 'decode'

const utf8 = (text: string) => new TextEncoder().encode(text)

/** Bytes as text, or a CodecError when they are not text at all (an image, a key, a hash). */
function fromUtf8(bytes: Uint8Array, what: string): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch {
    throw new CodecError(`${what} hợp lệ, nhưng bên trong là dữ liệu nhị phân chứ không phải chữ (${bytes.length} byte).`)
  }
}

// ── Base64 ───────────────────────────────────────────────────────

function base64Bytes(code: string): Uint8Array {
  const clean = code.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  const bad = /[^A-Za-z0-9+/]/.exec(clean)
  if (bad) throw new CodecError(`Không phải Base64: có ký tự «${bad[0]}» không thuộc bảng Base64.`)
  if (clean.length % 4 === 1) throw new CodecError('Không phải Base64: chuỗi bị thiếu hoặc thừa một ký tự.')
  try { return Uint8Array.from(atob(clean), (c) => c.charCodeAt(0)) } catch { throw new CodecError('Không phải Base64 hợp lệ.') }
}

// ── Hex ──────────────────────────────────────────────────────────

export const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** Accepts what people actually paste: spaces, colons, commas, 0x and \x in front of each byte. */
function hexBytes(code: string): Uint8Array {
  const clean = code.replace(/\\x|0x/gi, '').replace(/[\s:,;-]+/g, '')
  const bad = /[^0-9a-f]/i.exec(clean)
  if (bad) throw new CodecError(`Không phải hex: có ký tự «${bad[0]}». Hex chỉ gồm 0–9 và a–f.`)
  if (clean.length % 2) throw new CodecError('Hex phải có số ký tự chẵn: mỗi byte là 2 ký tự.')
  return Uint8Array.from({ length: clean.length / 2 }, (_, i) => parseInt(clean.slice(i * 2, i * 2 + 2), 16))
}

// ── HTML entities ────────────────────────────────────────────────

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', bull: '•', middot: '·', deg: '°', times: '×', divide: '÷', plusmn: '±',
  euro: '€', pound: '£', yen: '¥', cent: '¢', sect: '§', para: '¶', larr: '←', rarr: '→', uarr: '↑', darr: '↓', hearts: '♥', check: '✓',
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', eacute: 'é', egrave: 'è', ecirc: 'ê', iacute: 'í', igrave: 'ì', oacute: 'ó', ograve: 'ò',
  ocirc: 'ô', otilde: 'õ', uacute: 'ú', ugrave: 'ù', yacute: 'ý', Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Atilde: 'Ã', Eacute: 'É', Egrave: 'È',
  Ecirc: 'Ê', Iacute: 'Í', Igrave: 'Ì', Oacute: 'Ó', Ograve: 'Ò', Ocirc: 'Ô', Otilde: 'Õ', Uacute: 'Ú', Ugrave: 'Ù', Yacute: 'Ý',
}
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const ENTITY = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,10}));/g

const encodeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c])

/** Like a browser: an entity it does not know, or a number that is no character, is left as written. */
function decodeHtml(text: string): string {
  return text.replace(ENTITY, (all, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
    if (name !== undefined) return Object.prototype.hasOwnProperty.call(ENTITIES, name) ? ENTITIES[name] : all
    const code = dec !== undefined ? Number(dec) : parseInt(hex ?? '', 16)
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : all
  })
}

// ── Unicode escapes ──────────────────────────────────────────────

/** Everything beyond plain ASCII as \uXXXX, the way JSON and Java write it. Emoji become two escapes. */
const encodeUnicode = (text: string) => text.replace(/[^\x20-\x7e\n\r\t]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)

/** \uXXXX, \u{…} and \xXX. Anything half-written is left as it is. */
function decodeUnicode(text: string): string {
  return text.replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})/g, (all, wide: string | undefined, four: string | undefined, two: string | undefined) => {
    const code = parseInt(wide ?? four ?? two ?? '', 16)
    return code <= 0x10ffff ? (wide !== undefined ? String.fromCodePoint(code) : String.fromCharCode(code)) : all
  })
}

// ── One entry point ──────────────────────────────────────────────

function encode(id: CodecId, text: string): string {
  if (id === 'base64') return encodeBase64(text)
  if (id === 'base64url') return encodeBase64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  if (id === 'hex') return toHex(utf8(text))
  if (id === 'html') return encodeHtml(text)
  if (id === 'unicode') return encodeUnicode(text)
  try { return encodeURIComponent(text) } catch { throw new CodecError('Văn bản có một ký tự hỏng (nửa emoji) nên không mã hoá được.') }
}

function decode(id: CodecId, text: string): string {
  if (id === 'base64' || id === 'base64url') return fromUtf8(base64Bytes(text), 'Base64')
  if (id === 'hex') return fromUtf8(hexBytes(text), 'Hex')
  if (id === 'html') return decodeHtml(text)
  if (id === 'unicode') return decodeUnicode(text)
  const bad = /%(?![0-9a-fA-F]{2})/.exec(text)
  if (bad) throw new CodecError(`Không giải mã được: dấu % ở vị trí ${bad.index + 1} không đi kèm 2 ký tự hex. Dấu % thật phải viết là %25.`)
  try { return decodeURIComponent(text.trim()) } catch { throw new CodecError('Không giải mã được: các byte sau dấu % không ghép lại thành chữ UTF-8.') }
}

export interface Converted { output: string; error: string }

/** Never throws: the result is either text or a sentence saying what is wrong with the input. */
export function convert(id: CodecId, mode: Mode, input: string): Converted {
  if (input === '') return { output: '', error: '' }
  try {
    return { output: mode === 'encode' ? encode(id, input) : decode(id, input), error: '' }
  } catch (e) {
    return { output: '', error: isCodecError(e) ? e.message : 'Không xử lý được chuỗi này.' }
  }
}

/** For Base64 and hex that hold bytes rather than text: the bytes as hex, so they can still be read. */
export function binaryPreview(id: CodecId, input: string): string | null {
  try {
    const bytes = id === 'hex' ? hexBytes(input) : id === 'base64' || id === 'base64url' ? base64Bytes(input) : null
    if (!bytes || bytes.length === 0) return null
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); return null } catch { /* binary: fall through */ }
    return (toHex(bytes.slice(0, 256)).match(/.{2}/g) ?? []).join(' ') + (bytes.length > 256 ? ' …' : '')
  } catch {
    return null
  }
}

export interface TextInfo { chars: number; bytes: number; lines: number }

/** Characters as a person counts them (an emoji is one), and the size in UTF-8 bytes. */
export function textInfo(text: string): TextInfo {
  return { chars: Array.from(text).length, bytes: utf8(text).length, lines: text === '' ? 0 : text.split('\n').length }
}

// ── Guessing what was pasted ─────────────────────────────────────

export type GuessKind = 'jwt' | 'aes' | 'link' | CodecId
export interface Guess { kind: GuessKind; label: string }

const LABELS: Record<GuessKind, string> = {
  jwt: 'JWT', aes: 'văn bản đã mã hoá AES', link: 'đường link có tham số', base64: 'Base64', base64url: 'Base64URL', url: 'chuỗi URL-encode', hex: 'hex', html: 'HTML entity', unicode: 'Unicode escape',
}

/**
 * Text a person here would write or read: Latin letters with or without accents, digits, punctuation, emoji.
 * Random bytes that happen to form valid UTF-8 usually land in other scripts or control characters, and fail this.
 */
// One character class, not alternatives: on a long string a loop over alternatives can run the regex engine out of stack.
const READABLE = new RegExp('^[\\x20-\\x7e\\n\\r\\t\\p{Script=Latin}\\p{M}\\u00a0-\\u00bf\\u2000-\\u206f\\u20a0-\\u20bf\\p{Extended_Pictographic}\\ufe0f]+$', 'u')
const readable = (s: string) => READABLE.test(s)

function tryText(bytes: () => Uint8Array): string | null {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes()) } catch { return null }
}

/** What the input most likely is, or null for ordinary text. Meant to be cautious: a wrong guess is worse than none. */
export function detect(input: string): Guess | null {
  try { return guess(input) } catch { return null }
}

function guess(input: string): Guess | null {
  const text = input.trim()
  if (text.length < 4 || text.length > 200_000) return null
  const hit = (kind: GuessKind): Guess => ({ kind, label: LABELS[kind] })

  // JWT: three Base64URL parts, the first a JSON object.
  const token = text.replace(/^Bearer\s+/i, '')
  if (/^[\w-]+\.[\w-]+\.[\w-]*$/.test(token)) {
    try {
      const header: unknown = JSON.parse(decodeBase64(token.split('.')[0]))
      if (typeof header === 'object' && header !== null && !Array.isArray(header)) return hit('jwt')
    } catch { /* not a token */ }
  }
  if (/^wv2:[A-Za-z0-9+/]{40,}={0,2}$/.test(text)) return hit('aes')
  if (/^https?:\/\/\S+$/i.test(text) && /[?&][^=&#]+=/.test(text)) return hit('link')

  if (/%[0-9a-fA-F]{2}/.test(text) && !/%(?![0-9a-fA-F]{2})/.test(text)) {
    try { if (decodeURIComponent(text) !== text) return hit('url') } catch { /* stray bytes */ }
  }
  if (/\\u[0-9a-fA-F]{4}|\\u\{[0-9a-fA-F]{1,6}\}/.test(text)) return hit('unicode')
  if (decodeHtml(text) !== text) return hit('html')

  const single = text.replace(/\s+/g, '')
  // Hex: needs a letter (a plain number is not hex) and has to decode to readable text.
  const hex = single.replace(/^0x/i, '')
  if (hex.length >= 8 && hex.length % 2 === 0 && /^[0-9a-f]+$/i.test(hex) && /[a-f]/i.test(hex) && (hex === hex.toLowerCase() || hex === hex.toUpperCase())) {
    const decoded = tryText(() => hexBytes(hex))
    if (decoded !== null && readable(decoded)) return hit('hex')
  }
  // Base64: a plain word also uses only these letters, so it must look machine-made (mixed case or digits) and decode to readable text.
  const mixed = /[A-Z]/.test(single) && /[a-z]/.test(single) || /\d/.test(single) && /[A-Za-z]/.test(single)
  if (single.length >= 8 && mixed && !/\s/.test(text.replace(/\r?\n/g, ''))) {
    if (/^[A-Za-z0-9+/]+={0,2}$/.test(single) && single.length % 4 === 0) {
      const decoded = tryText(() => base64Bytes(single))
      if (decoded !== null && readable(decoded)) return hit('base64')
    }
    if (/^[A-Za-z0-9_-]+$/.test(single) && single.length % 4 !== 1 && (/[-_]/.test(single) || single.length % 4 !== 0)) {
      const decoded = tryText(() => base64Bytes(single))
      if (decoded !== null && readable(decoded)) return hit('base64url')
    }
  }
  return null
}
