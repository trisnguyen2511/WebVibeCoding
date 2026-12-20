// Picking a target when a match has several opponents (pure, no DOM).
//
// The engine attacks `fighter.targetId` (see `setTarget` / `enemyOf`); this
// module decides WHICH id each side asks for:
//   • the player — the opponent nearest the middle of their view (turn the
//     phone with gyro look-around), with hysteresis so two neighbours don't
//     flicker; or a tap on a target chip when the gyro is off;
//   • a bot — its own rule (finish off the weakest, then the nearest).
// With a single opponent nothing here changes anything.

import { DUEL_CONFIG } from './config'
import { Fighter, GameState, enemyOf, opponentsOf } from './engine'
import { Vec3 } from './vec'

const T = DUEL_CONFIG.targeting
const RAD = Math.PI / 180

/** Where the player looks from: camera position + yaw (radians, 0 = down -z, positive = turned left). */
export interface AimView {
  pos: Vec3
  yaw: number
}

export interface AimCandidate {
  id: string
  pos: Vec3
}

/** Horizontal angle (radians, 0..π) between the view's centre line and point `p`. */
export function offCentreAngle(view: AimView, p: Vec3): number {
  const dx = p.x - view.pos.x
  const dz = p.z - view.pos.z
  // The yaw that would look straight at p (same convention as the camera model).
  const bearing = Math.atan2(-dx, -dz)
  const d = bearing - view.yaw
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))
}

/**
 * The candidate to target from this view: the one nearest the centre, except
 * that the current target is kept until another sits at least `marginDeg`
 * closer to the centre (hysteresis). Null with no candidates.
 */
export function pickAimTarget(candidates: AimCandidate[], view: AimView, currentId: string | null, marginDeg: number = T.switchMarginDeg): string | null {
  if (candidates.length === 0) return null
  if (candidates.length === 1) return candidates[0].id
  let best = candidates[0]
  let bestA = offCentreAngle(view, best.pos)
  for (const c of candidates.slice(1)) {
    const a = offCentreAngle(view, c.pos)
    if (a < bestA - 1e-9) {
      best = c
      bestA = a
    }
  }
  const cur = currentId ? candidates.find((c) => c.id === currentId) : undefined
  if (!cur || cur.id === best.id) return best.id
  return bestA < offCentreAngle(view, cur.pos) - marginDeg * RAD ? best.id : cur.id
}

/** Living opponents of `f` as aim candidates (their body centres). */
export function aimCandidates(state: GameState, f: Fighter): AimCandidate[] {
  return opponentsOf(state, f).map((o) => ({ id: o.id, pos: o.body }))
}

/** More than one living opponent → targeting matters (UI shows chips / marker). */
export function hasSeveralOpponents(state: GameState, f: Fighter): boolean {
  return opponentsOf(state, f).length > 1
}

/**
 * The player's aim this frame: who to ask the engine for, or null to leave the
 * current choice alone (one opponent, or a chip tap still holding).
 */
export function aimTargetFor(state: GameState, f: Fighter, view: AimView, opts: { now: number; manualUntil: number }): string | null {
  if (opts.now < opts.manualUntil) return null
  const cands = aimCandidates(state, f)
  if (cands.length < 2) return null
  const current = enemyOf(state, f)?.id ?? null
  const pick = pickAimTarget(cands, view, current)
  return pick === current ? null : pick
}

/**
 * A bot's own rule: the opponent with the smallest share of health left (finish
 * them off), then the nearest, then line-up order. Null with one opponent or none
 * (then the engine's default is already right).
 */
export function botPickTarget(state: GameState, bot: Fighter): string | null {
  const foes = opponentsOf(state, bot)
  if (foes.length < 2) return null
  const share = (o: Fighter) => (o.maxHp > 0 ? o.hp / o.maxHp : 0)
  const dist = (o: Fighter) => Math.hypot(o.body.x - bot.body.x, o.body.y - bot.body.y, o.body.z - bot.body.z)
  let best = foes[0]
  for (const o of foes.slice(1)) {
    const ds = share(o) - share(best)
    if (ds < -1e-6 || (Math.abs(ds) <= 1e-6 && dist(o) < dist(best) - 1e-9)) best = o
  }
  return best.id
}

// ── HUD ───────────────────────────────────────────────────────

export interface TargetChip {
  id: string
  name: string
  avatar: string
  /** 0..1 */
  hpShare: number
  selected: boolean
}

/** The target chips row (empty unless there are several living opponents). */
export function targetChips(state: GameState, f: Fighter): TargetChip[] {
  const foes = opponentsOf(state, f)
  if (foes.length < 2) return []
  const sel = enemyOf(state, f)?.id
  return foes.map((o) => ({ id: o.id, name: o.name, avatar: o.avatar, hpShare: o.maxHp > 0 ? Math.max(0, Math.min(1, o.hp / o.maxHp)) : 0, selected: o.id === sel }))
}

/** One short hint line: how to change target with what this phone has. */
export function targetHint(gyroActive: boolean): string {
  return gyroActive ? '🔄 Xoay máy để chọn mục tiêu' : '🎯 Chạm tên để chọn mục tiêu'
}
