// The opponents' own palette atlas (same layout as ../mats.ts: 16×16 cells of
// 4 px, albedo + ORM + emission, read through uv1). Every look except Orin
// (which keeps the shared core palette) paints with these cells, so ALL the
// non-Orin looks share one material: a whole character is still one draw call.

import * as pc from 'playcanvas'
import { makeTexture } from '../assets'
import { canvas, ctx2d, type Palette } from '../mats'
import type { V2 } from '../geo'

type Cell = [albedo: string, roughness: number, metalness: number, emissive: string | null, emissiveStrength?: number]

const CELLS = {
  // shared face bits
  white: ['#f4f4f5', 0.5, 0, null],
  black: ['#0b0b10', 0.75, 0, null],
  eyeWhite: ['#f1ebe4', 0.32, 0, null],
  glint: ['#ffffff', 0.2, 0, '#ffffff', 1],
  pupil: ['#09090d', 0.25, 0, null],
  irisBrown: ['#6a4426', 0.3, 0, null],
  irisBlue: ['#3d7fbf', 0.3, 0, null],
  irisGreen: ['#4f8a3c', 0.3, 0, null],
  irisIce: ['#7fd8f5', 0.25, 0, '#5fd0ff', 0.35],
  mouth: ['#4a1416', 0.6, 0, null],
  tongue: ['#c4505a', 0.5, 0, null],
  teeth: ['#f5f0e6', 0.35, 0, null],
  lipRed: ['#c81e3a', 0.32, 0, null],
  lipBlue: ['#5b8fd6', 0.3, 0, null],
  blush: ['#e88a86', 0.55, 0, null],
  // skin
  skinLight: ['#f0c6a0', 0.55, 0, null],
  skinWarm: ['#d99a78', 0.55, 0, null],
  skinOld: ['#d4ac86', 0.6, 0, null],
  skinPale: ['#ecd3d6', 0.45, 0, null],
  skinMoon: ['#fbe6d6', 0.45, 0, null],
  skinOgre: ['#7046b4', 0.55, 0, null],
  skinOgreDark: ['#4b2c80', 0.6, 0, null],
  skinOgreLight: ['#9a78d6', 0.55, 0, null],
  // hair
  hairBlack: ['#1b1718', 0.45, 0, null],
  hairDark: ['#2b2728', 0.5, 0, null],
  hairWhite: ['#eeeef0', 0.7, 0, null],
  hairWhiteShade: ['#c9ccd4', 0.75, 0, null],
  hairIce: ['#cfe3f6', 0.55, 0, null],
  hairIceShade: ['#9fbfe0', 0.6, 0, null],
  // shared metals / generic
  gold: ['#d9a743', 0.3, 1, null],
  goldDark: ['#9a7330', 0.42, 1, null],
  brass: ['#b8863a', 0.35, 1, null],
  silver: ['#c9ced8', 0.25, 1, null],
  leather: ['#3a2a22', 0.55, 0, null],
  leatherLight: ['#6b4a32', 0.55, 0, null],
  wood: ['#6b4628', 0.62, 0, null],
  woodDark: ['#3e2716', 0.7, 0, null],
  // sloth
  fur: ['#8a6f52', 0.88, 0, null],
  furDark: ['#5e4a36', 0.9, 0, null],
  furMask: ['#e3d3b4', 0.85, 0, null],
  furPatch: ['#3b2c20', 0.85, 0, null],
  claw: ['#2f2722', 0.4, 0, null],
  nonLa: ['#e5cf8f', 0.78, 0, null],
  nonLaDark: ['#b89a5a', 0.82, 0, null],
  poncho: ['#4d6b3a', 0.8, 0, null],
  ponchoDark: ['#344a27', 0.85, 0, null],
  leaf: ['#4f8a34', 0.6, 0, null],
  // robot
  gunmetal: ['#8d95a6', 0.38, 0.55, null],
  steelLight: ['#c4cad4', 0.3, 0.6, null],
  steelDark: ['#3c414c', 0.42, 0.5, null],
  rubber: ['#1d1e22', 0.6, 0, null],
  hazard: ['#f2b705', 0.45, 0, null],
  visor: ['#0b2a33', 0.15, 0, '#22d3ee', 0.25],
  cyanGlow: ['#7cf0ff', 0.3, 0, '#22d3ee', 1],
  redBulb: ['#ff5a5a', 0.2, 0, '#ff3b3b', 1],
  amberGlow: ['#ffcf6b', 0.3, 0, '#ffb020', 1],
  // ogre boss
  bossCoat: ['#8a1c1c', 0.6, 0, null],
  bossCoatDark: ['#561010', 0.68, 0, null],
  bossFur: ['#ece5d8', 0.92, 0, null],
  horn: ['#efe6d2', 0.42, 0, null],
  hornDark: ['#a8987a', 0.5, 0, null],
  eyeGold: ['#ffd24a', 0.2, 0, '#ffb800', 1],
  // skull lich
  bone: ['#ece8df', 0.55, 0, null],
  boneShade: ['#b9b2a3', 0.6, 0, null],
  socket: ['#120d1c', 0.9, 0, null],
  eyeViolet: ['#d8b8ff', 0.2, 0, '#b27bff', 1],
  lichRobe: ['#1b1a22', 0.75, 0, null],
  lichRobeDeep: ['#0e0d13', 0.85, 0, null],
  lichHat: ['#45208a', 0.78, 0, null],
  lichHatDark: ['#2a1258', 0.85, 0, null],
  wisp: ['#a78bfa', 0.4, 0, '#9b6bff', 0.9],
  // training dummy
  burlap: ['#c09a62', 0.95, 0, null],
  burlapDark: ['#8d6c40', 0.95, 0, null],
  straw: ['#e2c26a', 0.85, 0, null],
  strawDark: ['#b8963e', 0.9, 0, null],
  rope: ['#a68250', 0.9, 0, null],
  post: ['#7a5232', 0.7, 0, null],
  postDark: ['#4a301c', 0.75, 0, null],
  targetRed: ['#c62828', 0.6, 0, null],
  targetCream: ['#f2e6c8', 0.7, 0, null],
  stitch: ['#2d1f14', 0.8, 0, null],
  rag: ['#b3262e', 0.82, 0, null],
  // snowman
  snow: ['#f4f8fc', 0.62, 0, null],
  snowShade: ['#cfdcea', 0.7, 0, null],
  coal: ['#18181b', 0.55, 0, null],
  carrot: ['#f07a1a', 0.55, 0, null],
  carrotDark: ['#c2560c', 0.6, 0, null],
  twig: ['#5a3c24', 0.85, 0, null],
  topHat: ['#17171c', 0.45, 0, null],
  knitRed: ['#c8222c', 0.9, 0, null],
  knitRedDark: ['#8f141c', 0.92, 0, null],
  knitCream: ['#f0e4cc', 0.9, 0, null],
  holly: ['#2f7a34', 0.5, 0, null],
  // landlady
  dressPink: ['#c2185b', 0.68, 0, null],
  dressPinkDeep: ['#880e45', 0.74, 0, null],
  dressDot: ['#fbcfe8', 0.65, 0, null],
  apron: ['#fdf2d0', 0.75, 0, null],
  apronDark: ['#e6d29e', 0.8, 0, null],
  curler: ['#f472b6', 0.35, 0, null],
  curlerLight: ['#fbcfe8', 0.35, 0, null],
  slipper: ['#e11d48', 0.55, 0, null],
  // proctor
  suit: ['#1e3a5f', 0.62, 0, null],
  suitDark: ['#13253e', 0.7, 0, null],
  shirt: ['#f1f3f6', 0.6, 0, null],
  tie: ['#b91c1c', 0.45, 0, null],
  lens: ['#bfeaff', 0.08, 0, '#5fc8ff', 0.6],
  frame: ['#141418', 0.3, 0.6, null],
  clipboard: ['#8a5a32', 0.55, 0, null],
  paper: ['#f6f2e8', 0.8, 0, null],
  ink: ['#1d3c7a', 0.6, 0, null],
  shoe: ['#141110', 0.3, 0, null],
  // paper dragon (lion dance)
  // (spacer: keeps lionRed + lionRedDark on one atlas row so palFn stripes don't smear)
  spacerA: ['#d8232a', 0.48, 0, null],
  lionRed: ['#d8232a', 0.48, 0, null],
  lionRedDark: ['#8e1218', 0.55, 0, null],
  lionGold: ['#f2bd3a', 0.28, 1, null],
  lionGreen: ['#25a35a', 0.5, 0, null],
  mane: ['#ff9a2e', 0.95, 0, null],
  maneLight: ['#ffe27a', 0.95, 0, null],
  pants: ['#f5c518', 0.75, 0, null],
  pantsDark: ['#c99a0e', 0.8, 0, null],
  mirror: ['#e8f4ff', 0.05, 1, null],
  // alchemist
  alchRobe: ['#0f5e47', 0.74, 0, null],
  alchRobeDeep: ['#083a2c', 0.8, 0, null],
  lime: ['#a3e635', 0.4, 0, null],
  goggleLens: ['#1f6b34', 0.1, 0, '#4ade80', 0.8],
  potion: ['#b7ff5a', 0.15, 0, '#86ff2e', 1],
  potionPink: ['#ff6fd8', 0.15, 0, '#ff4fc8', 1],
  glass: ['#d8f3ee', 0.05, 0, null],
  cork: ['#a67b4e', 0.85, 0, null],
  // snow queen
  gown: ['#12395e', 0.5, 0, null],
  gownDeep: ['#0a2440', 0.58, 0, null],
  gownIce: ['#5fb7e0', 0.35, 0, null],
  ice: ['#c8f6ff', 0.08, 0, '#58d6ff', 0.75],
  iceDeep: ['#7cc8f0', 0.12, 0, '#38bdf8', 0.35],
  furWhite: ['#f4f7fb', 0.95, 0, null],
  // Táo Quân
  official: ['#b3191e', 0.55, 0, null],
  officialDeep: ['#73100f', 0.62, 0, null],
  officialLight: ['#d63a30', 0.5, 0, null],
  jade: ['#2f9e6f', 0.25, 0, null],
  carp: ['#ffb02e', 0.28, 0.6, '#ff8a00', 0.35],
  carpRed: ['#ff4a2a', 0.4, 0, '#e02a10', 0.3],
  // Chị Hằng
  silk: ['#f4f0ff', 0.45, 0, null],
  silkShade: ['#d4cbf5', 0.5, 0, null],
  silkLav: ['#b6a6f0', 0.45, 0, null],
  ribbon: ['#f9a8c8', 0.4, 0, null],
  moon: ['#fff1c4', 0.3, 0, '#ffd98a', 1],
  rabbit: ['#f5f7f4', 0.4, 0, null],
  rabbitPink: ['#f5a9b8', 0.5, 0, null],
} satisfies Record<string, Cell>

