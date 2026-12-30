import { continueList, indentLines, insertRule, insertTable, replacement, toggleCodeBlock, toggleInline, toggleLines, toggleLink, type Edit, type InlineStyle, type LineStyle } from '@/lib/markdown-edit'

/** 'one ‹two› three' is the text "one two three" with "two" selected; a lone ¦ is the cursor. */
function read(marked: string): Edit {
  if (marked.includes('¦')) { const at = marked.indexOf('¦'); return { text: marked.replace('¦', ''), start: at, end: at } }
  const start = marked.indexOf('‹')
  const end = marked.indexOf('›') - 1
  return { text: marked.replace('‹', '').replace('›', ''), start, end }
}
function show(e: Edit | null): string | null {
  if (!e) return null
  return e.start === e.end ? `${e.text.slice(0, e.start)}¦${e.text.slice(e.start)}` : `${e.text.slice(0, e.start)}‹${e.text.slice(e.start, e.end)}›${e.text.slice(e.end)}`
}
const on = <T extends unknown[]>(fn: (text: string, start: number, end: number, ...rest: T) => Edit | null, ...rest: T) => (marked: string) => {
  const { text, start, end } = read(marked)
  return show(fn(text, start, end, ...rest))
}
const inline = (kind: InlineStyle) => on(toggleInline, kind)
const lines = (kind: LineStyle) => on(toggleLines, kind)

describe('bold, italic, strikethrough, code', () => {
  const bold = inline('bold')
  const italic = inline('italic')

  it('wraps the selection and keeps the words selected', () => {
    expect(bold('một ‹hai› ba')).toBe('một **‹hai›** ba')
    expect(italic('một ‹hai› ba')).toBe('một _‹hai›_ ba')
    expect(inline('strike')('‹tiếng Việt›')).toBe('~~‹tiếng Việt›~~')
    expect(inline('code')('gọi ‹npm run build› nhé')).toBe('gọi `‹npm run build›` nhé')
  })

  it('takes the marks away again, whether they were selected or not', () => {
    expect(bold('một **‹hai›** ba')).toBe('một ‹hai› ba')
    expect(bold('một ‹**hai**› ba')).toBe('một ‹hai› ba')
    expect(italic('một _‹hai›_ ba')).toBe('một ‹hai› ba')
    expect(italic('một ‹*hai*› ba')).toBe('một ‹hai› ba')
    expect(inline('strike')('~~‹x›~~')).toBe('‹x›')
    expect(inline('code')('‹`x`›')).toBe('‹x›')
  })

  it('pressing twice gives back the text as it was', () => {
    for (const kind of ['bold', 'italic', 'strike', 'code'] as const) {
      for (const text of ['một ‹hai› ba', '‹đầu› dòng', 'cuối ‹dòng›', 'a ‹b c› d']) {
        const once = inline(kind)(text)
        expect(once && inline(kind)(once)).toBe(text)
      }
    }
  })

  it('tells bold from italic when both are written with stars', () => {
    expect(italic('**‹đậm›**')).toBe('**_‹đậm›_**')
    expect(bold('*‹nghiêng›*')).toBe('***‹nghiêng›***')
    expect(bold('***‹cả hai›***')).toBe('*‹cả hai›*')
    expect(italic('***‹cả hai›***')).toBe('**‹cả hai›**')
    expect(italic('‹**đậm**›')).toBe('_‹**đậm**›_')
  })

  it('leaves the spaces at the ends outside the marks, or the style would not show', () => {
    expect(bold('một‹ hai ›ba')).toBe('một **‹hai›** ba')
    expect(bold('a‹   ›b')).toBe('a‹   ›b')
  })

  it('with nothing selected writes a sample to type over, and removes an empty pair', () => {
    expect(bold('một ¦ba')).toBe('một **‹chữ đậm›**ba')
    expect(italic('¦')).toBe('_‹chữ nghiêng›_')
    expect(bold('một **¦** ba')).toBe('một ¦ ba')
    expect(inline('code')('`¦`')).toBe('¦')
  })

  it('marks each line of a selection over several lines, after its list mark', () => {
    expect(bold('‹- một\n- hai\n\n> ba›')).toBe('‹- **một**\n- **hai**\n\n> **ba**›')
    expect(bold('‹- **một**\n- **hai**›')).toBe('‹- một\n- hai›')
    // Mixed: the lines without it get it, the one that has it stays.
    expect(bold('‹**một**\nhai›')).toBe('‹**một**\n**hai**›')
    expect(italic('đầu ‹dòng\n1. hai\n- [ ] ba› hết')).toBe('đầu ‹_dòng_\n1. _hai_\n- [ ] _ba_› hết')
    expect(bold('‹\n\n›')).toBe('‹\n\n›')
  })
})

