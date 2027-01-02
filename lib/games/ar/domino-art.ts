// Domino Quanh Phòng — whole fields of pieces that show a word or a picture. The row along the top stands askew, so that one
// push runs along it and sets off every column on its way: the picture falls as a wave.
import { COLORS, type Piece } from './domino'

/** Between two columns. Further apart and the top row no longer reaches the next one. */
export const APART = 0.57
export const ROW = 0.5
const ASKEW = Math.PI / 4
/** As many signs as anybody may type; how many fit depends on how many pieces are left. */
export const LONGEST = 10

/** Rows from the top, a digit is an index into COLORS. */
export type Art = readonly string[]
export const PICTURES = [
  { id: 'tranh-tim', icon: '💗', name: 'Tranh tim', rows: ['00000000000', '00110001100', '01111011110', '01661111110', '01611111110', '01111111110', '00111111100', '00011111000', '00001110000', '00000100000'] },
  { id: 'tranh-cuoi', icon: '😊', name: 'Mặt cười', rows: ['00022222000', '00222222200', '02222222220', '02252225220', '02252225220', '02222222220', '02522222520', '02252225220', '00225552200', '00022222000'] },
  { id: 'tranh-co', icon: '🇻🇳', name: 'Cờ đỏ', rows: ['111111111111111', '111111121111111', '111111121111111', '111122222221111', '111112222211111', '111111222111111', '111112212211111', '111112111211111', '111111111111111'] },
  { id: 'tranh-meo', icon: '🐱', name: 'Mèo', rows: ['02000000020', '02200000220', '02222222220', '02222222220', '02522222520', '02522222520', '02222622220', '02225252220', '00222222200', '00022222000'] },
  { id: 'tranh-hoa', icon: '🌼', name: 'Hoa mai', rows: ['00002220000', '00002220000', '02202220220', '22222122222', '22221112222', '02222122220', '00222022200', '02222022220', '02220002220', '00000000000'] },
] as const satisfies readonly { id: string; icon: string; name: string; rows: Art }[]
export type PictureId = (typeof PICTURES)[number]['id']

const FONT: Record<string, string> = {
  A: '.XX./X..X/X..X/XXXX/X..X/X..X/X..X', B: 'XXX./X..X/X..X/XXX./X..X/X..X/XXX.', C: '.XX./X..X/X.../X.../X.../X..X/.XX.', D: 'XXX./X..X/X..X/X..X/X..X/X..X/XXX.',
  Đ: '.XXX./.X..X/.X..X/XXX.X/.X..X/.X..X/.XXX.', E: 'XXXX/X.../X.../XXX./X.../X.../XXXX', F: 'XXXX/X.../X.../XXX./X.../X.../X...', G: '.XX./X..X/X.../X.XX/X..X/X..X/.XXX',
  H: 'X..X/X..X/X..X/XXXX/X..X/X..X/X..X', I: 'XXX/.X./.X./.X./.X./.X./XXX', J: '...X/...X/...X/...X/X..X/X..X/.XX.', K: 'X..X/X..X/X.X./XX../X.X./X..X/X..X',
  L: 'X.../X.../X.../X.../X.../X.../XXXX', M: 'X...X/XX.XX/X.X.X/X.X.X/X...X/X...X/X...X', N: 'X..X/XX.X/XX.X/X.XX/X.XX/X..X/X..X', O: '.XX./X..X/X..X/X..X/X..X/X..X/.XX.',
  P: 'XXX./X..X/X..X/XXX./X.../X.../X...', Q: '.XX./X..X/X..X/X..X/X..X/X.XX/.XXX', R: 'XXX./X..X/X..X/XXX./X.X./X..X/X..X', S: '.XXX/X.../X.../.XX./...X/...X/XXX.',
  T: 'XXXXX/..X../..X../..X../..X../..X../..X..', U: 'X..X/X..X/X..X/X..X/X..X/X..X/.XX.', V: 'X...X/X...X/X...X/X...X/.X.X./.X.X./..X..', W: 'X...X/X...X/X...X/X.X.X/X.X.X/XX.XX/X...X',
  X: 'X..X/X..X/.XX./.XX./.XX./X..X/X..X', Y: 'X...X/X...X/.X.X./..X../..X../..X../..X..', Z: 'XXXX/...X/..X./..X./.X../X.../XXXX',
  0: '.XX./X..X/X..X/X..X/X..X/X..X/.XX.', 1: '.X./XX./.X./.X./.X./.X./XXX', 2: '.XX./X..X/...X/..X./.X../X.../XXXX', 3: 'XXX./...X/...X/.XX./...X/...X/XXX.', 4: 'X..X/X..X/X..X/XXXX/...X/...X/...X',
  5: 'XXXX/X.../XXX./...X/...X/X..X/.XX.', 6: '.XX./X.../X.../XXX./X..X/X..X/.XX.', 7: 'XXXX/...X/...X/..X./..X./.X../.X..', 8: '.XX./X..X/X..X/.XX./X..X/X..X/.XX.', 9: '.XX./X..X/X..X/.XXX/...X/...X/.XX.',
  '!': 'X/X/X/X/X/./X', '?': '.XX./X..X/...X/..X./..X./..../..X.', '-': '.../.../.../XXX/.../.../...', '+': '.../.../.X./XXX/.X./.../...', '&': '.X../X.X./X.X./.X../X.XX/X.X./.X.X', '♥': '...../.X.X./XXXXX/XXXXX/.XXX./..X../.....', ' ': '../../../../../../..',
}
/** Two rows over the letter: what sits on its head, and the tone. */
const HATS: Record<string, string> = { '\u0302': '.X./X.X', '\u0306': 'X.X/.X.' }
const TONES: Record<string, string> = { '\u0300': 'X./.X', '\u0301': '.X/X.', '\u0309': 'XX/.X', '\u0303': '.X.X/X.X.' }
const [HORN, DOT] = ['\u031b', '\u0323']

