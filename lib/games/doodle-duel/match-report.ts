// Bảng tổng kết trận: damage by weapon, the biggest hit and an HP timeline,
// built from the engine's events. Pure data — the result screen draws it.

import type { GameEvent } from './engine'

export interface HpSample {
  /** Seconds since the fight started. */
  t: number
  me: number
  opp: number
}

export interface MatchReport {
  /** Damage you dealt, per weapon id. */
  dealt: Record<string, number>
  /** Damage you took, per weapon id. */
  taken: Record<string, number>
  biggest: { weaponId: string; damage: number } | null
  hp: HpSample[]
}

/** Beams report no weapon id: they are always the laser glasses. */
const BEAM_WEAPON = 'laser-glasses'
export const HP_SAMPLE_MS = 1000
export const HP_SAMPLES_MAX = 400

export function emptyReport(): MatchReport {
  return { dealt: {}, taken: {}, biggest: null, hp: [] }
}

export function reportEvents(r: MatchReport, events: GameEvent[], meId: string): void {
  for (const e of events) {
    let by: 'me' | 'opp' | null = null
    let weaponId = ''
    let damage = 0
    if (e.type === 'hit') {
      if (e.ownerId === e.targetId) continue
      by = e.targetId === meId ? 'opp' : 'me'
      weaponId = e.weaponId
      damage = e.damage
    } else if (e.type === 'beam-hit') {
      by = e.targetId === meId ? 'opp' : 'me'
      weaponId = BEAM_WEAPON
      damage = e.damage
    }
    if (!by || damage <= 0) continue
    const book = by === 'me' ? r.dealt : r.taken
    book[weaponId] = (book[weaponId] ?? 0) + damage
    if (by === 'me' && e.type === 'hit' && (!r.biggest || damage > r.biggest.damage)) r.biggest = { weaponId, damage }
  }
}

/** Adds an HP sample if a second (game time) has passed since the last one. */
export function sampleHp(r: MatchReport, fightMs: number, me: number, opp: number): void {
  const last = r.hp[r.hp.length - 1]
  if (last && fightMs - last.t * 1000 < HP_SAMPLE_MS) return
  if (r.hp.length >= HP_SAMPLES_MAX) return
  r.hp.push({ t: Math.max(0, fightMs) / 1000, me: Math.max(0, me), opp: Math.max(0, opp) })
}

/** Always end the timeline on the final HP values. */
export function closeHp(r: MatchReport, fightMs: number, me: number, opp: number): void {
  const last = r.hp[r.hp.length - 1]
  const s = { t: Math.max(0, fightMs) / 1000, me: Math.max(0, me), opp: Math.max(0, opp) }
  if (last && last.t === s.t) r.hp[r.hp.length - 1] = s
  else r.hp.push(s)
}

/** Top weapons by damage, biggest first, with their share of the total. */
export function topDamage(book: Record<string, number>, n = 5): { weaponId: string; damage: number; share: number }[] {
  const total = Object.values(book).reduce((a, b) => a + b, 0)
  return Object.entries(book)
    .map(([weaponId, damage]) => ({ weaponId, damage: Math.round(damage), share: total ? damage / total : 0 }))
    .sort((a, b) => b.damage - a.damage)
    .slice(0, n)
}
