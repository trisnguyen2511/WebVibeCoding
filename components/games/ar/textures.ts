// The faces of the blocks, modelled in clay when the game opens: nothing to download. Every dab goes round the edge, so
// blocks of one kind next to each other look like one piece.
import { BLOCKS, isSmall, type BlockId } from '@/lib/games/ar/world'
import { tone } from './dough'
import { paintThing, thingOf } from './small-things'

const N = 128
type G = CanvasRenderingContext2D
type Paint = (g: G, rnd: () => number) => void

const css = (color: string) => `#${tone(color).getHexString()}`
const fill = (g: G, color: string) => { g.fillStyle = css(color); g.fillRect(0, 0, N, N) }
/** A soft thumbprint, lighter or darker than what it is on. */
function dab(g: G, x: number, y: number, r: number, color: string, flat = 1, turn = 0) {
  for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
    const [cx, cy] = [x + dx, y + dy]
    if (cx < -r * 1.5 || cy < -r * 1.5 || cx > N + r * 1.5 || cy > N + r * 1.5) continue
    g.save()
    g.translate(cx, cy)
    g.rotate(turn)
    g.scale(1, flat)
    const soft = g.createRadialGradient(0, 0, 0, 0, 0, r)
    soft.addColorStop(0, color)
    soft.addColorStop(0.55, color)
    soft.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'))
    g.fillStyle = soft
    g.fillRect(-r, -r, r * 2, r * 2)
    g.restore()
  }
}
const LIGHT = (a: number) => `rgba(255, 244, 222, ${a})`
const SHADE = (a: number) => `rgba(74, 38, 52, ${a})`
/** Worked with thumbs all over. */
const thumbs = (n = 14, strong = 1): Paint => (g, rnd) => {
  for (let i = 0; i < n; i++) dab(g, rnd() * N, rnd() * N, 12 + rnd() * 20, i % 2 ? LIGHT(0.13 * strong) : SHADE(0.07 * strong), 0.5 + rnd() * 0.4, rnd() * 3)
}
/** Plain clay. */
const plain = (color: string, n = 14, strong = 1): Paint => (g, rnd) => { fill(g, color); thumbs(n, strong)(g, rnd) }

function round(g: G, x: number, y: number, w: number, h: number, r: number) {
  const c = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + c, y)
  g.arcTo(x + w, y, x + w, y + h, c)
  g.arcTo(x + w, y + h, x, y + h, c)
  g.arcTo(x, y + h, x, y, c)
  g.arcTo(x, y, x + w, y, c)
  g.closePath()
}
/** Something pressed onto it: a shadow under it, light along its upper edge. */
function pat(g: G, x: number, y: number, w: number, h: number, r: number, color: string) {
  g.fillStyle = SHADE(0.2)
  round(g, x + 0.5, y + 2.5, w, h, r)
  g.fill()
  g.fillStyle = css(color)
  round(g, x, y, w, h, r)
  g.fill()
  g.save()
  g.clip()
  const deep = g.createLinearGradient(0, y, 0, y + h)
  deep.addColorStop(0, LIGHT(0.4))
  deep.addColorStop(0.3, LIGHT(0.05))
  deep.addColorStop(0.7, SHADE(0))
  deep.addColorStop(1, SHADE(0.16))
  g.fillStyle = deep
  g.fillRect(x, y, w, h)
  g.restore()
}

