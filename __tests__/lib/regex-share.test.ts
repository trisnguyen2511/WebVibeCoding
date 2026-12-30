/** @jest-environment node */
import { runRegex } from '@/lib/regex-run'
import { MAX_SAVED_TEXT, MAX_SHARED_TEXT, cleanFlags, fromQuery, matchesAsJson, matchesAsLines, parseSaved, serializeState, shareUrl } from '@/lib/regex-share'

const state = { pattern: '(?<ngay>\\d{1,2})/(\\d{1,2})', flags: 'gi', text: 'Ngày 28/12 và 1/1\nTiếng Việt có dấu & ký tự = ? # +', replacement: '$2-$1' }

it('keeps only known flags, once each, in order', () => {
  expect(cleanFlags('yugmis')).toBe('gimsuy')
  expect(cleanFlags('ggxdv!i')).toBe('gi')
  expect(cleanFlags('')).toBe('')
  for (const junk of [null, undefined, 5, ['g'], {}]) expect(cleanFlags(junk)).toBe('')
})

it('saves and restores exactly what was typed', () => {
  expect(parseSaved(serializeState(state))).toEqual(state)
  expect(parseSaved(serializeState({ ...state, text: 'x'.repeat(MAX_SAVED_TEXT) }))?.text).toHaveLength(MAX_SAVED_TEXT)
})

it('drops a test string too long to store but keeps the pattern', () => {
  expect(parseSaved(serializeState({ ...state, text: 'x'.repeat(MAX_SAVED_TEXT + 1) }))).toEqual({ ...state, text: '' })
})

it('reads whatever is in storage without trusting it', () => {
  for (const junk of [null, '', 'x', '{', '[]', 'null', '5', '"g"']) expect(parseSaved(junk)).toBeNull()
  expect(parseSaved('{}')).toEqual({ pattern: '', flags: '', text: '', replacement: '' })
  expect(parseSaved('{"pattern":5,"flags":"gzz","text":["a"],"replacement":null}')).toEqual({ pattern: '', flags: 'g', text: '', replacement: '' })
})

it('makes a link that opens to the same pattern, flags and text', () => {
  const { url, textDropped } = shareUrl('https://example.com/tools/regex-tester', state)
  expect(textDropped).toBe(false)
  expect(url.startsWith('https://example.com/tools/regex-tester?pattern=')).toBe(true)
  expect(url).not.toMatch(/[\s#]/)
  expect(fromQuery(new URL(url).search)).toEqual({ ...state, replacement: '' })
})

it('carries patterns full of URL-special characters and emoji', () => {
  for (const pattern of ['a+b&c=d#e%20?', '\\p{L}+|😀', 'https?:\\/\\/[^\\s<>"\']+', ' ', '']) {
    const { url } = shareUrl('/tools/regex-tester', { pattern, flags: 'gu', text: 'đ & + % #' })
    expect(fromQuery(url.slice(url.indexOf('?')))).toEqual({ pattern, flags: 'gu', text: 'đ & + % #', replacement: '' })
  }
})

it('leaves a very long test string out of the link and says so', () => {
  const long = shareUrl('/r', { ...state, text: 'x'.repeat(MAX_SHARED_TEXT + 1) })
  expect(long.textDropped).toBe(true)
  expect(long.url).not.toContain('text=')
  expect(shareUrl('/r', { ...state, text: 'x'.repeat(MAX_SHARED_TEXT) }).textDropped).toBe(false)
})

it('reads links by hand: no pattern is no link, no flags means find all', () => {
  expect(fromQuery('')).toBeNull()
  expect(fromQuery('?text=abc&flags=g')).toBeNull()
  expect(fromQuery('?pattern=%5Cd%2B')).toEqual({ pattern: '\\d+', flags: 'g', text: '', replacement: '' })
  expect(fromQuery('?pattern=a&flags=')).toEqual({ pattern: 'a', flags: '', text: '', replacement: '' })
  expect(fromQuery('?pattern=a&flags=iXg&text=a+b')).toEqual({ pattern: 'a', flags: 'gi', text: 'a b', replacement: '' })
  expect(fromQuery(`?pattern=${'a'.repeat(6000)}`)?.pattern).toBe('')
})

it('copies matches as lines and as JSON with named and numbered groups', () => {
  const { matches } = runRegex({ ...state, replacement: '' })
  expect(matchesAsLines(matches)).toBe('28/12\n1/1')
  expect(JSON.parse(matchesAsJson(matches))).toEqual([
    { match: '28/12', index: 5, groups: { ngay: '28', 2: '12' } },
    { match: '1/1', index: 14, groups: { ngay: '1', 2: '1' } },
  ])
  const plain = runRegex({ pattern: 'ệ|(x)?t', flags: 'g', text: 'Việt', replacement: '' }).matches
  expect(JSON.parse(matchesAsJson(plain))).toEqual([{ match: 'ệ', index: 2, groups: { 1: null } }, { match: 't', index: 3, groups: { 1: null } }])
  expect(matchesAsJson([])).toBe('[]')
  expect(matchesAsLines([])).toBe('')
})
