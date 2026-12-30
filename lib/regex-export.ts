// The pattern on screen as code that can be pasted into a project: JavaScript, Python, Go, Java, PHP.
// Each language quotes strings and spells a few things differently, and some lack features JavaScript has;
// the notes say so instead of handing over code that silently behaves differently.

import { tokenizeRegex, type RegexToken, type SetItem } from './regex-explain'

export const EXPORT_LANGS = [['js', 'JavaScript'], ['python', 'Python'], ['go', 'Go'], ['java', 'Java'], ['php', 'PHP']] as const
export type ExportLang = (typeof EXPORT_LANGS)[number][0]

export interface RegexExport {
  /** The pattern as it must be written in that language's regex syntax, before any string quoting. */
  source: string
  /** A complete snippet. */
  code: string
  /** Things that differ from JavaScript, in Vietnamese. Empty when the pattern carries over as is. */
  notes: string[]
}

const hex = (n: number, width = 0) => n.toString(16).toUpperCase().padStart(width, '0')

/** A character given by its code, in the spelling the language understands. */
function codeChar(code: number, lang: ExportLang): string {
  if (lang === 'python') return code <= 0xff ? `\\x${hex(code, 2)}` : code <= 0xffff ? `\\u${hex(code, 4)}` : `\\U${hex(code, 8)}`
  return code <= 0xff ? `\\x${hex(code, 2)}` : `\\x{${hex(code)}}`
}

const RAW_CONTROL: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' }

/** One character or escape, inside or outside [...]. */
function piece(raw: string, kind: RegexToken['kind'] | SetItem['kind'], codePoint: number | undefined, lang: ExportLang, inSet: boolean): string {
  // A real line break or tab typed into the pattern would break a one-line string.
  if (kind === 'literal' && raw in RAW_CONTROL) return RAW_CONTROL[raw]
  if (lang === 'js') return kind === 'literal' && raw === '/' && !inSet ? '\\/' : raw
  // \/ is only needed inside a JavaScript /…/; PHP needs it for the same reason, the others read it as a plain slash.
  if (raw === '/' || raw === '\\/') return lang === 'php' ? '\\/' : '/'
  if (kind === 'char' && codePoint !== undefined && /^\\(?:u|c|0|v|b)/.test(raw)) return codeChar(codePoint, lang)
  return raw
}

function convert(t: RegexToken, lang: ExportLang): string {
  if (lang !== 'js') {
    const oldStyle = lang === 'python' || lang === 'go'
    if (t.kind === 'open' && t.group === 'named' && oldStyle) return `(?P<${t.name}>`
    if (t.kind === 'backref' && t.name !== undefined && lang === 'python') return `(?P=${t.name})`
  }
  if (t.kind === 'set' && t.items) return `[${t.negated ? '^' : ''}${t.items.map((x) => piece(x.raw, x.kind, x.codePoint, lang, true)).join('')}]`
  return piece(t.raw, t.kind, t.codePoint, lang, false)
}

/** Flags as (?i)-style letters at the front of the pattern: Go has no other way to set them. */
const inline = (flags: string) => ['i', 'm', 's'].filter((f) => flags.includes(f)).join('')