const HEARTS = Array.from('❤💗💖💕🧡💛💚💙💜')
const tidy = (text: string) => Array.from(text, (c) => (HEARTS.includes(c) ? '♥' : c)).join('').normalize('NFD').toUpperCase()
/** A word as a field. Letters take turns with the colours, or all have the one given. Null: nothing to show. */
export function artOf(text: string, color?: number): Art | null {
  const letters = Array.from(tidy(text).trim().matchAll(/([^\u0300-\u036f])([\u0300-\u036f]*)/g)).filter(([, base]) => FONT[base]).slice(0, LONGEST)
  if (!letters.some(([, base]) => base !== ' ')) return null
  const over = letters.some(([, , marks]) => Array.from(marks).some((m) => HATS[m] || TONES[m]))
  const under = letters.some(([, , marks]) => marks.includes(DOT))
  const rows = Array.from({ length: (over ? 3 : 0) + 7 + (under ? 2 : 0) }, () => '')
  const top = over ? 3 : 0
  let nth = 0
  letters.forEach(([, base, marks], i) => {
    const body = FONT[base].split('/')
    const [hat, tone] = [HATS, TONES].map((all) => Array.from(marks).map((m) => all[m]).find(Boolean)?.split('/'))
    const horn = marks.includes(HORN)
    const room = Math.max(body[0].length + (horn ? 1 : 0), hat && tone ? 4 + tone[0].length : 0)
    const grid = rows.map(() => Array.from({ length: room }, () => false))
    const draw = (shape: readonly string[], x: number, y: number) => shape.forEach((line, r) => Array.from(line).forEach((c, k) => { if (c === 'X' && grid[y + r]) grid[y + r][x + k] = true }))
    draw(body, 0, top)
    if (horn) draw(['X', 'X'], body[0].length, top)
    const middle = (w: number) => Math.max(0, Math.floor((body[0].length - w) / 2))
    if (hat) draw(hat, tone ? 0 : middle(3), 0)
    if (tone) draw(tone, hat ? 4 : middle(tone[0].length), 0)
    if (marks.includes(DOT)) draw(['X'], middle(1), top + 8)
    const ink = base === ' ' ? 0 : base === '♥' ? 1 : color ?? 1 + (nth++ % (COLORS.length - 1))
    grid.forEach((line, r) => { rows[r] += (i ? '0' : '') + line.map((on) => (on ? ink : 0)).join('') })
  })
  return rows
}

/** How many pieces it takes, the top row included. */
export const sizeOf = (art: Art) => (art.length + 1) * art[0].length
/** The pieces, first the one to push. `turn`: which way the reader stands, as (sin, cos); kept to what fits into a link. */
export function fieldOf(art: Art, x: number, z: number, turn = 0): Pick<Piece, 'x' | 'z' | 'yaw' | 'color'>[] {
  const a = (Math.round((turn / (2 * Math.PI)) * 64) / 64) * 2 * Math.PI
  const [sin, cos] = [Math.sin(a), Math.cos(a)]
  const wide = art[0].length
  return ['0'.repeat(wide), ...art].flatMap((line, r) => Array.from(line, (c, k) => {
    const [u, v] = [(k - (wide - 1) / 2) * APART, (r - art.length / 2) * ROW]
    return { x: x + u * cos + v * sin, z: z - u * sin + v * cos, yaw: a + (r ? 0 : ASKEW), color: Number(c) }
  }))
}
