import { Marked, type Token, type Tokens } from 'marked'

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** http(s), mail, phone, relative and #anchor links; images may also be inline data. */
const SAFE_LINK = /^(https?:|mailto:|tel:|[/#.?]|[^:]*$)/i
const SAFE_IMAGE = /^(https?:|data:image\/|[/.]|[^:]*$)/i

// Pasted Markdown can carry scripts (<img onerror>, javascript: links). Raw HTML
// is shown as text and unsafe links lose their target, so previewing is safe.
const md = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens)
      return SAFE_LINK.test(href.trim())
        ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : label
    },
    image: ({ href, text }) => (SAFE_IMAGE.test(href.trim()) ? `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}">` : escapeHtml(text)),
    // Not disabled: the editor ticks the box in the source when it is clicked.
    checkbox: ({ checked }) => `<input type="checkbox"${checked ? ' checked' : ''}> `,
  },
})

export function renderMarkdown(source: string): string {
  return md.parse(source, { async: false })
}

/** Every token of the document, in the order it is written. */
function walk(tokens: Token[], out: Token[] = []): Token[] {
  for (const token of tokens) {
    out.push(token)
    const t = token as Tokens.Generic
    if (t.type === 'list') for (const item of (token as Tokens.List).items) { out.push(item); walk(item.tokens, out) }
    else if (Array.isArray(t.tokens)) walk(t.tokens, out)
  }
  return out
}

/** The words of inline Markdown without its marks. */
function plain(tokens: Token[] | undefined, fallback: string): string {
  if (!tokens) return fallback
  return tokens.map((t) => {
    const g = t as Tokens.Generic
    if (g.type === 'image' || g.type === 'br') return ' '
    if (g.type === 'html') return g.raw
    if (g.type === 'codespan') return (t as Tokens.Codespan).text
    return plain(g.tokens, typeof g.text === 'string' ? g.text : '')
  }).join('')
}

const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, n: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[n] ?? ''))

export interface Heading { level: number; text: string }

/** The headings in the order the preview shows them: the n-th here is the n-th h1–h6 there. */
export function headings(source: string): Heading[] {
  const out: Heading[] = []
  for (const token of walk(md.lexer(source))) {
    if (token.type !== 'heading') continue
    const h = token as Tokens.Heading
    out.push({ level: h.depth, text: decode(plain(h.tokens, h.text)).replace(/\s+/g, ' ').trim() })
  }
  return out
}

interface TaskMark { at: number; checked: boolean }

