// Doodle Duel game engine — pure, framework-free, deterministic given a seed.
//
// The whole match lives in one plain-data GameState (no functions, no class
// instances) so that later, in online multiplayer, the host can run this
// exact engine and broadcast snapshots to every phone. The UI only calls
// `castCard()` when a drawing is recognised and `step()` once per frame.

import { DUEL_CONFIG } from './config'
import { areConfusable } from './glyphs'
import { HAZARDS, HAZARD_GAP_MS, HAZARD_IDS, HazardId } from './hazards'
import {
  AttackKind,
  CHICKEN_OUTCOMES,
  ChickenOutcome,
  StatusId,
  StatusOnHit,
  WEAPONS,
  Weapon,
  getWeapon,
} from './weapons'

const C = DUEL_CONFIG
export const HAND_SIZE = C.handSize
export const START_HP = C.startHp
export const COUNTDOWN_MS = C.countdownMs
export const SPIN_MS = C.spinMs

// ── Types ─────────────────────────────────────────────────────

export interface CardSlot {
  weaponId: string
  /** Game time at which the slot stops spinning and can be cast. */
  readyAt: number
}

export interface ActiveShield {
  id: number
  weaponId: string
  until: number
  charges: number
}

/** Telegraph of what a fighter is drawing right now (shown above the bot). */
export interface Intent {
  weaponId: string
  startedAt: number
  castAt: number
}

export interface FighterStats {
  casts: number
  fizzles: number
  damageDealt: number
  damageTaken: number
  blocks: number
  qualitySum: number
  bestQuality: number
}

export interface Fighter {
  id: string
  name: string
  avatar: string
  team: number
  isBot: boolean
  hp: number
  maxHp: number
  hand: CardSlot[]
  shields: ActiveShield[]
  /** Status id → game time it wears off (0 = not active). */
  status: Record<StatusId, number>
  intent: Intent | null
  stats: FighterStats
}

export interface Projectile {
  id: number
  weaponId: string
  ownerId: string
  targetId: string
  launchedAt: number
  arriveAt: number
  damage: number
  kind: AttackKind
  homing: boolean
  onHit: StatusOnHit | null
  reflected: boolean
  missed: boolean
}

export interface ActiveHazard {
  id: HazardId
  startedAt: number
  endsAt: number
}

export type GamePhase = 'countdown' | 'fight' | 'over'

export interface GameState {
  time: number
  phase: GamePhase
  countdownEndsAt: number
  fighters: Fighter[]
  projectiles: Projectile[]
  hazardsEnabled: boolean
  hazard: ActiveHazard | null
  nextHazardAt: number
  lastHazard: HazardId | null
  lastQuakeShuffle: number
  winnerTeam: number | null
  nextId: number
  rngState: number
}

export type FizzleReason = 'unrecognized' | 'stunned' | 'not-ready' | 'not-fighting'

export type GameEvent =
  | { type: 'fight-start' }
  | { type: 'cast'; fighterId: string; weaponId: string; quality: number }
  | { type: 'fizzle'; fighterId: string; reason: FizzleReason }
  | { type: 'launch'; projectileId: number; ownerId: string; targetId: string; weaponId: string }
  | { type: 'hit'; targetId: string; ownerId: string; weaponId: string; damage: number; status: StatusId | null }
  | { type: 'blocked'; targetId: string; weaponId: string; shieldWeaponId: string }
  | { type: 'dodged'; targetId: string; weaponId: string }
  | { type: 'reflected'; targetId: string; ownerId: string; weaponId: string }
  | { type: 'miss'; targetId: string; ownerId: string; weaponId: string }
  | { type: 'heal'; fighterId: string; amount: number }
  | { type: 'shield-up'; fighterId: string; weaponId: string }
  | { type: 'status'; fighterId: string; status: StatusId }
  | { type: 'chicken'; fighterId: string; outcome: ChickenOutcome['id']; label: string }
  | { type: 'shuffle'; fighterId: string }
  | { type: 'hazard-start'; hazard: HazardId }
  | { type: 'hazard-end'; hazard: HazardId }
  | { type: 'ko'; fighterId: string }
  | { type: 'game-over'; winnerTeam: number | null }

