// The faces of the blocks, drawn pixel by pixel when the game opens: nothing to download, sharp from up close.
import { BLOCKS, type BlockId } from '@/lib/games/ar/world'

const N = 16
type Paint = (x: number, y: number, rnd: () => number) => string | null

const shade = ([r, g, b]: readonly [number, number, number], k: number) => `rgb(${Math.round(r * k)} ${Math.round(g * k)} ${Math.round(b * k)})`
const speckle = (base: readonly [number, number, number], rough: number): Paint => (_x, _y, rnd) => shade(base, 1 - rough / 2 + rnd() * rough)

const DIRT = [134, 96, 67] as const
const GRASS = [104, 168, 66] as const
const PLANK = [178, 138, 84] as const

const dirt = speckle(DIRT, 0.28)
const grassTop = speckle(GRASS, 0.3)
const planks: Paint = (x, y, rnd) => shade(PLANK, y % 4 === 3 || (x === ((y >> 2) * 7 + 3) % N) ? 0.68 : 0.92 + rnd() * 0.14)
const bark: Paint = (x, _y, rnd) => shade([104, 78, 48], x % 4 === 0 ? 0.7 : 0.88 + rnd() * 0.24)
const rings: Paint = (x, y, rnd) => shade([176, 142, 92], Math.round(Math.hypot(x - 7.5, y - 7.5)) % 3 === 0 ? 0.72 : 0.92 + rnd() * 0.12)

/** Woven: every other pixel a little darker. */
const knit = (base: readonly [number, number, number]): Paint => (x, y, rnd) => shade(base, ((x >> 1) + (y >> 1)) % 2 ? 0.98 + rnd() * 0.04 : 0.86 + rnd() * 0.06)
function wool(base: readonly [number, number, number]) { return all(knit(base)) }

/** side, top, bottom */
const FACES: Record<BlockId, readonly [Paint, Paint, Paint]> = {
  grass: [(x, y, rnd) => (y < 3 + ((x * 7) % 3) ? grassTop(x, y, rnd) : dirt(x, y, rnd)), grassTop, dirt],
  dirt: [dirt, dirt, dirt],
  stone: all((x, y, rnd) => shade([138, 140, 146], (x * 5 + y * 11) % 23 === 0 ? 0.72 : 0.88 + rnd() * 0.2)),
  brick: all((x, y, rnd) => (y % 4 === 3 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 7 ? shade([196, 188, 176], 0.95) : shade([168, 74, 58], 0.86 + rnd() * 0.24))),
  planks: all(planks),
  log: [bark, rings, rings],
  leaves: all((_x, _y, rnd) => shade([62, 124, 52], 0.62 + rnd() * 0.6)),
  glass: all((x, y) => (x === 0 || y === 0 || x === N - 1 || y === N - 1 ? 'rgb(222 240 246)' : x - y === 3 || x - y === 4 ? 'rgb(255 255 255 / 0.55)' : 'rgb(170 220 240 / 0.22)')),
  roof: all((x, y, rnd) => shade([184, 84, 52], (y % 5 === 4 ? 0.6 : 0.84 + ((x + Math.floor(y / 5) * 2) % 4) * 0.07) + rnd() * 0.06)),
  sand: all(speckle([222, 206, 156], 0.14)),
  white: all(speckle([236, 234, 228], 0.07)),
  water: all((x, y, rnd) => ((y + Math.round(Math.sin(x * 0.8) * 1.5)) % 6 === 0 ? 'rgb(200 232 255 / 0.75)' : `rgb(52 118 214 / ${0.6 + rnd() * 0.1})`)),
  red: wool([196, 52, 48]),
  yellow: wool([240, 196, 56]),
  blue: wool([56, 96, 196]),
  black: all((x, y, rnd) => shade([52, 52, 60], (x * 3 + y * 7) % 13 === 0 ? 0.7 : 0.9 + rnd() * 0.3)),
  gold: all((x, y, rnd) => shade([250, 208, 72], x === 0 || y === 0 ? 1.02 : x === N - 1 || y === N - 1 ? 0.72 : (x + y) % 9 === 0 ? 1.02 : 0.9 + rnd() * 0.06)),
  lantern: [(x, y, rnd) => (y < 2 || y > 13 ? shade([214, 164, 58], 0.9 + rnd() * 0.15) : x % 5 === 0 ? shade([188, 30, 30], 1) : shade([255, 92, 66], 0.86 + 0.14 * Math.sin((y / 15) * Math.PI) + rnd() * 0.04)), all(speckle([214, 164, 58], 0.2))[0], all(speckle([214, 164, 58], 0.2))[0]],
  crystal: all((x, y, rnd) => shade([190, 146, 255], (x + y) % 8 === 0 || (x - y + 16) % 8 === 0 ? 1.3 : 0.74 + (((x + y) >> 3) + ((x - y + 16) >> 3)) % 2 * 0.2 + rnd() * 0.05)),
  star: all((x, y, rnd) => (Math.min(Math.abs(x - 7.5), Math.abs(y - 7.5)) < 1 && Math.abs(x - 7.5) + Math.abs(y - 7.5) < 6 ? 'rgb(255 250 220)' : (x * 7 + y * 13) % 37 === 0 ? 'rgb(200 224 255)' : shade([44, 62, 128], 0.85 + rnd() * 0.3))),
  lamp: all((x, y, rnd) => (x < 1 || y < 1 || x > 14 || y > 14 ? shade([120, 84, 40], 1) : shade([255, 214, 120], 0.9 + rnd() * 0.15))),
}

function all(p: Paint) {
  return [p, p, p] as const
}

function draw(paint: Paint, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const g = canvas.getContext('2d')
  let s = seed * 2654435761 + 1
  const rnd = () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const color = paint(x, y, rnd)
      if (!g || !color) continue
      g.fillStyle = color
      g.fillRect(x, y, 1, 1)
    }
  }
  return canvas
}

export interface Skin { side: HTMLCanvasElement; top: HTMLCanvasElement; bottom: HTMLCanvasElement }

let skins: Skin[] | null = null
export const blockSkins = (): Skin[] => {
  skins ??= BLOCKS.map(({ id }, i) => {
    const [side, top, bottom] = FACES[id]
    return { side: draw(side, i * 3 + 1), top: draw(top, i * 3 + 2), bottom: draw(bottom, i * 3 + 3) }
  })
  return skins
}