export type OppCell = keyof typeof CELLS

const NAMES = Object.keys(CELLS) as OppCell[]
const N = 16
const C = 4
const S = N * C

/** uv1 of every opponent palette cell (cell centre; v = 0 is the top row). */
export const OP = Object.fromEntries(NAMES.map((n, i) => [n, [((i % N) * C + C / 2) / S, (Math.floor(i / N) * C + C / 2) / S]])) as Record<OppCell, V2>

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** Build the opponent palette textures (one per scene, shared by every non-Orin look). */
export function buildOppPalette(device: pc.GraphicsDevice): Palette {
  if (NAMES.length > N * N) throw new Error('opponent palette overflow')
  const ca = canvas(S, S)
  const cr = canvas(S, S)
  const ce = canvas(S, S)
  const xa = ctx2d(ca)
  const xr = ctx2d(cr)
  const xe = ctx2d(ce)
  xe.fillStyle = '#000'
  xe.fillRect(0, 0, S, S)
  NAMES.forEach((n, i) => {
    const cx = i % N
    const cy = Math.floor(i / N)
    const cell: Cell = CELLS[n]
    const [a, r, m, e, es] = cell
    xa.fillStyle = a
    xa.fillRect(cx * C, cy * C, C, C)
    xr.fillStyle = `rgb(255,${Math.round(r * 255)},${Math.round(m * 255)})`
    xr.fillRect(cx * C, cy * C, C, C)
    if (e) {
      const [er, eg, eb] = hexRgb(e)
      const k = es ?? 1
      xe.fillStyle = `rgb(${Math.round(er * k)},${Math.round(eg * k)},${Math.round(eb * k)})`
      xe.fillRect(cx * C, cy * C, C, C)
    }
  })
  const o = { mip: false, repeat: false, aniso: 1 }
  const pal: Palette = {
    albedo: makeTexture(device, ca, { ...o, srgb: true, name: 'opp-albedo' }),
    orm: makeTexture(device, cr, { ...o, name: 'opp-orm' }),
    emissive: makeTexture(device, ce, { ...o, srgb: true, name: 'opp-emissive' }),
  }
  for (const t of [pal.albedo, pal.orm, pal.emissive]) {
    t.minFilter = pc.FILTER_NEAREST
    t.magFilter = pc.FILTER_NEAREST
  }
  return pal
}
