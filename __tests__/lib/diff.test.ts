/** @jest-environment node */
import { execFileSync } from 'child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { changeRuns, diffLists, diffStats, diffText, foldRows, hunkSpans, looksBinary, pairRows, toLines, toPatch, unifiedPatch, wordParts } from '@/lib/diff'

const rnd = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)

function lcs(a: string[], b: string[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  a.forEach((x, i) => b.forEach((y, j) => { dp[i + 1][j + 1] = x === y ? dp[i][j] + 1 : Math.max(dp[i][j + 1], dp[i + 1][j]) }))
  return dp[a.length][b.length]
}

it('rebuilds both sides and keeps as much as possible, on 2000 random pairs', () => {
  const r = rnd(7)
  for (let n = 0; n < 2000; n++) {
    const make = () => Array.from({ length: Math.floor(r() * 14) }, () => 'abcd'[Math.floor(r() * 4)])
    const [a, b] = [make(), make()]
    const ops = diffLists(a, b)
    expect(ops.filter((o) => o.type !== 'add').map((o) => o.a)).toEqual(a.map((_, i) => i))
    expect(ops.filter((o) => o.type !== 'del').map((o) => o.b)).toEqual(b.map((_, i) => i))
    const same = ops.filter((o) => o.type === 'same')
    expect(same.every((o) => a[o.a] === b[o.b])).toBe(true)
    expect(same).toHaveLength(lcs(a, b))
  }
})

it('makes patches that the real `patch` command applies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'diff-'))
  const r = rnd(3)
  for (let n = 0; n < 40; n++) {
    const a = Array.from({ length: 5 + Math.floor(r() * 40) }, (_, i) => `dòng ${i} ${Math.floor(r() * 5)}`)
    const b = a.flatMap((l) => (r() < 0.1 ? [] : r() < 0.1 ? [l, 'thêm'] : r() < 0.1 ? [`${l} sửa`] : [l]))
    const file = join(dir, `f${n}`)
    writeFileSync(file, a.join('\n') + '\n')
    writeFileSync(join(dir, 'p'), toPatch(diffText(a, b)))
    if (a.join() !== b.join()) execFileSync('patch', ['-s', file, join(dir, 'p')])
    expect(readFileSync(file, 'utf8')).toBe(b.join('\n') + '\n')
  }
})

it('highlights only the words that changed', () => {
  expect(wordParts('giá là 100 đồng', 'giá là 250 đồng')).toEqual([
    [{ text: 'giá là ', changed: false }, { text: '100', changed: true }, { text: ' đồng', changed: false }],
    [{ text: 'giá là ', changed: false }, { text: '250', changed: true }, { text: ' đồng', changed: false }],
  ])
  expect(wordParts('hoàn toàn khác', 'nothing alike at all')).toBeNull()
})

it('ignores case and spacing only when asked', () => {
  const [a, b] = [['Xin  chào ', 'x'], ['xin chào', 'x']]
  const changed = (o = {}) => diffText(a, b, o).filter((r) => r.type !== 'same').length
  expect([changed(), changed({ ignoreCase: true }), changed({ ignoreSpace: true }), changed({ ignoreCase: true, ignoreSpace: true })]).toEqual([2, 2, 2, 0])
})

it('folds long unchanged parts and reads any line ending', () => {
  const a = Array.from({ length: 50 }, (_, i) => `${i}`)
  const b = a.map((l) => (l === '25' ? 'x' : l))
  expect(foldRows(diffText(a, b)).map((x) => [x.hidden, x.rows.length])).toEqual([[true, 22], [false, 8], [true, 21]])
  expect([toLines(''), toLines('a\r\nb\rc\n')]).toEqual([[], ['a', 'b', 'c', '']])
})

it('stays quick on big files, alike or not', () => {
  const a = Array.from({ length: 20_000 }, (_, i) => `line ${i}`)
  const t = Date.now()
  expect(diffText(a, a.map((l, i) => (i % 100 ? l : `${l}!`))).filter((r) => r.type === 'add')).toHaveLength(200)
  expect(diffText(a, a.map((l) => `other ${l}`))).toHaveLength(40_000)
  expect(Date.now() - t).toBeLessThan(3000)
})

