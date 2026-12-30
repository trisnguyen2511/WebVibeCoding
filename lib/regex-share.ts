// What the regex tester remembers between visits, and the link that carries a pattern to someone else.
// Both come from outside the page (storage, the address bar), so everything is checked before use.

import { REGEX_FLAGS, type RegexMatch } from './regex-run'

export const REGEX_STATE_KEY = 'wv-regex-state'
/** Longer test strings are kept on screen but not written to storage. */
export const MAX_SAVED_TEXT = 50_000
/** A link longer than this stops working in chat apps and some browsers, so the test string is left out. */
export const MAX_SHARED_TEXT = 1500
const MAX_PATTERN = 5000

export interface RegexState { pattern: string; flags: string; text: string; replacement: string }

/** Only the flags the tool knows, each once, in the usual order. */
export const cleanFlags = (flags: unknown): string => (typeof flags === 'string' ? REGEX_FLAGS.filter((f) => flags.includes(f)).join('') : '')

const str = (v: unknown, max: number): string => (typeof v === 'string' && v.length <= max ? v : '')

export function parseSaved(raw: string | null): RegexState | null {
  if (!raw) return null
  try {
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return null
    const o = v as Record<string, unknown>
    return { pattern: str(o.pattern, MAX_PATTERN), flags: cleanFlags(o.flags), text: str(o.text, MAX_SAVED_TEXT), replacement: str(o.replacement, MAX_PATTERN) }
  } catch {
    return null
  }
}

export function serializeState(s: RegexState): string {
  return JSON.stringify({ pattern: str(s.pattern, MAX_PATTERN), flags: cleanFlags(s.flags), text: str(s.text, MAX_SAVED_TEXT), replacement: str(s.replacement, MAX_PATTERN) })
}

/** The pattern a link asks for, or null when the address carries none. A link without flags means "find all". */
export function fromQuery(search: string): RegexState | null {
  const q = new URLSearchParams(search)
  const pattern = q.get('pattern')
  if (pattern === null) return null
  return { pattern: str(pattern, MAX_PATTERN), flags: q.has('flags') ? cleanFlags(q.get('flags')) : 'g', text: str(q.get('text') ?? '', MAX_SAVED_TEXT), replacement: '' }
}

/** `base` is the page address without query. A very long test string is dropped rather than making a link nobody can open. */
export function shareUrl(base: string, s: Pick<RegexState, 'pattern' | 'flags' | 'text'>): { url: string; textDropped: boolean } {
  const textDropped = s.text.length > MAX_SHARED_TEXT
  const q = new URLSearchParams({ pattern: s.pattern, flags: cleanFlags(s.flags) })
  if (s.text && !textDropped) q.set('text', s.text)
  return { url: `${base}?${q.toString()}`, textDropped }
}

/** Every match on its own line, for pasting into a sheet or a chat. */
export const matchesAsLines = (matches: RegexMatch[]): string => matches.map((m) => m.value).join('\n')

/** Matches with position and groups. Named groups go by name, the others by number. */
export function matchesAsJson(matches: RegexMatch[]): string {
  return JSON.stringify(matches.map((m) => ({
    match: m.value,
    index: m.index,
    ...(m.groups.length ? { groups: Object.fromEntries(m.groups.map((g) => [g.name, g.value])) } : {}),
  })), null, 2)
}