function findNotes(tokens: RegexToken[], flags: string, lang: ExportLang): string[] {
  const has = (test: (t: RegexToken) => boolean) => tokens.some(test)
  const behind = has((t) => t.kind === 'open' && (t.group === 'behind' || t.group === 'not-behind'))
  const ahead = has((t) => t.kind === 'open' && (t.group === 'ahead' || t.group === 'not-ahead'))
  const named = has((t) => t.kind === 'open' && t.group === 'named')
  const backref = has((t) => t.kind === 'backref')
  const property = has((t) => t.kind === 'property' || (t.items ?? []).some((x) => x.kind === 'property'))
  const shorthand = has((t) => t.kind === 'class' || (t.kind === 'anchor' && t.raw.startsWith('\\')) || (t.items ?? []).some((x) => x.kind === 'class'))
  const notes: string[] = []
  if (has((t) => t.kind === 'unknown' || t.group === 'unknown')) notes.push('Có phần của mẫu chưa nhận ra nên được giữ nguyên — hãy chạy thử trước khi dùng.')
  if (lang === 'js') {
    if (behind) notes.push('Lookbehind (?<=…) cần Safari 16.4 trở lên; Chrome, Firefox và Node đều chạy được.')
    return notes
  }
  if (lang === 'python') {
    if (named) notes.push('Python viết nhóm có tên là (?P<tên>…) — đã đổi sẵn. Lấy giá trị bằng m.group("tên").')
    if (property) notes.push('Thư viện re không có \\p{…}: cài gói regex (pip install regex) rồi đổi "import re" thành "import regex as re".')
    if (behind) notes.push('Lookbehind trong Python phải có độ dài cố định: bên trong không dùng được *, + hay {2,5}.')
    if (shorthand && !flags.includes('u')) notes.push('Trong Python, \\d \\w \\s \\b nhận cả chữ và số Unicode. Thêm re.ASCII nếu muốn chỉ a–z, 0–9 như JavaScript.')
    if (flags.includes('y')) notes.push('Cờ y không có trong Python: dùng pattern.match(text, vị_trí) để khớp ngay tại một vị trí.')
  }
  if (lang === 'go') {
    if (ahead || behind) notes.push('Go (RE2) không hỗ trợ lookahead/lookbehind: mẫu này sẽ báo lỗi khi biên dịch. Cần tách điều kiện ra thành code.')
    if (backref) notes.push('Go (RE2) không hỗ trợ tham chiếu ngược như \\1: mẫu này sẽ báo lỗi khi biên dịch.')
    if (named) notes.push('Nhóm có tên viết là (?P<tên>…) — đã đổi sẵn. Lấy vị trí bằng re.SubexpIndex("tên").')
    if (inline(flags)) notes.push(`Go đặt cờ ngay trong mẫu: (?${inline(flags)}) ở đầu.`)
    if (flags.includes('y')) notes.push('Cờ y không có trong Go.')
  }
  if (lang === 'java') {
    if (behind) notes.push('Lookbehind trong Java phải có độ dài giới hạn: bên trong không dùng được * hay +.')
    if (has((t) => t.kind === 'open' && t.group === 'named' && !/^[a-zA-Z][a-zA-Z0-9]*$/.test(t.name ?? ''))) notes.push('Tên nhóm trong Java chỉ được gồm chữ cái không dấu và số, không có gạch dưới: cần đổi tên nhóm.')
    if (flags.includes('y')) notes.push('Cờ y không có trong Java: dùng matcher.region(vị_trí, cuối) cùng lookingAt().')
  }
  if (lang === 'php') {
    if (behind) notes.push('Lookbehind trong PHP (PCRE) phải có độ dài cố định hoặc giới hạn: bên trong không dùng được * hay +.')
    if (phpFlags(tokens, flags).includes('u') && !flags.includes('u')) notes.push('Đã thêm cờ u để PHP đọc mẫu và văn bản theo UTF-8.')
    if (flags.includes('y')) notes.push('Cờ y tương ứng với cờ A của PHP (khớp ngay tại vị trí bắt đầu) — đã thêm sẵn.')
  }
  return notes
}

/** PHP reads bytes unless told otherwise, so anything beyond ASCII needs its u flag. */
function phpFlags(tokens: RegexToken[], flags: string): string {
  const wide = (code: number | undefined) => code !== undefined && code > 0x7f
  const needsUtf8 = flags.includes('u') || tokens.some((t) => t.kind === 'property' || t.kind === 'any' || wide(t.codePoint) || (t.items ?? []).some((x) => x.kind === 'property' || wide(x.codePoint)) || /[^\x00-\x7f]/.test(t.raw))
  return inline(flags) + (needsUtf8 ? 'u' : '') + (flags.includes('y') ? 'A' : '')
}

