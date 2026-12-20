// Wind-up telegraph. The glyph a bot draws tells you WHAT is coming; this
// tells you WHEN. Between the weapon appearing in the bot's hand and the
// moment it actually throws / fires / slams, the bot publishes its wind-up
// here so the scene can show it (weapon glows and grows, arm pulls back, a
// ring above its head fills up and completes on release) and play a cue.
//
// Pure data + tiny helpers: no React, DOM or three.js. The wind-up is kept
// beside the game state (keyed by the state object), not inside it, because
// it is presentation of the local bot's plan — the engine rules never read it.

import type { GameState } from './engine'
import type { Sound } from './weapon-fx'
import { UseMode, Weapon } from './weapons'

/** Attacks are warm (raise your shield!), shields / food / gambles are calm. */
export type ThreatTone = 'attack' | 'calm'

export interface WindUp {
  weaponId: string
  use: UseMode
  tone: ThreatTone
  /** `held.since` of the weapon being wound up (one cue per weapon). */
  heldSince: number
  /** Game time the wind-up began. */
  startedAt: number
  /** Game time the attack comes out. */
  releaseAt: number
  /** Holding the attack until your shield fades (bot patience) — the UI can say so. */
  waiting?: boolean
}

/**
 * Extra ms after the planned moment before each kind of use actually comes out
 * (bow: the string pull, slam: the hammer falling, slash: the swing, eat: chewing).
 */
export const RELEASE_DELAY_MS: Record<UseMode, number> = {
  throw: 0,
  summon: 0,
  gun: 0,
  beam: 0,
  bow: 400,
  slam: 150,
  slash: 120,
  eat: 300,
  shield: 0,
  // Găng Phản Lực: the palm charges up, glowing, before the blast.
  blast: 350,
  // Găng Lục Ngọc: a long, loud gem glow before the snap — it strips your shield, so you must be able to lean away in time.
  snap: 900,
}

/**
 * How the opponent's glove pulls back while winding up (m, in the opponent's
 * own frame: x = sideways, y = up, back = away from you). Purely visual: it
 * snaps back to the real hand on release, which reads as the throw.
 */
export const WIND_UP_POSE: Record<UseMode, { x: number; y: number; back: number }> = {
  throw: { x: 0.12, y: 0.22, back: 0.35 },
  summon: { x: 0, y: 0.3, back: 0.2 },
  gun: { x: 0, y: 0.05, back: 0.12 },
  beam: { x: 0, y: 0.08, back: 0.15 },
  bow: { x: 0, y: 0, back: 0.3 },
  slam: { x: 0, y: 0.35, back: 0.15 },
  slash: { x: 0.3, y: 0.1, back: 0.1 },
  eat: { x: 0, y: 0, back: 0 },
  shield: { x: 0, y: 0, back: 0 },
  blast: { x: 0, y: 0.12, back: 0.1 },
  snap: { x: 0, y: 0.32, back: -0.05 },
}

/** Colours of the telegraph (in-game FX, not UI chrome). Attack heats from orange to red. */
export const TELEGRAPH_COLORS = {
  attackStart: '#ffb020',
  attackEnd: '#ff2d2d',
  calm: '#38bdf8',
  support: '#4ade80',
} as const

export function threatTone(w: Pick<Weapon, 'category'>): ThreatTone {
  return w.category === 'attack' || w.category === 'summon' ? 'attack' : 'calm'
}

const windUps = new WeakMap<GameState, Map<string, WindUp>>()

/** Publish (or clear, with null) a fighter's wind-up. */
export function setWindUp(state: GameState, fighterId: string, w: WindUp | null) {
  let m = windUps.get(state)
  if (!m) {
    if (!w) return
    m = new Map()
    windUps.set(state, m)
  }
  if (w) m.set(fighterId, w)
  else m.delete(fighterId)
}

export function getWindUp(state: GameState, fighterId: string): WindUp | null {
  return windUps.get(state)?.get(fighterId) ?? null
}

/** 0 at the start of the wind-up, 1 when the attack comes out. */
export function windUpProgress(w: WindUp, time: number): number {
  const span = w.releaseAt - w.startedAt
  if (span <= 0) return 1
  return Math.max(0, Math.min(1, (time - w.startedAt) / span))
}

/** Ms left before the attack comes out (never negative). */
export function windUpLeftMs(w: WindUp, time: number): number {
  return Math.max(0, w.releaseAt - time)
}

/** Rising charge-up whoosh + a click: "something is about to come at you". */
export const WIND_UP_SOUND: Sound = [
  { wave: 'noise', f: 500, to: 2600, dur: 0.32, vol: 0.12, filter: 'bandpass', q: 3 },
  { wave: 'triangle', f: 220, to: 660, dur: 0.3, vol: 0.08 },
  { wave: 'square', f: 1400, dur: 0.03, vol: 0.05, at: 0.3, filter: 'lowpass' },
]