// ── Hunks, statistics, two columns ───────────────────────────────

const numbered = (n: number) => Array.from({ length: n }, (_, i) => `dòng ${i + 1}`)
const swap = (lines: string[], ...at: number[]) => lines.map((l, i) => (at.includes(i + 1) ? `${l} đã sửa` : l))
const spans = (a: string[], b: string[], context?: number) => hunkSpans(diffText(a, b), context).map((h) => [h.start, h.end])

describe('hunkSpans', () => {
  it('keeps three lines around a change and stops at the edges of the text', () => {
    const a = numbered(20)
    // A replaced line is two rows (old, new), so everything after it sits one row later.
    expect(spans(a, swap(a, 10))).toEqual([[6, 14]])
    expect(spans(a, swap(a, 1))).toEqual([[0, 5]])
    expect(spans(a, swap(a, 20))).toEqual([[16, 21]])
    expect(spans(a, ['mới', ...a])).toEqual([[0, 4]])
    expect(spans(a, [...a, 'mới'])).toEqual([[17, 21]])
  })

  it('merges changes whose context touches, and keeps apart those with a gap', () => {
    const a = numbered(40)
    // Lines 10 and 16: unchanged 11–15 are five lines, fewer than 3 + 3, so one hunk.
    expect(spans(a, swap(a, 10, 16))).toEqual([[6, 21]])
    // Lines 10 and 17: six unchanged lines between, the two contexts touch exactly.
    expect(spans(a, swap(a, 10, 17))).toEqual([[6, 22]])
    // Lines 10 and 18: one unchanged line belongs to neither.
    expect(spans(a, swap(a, 10, 18))).toEqual([[6, 14], [15, 23]])
    expect(spans(a, swap(a, 10, 18), 0)).toEqual([[9, 11], [18, 20]])
    expect(spans(a, swap(a, 10, 18), 100)).toEqual([[0, 42]])
  })

  it('has nothing to show for equal texts, and copes with empty and one-line texts', () => {
    expect(spans(numbered(9), numbered(9))).toEqual([])
    expect(spans([], [])).toEqual([])
    expect(spans(['a'], ['a'])).toEqual([])
    expect(spans(['a'], ['b'])).toEqual([[0, 2]])
    expect(spans([], ['b'])).toEqual([[0, 1]])
    expect(spans(['a'], [])).toEqual([[0, 1]])
    expect(spans(['a'], ['b'], -5)).toEqual([[0, 2]])
  })
})

it('counts each place that differs once, however many lines it covers', () => {
  const a = numbered(30)
  const b = [...swap(a, 2, 3, 4, 15).slice(0, 25), 'thêm 1', 'thêm 2', ...a.slice(25)]
  const rows = diffText(a, b)
  expect(changeRuns(rows).map((r) => r.end - r.start)).toEqual([6, 2, 2])
  expect(changeRuns(diffText(a, a))).toEqual([])
})

it('reports added, removed, unchanged lines and how alike the two texts are', () => {
  const a = numbered(10)
  expect(diffStats(diffText(a, a))).toEqual({ added: 0, removed: 0, same: 10, similarity: 100 })
  expect(diffStats(diffText(a, swap(a, 3)))).toEqual({ added: 1, removed: 1, same: 9, similarity: 90 })
  expect(diffStats(diffText(a, a.slice(0, 5)))).toEqual({ added: 0, removed: 5, same: 5, similarity: (200 * 5) / 15 })
  expect(diffStats(diffText(['x'], ['y']))).toEqual({ added: 1, removed: 1, same: 0, similarity: 0 })
  expect(diffStats([])).toEqual({ added: 0, removed: 0, same: 0, similarity: 100 })
})

it('puts a removed line next to the line that replaced it', () => {
  const rows = diffText(['giữ', 'cũ 1', 'cũ 2', 'cuối'], ['giữ', 'mới 1', 'cuối', 'thêm'])
  const text = (r: { parts: { text: string }[] } | null) => (r ? r.parts.map((p) => p.text).join('') : null)
  expect(pairRows(rows).map((p) => [text(p.left), text(p.right)])).toEqual([
    ['giữ', 'giữ'], ['cũ 1', 'mới 1'], ['cũ 2', null], ['cuối', 'cuối'], [null, 'thêm'],
  ])
  expect(pairRows([])).toEqual([])
})

