import { COLORS, free, MOST, Run, type Piece } from '@/lib/games/ar/domino'
import { artOf, fieldOf, PICTURES, sizeOf } from '@/lib/games/ar/domino-art'
import { fromCode, toCode } from '@/lib/games/ar/domino-keep'
import { RAINBOW, Yard } from '@/lib/games/ar/domino-yard'

const falls = (pieces: readonly Piece[]) => {
  const run = new Run(pieces)
  run.push(pieces[0].id, [Math.sin(pieces[0].yaw), Math.cos(pieces[0].yaw)])
  for (let i = 0; i < 900 && !run.over; i++) run.advance(1 / 30)
  return run.count
}
const laid = (art: readonly string[], turn = 0) => fieldOf(art, 2, -1, turn).map((p, i): Piece => ({ ...p, id: i + 1, kind: 'quan' }))

test('every picture is a whole rectangle of colours there are, and falls to the last piece from any side', () => {
  PICTURES.forEach(({ rows }, i) => {
    expect(new Set(rows.map((r) => r.length)).size).toBe(1)
    expect(rows.join('')).toMatch(new RegExp(`^[0-${COLORS.length - 1}]+$`))
    const pieces = laid(rows, i * 1.3)
    expect(pieces).toHaveLength(sizeOf(rows))
    pieces.forEach((p, k) => expect(free(pieces.slice(0, k), p.x, p.z)).toBe(true))
    expect(falls(pieces)).toBe(pieces.length)
  })
})

test('words: marks above and below only where they are needed, and unknown signs are left out', () => {
  expect(artOf('an')).toHaveLength(7)
  expect(artOf('Tết')).toHaveLength(10)
  expect(artOf('Mẹ')).toHaveLength(9)
  expect(artOf('NGUYỄN')?.length).toBe(10)
  expect(artOf('a漢n')).toEqual(artOf('AN'))
  expect(artOf('❤️')).toEqual(artOf('💗'))
  expect(artOf('   ')).toBeNull()
  expect(artOf('漢')).toBeNull()
  const marks = ['a', 'à', 'á', 'ả', 'ã', 'ạ', 'ă', 'ằ', 'ắ', 'ẳ', 'ẵ', 'ặ', 'â', 'ầ', 'ấ', 'ẩ', 'ẫ', 'ậ', 'd', 'đ', 'o', 'ơ', 'ớ', 'ợ', 'u', 'ư', 'ừ', 'ự']
  expect(new Set(marks.map((l) => artOf(l, 1)?.join('/'))).size).toBe(marks.length)
  // A long family name still fits into one box.
  expect(sizeOf(artOf('NGUYỄN')!)).toBeLessThanOrEqual(MOST)
  expect(falls(laid(artOf('NGUYỄN')!, 1))).toBe(sizeOf(artOf('NGUYỄN')!))
  expect(artOf('AN', 3)!.join('')).toMatch(/^[03]+$/)
})

test('one tap writes, one undo takes it back; no room, no half words', () => {
  const y = new Yard()
  y.tool = 'chu'
  y.words = ''
  expect(y.down(0, 0)).toBe('Gõ vài chữ trước đã')
  y.words = 'An'
  expect(y.down(0, 0, 2)).toBeNull()
  const n = y.pieces.length
  expect(n).toBe(sizeOf(artOf('AN')!))
  expect(y.down(1, 0)).toMatch(/chật/)
  expect(y.down(31.8, 0)).toMatch(/Xa quá/)
  y.words = 'NGUYỄN'
  expect(y.down(0, 20)).toMatch(/Cần \d+ quân/)
  expect(y.pieces).toHaveLength(n)
  // What travels in a link falls the same way.
  expect(falls(fromCode(toCode(y.pieces))!.map((p, i) => ({ ...p, id: i + 1 })))).toBe(n)
  expect(fromCode(toCode(y.pieces))!.some((p) => p.secret)).toBe(false)
  y.push()
  for (let i = 0; i < 900 && y.stage === 'run'; i++) y.advance(1 / 30)
  expect(y.result).toMatchObject({ fell: n, left: 0 })
  y.again()
  y.undo()
  expect(y.pieces).toHaveLength(0)
  expect(y.color).toBe(RAINBOW)
  y.secret = true
  y.words = 'An'
  y.down(0, 0)
  const sent = fromCode(toCode(y.pieces))!
  expect(sent.every((p) => p.secret && p.kind === 'quan')).toBe(true)
  expect(sent.map((p) => p.color)).toEqual(y.pieces.map((p) => p.color))
})