describe('headings, lists, checklists, quotes', () => {
  it('marks the line the cursor is on and keeps the cursor in its words', () => {
    expect(lines('h2')('Tiêu ¦đề')).toBe('## Tiêu ¦đề')
    expect(lines('bullet')('một\nha¦i\nba')).toBe('một\n- ha¦i\nba')
    expect(lines('task')('¦việc')).toBe('- [ ] ¦việc')
    expect(lines('quote')('lời¦')).toBe('> lời¦')
    expect(lines('number')('¦')).toBe('1. ¦')
  })

  it('takes the mark away when pressed again', () => {
    expect(lines('h2')('## Tiêu ¦đề')).toBe('Tiêu ¦đề')
    expect(lines('bullet')('- ha¦i')).toBe('ha¦i')
    expect(lines('task')('- [x] việc¦')).toBe('việc¦')
    expect(lines('quote')('> lời¦')).toBe('lời¦')
    expect(lines('number')('3. ¦ba')).toBe('¦ba')
    expect(lines('bullet')('-¦ a')).toBe('¦a')
  })

  it('replaces one kind with another', () => {
    expect(lines('h1')('## Tiêu ¦đề')).toBe('# Tiêu ¦đề')
    expect(lines('task')('- việc¦')).toBe('- [ ] việc¦')
    expect(lines('bullet')('- [x] việc¦')).toBe('- việc¦')
    expect(lines('number')('* việc¦')).toBe('1. việc¦')
    expect(lines('h3')('- việc¦')).toBe('### việc¦')
  })

  it('works on every selected line, skips the empty ones and numbers in order', () => {
    expect(lines('bullet')('đầu\n‹một\nhai\n\nba›\ncuối')).toBe('đầu\n‹- một\n- hai\n\n- ba›\ncuối')
    expect(lines('number')('‹một\n\nhai\nba›')).toBe('‹1. một\n\n2. hai\n3. ba›')
    expect(lines('task')('m‹ột\nh›ai')).toBe('‹- [ ] một\n- [ ] hai›')
    // Some already are a list: the rest joins them instead of the list being undone.
    expect(lines('bullet')('‹- một\nhai›')).toBe('‹- một\n- hai›')
    expect(lines('bullet')('‹- một\n- hai›')).toBe('‹một\nhai›')
  })

  it('does not reach into the next line when the selection ends at a line break', () => {
    expect(lines('bullet')('‹một\n›hai')).toBe('‹- một›\nhai')
  })

  it('quotes a whole passage, empty lines included, and keeps what is inside', () => {
    expect(lines('quote')('‹một\n\n- hai›')).toBe('‹> một\n>\n> - hai›')
    expect(lines('quote')('‹> một\n>\n> - hai›')).toBe('‹một\n\n- hai›')
    expect(lines('quote')('> > lồng¦')).toBe('> lồng¦')
  })

  it('keeps the indent of a nested item', () => {
    expect(lines('task')('- a\n  - b¦')).toBe('- a\n  - [ ] b¦')
    expect(lines('bullet')('> - [ ] a¦')).toBe('> - a¦')
  })
})

describe('code block, link, table, rule', () => {
  const block = on(toggleCodeBlock)
  const link = on(toggleLink)

  it('fences the selected lines and takes the fences away again', () => {
    expect(block('đầu\n‹let a = 1\nlet b = 2›\ncuối')).toBe('đầu\n\n```\n‹let a = 1\nlet b = 2›\n```\n\ncuối')
    expect(block('```\n‹let a = 1\nlet b = 2›\n```')).toBe('‹let a = 1\nlet b = 2›')
    expect(block('‹```js\nlet a = 1\n```›')).toBe('‹let a = 1›')
    expect(block('¦')).toBe('```\n¦\n```\n')
    expect(block('chữ\n¦\nchữ')).toBe('chữ\n\n```\n¦\n```\n\nchữ')
  })

  it('makes a link from words, from an address, and back', () => {
    expect(link('xem ‹trang này› nhé')).toBe('xem [trang này](‹https://›) nhé')
    expect(link('xem ‹https://vi.wikipedia.org/wiki/Việt_Nam›')).toBe('xem [‹tên liên kết›](https://vi.wikipedia.org/wiki/Việt_Nam)')
    expect(link('¦')).toBe('[‹tên liên kết›](https://)')
    expect(link('‹[trang](https://a.vn)›')).toBe('‹trang›')
    expect(link('‹hai\ndòng›')).toBe('‹hai\ndòng›')
  })

  it('puts an empty table on lines of its own', () => {
    const table = '| ‹Cột 1› | Cột 2 | Cột 3 |\n| --- | --- | --- |\n| Ô 1 | Ô 2 | Ô 3 |'
    expect(on(insertTable)('¦')).toBe(`${table}\n`)
    expect(on(insertTable)('ch¦ữ\nsau')).toBe(`chữ\n\n${table}\n\nsau`)
    expect(on(insertTable)('trước\n\n¦\n\nsau')).toBe(`trước\n\n${table}\n\nsau`)
  })

  it('turns rows copied from a spreadsheet into a table', () => {
    expect(on(insertTable)('‹Tên\tTuổi\nAn\t20\nBình|B\t›')).toBe('‹| Tên | Tuổi |\n| --- | --- |\n| An | 20 |\n| Bình\\|B |  |›\n')
  })

  it('draws a rule below the line and leaves the cursor after it', () => {
    expect(on(insertRule)('một¦\nhai')).toBe('một\n\n---\n\n¦hai')
    expect(on(insertRule)('¦')).toBe('---\n¦')
    expect(on(insertRule)('một¦')).toBe('một\n\n---\n¦')
  })
})