it('leaves blank lines out when asked, and still numbers lines as in the original', () => {
  const a = ['a', '', 'b', '   ', 'c']
  const b = ['a', 'b', '', '', 'c', 'd']
  expect(diffText(a, b).some((r) => r.type !== 'same')).toBe(true)
  const rows = diffText(a, b, { ignoreBlank: true })
  expect(rows.map((r) => [r.type, r.a, r.b])).toEqual([['same', 1, 1], ['same', 3, 2], ['same', 5, 5], ['add', null, 6]])
  expect(diffText(['', ' '], [], { ignoreBlank: true })).toEqual([])
})

it('compares two lists whatever their order when lines are sorted first', () => {
  const a = ['chuối', 'Táo', 'cam', 'ổi']
  const b = ['cam', 'ổi', 'xoài', 'chuối']
  const rows = diffText(a, b, { sortLines: true })
  expect(rows.filter((r) => r.type !== 'same').map((r) => [r.type, r.parts[0].text])).toEqual([['del', 'Táo'], ['add', 'xoài']])
  // Line numbers are those of the text as it was typed.
  expect(rows.filter((r) => r.type === 'same').map((r) => [r.a, r.b])).toEqual([[3, 1], [1, 4], [4, 2]])
  expect(diffText(['b', 'a', 'B'], ['A', 'b', 'b'], { sortLines: true, ignoreCase: true }).every((r) => r.type === 'same')).toBe(true)
  expect(diffText(['x', 'x', 'y'], ['y', 'x'], { sortLines: true }).filter((r) => r.type !== 'same')).toHaveLength(1)
})

it('tells binary files from text, accents and emoji included', () => {
  expect(looksBinary('')).toBe(false)
  expect(looksBinary('Tiếng Việt có dấu: ắ ằ ẳ ẵ ặ — 🎉\n\tthụt lề\r\n')).toBe(false)
  expect(looksBinary('\u001b[31mmàu đỏ\u001b[0m')).toBe(false)
  expect(looksBinary('PNG\0\0\0IHDR')).toBe(true)
  expect(looksBinary('\ufffd\ufffdJFIF\ufffd\u0001\u0002\ufffd\ufffd abc')).toBe(true)
  expect(looksBinary(`${'chữ '.repeat(200)}\ufffd`)).toBe(false)
})

// ── Patch from two whole texts ───────────────────────────────────