export interface FighterSpec {
  id: string
  name: string
  avatar: string
  team: number
  isBot: boolean
  maxHp?: number
}

export interface CreateGameOptions {
  seed: number
  hazardsEnabled: boolean
}

// ── RNG (mulberry32, state kept inside GameState) ─────────────

export function random(state: GameState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0
  let t = state.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function randomRange(state: GameState, min: number, max: number): number {
  return min + random(state) * (max - min)
}

function pickWeighted<T extends { weight: number }>(state: GameState, items: T[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0)
  let r = random(state) * total
  for (const item of items) {
    r -= item.weight
    if (r <= 0) return item
  }
  return items[items.length - 1]
}

// ── Setup ─────────────────────────────────────────────────────

function emptyStats(): FighterStats {
  return { casts: 0, fizzles: 0, damageDealt: 0, damageTaken: 0, blocks: 0, qualitySum: 0, bestQuality: 0 }
}

export function createGame(opts: CreateGameOptions, specs: FighterSpec[]): GameState {
  const state: GameState = {
    time: 0,
    phase: 'countdown',
    countdownEndsAt: COUNTDOWN_MS,
    fighters: [],
    projectiles: [],
    hazardsEnabled: opts.hazardsEnabled,
    hazard: null,
    nextHazardAt: COUNTDOWN_MS + C.firstHazardMs,
    lastHazard: null,
    lastQuakeShuffle: 0,
    winnerTeam: null,
    nextId: 1,
    rngState: opts.seed | 0,
  }
  for (const spec of specs) {
    const maxHp = spec.maxHp ?? START_HP
    const fighter: Fighter = {
      ...spec,
      hp: maxHp,
      maxHp,
      hand: [],
      shields: [],
      status: { stun: 0, stink: 0, haste: 0, web: 0 },
      intent: null,
      stats: emptyStats(),
    }
    for (let i = 0; i < HAND_SIZE; i++) {
      fighter.hand.push({ weaponId: dealWeaponId(state, fighter, i), readyAt: 0 })
    }
    state.fighters.push(fighter)
  }
  return state
}

/**
 * Pick a weapon for `slot` so the hand stays readable: no two cards share a
 * glyph or have look-alike glyphs, and there is always something to attack with.
 */
export function dealWeaponId(state: GameState, fighter: Fighter, slot: number): string {
  const others = fighter.hand.filter((_, i) => i !== slot).map((s) => getWeapon(s.weaponId))
  const otherGlyphs = others.map((w) => w.glyph)
  let pool = WEAPONS.filter(
    (w) => !otherGlyphs.includes(w.glyph) && !otherGlyphs.some((g) => areConfusable(g, w.glyph))
  )
  const hasOffense = others.some((w) => w.category === 'attack' || w.category === 'chaos')
  const hasDefense = others.some((w) => w.category === 'defense')
  const isLastSlotToFill = others.length >= HAND_SIZE - 1
  if (isLastSlotToFill && !hasOffense) {
    const offense = pool.filter((w) => w.category === 'attack' || w.category === 'chaos')
    if (offense.length) pool = offense
  } else if (isLastSlotToFill && !hasDefense && random(state) < 0.6) {
    const defense = pool.filter((w) => w.category === 'defense')
    if (defense.length) pool = defense
  }
  if (pool.length === 0) pool = WEAPONS.filter((w) => !otherGlyphs.includes(w.glyph))
  return pickWeighted(state, pool).id
}

// ── Queries ───────────────────────────────────────────────────

export function getFighter(state: GameState, id: string): Fighter | undefined {
  return state.fighters.find((f) => f.id === id)
}

export function isAlive(f: Fighter): boolean {
  return f.hp > 0
}

export function hasStatus(state: GameState, f: Fighter, status: StatusId): boolean {
  return f.status[status] > state.time
}

export function isSlotReady(state: GameState, slot: CardSlot): boolean {
  return slot.readyAt <= state.time
}

export function defaultTarget(state: GameState, fighter: Fighter): Fighter | undefined {
  return state.fighters.find((f) => f.team !== fighter.team && isAlive(f))
}

export function activeShields(state: GameState, f: Fighter): ActiveShield[] {
  return f.shields.filter((s) => s.until > state.time && s.charges > 0)
}

function spinDuration(state: GameState, f: Fighter): number {
  let ms = SPIN_MS
  if (hasStatus(state, f, 'haste')) ms *= C.hasteSpinMultiplier
  if (hasStatus(state, f, 'web')) ms *= C.webSpinMultiplier
  return ms
}

// ── Actions ───────────────────────────────────────────────────

export interface CastOptions {
  /** 0..1 drawing quality from the recognizer — scales power. */
  quality: number
  /** 0..1 aim multiplier (1 = dead centre, 0 = target off-screen → miss). */
  aim?: number
  targetId?: string
}

/** Power multiplier for a drawing of the given quality: 0.6× sloppy … 1.2× perfect. */
export function qualityMultiplier(quality: number): number {
  return C.qualityPowerMin + C.qualityPowerRange * Math.max(0, Math.min(1, quality))
}

export function castCard(state: GameState, fighterId: string, slotIndex: number, opts: CastOptions): GameEvent[] {
  const events: GameEvent[] = []
  const f = getFighter(state, fighterId)
  if (!f || !isAlive(f)) return events
  if (state.phase !== 'fight') return [{ type: 'fizzle', fighterId, reason: 'not-fighting' }]
  if (hasStatus(state, f, 'stun')) {
    f.stats.fizzles++
    return [{ type: 'fizzle', fighterId, reason: 'stunned' }]
  }
  const slot = f.hand[slotIndex]
  if (!slot || !isSlotReady(state, slot)) return [{ type: 'fizzle', fighterId, reason: 'not-ready' }]

  const weapon = getWeapon(slot.weaponId)
  const quality = Math.max(0, Math.min(1, opts.quality))
  f.stats.casts++
  f.stats.qualitySum += quality
  f.stats.bestQuality = Math.max(f.stats.bestQuality, quality)
  f.intent = null
  events.push({ type: 'cast', fighterId, weaponId: weapon.id, quality })

  // Re-deal the slot (it spins while the new card lands).
  slot.weaponId = dealWeaponId(state, f, slotIndex)
  slot.readyAt = state.time + spinDuration(state, f)

  const target = (opts.targetId && getFighter(state, opts.targetId)) || defaultTarget(state, f)
  const power = qualityMultiplier(quality)
  const aim = opts.aim ?? 1

  if (weapon.category === 'attack' && weapon.attack && target) {
    events.push(launch(state, f, target, weapon, weapon.attack.damage * power, aim))
  } else if (weapon.category === 'defense' && weapon.defense) {
    f.shields = activeShields(state, f)
    f.shields.push({
      id: state.nextId++,
      weaponId: weapon.id,
      until: state.time + weapon.defense.durationMs * (C.shieldDurationMin + C.shieldDurationRange * quality),
      charges: weapon.defense.charges,
    })
    events.push({ type: 'shield-up', fighterId, weaponId: weapon.id })
  } else if (weapon.category === 'support' && weapon.support) {
    if (weapon.support.heal) events.push(heal(f, Math.round(weapon.support.heal * power)))
    if (weapon.support.status) events.push(applyStatus(state, f, weapon.support.status))
  } else if (weapon.category === 'chaos') {
    events.push(...castChicken(state, f, target, weapon, power, aim))
  }
  return events
}

function launch(state: GameState, owner: Fighter, target: Fighter, weapon: Weapon, damage: number, aim: number): GameEvent {
  const attack = weapon.attack
  const p: Projectile = {
    id: state.nextId++,
    weaponId: weapon.id,
    ownerId: owner.id,
    targetId: target.id,
    launchedAt: state.time,
    arriveAt: state.time + (attack?.travelMs ?? 800),
    damage: Math.max(1, Math.round(damage * Math.max(C.minAimDamage, aim))),
    kind: attack?.kind ?? 'melee',
    homing: attack?.homing ?? false,
    onHit: attack?.onHit ?? null,
    reflected: false,
    missed: aim <= 0,
  }
  state.projectiles.push(p)
  return { type: 'launch', projectileId: p.id, ownerId: owner.id, targetId: target.id, weaponId: weapon.id }
}

function castChicken(state: GameState, f: Fighter, target: Fighter | undefined, weapon: Weapon, power: number, aim: number): GameEvent[] {
  const outcome = pickWeighted(state, CHICKEN_OUTCOMES)
  const events: GameEvent[] = [{ type: 'chicken', fighterId: f.id, outcome: outcome.id, label: outcome.label }]
  const chickenAttack = (damage: number, travelMs: number): Weapon => ({
    ...weapon,
    attack: { damage, travelMs, kind: 'melee' },
  })
  if (outcome.id === 'peck' && target) {
    events.push(launch(state, f, target, chickenAttack(C.chicken.peck.damage, C.chicken.peck.travelMs), C.chicken.peck.damage * power, aim))
  } else if (outcome.id === 'giant' && target) {
    events.push(launch(state, f, target, chickenAttack(C.chicken.giant.damage, C.chicken.giant.travelMs), C.chicken.giant.damage * power, aim))
  } else if (outcome.id === 'egg') {
    events.push(heal(f, C.chicken.eggHeal))
  } else if (outcome.id === 'betrayal') {
    events.push(...damageFighter(state, f, f, weapon.id, C.chicken.betrayalDamage, null))
  }
  return events
}

function heal(f: Fighter, amount: number): GameEvent {
  const before = f.hp
  f.hp = Math.min(f.maxHp, f.hp + amount)
  return { type: 'heal', fighterId: f.id, amount: f.hp - before }
}

function applyStatus(state: GameState, f: Fighter, s: StatusOnHit): GameEvent {
  f.status[s.id] = Math.max(f.status[s.id], state.time + s.durationMs)
  return { type: 'status', fighterId: f.id, status: s.id }
}

function damageFighter(
  state: GameState,
  target: Fighter,
  owner: Fighter | undefined,
  weaponId: string,
  damage: number,
  onHit: StatusOnHit | null
): GameEvent[] {
  const events: GameEvent[] = []
  const dealt = Math.min(target.hp, damage)
  target.hp -= dealt
  target.stats.damageTaken += dealt
  if (owner && owner.id !== target.id) owner.stats.damageDealt += dealt
  events.push({ type: 'hit', targetId: target.id, ownerId: owner?.id ?? target.id, weaponId, damage: dealt, status: onHit?.id ?? null })
  if (onHit && target.hp > 0) applyStatus(state, target, onHit)
  if (target.hp <= 0) {
    target.intent = null
    events.push({ type: 'ko', fighterId: target.id })
    const aliveTeams = new Set(state.fighters.filter(isAlive).map((f) => f.team))
    if (aliveTeams.size <= 1 && state.phase !== 'over') {
      state.phase = 'over'
      state.winnerTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : null
      events.push({ type: 'game-over', winnerTeam: state.winnerTeam })
    }
  }
  return events
}

function resolveArrival(state: GameState, p: Projectile): GameEvent[] {
  const target = getFighter(state, p.targetId)
  const owner = getFighter(state, p.ownerId)
  if (!target || !isAlive(target)) return []
  if (p.missed) return [{ type: 'miss', targetId: target.id, ownerId: p.ownerId, weaponId: p.weaponId }]

  // Newest shield first — the one you just raised takes the hit.
  const shields = activeShields(state, target).sort((a, b) => b.id - a.id)
  for (const shield of shields) {
    const def = getWeapon(shield.weaponId).defense
    if (!def) continue
    if (def.dodgeChance && !p.homing) {
      if (random(state) < def.dodgeChance) {
        shield.charges--
        target.stats.blocks++
        return [{ type: 'dodged', targetId: target.id, weaponId: p.weaponId }]
      }
      continue
    }
    if (def.blocks.includes(p.kind)) {
      shield.charges--
      target.stats.blocks++
      if (def.reflect && !p.reflected && owner && isAlive(owner)) {
        const travel = Math.max(C.reflectMinTravelMs, (p.arriveAt - p.launchedAt) * C.reflectTravelFactor)
        state.projectiles.push({
          ...p,
          id: state.nextId++,
          ownerId: target.id,
          targetId: owner.id,
          launchedAt: state.time,
          arriveAt: state.time + travel,
          reflected: true,
        })
        return [{ type: 'reflected', targetId: target.id, ownerId: owner.id, weaponId: p.weaponId }]
      }
      return [{ type: 'blocked', targetId: target.id, weaponId: p.weaponId, shieldWeaponId: shield.weaponId }]
    }
  }
  return damageFighter(state, target, owner, p.weaponId, p.damage, p.onHit)
}

function shuffleHand(state: GameState, f: Fighter) {
  for (let i = f.hand.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1))
    const tmp = f.hand[i]
    f.hand[i] = f.hand[j]
    f.hand[j] = tmp
  }
}

