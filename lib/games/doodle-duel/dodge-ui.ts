// Nghiêng & né (side-step dodge): the pure bits of its presentation — where
// the two buttons go, which keys dodge, how far the view / the opponent tilt,
// and what the feedback says. The rule itself lives in engine.ts (`dodge`).

import { DUEL_CONFIG } from './config'
import type { GameEvent } from './engine'

const DG = DUEL_CONFIG.dodge
const RAD = Math.PI / 180

/** With reduced motion your own view barely tilts (it still slides). */
export const DODGE_REDUCED_ROLL = 0.15
/** The opponent's lean is drawn bigger so it reads from across the arena (it is the bot's telegraph). */
export const OPPONENT_LEAN_GAIN = 1.8

/**
 * Camera roll (radians, three.js rotation.z sign) for a signed lean -1…1 from
 * `dodgeLean`: stepping right tilts your head right (negative z).
 */
export function dodgeRoll(lean: number, reducedMotion: boolean): number {
  const r = -lean * DG.leanDeg * RAD * (reducedMotion ? DODGE_REDUCED_ROLL : 1)
  return r || 0
}

/**
 * Camera yaw (radians, positive = turn left) after stepping to x: you keep
 * facing the arena's middle line at the rival's distance, so a side-step plus
 * the rival's own strafing never pushes it off a portrait screen. The view
 * still slides (parallax on everything near), it just doesn't swing away.
 */
export function dodgeYaw(x: number): number {
  return Math.atan2(x, DUEL_CONFIG.world.arenaLength) || 0
}

/** Body tilt (rotation.z) of the opponent's model for its lean: the top of the body goes the way it steps. */
export function opponentLeanZ(lean: number): number {
  return -lean * DG.leanDeg * RAD * OPPONENT_LEAN_GAIN || 0
}

/** The buttons sit under the hand that doesn't draw: right-handed → left edge, left-handed → right edge. */
export function dodgeButtonSide(leftHanded: boolean): 'left' | 'right' {
  return leftHanded ? 'right' : 'left'
}

export interface DodgeButtonSpec {
  dir: 1 | -1
  label: string
  /** Arrow drawn on it. */
  arrow: '→' | '←'
}

/** Top → bottom. Top = step right, bottom = step left, on both edges (same muscle memory if you switch hands). */
export const DODGE_BUTTONS: readonly DodgeButtonSpec[] = [
  { dir: 1, label: 'Né sang phải', arrow: '→' },
  { dir: -1, label: 'Né sang trái', arrow: '←' },
]

/** Desktop: A / ← step left, D / → step right. */
export function dodgeKeyDir(key: string): 1 | -1 | null {
  switch (key) {
    case 'a':
    case 'A':
    case 'ArrowLeft':
      return -1
    case 'd':
    case 'D':
    case 'ArrowRight':
      return 1
    default:
      return null
  }
}

/** Share (1 → 0) of the dodge cooldown still to wait, for the ring on the buttons. */
export function dodgeCooldownShare(leftMs: number): number {
  return Math.max(0, Math.min(1, leftMs / DG.cooldownMs))
}

/** Floating text for a shot that missed because someone side-stepped it (null = not a dodge). */
export function dodgeFeedback(e: GameEvent, me: string): { text: string; mine: boolean; perfect: boolean } | null {
  if (e.type !== 'dodged') return null
  const mine = e.fighterId === me
  if (mine) return { text: e.perfect ? 'Né đẹp! 💨' : 'Né! 💨', mine, perfect: e.perfect }
  return { text: e.perfect ? 'Né đẹp quá!' : 'Né mất rồi!', mine, perfect: e.perfect }
}