const bricks: Paint = (g, rnd) => {
  fill(g, '#EBD5C0')
  const reds = ['#E8765E', '#E26A52', '#EF8468', '#DC6650']
  for (let row = 0; row < 4; row++) for (let k = -1; k < 3; k++) {
    const x = k * 64 + (row % 2) * 32
    // The one that goes round the edge has one colour on both sides.
    pat(g, x + 2.5, row * 32 + 2, 59, 27.5, 9, reds[(row * 3 + ((k + 2) % 2) * 2) % 4])
  }
  thumbs(8)(g, rnd)
}
const planks: Paint = (g, rnd) => {
  fill(g, '#C98F4E')
  for (let row = 0; row < 4; row++) {
    pat(g, -12, row * 32 + 1, N + 24, 29.5, 8, ['#F3C274', '#EBB566', '#F6CA80', '#EDB96B'][row])
    g.strokeStyle = SHADE(0.1)
    g.lineWidth = 2
    g.lineCap = 'round'
    for (let i = 0; i < 2; i++) { const x = 14 + rnd() * 60; const y = row * 32 + 10 + i * 10; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 + rnd() * 20, y); g.stroke() }
  }
  for (const [x, y] of [[20, 16], [104, 48], [44, 80], [88, 112]]) dab(g, x, y, 5, SHADE(0.35))
}
const bark: Paint = (g, rnd) => {
  fill(g, '#7E5440')
  for (let i = 0; i < 4; i++) { g.save(); g.translate(N, 0); g.rotate(Math.PI / 2); pat(g, -12, i * 32 + 1.5, N + 24, 29, 13, i % 2 ? '#9C6B52' : '#A87860'); g.restore() }
  thumbs(10)(g, rnd)
}
const rings: Paint = (g, rnd) => {
  fill(g, '#A87860')
  for (const [r, c] of [[58, '#F2CE9A'], [47, '#E2B47A'], [39, '#F2CE9A'], [28, '#E2B47A'], [20, '#F2CE9A'], [9, '#DDAA6E']] as const) { g.fillStyle = css(c); g.beginPath(); g.ellipse(64, 64, r, r * 0.97, 0.4, 0, 7); g.fill() }
  thumbs(8)(g, rnd)
}
const grassTop: Paint = (g, rnd) => {
  fill(g, '#74C67E')
  for (let i = 0; i < 26; i++) dab(g, rnd() * N, rnd() * N, 9 + rnd() * 13, i % 2 ? 'rgba(178, 232, 160, 0.34)' : 'rgba(58, 138, 88, 0.2)', 0.6, rnd() * 3)
}
const dirt = plain('#A5745C', 18, 1.5)
const grassSide: Paint = (g, rnd) => {
  dirt(g, rnd)
  const long = [34, 25, 40, 28, 36, 24, 38, 29]
  g.fillStyle = SHADE(0.2)
  long.forEach((h, i) => { round(g, i * 16 - 1, -20, 18, h + 24, 9); g.fill() })
  g.fillStyle = css('#74C67E')
  g.fillRect(0, 0, N, 20)
  long.forEach((h, i) => { round(g, i * 16 - 1, -20, 18, h + 20, 9); g.fill() })
  long.forEach((h, i) => dab(g, i * 16 + 7, h - 9, 6, 'rgba(190, 238, 170, 0.5)'))
}
const lumps = (ground: string, colors: readonly string[], r: number, n: number): Paint => (g, rnd) => {
  fill(g, ground)
  for (let i = 0; i < n; i++) {
    const [x, y, s, c] = [rnd() * N, rnd() * N, r * (0.75 + rnd() * 0.5), css(colors[i % colors.length])]
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      g.fillStyle = SHADE(0.13)
      g.beginPath(); g.ellipse(x + dx, y + dy + 2.5, s, s * 0.86, 0, 0, 7); g.fill()
      g.fillStyle = c
      g.beginPath(); g.ellipse(x + dx, y + dy, s, s * 0.86, 0, 0, 7); g.fill()
    }
    dab(g, x - s * 0.2, y - s * 0.3, s * 0.6, LIGHT(0.15))
  }
}
const tiles: Paint = (g, rnd) => {
  fill(g, '#B8573F')
  // From below: each row lies over the one under it.
  for (let row = 3; row >= -1; row--) for (let k = -1; k < 3; k++) pat(g, k * 64 + (row & 1 ? 32 : 0) + 1, row * 43 - 20, 62, 62, 28, ['#E9785A', '#EF8665'][(k + 2 + (row & 1)) % 2])
  thumbs(6)(g, rnd)
}
/** Knitted: rows of little stitches. */
const wool = (color: string, deep: string): Paint => (g) => {
  fill(g, deep)
  for (let row = 0; row < 8; row++) for (let k = 0; k < 8; k++) for (const side of [-1, 1]) {
    g.save()
    g.translate(k * 16 + 8 + side * 3.8, row * 16 + 8)
    g.rotate(side * -0.5)
    g.fillStyle = css(color)
    g.beginPath(); g.ellipse(0, 0, 4.4, 8.6, 0, 0, 7); g.fill()
    g.fillStyle = LIGHT(0.25)
    g.beginPath(); g.ellipse(-0.8, -2.6, 1.9, 4, 0, 0, 7); g.fill()
    g.restore()
  }
}
const glass: Paint = (g) => {
  g.fillStyle = 'rgba(160, 214, 240, 0.3)'
  g.fillRect(0, 0, N, N)
  g.lineCap = 'round'
  g.strokeStyle = 'rgba(255, 255, 255, 0.62)'
  for (const [x, w] of [[38, 11], [62, 5]]) { g.lineWidth = w; g.beginPath(); g.moveTo(x, 62); g.lineTo(x + 30, 30); g.stroke() }
  g.strokeStyle = css('#FFF3E0')
  g.lineWidth = 15
  round(g, 2, 2, N - 4, N - 4, 20)
  g.stroke()
  g.strokeStyle = SHADE(0.14)
  g.lineWidth = 2
  round(g, 10, 10, N - 20, N - 20, 14)
  g.stroke()
}
const water: Paint = (g) => {
  g.fillStyle = 'rgba(96, 176, 232, 0.72)'
  g.fillRect(0, 0, N, N)
  g.lineCap = 'round'
  for (let i = 0; i < 2; i++) {
    g.strokeStyle = i % 2 ? 'rgba(255, 255, 255, 0.5)' : 'rgba(170, 220, 250, 0.7)'
    g.lineWidth = 9
    g.beginPath()
    for (let x = -8; x <= N + 8; x += 4) g.lineTo(x, i * 64 + 32 + 7 * Math.sin((x / N) * Math.PI * 2 + i * 1.7))
    g.stroke()
  }
}
const gold: Paint = (g, rnd) => { fill(g, '#F2B53C'); pat(g, 14, 14, N - 28, N - 28, 26, '#FFD257'); dab(g, 44, 40, 20, LIGHT(0.6)); thumbs(6)(g, rnd) }
const lantern: Paint = (g) => {
  fill(g, '#F06A50')
  for (let i = 0; i < 4; i++) { const s = g.createLinearGradient(i * 32, 0, i * 32 + 32, 0); s.addColorStop(0, SHADE(0.3)); s.addColorStop(0.45, 'rgba(255, 214, 140, 0.55)'); s.addColorStop(1, SHADE(0.26)); g.fillStyle = s; g.fillRect(i * 32, 0, 32, N) }
  for (const y of [-6, N - 16]) pat(g, -12, y, N + 24, 22, 9, '#F4C04E')
}
const crystal: Paint = (g) => {
  fill(g, '#B58CF0')
  const tints = ['#D9C0FF', '#C6A4FA', '#A679E8', '#B58CF0']
  for (let i = -1; i < 3; i++) for (let j = -1; j < 3; j++) [[32, 0, 64, 32], [64, 32, 32, 64], [32, 64, 0, 32], [0, 32, 32, 0]].forEach(([a, b, c, d], k) => {
    g.fillStyle = css(tints[k])
    g.beginPath(); g.moveTo(i * 64 + 32, j * 64 + 32); g.lineTo(i * 64 + a, j * 64 + b); g.lineTo(i * 64 + c, j * 64 + d); g.closePath(); g.fill()
  })
  for (const [x, y] of [[26, 24], [90, 88]]) dab(g, x, y, 12, 'rgba(255, 255, 255, 0.75)')
}
const star: Paint = (g) => {
  fill(g, '#4C5AA8')
  for (const [x, y, r] of [[18, 22, 4], [108, 30, 5], [24, 104, 5], [100, 106, 4], [64, 10, 3], [8, 64, 3]]) dab(g, x, y, r * 1.5, 'rgba(214, 228, 255, 0.95)')
  const five = (k: number) => { g.beginPath(); for (let i = 0; i < 10; i++) { const r = (i % 2 ? 19 : 35) * k; const a = (i * Math.PI) / 5 - Math.PI / 2; g.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r) } g.closePath() }
  g.lineJoin = 'round'
  g.lineWidth = 11
  g.fillStyle = g.strokeStyle = css('#FFD95E')
  five(1); g.fill(); g.stroke()
  dab(g, 56, 54, 14, LIGHT(0.8))
}
const lamp: Paint = (g) => {
  fill(g, '#B07A48')
  pat(g, 9, 9, N - 18, N - 18, 24, '#FFDF8C')
  dab(g, 64, 62, 52, 'rgba(255, 250, 214, 0.85)')
}