function stepHazards(state: GameState): GameEvent[] {
  const events: GameEvent[] = []
  if (!state.hazardsEnabled || state.phase !== 'fight') return events
  if (state.hazard && state.time >= state.hazard.endsAt) {
    events.push({ type: 'hazard-end', hazard: state.hazard.id })
    state.hazard = null
    state.nextHazardAt = state.time + randomRange(state, HAZARD_GAP_MS[0], HAZARD_GAP_MS[1])
  }
  if (!state.hazard && state.time >= state.nextHazardAt) {
    const choices = HAZARD_IDS.filter((h) => h !== state.lastHazard)
    const id = choices[Math.floor(random(state) * choices.length)]
    state.hazard = { id, startedAt: state.time, endsAt: state.time + HAZARDS[id].durationMs }
    state.lastHazard = id
    state.lastQuakeShuffle = 0
    events.push({ type: 'hazard-start', hazard: id })
  }
  if (state.hazard?.id === 'quake' && state.time - state.lastQuakeShuffle >= C.quakeShuffleMs) {
    state.lastQuakeShuffle = state.time
    for (const f of state.fighters) {
      if (!isAlive(f)) continue
      shuffleHand(state, f)
      events.push({ type: 'shuffle', fighterId: f.id })
    }
  }
  return events
}

