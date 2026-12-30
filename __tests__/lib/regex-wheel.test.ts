import { fitText, itemAt, landOn, parseList, sanitizeWheel } from '@/lib/lucky-wheel'
import { MAX_MATCHES, runRegex, segments } from '@/lib/regex-run'

const run = (pattern: string, flags: string, text: string, replacement = '') => runRegex({ pattern, flags, text, replacement })

describe('runRegex', () => {
  it('lists matches with named, numbered and missing groups', () => {
    const r = run('(?<d>\\d+)[(](x)?(?:y)?\\(?', 'g', '12(x 7(')
    expect(r.matches.map((m) => [m.value, m.index])).toEqual([['12(x', 0], ['7(', 5]])
    expect(r.matches[1].groups).toEqual([{ name: 'd', value: '7' }, { name: '2', value: null }])
  })
  it('stops at one match without g, handles empty matches and Unicode', () => {
    expect(run('a', '', 'aaa').matches).toHaveLength(1)
    expect(run('x*', 'gu', 'a😀').matches.map((m) => m.index)).toEqual([0, 1, 3])
    expect(run('\\p{L}+', 'gu', 'Nguyễn Ấ').matches.map((m) => m.value)).toEqual(['Nguyễn', 'Ấ'])
  })
  it('replaces, reports bad patterns, caps the list', () => {
    expect(run('(\\d+)-(\\d+)', 'g', '1-2 3-4', '$2/$1').replaced).toBe('2/1 4/3')
    expect(run('(', 'g', 'x').error).toBeTruthy()
    const many = run('a', 'g', 'a'.repeat(MAX_MATCHES + 5))
    expect([many.matches.length, many.more]).toEqual([MAX_MATCHES, true])
    expect(run('a', 'g', 'a'.repeat(MAX_MATCHES)).more).toBe(false)
  })
  it('cuts text into pieces that add up to the original', () => {
    for (const [p, t] of [['b', 'abcb'], ['x*', 'axa'], ['z', 'abc'], ['.', 'ab']]) {
      expect(segments(t, run(p, 'g', t).matches).map((s) => s.text).join('')).toBe(t)
    }
  })
})

describe('lucky wheel helpers', () => {
  it('finds the item under the pointer', () => {
    expect([itemAt(0, 4), itemAt(1, 4), itemAt(-1, 4), itemAt(359, 4), itemAt(90, 4), itemAt(3600, 7)]).toEqual([0, 3, 0, 0, 3, 0])
  })
  it('always lands inside the chosen slice, going forward', () => {
    for (const count of [2, 3, 7, 60, 100]) for (let i = 0; i < count; i++) for (const spot of [0, 0.5, 0.999]) for (const start of [0, 123.4, 98765.4]) {
      const end = landOn(i, count, start, 3, spot)
      expect(itemAt(end, count)).toBe(i)
      expect(end - start).toBeGreaterThanOrEqual(1080)
      expect(end - start).toBeLessThan(1440)
    }
  })
  it('parses pasted lists without dropping long names', () => {
    expect(parseList(' An\r\nBình, Chi;;\n' + 'x'.repeat(80))).toEqual(['An', 'Bình', 'Chi', 'x'.repeat(60)])
  })
  it('fits labels by width', () => {
    const w = (s: string) => Array.from(s).length
    expect(fitText('Nguyễn', 10, w)).toBe('Nguyễn')
    expect(fitText('Nguyễn Văn An', 8, w)).toBe('Nguyễn…')
    expect(fitText('😀😀😀', 1, w)).toBe('😀…')
  })
  it('restores saved wheels and refuses broken ones', () => {
    expect(sanitizeWheel({ items: ['a'] }, 7, 5)).toBeNull()
    expect(sanitizeWheel('x', 7, 5)).toBeNull()
    expect(sanitizeWheel({ items: ['a', 'b', 3], preset: 99, speed: -1, removeWinner: 1, history: 'x' }, 7, 5))
      .toEqual({ items: ['a', 'b'], preset: -1, speed: 1, removeWinner: false, history: [], muted: false, draw: 1, ranked: false })
  })
})