describe('unifiedPatch', () => {
  it('writes hunk headers that count the context it prints', () => {
    const a = numbered(20).join('\n') + '\n'
    const b = swap(numbered(20), 10).join('\n') + '\n'
    expect(unifiedPatch(a, b, 'cũ.txt', 'mới.txt')).toBe([
      '--- cũ.txt', '+++ mới.txt', '@@ -7,7 +7,7 @@',
      ' dòng 7', ' dòng 8', ' dòng 9', '-dòng 10', '+dòng 10 đã sửa', ' dòng 11', ' dòng 12', ' dòng 13', '',
    ].join('\n'))
    expect(unifiedPatch(a, b, 'a', 'b', 0)).toBe('--- a\n+++ b\n@@ -10 +10 @@\n-dòng 10\n+dòng 10 đã sửa\n')
    expect(unifiedPatch(a, b, 'a', 'b', 1)).toBe('--- a\n+++ b\n@@ -9,3 +9,3 @@\n dòng 9\n-dòng 10\n+dòng 10 đã sửa\n dòng 11\n')
  })

  it('starts each later hunk where the lines really are after earlier additions', () => {
    const a = numbered(30)
    const b = [...a.slice(0, 2), 'thêm 1', 'thêm 2', ...a.slice(2, 24), ...a.slice(25)]
    expect(unifiedPatch(a.join('\n') + '\n', b.join('\n') + '\n')).toBe([
      '--- a', '+++ b', '@@ -1,5 +1,7 @@', ' dòng 1', ' dòng 2', '+thêm 1', '+thêm 2', ' dòng 3', ' dòng 4', ' dòng 5',
      '@@ -22,7 +24,6 @@', ' dòng 22', ' dòng 23', ' dòng 24', '-dòng 25', ' dòng 26', ' dòng 27', ' dòng 28', '',
    ].join('\n'))
  })

  it('handles an empty file on either side', () => {
    expect(unifiedPatch('', 'một\nhai\n')).toBe('--- a\n+++ b\n@@ -0,0 +1,2 @@\n+một\n+hai\n')
    expect(unifiedPatch('một\nhai\n', '')).toBe('--- a\n+++ b\n@@ -1,2 +0,0 @@\n-một\n-hai\n')
    expect(unifiedPatch('', 'một')).toBe('--- a\n+++ b\n@@ -0,0 +1 @@\n+một\n\\ No newline at end of file\n')
    expect(unifiedPatch('', '')).toBe('')
    expect(unifiedPatch('y hệt\n', 'y hệt\n')).toBe('')
  })

  it('marks a last line that has no line break', () => {
    expect(unifiedPatch('a\nb', 'a\nb\n')).toBe('--- a\n+++ b\n@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+b\n')
    expect(unifiedPatch('a\nb\n', 'a\nb')).toBe('--- a\n+++ b\n@@ -1,2 +1,2 @@\n a\n-b\n+b\n\\ No newline at end of file\n')
    expect(unifiedPatch('a\nb', 'a\nc')).toBe('--- a\n+++ b\n@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+c\n\\ No newline at end of file\n')
    expect(unifiedPatch('a\nb', 'x\nb')).toBe('--- a\n+++ b\n@@ -1,2 +1,2 @@\n-a\n+x\n b\n\\ No newline at end of file\n')
    expect(unifiedPatch('a\nb', 'a\nb')).toBe('')
    // A blank last line is a real line, not a missing line break.
    expect(unifiedPatch('a\n', 'a\n\n')).toBe('--- a\n+++ b\n@@ -1 +1,2 @@\n a\n+\n')
  })

  it('reads Windows line endings as line breaks', () => {
    expect(unifiedPatch('a\r\nb\r\n', 'a\nc\n')).toBe('--- a\n+++ b\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n')
  })

  it('makes patches the real `patch` command applies, with and without a final line break', () => {
    const dir = mkdtempSync(join(tmpdir(), 'upatch-'))
    const r = rnd(11)
    for (let n = 0; n < 60; n++) {
      const a = Array.from({ length: Math.floor(r() * 40) }, (_, i) => `dòng ${i} ${Math.floor(r() * 5)}`)
      const b = n % 7 === 0 ? [] : a.flatMap((l) => (r() < 0.1 ? [] : r() < 0.1 ? [l, 'thêm'] : r() < 0.1 ? [`${l} sửa`] : [l]))
      const textA = a.join('\n') + (a.length && r() < 0.6 ? '\n' : '')
      const textB = b.join('\n') + (b.length && r() < 0.6 ? '\n' : '')
      const patch = unifiedPatch(textA, textB)
      expect(patch === '').toBe(textA === textB)
      if (patch === '') continue
      const file = join(dir, `f${n}`)
      writeFileSync(file, textA)
      writeFileSync(join(dir, 'p'), patch)
      execFileSync('patch', ['-s', file, join(dir, 'p')])
      expect(readFileSync(file, 'utf8')).toBe(textB)
    }
  })
})

it('compares two 5,000-line texts with scattered edits well inside a frame budget of typing', () => {
  const a = Array.from({ length: 5000 }, (_, i) => `  "khoá_${i}": "giá trị ${i % 97}",`)
  const b = a.flatMap((l, i) => (i % 250 === 3 ? [] : i % 180 === 5 ? [l, '  "mới": true,'] : i % 90 === 7 ? [l.replace('giá trị', 'value')] : [l]))
  const t = Date.now()
  const rows = diffText(a, b, { ignoreBlank: true, ignoreSpace: true })
  const stats = diffStats(rows)
  const hunks = hunkSpans(rows)
  const patch = unifiedPatch(a.join('\n'), b.join('\n'))
  expect(Date.now() - t).toBeLessThan(1500)
  expect(stats.removed).toBeGreaterThan(50)
  expect(hunks.length).toBeGreaterThan(50)
  expect(patch.split('\n').filter((l) => l.startsWith('@@')).length).toBe(hunkSpans(diffText(a, b)).length)
})
