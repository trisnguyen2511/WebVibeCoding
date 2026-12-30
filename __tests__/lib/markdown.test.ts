// marked ships as an ES module only, which jest here does not load; its UMD build is the same code.
jest.mock('marked', () => jest.requireActual('../../node_modules/marked/lib/marked.umd.js'))
import { exportHtml, headings, renderMarkdown, renderStatic, textStats, toggleTask } from '@/lib/markdown'

function dom(html: string): HTMLElement {
  const box = document.createElement('div')
  box.innerHTML = html
  return box
}

/** Anything in the rendered HTML that could run code or leave the page without being asked. */
function dangers(html: string): string[] {
  const found: string[] = []
  for (const el of Array.from(dom(html).querySelectorAll('*'))) {
    if (['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'STYLE', 'LINK', 'META', 'BASE', 'FORM', 'SVG', 'MATH'].includes(el.tagName.toUpperCase())) found.push(`<${el.tagName.toLowerCase()}>`)
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) found.push(`${attr.name}=`)
      if (['href', 'src', 'srcdoc', 'action', 'formaction', 'xlink:href'].includes(attr.name.toLowerCase()) && /^\s*(javascript|vbscript|data:text)/i.test(attr.value.replace(/[\u0000-\u0020]/g, ''))) found.push(`${attr.name}=${attr.value}`)
      if (attr.name === 'style') found.push('style=')
    }
  }
  return found
}

const ATTACKS = [
  '<script>alert(1)</script>',
  'text <script src="https://evil.example/x.js"></script> text',
  '<img src=x onerror=alert(1)>',
  '<img src="x" onerror="alert(1)">',
  '<svg onload=alert(1)>',
  '<svg><script>alert(1)</script></svg>',
  '<a href="javascript:alert(1)">bấm</a>',
  '<a href="https://ok.example" onclick="alert(1)">bấm</a>',
  '<div onmouseover="alert(1)" style="position:fixed;inset:0">x</div>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<object data="javascript:alert(1)"></object>',
  '<form action="javascript:alert(1)"><button formaction="javascript:alert(2)">x</button></form>',
  '<input type="checkbox" onclick="alert(1)" autofocus onfocus="alert(2)">',
  '<details open ontoggle=alert(1)>',
  '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
  '<base href="https://evil.example/">',
  '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  '<style>*{background:url(javascript:alert(1))}</style>',
  '<!-- --><script>alert(1)</script>',
  '<scr<script>ipt>alert(1)</scr</script>ipt>',
  '[bấm](javascript:alert(1))',
  '[bấm](JaVaScRiPt:alert(1))',
  '[bấm](   javascript:alert(1))',
  '[bấm](java&#9;script:alert(1))',
  '[bấm](&#106;avascript:alert(1))',
  '[bấm](&#x6A;avascript&colon;alert(1))',
  '[bấm](vbscript:msgbox(1))',
  '[bấm](data:text/html,<script>alert(1)</script>)',
  '[bấm](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
  '[bấm](https://ok.example "tên\\" onmouseover=\\"alert(1)")',
  '[bấm](https://ok.example/"onmouseover="alert(1))',
  '[bấm][ref]\n\n[ref]: javascript:alert(1)',
  '<javascript:alert(1)>',
  '![ảnh](javascript:alert(1))',
  '![ảnh](x"onerror="alert(1))',
  '![a"onerror="alert(1)](https://ok.example/a.png)',
  '![ảnh](data:text/html,<script>alert(1)</script>)',
  '```js"><script>alert(1)</script>\ncode\n```',
  '`<script>alert(1)</script>`',
  '| a |\n| --- |\n| <img src=x onerror=alert(1)> |',
  '# <img src=x onerror=alert(1)>',
  '- [ ] <img src=x onerror=alert(1)>',
  '> <script>alert(1)</script>',
  '<img src=x onerror=alert(1)//',
  '<<script>script>alert(1)<</script>/script>',
  '<a href="jav&#x0A;ascript:alert(1)">x</a>',
]

