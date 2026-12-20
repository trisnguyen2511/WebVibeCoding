// Rung (haptics): which vibration each engine event plays, plus a small gate so
// patterns never pile on top of each other. The mapping and the gate are pure;
// `vibrate` / `buzzCue` at the bottom are the only parts that touch `navigator`.

import type { GameEvent } from './engine'

export type HapticPattern = number | number[]

export interface HapticCue {
  pattern: HapticPattern
  /** Higher cuts through a lower pattern that is still playing. */
  priority: number
}

/** Two cues closer than this are merged (the later one is dropped unless it matters more). */
export const HAPTIC_MIN_GAP_MS = 60

export const HAPTIC_PRIORITY = { tick: 1, normal: 2, hurt: 3, result: 5 } as const

/** Damage at or above these counts as a medium / heavy hit on you. */
export const HURT_MEDIUM_DAMAGE = 10
export const HURT_HEAVY_DAMAGE = 20

export const HAPTICS = {
  hurtLight: [35],
  hurtMedium: [55, 35, 90],
  hurtHeavy: [90, 40, 170],
  landed: 14,
  blocked: [18, 45, 18],
  perfectBlock: [18, 40, 18, 40, 45],
  perfect: 10,
  /** Nghiêng & né: a tap as you push off, a double tick when a shot slips by. */
  dodge: 12,
  dodged: [12, 40, 12],
  win: [40, 60, 40, 60, 140],
  lose: [220, 110, 320],
  draw: [70, 90, 70],
} as const satisfies Record<string, HapticPattern>

/** Getting hit: bigger damage, longer and stronger buzz. */
export function hurtPattern(damage: number): HapticPattern {
  if (damage >= HURT_HEAVY_DAMAGE) return [...HAPTICS.hurtHeavy]
  if (damage >= HURT_MEDIUM_DAMAGE) return [...HAPTICS.hurtMedium]
  return [...HAPTICS.hurtLight]
}

export interface HapticContext {
  /** The local player's fighter id. */
  me: string
  /** The local player's team (for win / lose). */
  myTeam: number
}

/** The vibration an engine event plays for the local player, or null for none. */
export function hapticFor(e: GameEvent, ctx: HapticContext): HapticCue | null {
  switch (e.type) {
    case 'hit':
      if (e.targetId === ctx.me) return { pattern: hurtPattern(e.damage), priority: HAPTIC_PRIORITY.hurt }
      if (e.ownerId === ctx.me && e.damage > 0) return { pattern: HAPTICS.landed, priority: HAPTIC_PRIORITY.tick }
      return null
    case 'blocked':
      return e.targetId === ctx.me ? { pattern: [...HAPTICS.blocked], priority: HAPTIC_PRIORITY.normal } : null
    case 'perfect-block':
      // Stronger than a plain block, so the well-timed shield is felt as well as seen.
      return e.fighterId === ctx.me ? { pattern: [...HAPTICS.perfectBlock], priority: HAPTIC_PRIORITY.normal } : null
    case 'cast':
      return e.fighterId === ctx.me && e.perfect ? { pattern: HAPTICS.perfect, priority: HAPTIC_PRIORITY.tick } : null
    case 'dodge':
      return e.fighterId === ctx.me ? { pattern: HAPTICS.dodge, priority: HAPTIC_PRIORITY.tick } : null
    case 'dodged':
      return e.fighterId === ctx.me ? { pattern: [...HAPTICS.dodged], priority: HAPTIC_PRIORITY.normal } : null
    case 'game-over': {
      const pattern = e.winnerTeam === null ? HAPTICS.draw : e.winnerTeam === ctx.myTeam ? HAPTICS.win : HAPTICS.lose
      return { pattern: [...pattern], priority: HAPTIC_PRIORITY.result }
    }
    default:
      return null
  }
}

/** Total length of a pattern in ms (buzzes and pauses). */
export function patternLength(p: HapticPattern): number {
  return Array.isArray(p) ? p.reduce((sum, ms) => sum + Math.max(0, ms), 0) : Math.max(0, p)
}

export interface HapticGate {
  lastAt: number
  lastPriority: number
  /** When the last accepted pattern finishes. */
  busyUntil: number
}

export function newHapticGate(): HapticGate {
  return { lastAt: -1e9, lastPriority: 0, busyUntil: -1e9 }
}

/**
 * Should this cue play now? A more important cue always does; otherwise it must
 * come ≥ HAPTIC_MIN_GAP_MS after the last one and not cut off a more important
 * pattern that is still playing.
 */
export function hapticAllowed(gate: HapticGate, now: number, priority: number, gapMs = HAPTIC_MIN_GAP_MS): boolean {
  if (now - gate.lastAt < gapMs) return priority > gate.lastPriority
  return now >= gate.busyUntil || priority >= gate.lastPriority
}

/** The gate after `cue` played at `now`. */
export function recordHaptic(gate: HapticGate, now: number, cue: HapticCue): HapticGate {
  return { lastAt: now, lastPriority: cue.priority, busyUntil: now + patternLength(cue.pattern) }
}

// ── runtime (browser only) ─────────────────────────────────────

let enabled = true
let gate = newHapticGate()

/** The "Rung" setting. */
export function setHapticsEnabled(on: boolean) {
  enabled = on
  if (!on) gate = newHapticGate()
}

export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
}

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

/** Play a cue if Rung is on, the device can vibrate and the gate lets it through. */
export function buzzCue(cue: HapticCue): boolean {
  if (!enabled || !hapticsSupported()) return false
  const now = clock()
  if (!hapticAllowed(gate, now, cue.priority)) return false
  gate = recordHaptic(gate, now, cue)
  try {
    navigator.vibrate(cue.pattern)
  } catch {
    return false
  }
  return true
}

/** Drop-in for one-off UI buzzes (hazards, gifts, clearing ink…). */
export function vibrate(pattern: HapticPattern, priority: number = HAPTIC_PRIORITY.normal): boolean {
  return buzzCue({ pattern, priority })
}
