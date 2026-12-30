/** @jest-environment node */
import { EXPORT_LANGS, exportRegex, type ExportLang } from '@/lib/regex-export'
import { REGEX_LIBRARY } from '@/lib/regex-library'

const code = (lang: ExportLang, pattern: string, flags = 'g') => exportRegex(lang, pattern, flags).code
const notes = (lang: ExportLang, pattern: string, flags = 'g') => exportRegex(lang, pattern, flags).notes.join('\n')

describe('JavaScript', () => {
  it('writes a literal that evaluates back to the same pattern', () => {
    for (const p of [...REGEX_LIBRARY.map((x) => [x.pattern, x.flags]), ['a/b', 'g'], ['[/]\\/', ''], ['a\nb\tc', 'g'], ['', 'g']]) {
      const literal = /^const re = (.*);$/m.exec(code('js', p[0], p[1]))![1]
      // eslint-disable-next-line no-new-func -- the point is to read the literal the way a JS file would
      const re = new Function(`return ${literal}`)() as RegExp
      expect(re.flags.split('').sort().join('')).toBe(p[1].split('').sort().join(''))
      if (p[0] === '') { expect(re.source).toBe('(?:)'); continue }
      for (const text of ['a/b', '/', 'a\nb\tc', 'x']) expect(text.match(re)?.[0]).toBe(text.match(new RegExp(p[0], p[1]))?.[0])
    }
  })
  it('escapes a bare slash, but not one that is already escaped or inside brackets', () => {
    expect(code('js', 'a/b\\/c[/]')).toContain('/a\\/b\\/c[/]/g')
    expect(code('js', 'a', 'g')).toContain('matchAll')
    expect(code('js', 'a', 'i')).toContain('re.exec(text)')
  })
})

describe('Python', () => {
  it('uses a raw string, re flags and (?P<name>…)', () => {
    expect(code('python', '(?<nam>\\d{4})-\\k<nam>', 'gim')).toContain('re.compile(r"(?P<nam>\\d{4})-(?P=nam)", re.IGNORECASE | re.MULTILINE)')
    expect(code('python', 'a', 'gs')).toContain('re.DOTALL')
    expect(code('python', 'a', 'g')).toContain('finditer')
    expect(code('python', 'a', '')).toContain('pattern.search(text)')
    expect(code('python', 'a', '')).toContain('re.compile(r"a")')
  })
  it('keeps quotes and slashes valid inside the raw string', () => {
    expect(code('python', '"a"')).toContain('r"\\"a\\""')
    expect(code('python', '\\"a')).toContain('r"\\"a"')
    expect(code('python', 'https?:\\/\\/x/y')).toContain('r"https?://x/y"')
    expect(code('python', 'a\nb')).toContain('r"a\\nb"')
  })
  it('rewrites characters given by code', () => {
    expect(exportRegex('python', '\\u{1F600}\\u00e1[\\u{1F600}]\\cJ\\0', 'u').source).toBe('\\U0001F600\\xE1[\\U0001F600]\\x0A\\x00')
    expect(exportRegex('python', '\\u1ebf', '').source).toBe('\\u1EBF')
  })
  it('warns about what Python does differently', () => {
    expect(notes('python', '\\p{L}+', 'gu')).toContain('pip install regex')
    expect(notes('python', '(?<=a+)b')).toContain('độ dài cố định')
    expect(notes('python', '\\d+')).toContain('re.ASCII')
    expect(notes('python', '(?<a>x)')).toContain('(?P<tên>…)')
    expect(notes('python', 'abc')).toBe('')
  })
})

describe('Go', () => {
  it('puts flags inside the pattern and uses a raw string', () => {
    expect(code('go', '\\d+', 'gim')).toContain('regexp.MustCompile(`(?im)\\d+`)')
    expect(code('go', '\\d+', 'g')).toContain('regexp.MustCompile(`\\d+`)')
    expect(code('go', 'a', 'g')).toContain('FindAllStringSubmatch(text, -1)')
    expect(code('go', 'a', '')).toContain('FindStringSubmatch(text)')
  })
  it('falls back to a quoted string when the pattern has a backtick', () => {
    expect(code('go', '`\\d"')).toContain('regexp.MustCompile("`\\\\d\\"")')
  })
  it('converts named groups and coded characters', () => {
    expect(exportRegex('go', '(?<id>\\u00e1\\u{1F600})', 'u').source).toBe('(?P<id>\\xE1\\x{1F600})')
  })
  it('says plainly when the pattern cannot work in Go', () => {
    expect(notes('go', '(?<!\\d)\\d{6}(?!\\d)')).toContain('không hỗ trợ lookahead/lookbehind')
    expect(notes('go', '(a)\\1')).toContain('tham chiếu ngược')
    expect(notes('go', 'abc')).toBe('')
  })
})

describe('Java', () => {
  it('doubles backslashes and escapes quotes in the string', () => {
    expect(code('java', '\\d+"\\\\', 'g')).toContain('Pattern.compile("\\\\d+\\"\\\\\\\\")')
    expect(code('java', 'a', 'gims')).toContain('Pattern.CASE_INSENSITIVE | Pattern.MULTILINE | Pattern.DOTALL')
    expect(code('java', 'a', 'giu')).toContain('Pattern.UNICODE_CASE')
    expect(code('java', 'a', 'g')).toContain('while (m.find())')
    expect(code('java', 'a', '')).toContain('if (m.find())')
    expect(exportRegex('java', '\\u{1F600}', 'u').source).toBe('\\x{1F600}')
  })
  it('warns about group names Java refuses', () => {
    expect(notes('java', '(?<so_tien>\\d+)')).toContain('Tên nhóm')
    expect(notes('java', '(?<ngay>\\d+)')).toBe('')
  })
})

describe('PHP', () => {
  it('delimits with slashes, escaping the ones in the pattern, and doubles backslashes', () => {
    expect(code('php', 'https?://x[/]\\/', 'gi')).toContain("$pattern = '/https?:\\\\/\\\\/x[\\\\/]\\\\//i';")
    expect(code('php', "it's \\d", 'g')).toContain("$pattern = '/it\\'s \\\\d/';")
    expect(code('php', 'a', 'g')).toContain('preg_match_all')
    expect(code('php', 'a', '')).toContain('if (preg_match(')
  })
  it('adds the u flag whenever the pattern goes beyond ASCII', () => {
    expect(code('php', 'đ+', 'g')).toContain("/đ+/u'")
    expect(code('php', '\\p{L}', 'gu')).toContain("/u'")
    expect(code('php', '\\u00e1', 'g')).toContain("/\\\\xE1/u'")
    expect(code('php', '[a-z]+\\d', 'g')).toContain("/[a-z]+\\\\d/'")
    expect(notes('php', 'đ+')).toContain('UTF-8')
  })
})

it('offers the five languages and always returns a snippet', () => {
  expect(EXPORT_LANGS.map(([id]) => id)).toEqual(['js', 'python', 'go', 'java', 'php'])
  for (const [lang] of EXPORT_LANGS) {
    for (const p of ['', '(', '[', '\\', 'a)', ...REGEX_LIBRARY.map((x) => x.pattern)]) {
      const out = exportRegex(lang, p, 'g')
      expect(out.code.length).toBeGreaterThan(10)
      expect(out.code).not.toMatch(/\r|\t\t\t/)
    }
    expect(exportRegex(lang, 'a)', 'g').notes.join(' ')).toContain('chưa nhận ra')
  }
})