describe('Tab and Enter in lists', () => {
  const tab = on(indentLines, 1)
  const back = on(indentLines, -1)
  const enter = on(continueList)

  it('moves a list item in under the one above, as far as that one\'s mark is wide', () => {
    expect(tab('- a\n- b¦')).toBe('- a\n  - b¦')
    expect(tab('1. a\n2. b¦')).toBe('1. a\n   2. b¦')
    expect(tab('10. a\n11. ¦b')).toBe('10. a\n    11. ¦b')
    expect(tab('- [ ] a\n- [ ] b¦')).toBe('- [ ] a\n  - [ ] b¦')
  })

  it('moves it out again, and stops at the margin', () => {
    expect(back('- a\n  - b¦')).toBe('- a\n- b¦')
    expect(back('1. a\n   2. b¦')).toBe('1. a\n2. b¦')
    expect(back('- b¦')).toBe('- b¦')
    expect(back('\t- b¦')).toBe('- b¦')
  })

  it('moves every selected line and keeps them selected', () => {
    expect(tab('- a\n‹- b\n\n- c›')).toBe('- a\n‹  - b\n\n  - c›')
    expect(back('‹  một\n hai\nba›')).toBe('‹một\nhai\nba›')
    expect(tab('‹một\nhai›')).toBe('‹  một\n  hai›')
  })

  it('leaves Tab alone on an ordinary line, so the keyboard can still leave the editor', () => {
    expect(tab('một câu thường¦')).toBeNull()
    expect(back('¦')).toBeNull()
  })

  it('Enter starts the next item with the same mark', () => {
    expect(enter('- một¦')).toBe('- một\n- ¦')
    expect(enter('* một¦')).toBe('* một\n* ¦')
    expect(enter('  - [x] xong¦')).toBe('  - [x] xong\n  - [ ] ¦')
    expect(enter('9. chín¦')).toBe('9. chín\n10. ¦')
    expect(enter('1) một¦')).toBe('1) một\n2) ¦')
    expect(enter('> lời¦')).toBe('> lời\n> ¦')
    expect(enter('> - a¦')).toBe('> - a\n> - ¦')
  })

  it('Enter in the middle of an item splits it', () => {
    expect(enter('- một ¦hai\n- ba')).toBe('- một \n- ¦hai\n- ba')
  })

  it('Enter on an item with nothing in it ends the list', () => {
    expect(enter('- một\n- ¦')).toBe('- một\n¦')
    expect(enter('- [ ] ¦')).toBe('¦')
    expect(enter('1. a\n2. ¦\nsau')).toBe('1. a\n¦\nsau')
    expect(enter('> ¦')).toBe('¦')
  })

  it('Enter does nothing special elsewhere', () => {
    expect(enter('một câu¦')).toBeNull()
    expect(enter('¦- một')).toBeNull()
    expect(enter('- ‹một›')).toBeNull()
    expect(enter('5 quả táo¦')).toBeNull()
    expect(enter('-không phải danh sách¦')).toBeNull()
  })
})

describe('replacement', () => {
  it('finds the smallest change between two texts', () => {
    expect(replacement('một hai ba', 'một **hai** ba')).toEqual({ from: 4, to: 7, insert: '**hai**' })
    expect(replacement('một **hai** ba', 'một hai ba')).toEqual({ from: 4, to: 11, insert: 'hai' })
    expect(replacement('abc', 'abc')).toEqual({ from: 3, to: 3, insert: '' })
    expect(replacement('', 'x')).toEqual({ from: 0, to: 0, insert: 'x' })
    expect(replacement('aaa', 'aa')).toMatchObject({ insert: '' })
  })

  it('applying it gives the new text, whatever the two are', () => {
    const texts = ['', 'a', 'aa', 'aaa', 'ab\nab', 'tiếng Việt', '- [ ] a\n- [x] b', '**a** **a**', 'xx**a**']
    for (const a of texts) for (const b of texts) {
      const r = replacement(a, b)
      expect(a.slice(0, r.from) + r.insert + a.slice(r.to)).toBe(b)
      expect(r.to).toBeGreaterThanOrEqual(r.from)
    }
  })
})
