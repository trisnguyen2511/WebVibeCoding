export const REGEX_FLAGS = ['g', 'i', 'm', 's', 'u', 'y'] as const
export type RegexFlag = (typeof REGEX_FLAGS)[number]

export const MAX_MATCHES = 1000

export interface RegexMatch { value: string; index: number; groups: { name: string; value: string | null }[] }
export interface RegexJob { pattern: string; flags: string; text: string; replacement: string }
export interface RegexResult { matches: RegexMatch[]; more: boolean; replaced: string; error: string | null }

/** Runs in a worker: a bad pattern can take practically forever, so the page must be able to kill it. */
export function runRegex({ pattern, flags, text, replacement }: RegexJob): RegexResult {
  let re: RegExp
  try { re = new RegExp(pattern, flags) } catch (e) {
    return { matches: [], more: false, replaced: text, error: e instanceof Error ? e.message : 'Invalid pattern' }
  }
  const found: RegExpExecArray[] = []
  let more = false
  if (flags.includes('g')) {
    const all = text.matchAll(re)
    for (let next = all.next(); !next.done; next = all.next()) {
      if (found.length === MAX_MATCHES) { more = true; break }
      found.push(next.value as RegExpExecArray)
    }
  } else {
    const m = re.exec(text)
    if (m) found.push(m)
  }
  const matches = found.map((m) => {
    return {
      value: m[0],
      index: m.index,
      groups: m.slice(1).map((value: string | undefined, i) => ({ name: nameOf(pattern, i) ?? String(i + 1), value: value ?? null })),
    }
  })
  return { matches, more, replaced: text.replace(re, replacement), error: null }
}

/** Name of the i-th capture group (0-based), read from the pattern itself. */
function nameOf(pattern: string, i: number): string | null {
  let seen = -1
  let inClass = false
  for (let p = 0; p < pattern.length; p++) {
    const c = pattern[p]
    if (c === '\\') { p++; continue }
    if (inClass) { if (c === ']') inClass = false; continue }
    if (c === '[') { inClass = true; continue }
    if (c !== '(') continue
    const named = /^\(\?<([^>=!]+)>/.exec(pattern.slice(p))
    if (pattern[p + 1] === '?' && !named) continue
    if (++seen === i) return named ? named[1] : null
  }
  return null
}

export interface Segment { text: string; match: number | null }

/** The text cut into plain and matched pieces, ready to render. */
export function segments(text: string, matches: RegexMatch[]): Segment[] {
  const out: Segment[] = []
  let at = 0
  matches.forEach((m, i) => {
    if (m.index > at) out.push({ text: text.slice(at, m.index), match: null })
    out.push({ text: m.value, match: i })
    at = m.index + m.value.length
  })
  if (at < text.length) out.push({ text: text.slice(at), match: null })
  return out
}