const JS_FLAGS = 'dgimsuvy'

export function exportRegex(lang: ExportLang, pattern: string, flags: string): RegexExport {
  const tokens = tokenizeRegex(pattern, flags)
  const source = tokens.map((t) => convert(t, lang)).join('')
  const all = flags.includes('g')
  const notes = findNotes(tokens, flags, lang)

  if (lang === 'js') {
    const f = Array.from(flags).filter((c) => JS_FLAGS.includes(c)).join('')
    const use = all
      ? 'for (const m of text.matchAll(re)) {\n  console.log(m[0], m.index, m.groups);\n}'
      : 'const m = re.exec(text);\nif (m) console.log(m[0], m.index, m.groups);'
    return { source, notes, code: `const re = /${source || '(?:)'}/${f};\n\n${use}` }
  }

  if (lang === 'python') {
    // In a raw string a quote can only be written as \", and the regex reads \" as a plain quote.
    const quoted = source.replace(/\\[\s\S]|"/g, (m) => (m === '"' ? '\\"' : m))
    const names = [['i', 're.IGNORECASE'], ['m', 're.MULTILINE'], ['s', 're.DOTALL']].filter(([f]) => flags.includes(f)).map(([, n]) => n)
    const use = all
      ? 'for m in pattern.finditer(text):\n    print(m.group(0), m.start(), m.groupdict())'
      : 'm = pattern.search(text)\nif m:\n    print(m.group(0), m.start(), m.groupdict())'
    return { source, notes, code: `import re\n\npattern = re.compile(r"${quoted}"${names.length ? `, ${names.join(' | ')}` : ''})\n\n${use}` }
  }

  if (lang === 'go') {
    const full = (inline(flags) ? `(?${inline(flags)})` : '') + source
    // A raw `…` string cannot hold a backtick; then a normal string with doubled backslashes is used.
    const literal = full.includes('`') ? `"${full.replace(/[\\"]/g, '\\$&')}"` : `\`${full}\``
    const use = all
      ? 'for _, m := range re.FindAllStringSubmatch(text, -1) {\n\tfmt.Println(m[0], m[1:])\n}'
      : 'if m := re.FindStringSubmatch(text); m != nil {\n\tfmt.Println(m[0], m[1:])\n}'
    return { source: full, notes, code: `import (\n\t"fmt"\n\t"regexp"\n)\n\nvar re = regexp.MustCompile(${literal})\n\n${use}` }
  }

  if (lang === 'java') {
    const names = [['i', 'Pattern.CASE_INSENSITIVE'], ['m', 'Pattern.MULTILINE'], ['s', 'Pattern.DOTALL']].filter(([f]) => flags.includes(f)).map(([, n]) => n)
    if (flags.includes('i') && flags.includes('u')) names.push('Pattern.UNICODE_CASE')
    const literal = source.replace(/[\\"]/g, '\\$&')
    const body = '    System.out.println(m.group() + " @" + m.start());'
    return { source, notes, code: `import java.util.regex.Matcher;\nimport java.util.regex.Pattern;\n\nPattern pattern = Pattern.compile("${literal}"${names.length ? `, ${names.join(' | ')}` : ''});\nMatcher m = pattern.matcher(text);\n${all ? 'while' : 'if'} (m.find()) {\n${body}\n}` }
  }

  // In a single-quoted PHP string \\ is one backslash and \' is a quote; every backslash is doubled so none can pair up by accident.
  const literal = `/${source}/${phpFlags(tokens, flags)}`.replace(/[\\']/g, '\\$&')
  const use = all
    ? `preg_match_all($pattern, $text, $matches, PREG_SET_ORDER);\nforeach ($matches as $m) {\n    echo $m[0], PHP_EOL;\n}`
    : `if (preg_match($pattern, $text, $m)) {\n    echo $m[0], PHP_EOL;\n}`
  return { source, notes, code: `$pattern = '${literal}';\n\n${use}` }
}