/** Advance the match by `dtMs` and return everything that happened. */
export function step(state: GameState, dtMs: number): GameEvent[] {
  const events: GameEvent[] = []
  if (state.phase === 'over') return events
  state.time += dtMs

  if (state.phase === 'countdown') {
    if (state.time >= state.countdownEndsAt) {
      state.phase = 'fight'
      // Cards dealt at setup become playable the moment the fight starts.
      for (const f of state.fighters) for (const s of f.hand) s.readyAt = Math.min(s.readyAt, state.time)
      events.push({ type: 'fight-start' })
    }
    return events
  }

  const arrived = state.projectiles.filter((p) => p.arriveAt <= state.time).sort((a, b) => a.arriveAt - b.arriveAt)
  if (arrived.length) {
    const ids = new Set(arrived.map((p) => p.id))
    state.projectiles = state.projectiles.filter((p) => !ids.has(p.id))
    for (const p of arrived) {
      if ((state.phase as GamePhase) === 'over') break // a KO mid-loop ends the match
      events.push(...resolveArrival(state, p))
    }
  }
  for (const f of state.fighters) f.shields = activeShields(state, f)
  events.push(...stepHazards(state))
  return events
}

/** Record what a fighter is currently drawing (telegraph for the opponent). */
export function setIntent(state: GameState, fighterId: string, intent: Intent | null) {
  const f = getFighter(state, fighterId)
  if (f) f.intent = intent
}

/** A drawing that was not recognised (or botched by a bot) — counts in stats, nothing else happens. */
export function recordFizzle(state: GameState, fighterId: string, reason: FizzleReason = 'unrecognized'): GameEvent {
  const f = getFighter(state, fighterId)
  if (f) f.stats.fizzles++
  return { type: 'fizzle', fighterId, reason }
}