/** Where the "[ ]" of each checklist line is, read straight from the lines of the source. */
function taskMarks(source: string): TaskMark[] {
  const marks: TaskMark[] = []
  let fence: string | null = null
  let offset = 0
  for (const line of source.split('\n')) {
    const fenced = /^\s*(?:>\s?)*\s*(`{3,}|~{3,})/.exec(line)
    if (fenced) {
      if (fence === null) fence = fenced[1][0]
      else if (fenced[1][0] === fence) fence = null
    } else if (fence === null) {
      const m = /^(\s*(?:>\s?)*\s*(?:[-*+]|\d{1,9}[.)])\s+\[)([ xX])\]\s+\S/.exec(line)
      if (m) marks.push({ at: offset + m[1].length, checked: m[2] !== ' ' })
    }
    offset += line.length + 1
  }
  return marks
}

/**
 * The source with its n-th checkbox ticked or cleared, n counted as in the
 * preview. Null when the boxes found in the lines are not exactly the boxes
 * the preview shows (a list inside something unusual): better not to write
 * than to tick the wrong line.
 */
export function toggleTask(source: string, n: number): string | null {
  const marks = taskMarks(source)
  const shown: boolean[] = []
  for (const token of walk(md.lexer(source))) if (token.type === 'checkbox') shown.push((token as Tokens.Checkbox).checked)
  const mark = marks[n]
  if (!mark || marks.length !== shown.length || marks.some((m, i) => m.checked !== shown[i])) return null
  return source.slice(0, mark.at) + (mark.checked ? ' ' : 'x') + source.slice(mark.at + 1)
}

export interface TextStats {
  words: number
  /** Without line breaks. */
  chars: number
  /** Without any white space. */
  charsNoSpace: number
  lines: number
  /** Minutes to read, 0 for an empty note. */
  minutes: number
}

/** A comfortable reading pace. Vietnamese words are single syllables, so this is on the slow side for it. */
const WORDS_PER_MINUTE = 200
// Chinese and Japanese are written without spaces: each character counts. Elsewhere a word is letters, digits
// and the accents on them, with ' . - _ / @ allowed inside it (don't, 3.5, e-mail, a/b).
const WORD = new RegExp("[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]|[\\p{L}\\p{N}\\p{M}]+(?:['’.\\-_/@][\\p{L}\\p{N}\\p{M}]+)*", 'gu')

/** Words, characters, lines and reading time. Link addresses are not counted as words. */
export function textStats(source: string): TextStats {
  // Decomposed accents (ê + ́) come back together, so "tiếng" is one word of five letters however it was typed.
  const text = source.normalize('NFC')
  const read = text.replace(/(!?\[[^\]\n]*\])\([^)\n]*\)/g, '$1')
  const words = read.match(WORD)?.length ?? 0
  const chars = Array.from(text.replace(/\n/g, '')).length
  return {
    words,
    chars,
    charsNoSpace: Array.from(text.replace(/\s/g, '')).length,
    lines: text === '' ? 0 : text.split('\n').length,
    minutes: words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
  }
}

/** The look of an exported page: readable on paper and on a screen, light or dark, with no file to load. */
const PAGE_CSS = `
:root{color-scheme:light dark;--bg:#FAFAFC;--fg:#0A0A0F;--soft:#64646E;--line:#E2E2EB;--code:#F1F1F6;--link:#7C3AED}
@media (prefers-color-scheme:dark){:root{--bg:#08080E;--fg:#FAFAFA;--soft:#A1A1AA;--line:#1A1A2E;--code:#0F0F1A;--link:#A78BFA}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.7 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-wrap:anywhere}
main{max-width:46rem;margin:0 auto;padding:2.5rem 1.25rem 4rem}
main>:first-child{margin-top:0}
h1,h2,h3,h4,h5,h6{font-family:"Space Grotesk",Inter,system-ui,sans-serif;line-height:1.25;margin:1.6em 0 .5em}
h1{font-size:2em}h2{font-size:1.5em}h3{font-size:1.2em}
p,ul,ol,pre,blockquote,table{margin:.9em 0}
ul,ol{padding-left:1.5em}li{margin:.25em 0}
li:has(>input[type=checkbox]){list-style:none;margin-left:-1.4em}
li>input[type=checkbox]{accent-color:#7C3AED;margin-right:.45em}
a{color:var(--link);text-underline-offset:3px}
code{font-family:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.875em;background:var(--code);border-radius:4px;padding:.15em .4em}
pre{background:var(--code);border:1px solid var(--line);border-radius:10px;padding:.9em 1em;overflow-x:auto}
pre code{background:none;padding:0;overflow-wrap:normal}
blockquote{margin-left:0;padding-left:1em;color:var(--soft);border-left:3px solid var(--line)}
hr{border:0;border-top:1px solid var(--line);margin:2em 0}
table{border-collapse:collapse;display:block;overflow-x:auto}
th,td{border:1px solid var(--line);padding:.4em .75em;text-align:left;overflow-wrap:break-word}
img{max-width:100%;border-radius:8px}
@media print{:root{--bg:#fff;--fg:#000;--soft:#444;--line:#ccc;--code:#f4f4f6;--link:#7C3AED}main{max-width:none;padding:0}pre{white-space:pre-wrap}pre,blockquote,img,tr{break-inside:avoid}h1,h2,h3,h4{break-after:avoid}table{display:table;width:100%}}
`.trim()

/** The rendered note for a place where its boxes can't be ticked: a file, the clipboard, paper. */
export function renderStatic(source: string): string {
  // Raw HTML in the source is escaped, so the only <input these can be are the ones written above.
  return renderMarkdown(source).replace(/<input type="checkbox"/g, '<input type="checkbox" disabled')
}

/**
 * The note as one HTML file that needs nothing else. Sanitised exactly like
 * the preview, and the page itself forbids scripts, so a note from someone
 * else can be opened without worry.
 */
export function exportHtml(source: string, title: string): string {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src http: https: data:; style-src 'unsafe-inline'">
<title>${escapeHtml(title)}</title>
<style>${PAGE_CSS}</style>
</head>
<body>
<main>
${renderStatic(source)}</main>
</body>
</html>
`
}