describe('sanitising', () => {
  it.each(ATTACKS)('renders nothing that runs: %s', (attack) => {
    expect(dangers(renderMarkdown(attack))).toEqual([])
    expect(dangers(renderStatic(attack))).toEqual([])
    const page = exportHtml(attack, attack)
    expect(dangers(page.slice(page.indexOf('<main>')))).toEqual([])
  })

  it('shows raw HTML as text instead of dropping it', () => {
    expect(dom(renderMarkdown('<script>alert(1)</script>')).textContent).toContain('<script>alert(1)</script>')
    expect(renderMarkdown('<b onclick="x">đậm</b>')).toContain('&lt;b onclick=&quot;x&quot;&gt;')
  })

  it('keeps the label of a link it will not follow, and the alt text of an image it will not load', () => {
    const link = dom(renderMarkdown('[bấm vào **đây**](javascript:alert(1))'))
    expect([link.querySelector('a'), link.textContent?.trim(), link.querySelector('strong')?.textContent]).toEqual([null, 'bấm vào đây', 'đây'])
    const image = dom(renderMarkdown('![mô tả](javascript:alert(1))'))
    expect([image.querySelector('img'), image.textContent?.trim()]).toEqual([null, 'mô tả'])
  })

  it('still renders ordinary links and images, opening links in a new tab without handing over the page', () => {
    const box = dom(renderMarkdown('[web](https://vi.wikipedia.org/wiki/Việt_Nam?a=1&b=2) [thư](mailto:a@b.vn) [gọi](tel:+84901234567) [mục](#phan-2) [tệp](./a.md) ![ảnh](https://a.vn/x.png) ![nhúng](data:image/png;base64,AAAA)'))
    const links = Array.from(box.querySelectorAll('a'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://vi.wikipedia.org/wiki/Việt_Nam?a=1&b=2', 'mailto:a@b.vn', 'tel:+84901234567', '#phan-2', './a.md'])
    for (const a of links) expect([a.target, a.rel]).toEqual(['_blank', 'noopener noreferrer'])
    expect(Array.from(box.querySelectorAll('img')).map((i) => i.getAttribute('src'))).toEqual(['https://a.vn/x.png', 'data:image/png;base64,AAAA'])
  })

  it('the only inputs are the checkboxes of checklist lines, and they carry nothing but their state', () => {
    const html = renderMarkdown('- [ ] một\n- [x] hai\n\n<input type="checkbox" checked onclick="alert(1)">\n\n<input type="text" value="x">')
    const inputs = Array.from(dom(html).querySelectorAll('input'))
    expect(inputs.map((i) => Array.from(i.attributes).map((a) => a.name).sort().join(','))).toEqual(['type', 'checked,type'])
    expect(inputs.every((i) => !i.disabled)).toBe(true)
    expect(Array.from(dom(renderStatic('- [ ] một\n- [x] hai')).querySelectorAll('input')).every((i) => i.disabled)).toBe(true)
  })
})

const TRICKY = [
  '',
  '- [ ] một\n- [x] hai',
  '# A\n\n- [ ] một\n  - [x] lồng\n    - [ ] lồng nữa\n- [X] ba\n\n## B\n\n1. [ ] số\n2. [x] số hai\n\n* [ ] sao\n+ [x] cộng',
  '> - [ ] trong trích dẫn\n> - [x] nữa\n\n- [ ] ngoài',
  '```\n- [ ] trong code\n```\n\n- [x] thật\n\n~~~md\n- [ ] cũng code\n~~~\n\n- [ ] thật 2',
  '- [ ]\n- [ ] có chữ\n- [] thiếu dấu cách\n- [y] sai\n- [ ]dính',
  '- việc thường\n- [ ] việc có ô\n\nĐoạn văn có [ ] trong câu\n\n- [x] cuối',
  '- [ ] một\n\n  đoạn thuộc về mục một\n\n- [x] hai',
  'Tiêu đề\n===\n\nPhụ\n---\n\n- [ ] a\n\n### Ba ###\n\n> # Trong trích dẫn\n\n- ## Trong danh sách',
]

describe('checklists', () => {
  const boxes = (source: string) => Array.from(dom(renderMarkdown(source)).querySelectorAll('input[type=checkbox]')).map((i) => (i as HTMLInputElement).checked)

  it('ticks and clears the box that was clicked, and nothing else', () => {
    expect(toggleTask('- [ ] một\n- [x] hai', 0)).toBe('- [x] một\n- [x] hai')
    expect(toggleTask('- [ ] một\n- [x] hai', 1)).toBe('- [ ] một\n- [ ] hai')
    expect(toggleTask('- [X] một', 0)).toBe('- [ ] một')
    expect(toggleTask('  1. [ ] số [ ] trong câu', 0)).toBe('  1. [x] số [ ] trong câu')
  })

  it.each(TRICKY)('every box of the preview maps to its own line: %j', (source) => {
    const before = boxes(source)
    before.forEach((checked, n) => {
      const next = toggleTask(source, n)
      expect(next).not.toBeNull()
      const after = boxes(next ?? '')
      expect(after).toEqual(before.map((c, i) => (i === n ? !checked : c)))
      // Only one character changed.
      expect(next?.length).toBe(source.length)
      expect(Array.from(next ?? '').filter((ch, i) => ch !== source[i])).toHaveLength(1)
    })
    expect(toggleTask(source, before.length)).toBeNull()
    expect(toggleTask(source, -1)).toBeNull()
  })

  it('skips boxes inside code blocks', () => {
    expect(toggleTask('```\n- [ ] trong code\n```\n\n- [ ] thật', 0)).toBe('```\n- [ ] trong code\n```\n\n- [x] thật')
  })

  it('writes nothing when it cannot be sure which line a box belongs to', () => {
    // Four spaces after a paragraph make a code block, though the line looks like a task.
    const source = 'đoạn văn\n\n    - [ ] thật ra là code\n\n- [ ] việc thật'
    expect(boxes(source)).toHaveLength(1)
    expect(toggleTask(source, 0)).toBeNull()
  })
})

describe('table of contents', () => {
  it('lists the headings in order, without their Markdown marks', () => {
    expect(headings('# Một **đậm** và `code`\n\nvăn bản\n\n## Hai [liên kết](https://a.vn)\n\n### Ba & <b>bốn</b> \\*sao\\*\n\nNăm\n===\n\n###### Sáu')).toEqual([
      { level: 1, text: 'Một đậm và code' },
      { level: 2, text: 'Hai liên kết' },
      { level: 3, text: 'Ba & <b>bốn</b> *sao*' },
      { level: 1, text: 'Năm' },
      { level: 6, text: 'Sáu' },
    ])
  })

  it('ignores what only looks like a heading', () => {
    expect(headings('```\n# trong code\n```\n\n#không có dấu cách\n\n    # thụt vào\n\n\\# thoát')).toEqual([])
    expect(headings('')).toEqual([])
  })

  it.each(TRICKY)('has one entry for each heading of the preview, in the same order: %j', (source) => {
    const shown = Array.from(dom(renderMarkdown(source)).querySelectorAll('h1,h2,h3,h4,h5,h6')).map((h) => ({ level: Number(h.tagName[1]), text: h.textContent?.replace(/\s+/g, ' ').trim() }))
    expect(headings(source)).toEqual(shown)
  })
})

describe('word count', () => {
  it('counts Vietnamese words, however the accents were typed', () => {
    const text = 'Tiếng Việt có dấu: ắ, ề, ỗ, ự và đ.'
    expect(textStats(text).words).toBe(10)
    expect(textStats(text.normalize('NFD'))).toEqual(textStats(text))
    expect(textStats('Hà Nội mùa thu, cây cơm nguội vàng').words).toBe(8)
  })

  it('does not count Markdown marks or link addresses as words', () => {
    expect(textStats('# Tiêu đề\n\n- **một** _hai_\n- [ ] ba\n\n> bốn\n\n---\n\n| a | b |\n| --- | --- |').words).toBe(8)
    expect(textStats('xem [trang này](https://vi.wikipedia.org/wiki/Viet_Nam) nhé ![ảnh](https://a.vn/b.png)').words).toBe(5)
  })

  it('keeps words with marks inside them whole, and counts numbers', () => {
    expect(textStats("don't e-mail a@b.vn 3.5 kg, 1/2 giá — tối đa 100%").words).toBe(10)
    expect(textStats('日本語 テスト').words).toBe(6)
  })

  it('counts characters as people see them, lines, and time to read', () => {
    expect(textStats('')).toEqual({ words: 0, chars: 0, charsNoSpace: 0, lines: 0, minutes: 0 })
    expect(textStats('  \n\n ')).toMatchObject({ words: 0, minutes: 0, lines: 3 })
    expect(textStats('ắ ề\nỗ')).toEqual({ words: 3, chars: 4, charsNoSpace: 3, lines: 2, minutes: 1 })
    expect(textStats('😀 vui')).toMatchObject({ chars: 5, words: 1 })
    expect(textStats(Array.from({ length: 1000 }, () => 'chữ').join(' ')).minutes).toBe(5)
  })

  it('handles a very long note quickly', () => {
    const long = 'Một câu tiếng Việt khá dài để thử. '.repeat(30_000)
    const started = Date.now()
    expect(textStats(long).words).toBe(8 * 30_000)
    expect(Date.now() - started).toBeLessThan(2000)
  })
})

describe('HTML export', () => {
  it('is one complete page with the note in it', () => {
    const page = exportHtml('# Xin chào\n\n- [x] xong\n\n```js\nlet a = 1 < 2\n```', 'Xin chào')
    expect(page.startsWith('<!doctype html>')).toBe(true)
    expect(page).toContain('<html lang="vi">')
    expect(page).toContain('<meta charset="utf-8">')
    expect(page).toContain('<title>Xin chào</title>')
    expect(page).toContain('<h1>Xin chào</h1>')
    expect(page).toContain('let a = 1 &lt; 2')
    expect(page).toContain('<input type="checkbox" disabled checked>')
    // Nothing to fetch: no stylesheet link, no script, no font file.
    expect(page).not.toMatch(/<link|<script|@import|url\(/i)
  })

  it('forbids scripts on the page itself and escapes the title', () => {
    const page = exportHtml('x', '</title><script>alert(1)</script>')
    expect(page).toContain(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src http: https: data:; style-src 'unsafe-inline'">`)
    expect(page).toContain('<title>&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>')
    expect(page.match(/<script/gi)).toBeNull()
  })
})
