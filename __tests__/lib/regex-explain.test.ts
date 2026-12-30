/** @jest-environment node */
import { FLAG_NOTES, explainRegex, friendlyRegexError, tokenizeRegex } from '@/lib/regex-explain'
import { REGEX_FLAGS } from '@/lib/regex-run'

const notes = (pattern: string, flags = '') => explainRegex(pattern, flags).map((t) => [t.raw, t.note])
const kinds = (pattern: string, flags = '') => tokenizeRegex(pattern, flags).map((t) => t.kind)
const note = (pattern: string, flags = '') => { const all = explainRegex(pattern, flags); expect(all).toHaveLength(1); return all[0].note }

describe('tokenizeRegex', () => {
  it('always gives the pattern back, whatever was typed', () => {
    const odd = ['', 'abc', '(', ')', '[', '[]', '[^]', '\\', 'a{2', 'a{,3}', '(?', '(?<', '(?<a', '(?i)x', '(?i:x)', '***', '[a-', '[\\', '\\p{', '\\u12', '\\k<x', '\\c', 'a|', '||', '😀+', 'Tiếng Việt', '(?<=a)(?<!b)(?=c)(?!d)', '\\x4', '[\\d-z]', '[a-z-0]', '\n\t ', '\\07', '\\8', '{}', ']}']
    for (const p of odd) for (const f of ['', 'u', 'gimsuy']) expect(tokenizeRegex(p, f).map((t) => t.raw).join('')).toBe(p)
  })

  it('never throws and stays quick on a very long pattern', () => {
    const long = '(?:a[b-d]\\d{2,3}|é+?)'.repeat(5000)
    const started = Date.now()
    const tokens = tokenizeRegex(long, 'u')
    expect(tokens.map((t) => t.raw).join('')).toBe(long)
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('numbers capturing groups, names the named ones, and tracks depth', () => {
    const t = tokenizeRegex('(a)(?:b(?<ten>c))(?=d)')
    expect(t.filter((x) => x.kind === 'open').map((x) => [x.raw, x.group, x.number, x.name])).toEqual([
      ['(', 'capture', 1, undefined], ['(?:', 'plain', undefined, undefined], ['(?<ten>', 'named', 2, 'ten'], ['(?=', 'ahead', undefined, undefined],
    ])
    expect(t.map((x) => x.depth)).toEqual([0, 1, 0, 0, 1, 1, 2, 1, 0, 0, 1, 0])
    expect(t.filter((x) => x.kind === 'close').map((x) => x.note)).toEqual(['hết nhóm 1', 'hết nhóm 2', 'hết nhóm gom', 'hết phần nhìn trước'])
    expect(t.map((x) => x.start)).toEqual([0, 1, 2, 3, 6, 7, 14, 15, 16, 17, 20, 21])
  })

  it('tells brackets, groups and repeats apart from the same characters used literally', () => {
    expect(kinds('[(.*+?^$|)]')).toEqual(['set'])
    expect(kinds('\\(\\[\\.')).toEqual(['escaped', 'escaped', 'escaped'])
    expect(kinds('a{2,3}b{x}')).toEqual(['literal', 'repeat', 'literal', 'literal', 'literal', 'literal'])
    expect(kinds('[\\]]a')).toEqual(['set', 'literal'])
    expect(kinds('(?<=a)b(?<!c)')).toEqual(['open', 'literal', 'close', 'literal', 'open', 'literal', 'close'])
  })
})

describe('explanations', () => {
  it('explains the everyday pieces in short Vietnamese', () => {
    expect(note('\\d')).toBe('một chữ số (0–9)')
    expect(note('\\D')).toBe('một ký tự không phải chữ số')
    expect(note('\\w')).toContain('chữ cái không dấu')
    expect(note('\\s')).toContain('khoảng trắng')
    expect(note('\\b')).toContain('ranh giới từ')
    expect(note('.')).toBe('một ký tự bất kỳ, trừ xuống dòng')
    expect(note('.', 's')).toBe('một ký tự bất kỳ, kể cả xuống dòng')
    expect(note('^')).toBe('đầu chuỗi')
    expect(note('^', 'm')).toBe('đầu mỗi dòng')
    expect(note('$')).toBe('cuối chuỗi')
    expect(note('$', 'gm')).toBe('cuối mỗi dòng')
    expect(note('|')).toBe('hoặc')
    expect(note('\\n')).toBe('xuống dòng')
    expect(note('\\t')).toBe('tab')
    expect(note('\\.')).toBe('đúng ký tự «.»')
    expect(note('a')).toBe('đúng ký tự «a»')
    expect(note(' ')).toBe('đúng ký tự dấu cách')
    expect(note('abc')).toBe('đúng chuỗi «abc»')
    expect(note('a\\.b')).toBe('đúng chuỗi «a.b»')
  })

  it('explains repeats, lazy or not', () => {
    expect(notes('a*')[1]).toEqual(['*', 'lặp 0 lần trở lên'])
    expect(notes('a+')[1]).toEqual(['+', 'lặp 1 lần trở lên'])
    expect(notes('a?')[1]).toEqual(['?', 'có hoặc không (0 hoặc 1 lần)'])
    expect(notes('a{3}')[1]).toEqual(['{3}', 'lặp đúng 3 lần'])
    expect(notes('a{2,}')[1]).toEqual(['{2,}', 'lặp 2 lần trở lên'])
    expect(notes('a{2,4}')[1]).toEqual(['{2,4}', 'lặp 2 đến 4 lần'])
    expect(notes('a+?')[1]).toEqual(['+?', 'lặp 1 lần trở lên, lấy ít nhất có thể'])
    expect(notes('a*?')[1]).toEqual(['*?', 'lặp 0 lần trở lên, lấy ít nhất có thể'])
    expect(notes('a{2,4}?')[1]).toEqual(['{2,4}?', 'lặp 2 đến 4 lần, lấy ít nhất có thể'])
    expect(notes('a??')[1][1]).toBe('có hoặc không (0 hoặc 1 lần), lấy ít nhất có thể')
  })

  it('keeps the character before a repeat on its own line', () => {
    expect(notes('abc+d')).toEqual([['ab', 'đúng chuỗi «ab»'], ['c', 'đúng ký tự «c»'], ['+', 'lặp 1 lần trở lên'], ['d', 'đúng ký tự «d»']])
    expect(notes('ab?')).toEqual([['a', 'đúng ký tự «a»'], ['b', 'đúng ký tự «b»'], ['?', 'có hoặc không (0 hoặc 1 lần)']])
    expect(notes('https?:\\/\\/').map(([raw]) => raw)).toEqual(['http', 's', '?', ':\\/\\/'])
    expect(notes('https?:\\/\\/')[3][1]).toBe('đúng chuỗi «://»')
  })

  it('explains groups, lookarounds and references back', () => {
    expect(notes('(a)')[0]).toEqual(['(', 'mở nhóm 1: ghi nhớ phần khớp bên trong'])
    expect(notes('(?<nam>\\d{4})')[0]).toEqual(['(?<nam>', 'mở nhóm 1, tên «nam»: ghi nhớ phần khớp bên trong'])
    expect(notes('(?:a)')[0][1]).toContain('không ghi nhớ')
    expect(notes('(?=a)')[0][1]).toBe('nhìn trước: ngay sau chỗ này phải là…')
    expect(notes('(?!a)')[0][1]).toBe('nhìn trước: ngay sau chỗ này không được là…')
    expect(notes('(?<=a)')[0][1]).toBe('nhìn sau: ngay trước chỗ này phải là…')
    expect(notes('(?<!a)')[0][1]).toBe('nhìn sau: ngay trước chỗ này không được là…')
    expect(notes('(a)\\1')[3]).toEqual(['\\1', 'lặp lại đúng đoạn mà nhóm 1 đã khớp'])
    expect(notes('(?<x>a)\\k<x>')[3]).toEqual(['\\k<x>', 'lặp lại đúng đoạn mà nhóm «x» đã khớp'])
  })

  it('explains character classes: ranges, shorthands, negation, dashes', () => {
    expect(note('[a-z]')).toBe('một ký tự thuộc: a đến z')
    expect(note('[a-zA-Z0-9_]')).toBe('một ký tự thuộc: a đến z, A đến Z, 0 đến 9, «_»')
    expect(note('[^\\s<>]')).toBe('một ký tự không thuộc: khoảng trắng, «<», «>»')
    expect(note('[\\w.+-]')).toBe('một ký tự thuộc: chữ không dấu, số, _, «.», «+», «-»')
    expect(note('[ .-]')).toBe('một ký tự thuộc: dấu cách, «.», «-»')
    expect(note('[-a]')).toBe('một ký tự thuộc: «-», «a»')
    expect(note('[\\d-z]')).toBe('một ký tự thuộc: chữ số, «-», «z»')
    expect(note('[\\]\\\\]')).toBe('một ký tự thuộc: «]», «\\»')
    expect(note('[^]')).toBe('một ký tự bất kỳ, kể cả xuống dòng')
    expect(note('[à-ỹ]')).toBe('một ký tự thuộc: à đến ỹ')
    expect(note('[\\p{L}\\p{M}]', 'u')).toContain('chữ cái của mọi ngôn ngữ')
    expect(note('[abcdefghijkl]')).toContain('… (4 mục nữa)')
  })

  it('explains Unicode properties and coded characters, only when they mean that', () => {
    expect(note('\\p{L}', 'u')).toBe('một ký tự là chữ cái của mọi ngôn ngữ, kể cả chữ có dấu')
    expect(note('\\P{L}', 'u')).toBe('một ký tự không phải chữ cái của mọi ngôn ngữ, kể cả chữ có dấu')
    expect(note('\\p{Lu}', 'u')).toBe('một ký tự là chữ cái in hoa')
    expect(note('\\p{Script=Latin}', 'u')).toBe('một ký tự là chữ thuộc hệ chữ Latin')
    expect(note('\\p{Xyz}', 'u')).toBe('một ký tự là ký tự thuộc nhóm Unicode «Xyz»')
    expect(tokenizeRegex('\\p{L}')[0]).toMatchObject({ kind: 'unknown', raw: '\\p{L}' })
    expect(tokenizeRegex('\\p{L}')[0].note).toContain('cờ u')
    expect(note('\\u00e1')).toBe('ký tự «á» (U+00E1)')
    expect(note('\\x41')).toBe('ký tự «A» (U+0041)')
    expect(note('\\u{1F600}', 'u')).toBe('ký tự «😀» (U+1F600)')
    expect(tokenizeRegex('\\u{1F600}', 'u')[0].codePoint).toBe(0x1f600)
    expect(note('\\x0a')).toBe('xuống dòng')
  })

  it('says so instead of guessing when a piece is not understood', () => {
    const unknown = (p: string, f = '') => tokenizeRegex(p, f).filter((t) => t.kind === 'unknown' || (t.kind === 'open' && t.group === 'unknown')).map((t) => t.raw)
    expect(unknown('a)')).toEqual([')'])
    expect(unknown('[abc')).toEqual(['[abc'])
    expect(unknown('*a')).toEqual(['*'])
    expect(unknown('a**')).toEqual(['*'])
    expect(unknown('(+a)')).toEqual(['+'])
    expect(unknown('a|+')).toEqual(['+'])
    expect(unknown('(?i:a)')).toEqual(['(?i:'])
    expect(unknown('(?i)a')).toEqual(['(?i'])
    expect(unknown('a\\')).toEqual(['\\'])
    expect(unknown('(a)\\2')).toEqual(['\\2'])
    expect(unknown('\\07')).toEqual(['\\07'])
    expect(unknown('\\k<x>')).toEqual(['\\k<x>'])
    expect(unknown('(?<y>a)\\k<x>')).toEqual(['\\k<x>'])
    expect(unknown('\\k<x>(?<x>a)')).toEqual([])
    expect(unknown('\\u{1F600}')).toEqual(['\\u{1F600}'])
    expect(tokenizeRegex('\\u{1F600}')[0].note).toContain('cờ u')
    expect(unknown('\\u{1F600}', 'u')).toEqual([])
    expect(unknown('\\q', 'u')).toEqual(['\\q'])
    expect(unknown('\\q')).toEqual([])
    for (const t of tokenizeRegex('a)[x', 'u')) expect(t.note.length).toBeGreaterThan(0)
  })

  it('has a label and a meaning for every flag the tool offers', () => {
    for (const f of REGEX_FLAGS) {
      expect(FLAG_NOTES[f].label.length).toBeGreaterThan(3)
      expect(FLAG_NOTES[f].label.length).toBeLessThanOrEqual(22)
      expect(FLAG_NOTES[f].note.length).toBeGreaterThan(10)
    }
  })
})

describe('friendlyRegexError', () => {
  const engine = (pattern: string, flags = '') => { try { new RegExp(pattern, flags); return '' } catch (e) { return e instanceof Error ? e.message : '' } }

  it('says the usual mistakes in Vietnamese, from what the engine really reports', () => {
    const cases: [string, string, string][] = [
      ['(', '', 'thiếu dấu )'], ['a)', '', 'thừa dấu )'], ['[a', '', 'thiếu dấu ]'], ['*a', '', 'không có gì để lặp'], ['a{3,1}', '', 'số đầu phải nhỏ hơn'],
      ['[z-a]', '', 'bị ngược'], ['a\\', '', 'đứng cuối'], ['(?<a>x)(?<a>y)', '', 'trùng tên'], ['(?<1>x)', '', 'tên nhóm'], ['\\k<x>(?<y>a)', '', 'nhóm không có'],
      ['\\p{Nope}', 'u', '\\p{…}'], ['\\u12', 'u', '\\u'], ['a{', 'u', '\\{'], ['\\q', 'u', 'không cần thoát'], ['(?x)', '', 'sai cú pháp'],
    ]
    for (const [pattern, flags, part] of cases) {
      const message = engine(pattern, flags)
      expect([pattern, message]).not.toEqual([pattern, ''])
      expect(friendlyRegexError(message)).toContain(part)
      expect(friendlyRegexError(message).startsWith('Mẫu chưa đúng: ')).toBe(true)
    }
  })

  it('passes an unfamiliar message on without the engine lead-in, and never returns nothing', () => {
    expect(friendlyRegexError('Invalid regular expression: /a/b/g: Some new complaint')).toBe('Mẫu chưa đúng: Some new complaint')
    expect(friendlyRegexError('weird')).toBe('Mẫu chưa đúng: weird')
    expect(friendlyRegexError('')).toBe('Mẫu chưa đúng: ')
  })
})
