// Who is drawn as what — pure data, no PlayCanvas (unit-tested).
//
//   look → model:  every OpponentLook has its own model (./models.ts); the
//                  online rival and every party seat use Orin.
//   party seats:   Orin recoloured from SEAT_PALETTE by seat number, so friends
//                  are told apart at a glance (names float above them too).
//   specs:         scale, boss flag, aura colour (Đấu Trùm), wind-up ring height.

import { seatOfId } from '@/lib/games/doodle-duel/party'
import type { OpponentLook } from '../../scene/runtime'

export type ModelId = 'orin' | 'sloth' | 'robot' | 'ogre' | 'lich' | 'dummy' | 'snowman' | 'landlady' | 'proctor' | 'dragon' | 'alchemist' | 'snowqueen' | 'taoquan' | 'chihang'

export const MODEL_IDS: readonly ModelId[] = ['orin', 'sloth', 'robot', 'ogre', 'lich', 'dummy', 'snowman', 'landlady', 'proctor', 'dragon', 'alchemist', 'snowqueen', 'taoquan', 'chihang']

export const ALL_LOOKS: readonly OpponentLook[] = ['sloth', 'robot', 'boss', 'skull', 'dummy', 'snowman', 'rival', 'landlady', 'proctor', 'dragon', 'alchemist', 'snowqueen', 'taoquan', 'chihang']

/** Linear HDR colour for FX (values > 1 bloom). */
export type Rgb = [number, number, number]

export interface LookSpec {
  model: ModelId
  /** Uniform scale of the figure. */
  scale: number
  /** Đấu Trùm boss: bigger shadow, the phase aura, the wind-up ring sits higher. */
  boss: boolean
  /** Boss aura / phase-burst colour. */
  aura: Rgb
}

const spec = (model: ModelId, scale: number, boss: boolean, aura: Rgb): LookSpec => ({ model, scale, boss, aura })

/** Every look → its model and specs. A Record, so a new OpponentLook fails to compile until it gets one. */
export const LOOK_SPEC: Record<OpponentLook, LookSpec> = {
  rival: spec('orin', 1.04, false, [0.4, 2.2, 3]),
  sloth: spec('sloth', 1.04, false, [1.2, 2.2, 0.5]),
  robot: spec('robot', 1.04, false, [0.3, 2.4, 2.8]),
  boss: spec('ogre', 1.1, false, [3, 1.6, 0.3]),
  skull: spec('lich', 1.06, false, [1.6, 0.7, 3.2]),
  dummy: spec('dummy', 1.04, false, [3, 1.8, 0.3]),
  snowman: spec('snowman', 1.04, false, [1.6, 2.4, 3]),
  landlady: spec('landlady', 1.18, true, [3, 0.6, 1.6]),
  proctor: spec('proctor', 1.18, true, [0.5, 2, 3]),
  dragon: spec('dragon', 1.16, true, [3, 0.9, 0.15]),
  alchemist: spec('alchemist', 1.18, true, [0.8, 3, 0.4]),
  snowqueen: spec('snowqueen', 1.18, true, [0.6, 2.2, 3.2]),
  taoquan: spec('taoquan', 1.18, true, [3, 1.9, 0.3]),
  chihang: spec('chihang', 1.18, true, [3, 2.6, 1.2]),
}

/** Orin recolour for one party seat (core palette cell → sRGB hex). */
export interface SeatColours {
  robe: string
  mantle: string
  felt: string
  trim: string
}

/** Fixed seat palette: seat 0 keeps the approved teal / indigo wizard; the rest are far apart in hue. */
export const SEAT_PALETTE: readonly SeatColours[] = [
  { robe: '#174c55', mantle: '#29296a', felt: '#2b2359', trim: '#d6a64a' },
  { robe: '#7c1d2b', mantle: '#4a0f1f', felt: '#2a0c16', trim: '#e0b45a' },
  { robe: '#8a5a12', mantle: '#5a360a', felt: '#3a2208', trim: '#efe2b8' },
  { robe: '#1f6b3c', mantle: '#164d2c', felt: '#0f2e1c', trim: '#d6a64a' },
  { robe: '#4d2a8a', mantle: '#2c1a5e', felt: '#1c1040', trim: '#d4d8e0' },
  { robe: '#34495e', mantle: '#1f2d3d', felt: '#121a24', trim: '#d0864a' },
]

/** Darken an sRGB hex colour by k (0..1). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
  const r = c((n >> 16) & 255)
  const g = c((n >> 8) & 255)
  const b = c(n & 255)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

/** Core-palette recolour for a seat (seat 0 = no change). Keys are core palette cell names. */
export function seatRecolor(seat: number): Record<string, string> {
  const s = ((seat % SEAT_PALETTE.length) + SEAT_PALETTE.length) % SEAT_PALETTE.length
  if (s === 0) return {}
  const c = SEAT_PALETTE[s]
  return { robe: c.robe, robeDeep: shade(c.robe, 0.62), robeLight: shade(c.robe, 1.3), mantle: c.mantle, felt: c.felt, feltDark: shade(c.felt, 0.55), gold: c.trim, goldDark: shade(c.trim, 0.7) }
}

export interface Cast {
  look: OpponentLook
  model: ModelId
  /** Party seat (Orin recolour), null outside the party circle. */
  seat: number | null
}

/** What to draw for fighter `id`: party seats are Orin in their seat colours; otherwise the match look. */
export function castFor(circle: boolean, id: string, matchLook: OpponentLook): Cast {
  if (circle) {
    const seat = seatOfId(id) ?? 0
    return { look: 'rival', model: 'orin', seat }
  }
  return { look: matchLook, model: LOOK_SPEC[matchLook].model, seat: null }
}

/** Material key: one material per (model atlas, seat colour). */
export function materialKey(c: Cast): string {
  return c.model === 'orin' ? `orin:${c.seat ?? 0}` : 'opp'
}

/** Debug override (?pclook=robot): a valid look, else null. */
export function lookFromQuery(search: string, key = 'pclook'): OpponentLook | null {
  const m = new RegExp(`[?&]${key}=([a-z]+)`).exec(search)
  const v = m?.[1]
  return v && (ALL_LOOKS as readonly string[]).includes(v) ? (v as OpponentLook) : null
}

/** Boss aura strength for a phase index (0 = first phase: a faint ember ring; later phases blaze). */
export function auraLevel(phase: number): number {
  return phase <= 0 ? 0.35 : phase === 1 ? 1 : 1.6
}