/** side, top, bottom; and its colour when there is only one. */
const FACES: Record<BlockId, readonly [Paint, Paint, Paint, string]> = {
  grass: [grassSide, grassTop, dirt, '#74C67E'],
  dirt: all(dirt, '#A5745C'),
  stone: all(lumps('#B5ABA5', ['#BFB5AE', '#C8BFB8', '#BAB0A9'], 34, 9), '#BDB3AC'),
  brick: all(bricks, '#E8765E'),
  planks: all(planks, '#F0BE70'),
  log: [bark, rings, rings, '#A87860'],
  leaves: all(lumps('#5FB370', ['#6CC07A', '#64B973', '#78C984'], 27, 15), '#6CC07A'),
  glass: all(glass, '#CFEAF6'),
  roof: all(tiles, '#E9785A'),
  sand: all(plain('#F7DFA4', 20, 1.3), '#F7DFA4'),
  white: all(plain('#FBF2E4', 12, 0.7), '#FBF2E4'),
  water: all(water, '#8CC6E8'),
  red: all(wool('#EE6A62', '#C04A4A'), '#EE6A62'),
  yellow: all(wool('#FFD058', '#DDA23A'), '#FFD058'),
  blue: all(wool('#6C9BEA', '#4670BE'), '#6C9BEA'),
  black: all(lumps('#4A414E', ['#564C5A', '#50465A', '#5E5463'], 32, 10), '#564C5A'),
  gold: all(gold, '#FFD257'),
  lantern: [lantern, plain('#F4C04E'), plain('#F4C04E'), '#F06A50'],
  crystal: all(crystal, '#C6A4FA'),
  star: all(star, '#FFD95E'),
  lamp: all(lamp, '#FFDF8C'),
  table: thing('#E9B268'),
  stool: thing('#EE6A62'),
  flowers: thing('#F6A6C0'),
  mai: thing('#FFD24A'),
  dao: thing('#F79AB4'),
  gift: thing('#E5484D'),
  cake: thing('#F7A8BE'),
  candle: thing('#FFF3DC'),
  mushroom: thing('#EE6A62'),
  pillar: thing('#FBF2E4'),
  slab: thing('#F0BE70'),
}
/** Has a shape of its own (see `small-things.ts`): only its crumbs need a colour. */
function thing(color: string) { return all(plain(color), color) }
function all(p: Paint, color: string) { return [p, p, p, color] as const }
/** What crumbs of it look like. */
export const hue = (type: number) => FACES[BLOCKS[type].id][3]

function draw(paint: Paint, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const g = canvas.getContext('2d')
  let s = seed * 2654435761 + 1
  const rnd = () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
  if (g) paint(g, rnd)
  return canvas
}

export interface Skin { side: HTMLCanvasElement; top: HTMLCanvasElement; bottom: HTMLCanvasElement }

/** The thing on nothing, as it stands in the picture of a house. */
function pictureOfThing(type: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const g = canvas.getContext('2d')
  const k = N / 2.3
  if (g) paintThing(g, thingOf.get(type) ?? [], ([x, y, z]) => [N / 2 + (x - z) * k, N * 0.5 + ((x + z) / 2 - (y - 0.5) * 1.15) * k], k)
  return canvas
}

let skins: Skin[] | null = null
export const blockSkins = (): Skin[] => {
  skins ??= BLOCKS.map(({ id }, i) => {
    const [side, top, bottom] = FACES[id]
    if (isSmall(i)) { const own = pictureOfThing(i); return { side: own, top: own, bottom: own } }
    const first = draw(side, i * 3 + 1)
    return { side: first, top: top === side ? first : draw(top, i * 3 + 2), bottom: bottom === side ? first : draw(bottom, i * 3 + 3) }
  })
  return skins
}
