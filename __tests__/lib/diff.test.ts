/** @jest-environment node */
import { execFileSync } from 'child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { diffLists, diffText, foldRows, toLines, toPatch, wordParts } from '@/lib/diff'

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
