// Doodle Duel engine — a small, deterministic 3D physics duel.
//
// Classic duel layout: two fighters face each other along the z axis: the
// player's head is at z = 0 (looking towards -z), the opponent stands at
// z = -arenaLength (several opponents: side by side across the far end).
// Circle layout (`opts.circle`, online party of 2–6): every fighter stands on a
// seat of a circle, facing its centre — see `circleSeats`.
//
// Nothing below assumes the fight runs along z: each fighter carries its own
// horizontal frame (`facing`, `lateral`, `anchor`), and each attack its line
// (`Projectile.axis` = from the attacker's seat towards the target's). Shield
// planes, body planes, ground-wave lanes, side-steps, hover spots and the
// resting hand are all measured in those frames. In the duel every one of
// those vectors is exactly ±x / ±z, so the maths reduces bit-for-bit to the
// old z-plane code.
// You draw a glyph → `castSpell` puts that weapon in your hand → you use it
// with your hand (throw, shield, bow, gun, slam, slash, beam, eat, summon).
// Projectiles really fly (gravity, wind, homing) and collide with shields,
// with each other, with summoned creatures and with bodies.
//
// The whole match is plain serialisable data so a host can later run this
// same engine for online play. No React/DOM/three.js in here.

import { DUEL_CONFIG } from './config'
import { areConfusable } from './glyphs'
import { HAZARDS, HAZARD_IDS, HazardId } from './hazards'
import {
  Vec3,
  add,
  dist,
  len,
  norm,
  rayPointDistance,
  scale,
  segmentPointDistance,
  sub,
  v3,
  crossPlane,
  dot,
  flatUnit,
  rightOf,
} from './vec'
import {
  CHICKEN_OUTCOMES,
  LIXI_OUTCOMES,
  LiXiOutcome,
  BAD_STATUSES,
  ChickenOutcome,
  FUSIONS,
  ProjectileSpec,
  StatusId,
  StatusOnHit,
  WEAPONS,
  Weapon,
  fusionOf,
  fusionPartners,
  getWeapon,
} from './weapons'

const C = DUEL_CONFIG
const W = C.world
export const HAND_SIZE = C.handSize
export const START_HP = C.startHp
export const COUNTDOWN_MS = C.countdownMs
const SUBSTEP_MS = 8

// ── Types ─────────────────────────────────────────────────────

export interface CardSlot {
  weaponId: string
  /** Game time at which the slot stops spinning and can be drawn. */
  readyAt: number
}

/** The weapon currently in a fighter's hand. */
export interface Held {
  weaponId: string
  quality: number
  since: number
  /** Defensive items fade at this time; null = kept until used up (attacks, food, summons). */
  expiresAt: number | null
  /** gun: shots left · beam: ms of beam left. */
  ammo: number
  /** shield: hits left. */
  charges: number
  beamOn: boolean
  beamOrigin: Vec3
  beamDir: Vec3
  beamAccum: number
  beamLastTick: number
  /** Khiên Bay Hồi Lực: flicks left before it is used up (missing = can't be thrown). */
  throwsLeft?: number
}

/** Telegraph of what a fighter is drawing right now. */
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
  reflects: number
  intercepts: number
  qualitySum: number
  bestQuality: number
}

/** Per-fighter modifiers (Leo Tháp perks). All 1 / 0 = normal. */
export interface FighterMods {
  /** × damage dealt to enemies. */
  damage: number
  /** × drawing cooldown. */
  cooldown: number
  /** × card respin time. */
  spin: number
  /** × healing received. */
  heal: number
  /** Extra hits every shield can take. */
  shieldCharges: number
  /** Fraction of damage dealt that heals you. */
  lifesteal: number
}

export const DEFAULT_MODS: FighterMods = { damage: 1, cooldown: 1, spin: 1, heal: 1, shieldCharges: 0, lifesteal: 0 }

export interface Fighter {
  id: string
  name: string
  avatar: string
  team: number
  isBot: boolean
  hp: number
  maxHp: number
  /** Body centre (the player's is their head = the camera). */
  body: Vec3
  /**
   * Direction of the enemy along z: -1 for the player, +1 for the opponent (duel).
   * Always `facing.z` — kept for the code that only knows the duel (in a seat
   * view the local fighter is always -1).
   */
  forwardZ: number
  /**
   * Horizontal unit vector the fighter faces (duel: (0,0,∓1); circle: towards the
   * centre). Always set by createGame; optional only so a snapshot from an older
   * build still loads — read it with `facingOf`.
   */
  facing?: Vec3
  /**
   * Horizontal unit axis of sideways moves: side-steps (`Dodge.dir`, `fromX`, `toX`),
   * bot strafing (`setBodyX`), slam lanes and a creature's `side` are measured
   * along it. Duel: world +x for every fighter (as always). Circle: the fighter's
   * own right-hand side. Read with `lateralOf`.
   */
  lateral?: Vec3
  /**
   * Where lateral positions are measured from (duel: the centre line x = 0 at the
   * fighter's depth; circle: the seat). Read with `anchorOf` / `lateralPos`.
   */
  anchor?: Vec3
  /** Game time this fighter was knocked out (null / missing = still in). Dead fighters stay in the state as spectators. */
  outAt?: number | null
  /** Radius (m) around `body` that counts as a hit. */
  hitRadius: number
  hand: Vec3
  handVel: Vec3
  cards: CardSlot[]
  held: Held | null
  status: Record<StatusId, number>
  intent: Intent | null
  stats: FighterStats
  /** Consecutive hits landed without taking damage (see DUEL_CONFIG.combo). */
  combo: number
  /** The combo drops back to 0 at this game time. */
  comboUntil: number
  /** Drawing is on cooldown until this game time (see DUEL_CONFIG.drawCooldownMs). */
  drawReadyAt: number
  mods: FighterMods
  /** × deal weight per weapon id for this fighter only (bosses); stacks on match rules. */
  deck?: Record<string, number> | null
  /**
   * Who this fighter is attacking when there are several opponents (set with
   * `setTarget`: the player's aim, a bot's own rule). Missing / dead / an ally
   * → the nearest living opponent (see `enemyOf`).
   */
  targetId?: string | null
  /** Nghiêng & né: the latest side-step (kept after it ends, for its credit window and `seq`). */
  dodge?: Dodge | null
  /** Can't dodge again before this game time. */
  dodgeReadyAt?: number
}

/** One side-step: lean towards `dir`, then slide from `fromX` to `toX` (see DUEL_CONFIG.dodge). */
export interface Dodge {
  /** +1 = along the fighter's `lateral` axis, -1 = against it (duel: ±world x). `fromX`/`toX` are lateral positions. */
  dir: 1 | -1
  startedAt: number
  fromX: number
  toX: number
  /** Counts this fighter's dodges (1, 2, …) — lets an online guest match its prediction to the host's. */
  seq: number
}

export type ProjectileKind = 'missile' | 'ground'

export interface Projectile {
  id: number
  weaponId: string
  ownerId: string
  targetId: string
  kind: ProjectileKind
  pos: Vec3
  vel: Vec3
  radius: number
  damage: number
  gravity: number
  homing: number
  onHit: StatusOnHit | null
  chaos: boolean
  reflected: boolean
  bornAt: number
  /** Ground waves: width of the lane they sweep. */
  laneWidth: number
  /** Fireworks: game time at which it bursts into sparks. */
  splitAt?: number
  /** A spark from a burst firework (drawn small). */
  spark?: boolean
  /** Boomerang: drawing quality, so it comes back as good as it left. */
  returnQuality?: number
  /** Ná thun: share of damage kept after punching through a shield; `pierced` once it has. */
  pierce?: number
  pierced?: boolean
  /** Đèn Ông Sao: bounces left, and when it last bounced (it may float away for a while). */
  bounces?: number
  bouncedAt?: number
  /** Already counted as dodged (so one shot credits one dodge). */
  dodged?: boolean
  /**
   * Khiên Bay Hồi Lực in flight: what goes back into the thrower's hand once it has
   * hit, been blocked or missed (shield hits left, flicks left, when it fades, quality).
   */
  returnHeld?: { charges: number; throwsLeft: number; expiresAt: number | null; quality: number }
  /** Vòng Cổng: dropped through a portal — no shield can stop it. */
  portaled?: boolean
  /**
   * Horizontal unit line of attack (from the attacker's seat towards the target's):
   * shield and body planes are perpendicular to it, ground lanes run along it.
   * Duel: exactly (0,0,±1). Missing (older snapshot) = worked out from owner/target.
   */
  axis?: Vec3
}

export interface Creature {
  id: number
  weaponId: string
  ownerId: string
  targetId: string
  pos: Vec3
  hp: number
  maxHp: number
  bornAt: number
  expiresAt: number
  nextFireAt: number
  /** ±1: which side it hovers on, along the target's `lateral` axis (guards: the owner's). */
  side: number
}

export interface ActiveHazard {
  id: HazardId
  startedAt: number
  endsAt: number
}

export type GamePhase = 'countdown' | 'fight' | 'over'

/** 🎁 Hộp Quà Bí Ẩn floating mid-field: whoever's missile touches it first gets a fusion weapon. */
export interface Gift {
  id: number
  pos: Vec3
  spawnedAt: number
  expiresAt: number
}

export interface GameState {
  time: number
  phase: GamePhase
  countdownEndsAt: number
  /** Timed matches (Tập Đỡ Đòn): the game ends at this time; null = until a knockout. */
  endsAt: number | null
  fighters: Fighter[]
  projectiles: Projectile[]
  creatures: Creature[]
  hazardsEnabled: boolean
  hazard: ActiveHazard | null
  nextHazardAt: number
  lastHazard: HazardId | null
  lastQuakeShuffle: number
  /** -1, 0 or +1: which way the wind blows. */
  windDir: number
  winnerTeam: number | null
  nextId: number
  rngState: number
  /** Match-wide rule changes (Thử Thách Hôm Nay). */
  rules: MatchRules
  /** Đấu Trùm: the boss changes phase as its health drops. */
  boss: BossState | null
  giftsEnabled: boolean
  gift: Gift | null
  nextGiftAt: number
  /** Circle layout (online party): where the circle is. Missing = classic duel layout. */
  circle?: CircleLayout
  /** Wind blows along this horizontal unit axis × `windDir` (missing = world +x; a seat view turns it). */
  windAxis?: Vec3
}

/** The party circle: seats sit evenly on it, each facing `centre` (see `circleSeats`). */
export interface CircleLayout {
  centre: Vec3
  radius: number
}

/** One stage of a boss fight. The boss still plays by the normal rules — only its numbers and deck change. */
export interface BossPhaseRule {
  /** Starts when the boss's HP share drops to this or below (first phase: 1). */
  below: number
  title: string
  mods: Partial<FighterMods>
  deck: Record<string, number> | null
  /** HP restored when the phase starts. */
  heal: number
  /** Status the boss gets for this phase (e.g. haste when enraged), for durationMs. */
  status: { id: StatusId; durationMs: number } | null
}

export interface BossState {
  fighterId: string
  phases: BossPhaseRule[]
  phase: number
}

/** Rules that bend the whole match. Defaults = normal game. */
export interface MatchRules {
  /** × deal weight per weapon id (0 = never dealt). Missing ids keep weight × 1. */
  weaponWeights: Record<string, number> | null
  /** Only these hazards happen (null = all, [] = none). */
  hazardPool: HazardId[] | null
  /** × gravity on everything that flies. */
  gravity: number
  /** × wait between hazards. */
  hazardGap: number
  /** × wait between 🎁 gifts. */
  giftGap: number
  /** × chance a fusion partner is dealt while holding its pair. */
  fusionDeal: number
}

export const DEFAULT_RULES: MatchRules = { weaponWeights: null, hazardPool: null, gravity: 1, hazardGap: 1, giftGap: 1, fusionDeal: 1 }

export type FizzleReason = 'unrecognized' | 'stunned' | 'not-ready' | 'not-fighting' | 'busy' | 'cooldown'

export type GameEvent =
  | { type: 'fight-start' }
  | { type: 'cast'; fighterId: string; weaponId: string; quality: number; perfect: boolean }
  | { type: 'combo'; fighterId: string; count: number }
  | { type: 'combo-broken'; fighterId: string; count: number }
  | { type: 'fizzle'; fighterId: string; reason: FizzleReason }
  | { type: 'launch'; projectileId: number; ownerId: string; weaponId: string }
  | { type: 'hit'; targetId: string; ownerId: string; weaponId: string; damage: number; status: StatusId | null; pos: Vec3 }
  | { type: 'blocked'; targetId: string; weaponId: string; shieldWeaponId: string; pos: Vec3; free?: boolean }
  | { type: 'reflected'; targetId: string; ownerId: string; weaponId: string; pos: Vec3 }
  | { type: 'intercept'; weaponA: string; weaponB: string; pos: Vec3 }
  | { type: 'miss'; ownerId: string; weaponId: string; pos: Vec3 }
  | { type: 'heal'; fighterId: string; amount: number }
  | { type: 'eaten'; fighterId: string; weaponId: string }
  | { type: 'status'; fighterId: string; status: StatusId }
  | { type: 'shield-broken'; fighterId: string; weaponId: string }
  | { type: 'perfect-block'; fighterId: string; weaponId: string; shieldWeaponId: string; pos: Vec3 }
  | { type: 'held-expired'; fighterId: string; weaponId: string }
  | { type: 'chicken'; ownerId: string; outcome: ChickenOutcome['id']; label: string; pos: Vec3 }
  | { type: 'summon'; creatureId: number; ownerId: string }
  | { type: 'creature-hit'; creatureId: number; damage: number; pos: Vec3 }
  | { type: 'creature-down'; creatureId: number; ownerId: string; pos: Vec3; weaponId: string }
  | { type: 'creature-fire'; creatureId: number }
  | { type: 'burst'; weaponId: string; pos: Vec3; count: number }
  | { type: 'returned'; fighterId: string; weaponId: string }
  | { type: 'pierced'; targetId: string; weaponId: string; pos: Vec3 }
  | { type: 'bounced'; targetId: string; weaponId: string; pos: Vec3 }
  | { type: 'boss-phase'; fighterId: string; phase: number; title: string }
  | { type: 'fused'; fighterId: string; from: [string, string]; weaponId: string }
  | { type: 'caught'; fighterId: string; weaponId: string; pos: Vec3 }
  | { type: 'beam-hit'; targetId: string; ownerId: string; damage: number }
  | { type: 'shuffle'; fighterId: string }
  | { type: 'cleansed'; fighterId: string; statuses: StatusId[] }
  | { type: 'li-xi'; fighterId: string; outcome: LiXiOutcome['id']; label: string; weaponId?: string }
  | { type: 'gift-spawn'; pos: Vec3 }
  | { type: 'gift-taken'; fighterId: string; weaponId: string; pos: Vec3 }
  | { type: 'gift-expired'; pos: Vec3 }
  | { type: 'hazard-start'; hazard: HazardId }
  | { type: 'hazard-end'; hazard: HazardId }
  | { type: 'dodge'; fighterId: string; dir: 1 | -1 }
  | { type: 'dodged'; fighterId: string; ownerId: string; weaponId: string; pos: Vec3; perfect: boolean }
  | { type: 'ko'; fighterId: string }
  | { type: 'time-up' }
  | { type: 'game-over'; winnerTeam: number | null }
  | { type: 'target'; fighterId: string; targetId: string }
  /** Vòng Cổng: `fighterId`'s portal swallowed an attack (pos: where) that will fall on `targetId`. */
  | { type: 'portal'; fighterId: string; targetId: string; weaponId: string; pos: Vec3 }
  /** …and here it comes out, above `targetId`. */
  | { type: 'portal-exit'; targetId: string; weaponId: string; pos: Vec3 }
  /** Găng Lục Ngọc: the snap (hit = not side-stepped; stripped = the item knocked out of the target's hand). */
  | { type: 'snap'; fighterId: string; targetId: string; hit: boolean; stripped: string | null; pos: Vec3 }
  /**
   * Circle layout only: `fighterId` is out, finishing in `place` (1 = winner; the
   * first one out of 6 finishes 6th). Comes right after its 'ko'. See `placements`.
   */
  | { type: 'eliminated'; fighterId: string; place: number }

export interface FighterSpec {
  id: string
  name: string
  avatar: string
  team: number
  isBot: boolean
  maxHp?: number
  /** Start with less than full health (Leo Tháp carries health between floors). */
  hp?: number
  mods?: Partial<FighterMods>
  deck?: Record<string, number> | null
}

export interface CreateGameOptions {
  seed: number
  hazardsEnabled: boolean
  /**
   * Two humans (multiplayer): both stand like the player — head height, same
   * hit size — so each one can be shown the arena from their own side.
   */
  pvp?: boolean
  rules?: Partial<MatchRules>
  boss?: { fighterId: string; phases: BossPhaseRule[] }
  /** Ends the fight after this long (ms after the countdown); the healthier team (by HP share) wins. */
  timeLimitMs?: number
  /** 🎁 Hộp Quà Bí Ẩn appears now and then. */
  gifts?: boolean
  /**
   * Circle layout (online party, 2–6 humans): fighter i stands on seat i of a circle,
   * every one at head height with the pvp hit size, facing the centre. Seats go
   * CLOCKWISE seen from above (+y): seat 0 at the origin looking down -z, seat 1 on
   * its left, … With 2 seats this is exactly the pvp duel's geometry. `radius`
   * defaults to DUEL_CONFIG.party.radiusBySeats. Bots still play the duel only.
   */
  circle?: { radius?: number }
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
  return { casts: 0, fizzles: 0, damageDealt: 0, damageTaken: 0, blocks: 0, reflects: 0, intercepts: 0, qualitySum: 0, bestQuality: 0 }
}

/** Resting hand position for a fighter (in front of the body, slightly to the side). Duel axes only — see `restingHandOf`. */
export function restingHand(body: Vec3, forwardZ: number, isPlayer: boolean): Vec3 {
  return isPlayer ? v3(body.x - 0.18 * forwardZ, body.y - 0.3, body.z + 0.55 * forwardZ) : v3(body.x + 0.42, body.y - 0.05, body.z + forwardZ * 0.55)
}

/**
 * Resting hand in the fighter's own frame: a person's is a little to their right,
 * a bot's along its lateral axis — 0.55 m in front either way. Same numbers as
 * `restingHand` in the duel.
 */
export function restingHandOf(f: Pick<Fighter, 'body' | 'forwardZ' | 'facing' | 'lateral'>, isPlayer: boolean): Vec3 {
  const F = facingOf(f)
  const b = f.body
  if (isPlayer) {
    const R = rightOf(F)
    return v3(b.x + R.x * 0.18 + F.x * 0.55, b.y - 0.3, b.z + R.z * 0.18 + F.z * 0.55)
  }
  const L = lateralOf(f)
  return v3(b.x + L.x * 0.42 + F.x * 0.55, b.y - 0.05, b.z + L.z * 0.42 + F.z * 0.55)
}

// ── Fighter frames ────────────────────────────────────────────

/** The fighter's horizontal facing (older snapshots: from forwardZ). */
export function facingOf(f: Pick<Fighter, 'forwardZ' | 'facing'>): Vec3 {
  return f.facing ?? v3(0, 0, f.forwardZ)
}

/** The fighter's lateral (side-step) axis — duel: world +x. */
export function lateralOf(f: Pick<Fighter, 'lateral'>): Vec3 {
  return f.lateral ?? v3(1, 0, 0)
}

/** The point lateral positions are measured from — duel: x = 0 at the fighter's depth. */
export function anchorOf(f: Pick<Fighter, 'anchor' | 'body'>): Vec3 {
  return f.anchor ?? v3(0, f.body.y, f.body.z)
}

/** How far along its lateral axis a fighter stands (duel: body.x). */
export function lateralPos(f: Pick<Fighter, 'anchor' | 'body' | 'lateral'>): number {
  return dot(sub(f.body, anchorOf(f)), lateralOf(f))
}

/** Where f's body would be at lateral position x (same height and depth; duel: { ...body, x }). */
export function bodyAtLateral(f: Pick<Fighter, 'anchor' | 'body' | 'lateral'>, x: number): Vec3 {
  const A = anchorOf(f)
  const L = lateralOf(f)
  const cur = lateralPos(f)
  // The part of the body's offset that isn't along the lateral axis stays put.
  const px = f.body.x - A.x - L.x * cur
  const pz = f.body.z - A.z - L.z * cur
  return { x: A.x + L.x * x + px, y: f.body.y, z: A.z + L.z * x + pz }
}

/** Move f to lateral position x; its hand goes along. */
function moveLateral(f: Fighter, x: number) {
  const dx = x - lateralPos(f)
  if (dx === 0) return
  const L = lateralOf(f)
  f.body = bodyAtLateral(f, x)
  f.hand = { x: f.hand.x + L.x * dx, y: f.hand.y, z: f.hand.z + L.z * dx }
}

/**
 * The horizontal line `attacker` attacks `target` along: from its seat (anchor)
 * towards the target's. Duel: exactly (0, 0, ∓1). Side-steps don't bend it.
 */
export function attackAxis(attacker: Pick<Fighter, 'anchor' | 'body' | 'forwardZ' | 'facing'>, target: Pick<Fighter, 'anchor' | 'body'>): Vec3 {
  return flatUnit(sub(anchorOf(target), anchorOf(attacker)), facingOf(attacker))
}

/**
 * Horizontal unit perpendicular to `axis`, on the side of `lateral` (so a lane
 * offset keeps the attacker's lateral sign). Duel: (1, 0, 0) for everyone.
 */
export function lanePerp(axis: Vec3, lateral: Vec3): Vec3 {
  const r = rightOf(axis)
  return dot(r, lateral) < 0 ? v3(-r.x, 0, -r.z) : r
}

/** The line of attack of projectile p (stored at launch; worked out for older snapshots). */
function axisOf(state: GameState, p: Projectile, target: Fighter): Vec3 {
  if (p.axis) return p.axis
  const owner = getFighter(state, p.ownerId)
  return owner && owner !== target ? attackAxis(owner, target) : v3(0, 0, -facingOf(target).z || 1)
}

/**
 * Lane offset (m) for `slam` that sends the wave through `point` (any point on
 * the line the wave should follow, e.g. where the hand slammed at the target's
 * depth). Duel: point.x. Works in any frame the state is in (world or a seat view).
 */
export function slamLaneAt(state: GameState, fighterId: string, point: Vec3): number {
  const f = getFighter(state, fighterId)
  if (!f) return 0
  const target = enemyOf(state, f)
  const axis = target ? attackAxis(f, target) : facingOf(f)
  return dot(sub(point, anchorOf(f)), lanePerp(axis, lateralOf(f)))
}

// ── Circle layout ─────────────────────────────────────────────

/** Default circle radius for `seats` fighters (DUEL_CONFIG.party.radiusBySeats). */
export function partyRadius(seats: number): number {
  const r = C.party.radiusBySeats
  return r[Math.max(0, Math.min(r.length - 1, Math.round(seats)))]
}

/** Snap float noise (sin π ≈ 1e-16) to an exact 0 so axis-aligned seats stay exact. */
const snap0 = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v)

/**
 * The seats of a circle of `n` around centre (0, 0, -radius): seat k at angle
 * -2πk/n (clockwise seen from above), at head height, facing the centre. Seat 0
 * is (0, head, 0) looking down -z; with n = 2, seat 1 is (0, head, -2·radius)
 * looking down +z — the duel.
 */
export function circleSeats(n: number, radius: number = partyRadius(n)): { pos: Vec3; facing: Vec3 }[] {
  const out: { pos: Vec3; facing: Vec3 }[] = []
  for (let k = 0; k < n; k++) {
    const phi = (-2 * Math.PI * k) / n
    const dx = snap0(radius * Math.sin(phi))
    const dz = snap0(radius * Math.cos(phi))
    out.push({ pos: v3(dx, W.playerHead.y, -radius + dz), facing: flatUnit(v3(-dx, 0, -dz)) })
  }
  return out
}

export function createGame(opts: CreateGameOptions, specs: FighterSpec[]): GameState {
  const state: GameState = {
    time: 0,
    phase: 'countdown',
    countdownEndsAt: COUNTDOWN_MS,
    endsAt: opts.timeLimitMs ? COUNTDOWN_MS + opts.timeLimitMs : null,
    fighters: [],
    projectiles: [],
    creatures: [],
    hazardsEnabled: opts.hazardsEnabled,
    hazard: null,
    nextHazardAt: COUNTDOWN_MS + C.hazards.firstMs,
    lastHazard: null,
    lastQuakeShuffle: 0,
    windDir: 0,
    winnerTeam: null,
    nextId: 1,
    rngState: opts.seed | 0,
    rules: { ...DEFAULT_RULES, ...opts.rules },
    boss: opts.boss ? { fighterId: opts.boss.fighterId, phases: opts.boss.phases, phase: 0 } : null,
    giftsEnabled: !!opts.gifts,
    gift: null,
    nextGiftAt: COUNTDOWN_MS + C.gifts.firstMs * Math.min(1, opts.rules?.giftGap ?? 1),
  }
  const radius = opts.circle ? (opts.circle.radius ?? partyRadius(specs.length)) : 0
  const seats = opts.circle ? circleSeats(specs.length, radius) : null
  if (opts.circle) state.circle = { centre: v3(0, 0, -radius), radius }
  specs.forEach((spec, i) => {
    const maxHp = spec.maxHp ?? START_HP
    const isPlayerSide = i === 0
    let body: Vec3
    let facing: Vec3
    let lateral: Vec3
    let anchor: Vec3
    const seat = seats?.[i]
    if (seat) {
      // Circle: everyone stands like a player on their own seat, side-stepping along their own right.
      body = { ...seat.pos }
      facing = seat.facing
      lateral = rightOf(facing)
      anchor = { ...seat.pos }
    } else {
      // Several opponents stand side by side across the far end (one opponent: dead centre, as always).
      const lineupX = isPlayerSide ? 0 : (i - 1 - (specs.length - 2) / 2) * W.lineupSpacing
      body = isPlayerSide
        ? v3(W.playerHead.x, W.playerHead.y, W.playerHead.z)
        : v3(lineupX, opts.pvp ? W.playerHead.y : W.opponentBodyY, -W.arenaLength)
      facing = v3(0, 0, isPlayerSide ? -1 : 1)
      lateral = v3(1, 0, 0)
      anchor = v3(0, body.y, body.z)
    }
    const forwardZ = facing.z
    const human = !!seat || isPlayerSide || !!opts.pvp
    const { mods, hp, ...rest } = spec
    const fighter: Fighter = {
      ...rest,
      hp: Math.max(1, Math.min(maxHp, hp ?? maxHp)),
      maxHp,
      mods: { ...DEFAULT_MODS, ...mods },
      body,
      forwardZ,
      facing,
      lateral,
      anchor,
      hitRadius: opts.pvp || seat ? W.pvpHitRadius : isPlayerSide ? W.playerHitRadius : W.opponentHitRadius,
      hand: restingHandOf({ body, forwardZ, facing, lateral }, human),
      handVel: v3(),
      cards: [],
      held: null,
      status: { stun: 0, stink: 0, haste: 0, regen: 0, soaked: 0, spicy: 0, chill: 0, webbed: 0 },
      intent: null,
      stats: emptyStats(),
      combo: 0,
      comboUntil: 0,
      drawReadyAt: 0,
      dodge: null,
      dodgeReadyAt: 0,
    }
    const first = state.boss?.fighterId === fighter.id ? state.boss.phases[0] : null
    if (first) applyBossPhase(fighter, first, spec.mods)
    for (let s = 0; s < HAND_SIZE; s++) fighter.cards.push({ weaponId: dealWeaponId(state, fighter, s), readyAt: 0 })
    state.fighters.push(fighter)
  })
  return state
}

function applyBossPhase(f: Fighter, ph: BossPhaseRule, base?: Partial<FighterMods>) {
  f.mods = { ...DEFAULT_MODS, ...base, ...ph.mods }
  f.deck = ph.deck
}

/** Đấu Trùm: move the boss to its next phase once its health is low enough. */
function stepBoss(state: GameState): GameEvent[] {
  const b = state.boss
  if (!b) return []
  const f = getFighter(state, b.fighterId)
  if (!f || !isAlive(f)) return []
  const next = b.phases[b.phase + 1]
  if (!next || f.hp / f.maxHp > next.below) return []
  b.phase++
  applyBossPhase(f, next)
  const events: GameEvent[] = [{ type: 'boss-phase', fighterId: f.id, phase: b.phase, title: next.title }]
  if (next.heal > 0) events.push(heal(f, next.heal))
  if (next.status) f.status[next.status.id] = state.time + next.status.durationMs
  // The new deck shows up straight away: every card that isn't being drawn is re-dealt.
  f.cards.forEach((c, i) => {
    if (f.intent && c.weaponId === f.intent.weaponId) return
    c.weaponId = dealWeaponId(state, f, i)
  })
  return events
}

const isOffense = (w: Weapon) => w.category === 'attack' || w.category === 'summon'

/**
 * Pick a weapon for card `slot` so the hand stays readable: no two cards share
 * a glyph or have look-alike glyphs, and there is always something to attack with.
 */
/**
 * Deal a new card into `slot`. `holding` (the weapon that just appeared in hand) makes a
 * Hợp Thể partner turn up more often, so fusions actually happen in a match.
 */
export function dealWeaponId(state: GameState, fighter: Fighter, slot: number, holding?: string): string {
  const others = fighter.cards.filter((_, i) => i !== slot).map((s) => getWeapon(s.weaponId))
  const otherGlyphs = others.map((w) => w.glyph)
  const ww = state.rules.weaponWeights
  const deck = fighter.deck
  const weighted =
    ww || deck
      ? WEAPONS.map((w) => ({ ...w, weight: w.weight * (ww?.[w.id] ?? 1) * (deck?.[w.id] ?? 1) })).filter((w) => w.weight > 0)
      : WEAPONS
  const all = weighted.length ? weighted : WEAPONS
  let pool = all.filter((w) => !otherGlyphs.includes(w.glyph) && !otherGlyphs.some((g) => areConfusable(g, w.glyph)))
  const lastSlot = others.length >= HAND_SIZE - 1
  if (lastSlot && !others.some(isOffense)) {
    const offense = pool.filter(isOffense)
    if (offense.length) pool = offense
  } else if (lastSlot && !others.some((w) => w.category === 'defense') && random(state) < 0.65) {
    const defense = pool.filter((w) => w.category === 'defense')
    if (defense.length) pool = defense
  }
  if (holding) {
    const partners = fusionPartners(holding).map((x) => x.partner)
    const fusable = pool.filter((w) => partners.includes(w.id))
    if (fusable.length && random(state) < Math.min(0.95, C.fusionDealChance * state.rules.fusionDeal)) return pickWeighted(state, fusable).id
  }
  if (pool.length === 0) pool = all.filter((w) => !otherGlyphs.includes(w.glyph))
  if (pool.length === 0) pool = all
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

/** A fighter `f` may attack: alive and on another team. */
export function isValidTarget(f: Fighter, o: Fighter | undefined): o is Fighter {
  return !!o && o.id !== f.id && o.team !== f.team && isAlive(o)
}

/**
 * Who `f` attacks: its chosen `targetId` when that is still a living opponent,
 * otherwise the nearest living opponent (first in line on a tie). With one
 * opponent this is simply that opponent.
 */
export function enemyOf(state: GameState, f: Fighter): Fighter | undefined {
  const picked = f.targetId ? getFighter(state, f.targetId) : undefined
  if (isValidTarget(f, picked)) return picked
  let best: Fighter | undefined
  let bestD = Infinity
  for (const o of state.fighters) {
    if (!isValidTarget(f, o)) continue
    const d = Math.hypot(o.body.x - f.body.x, o.body.y - f.body.y, o.body.z - f.body.z)
    if (d < bestD - 1e-9) {
      best = o
      bestD = d
    }
  }
  return best
}

/** Every living opponent of `f`, in line-up order. */
export function opponentsOf(state: GameState, f: Fighter): Fighter[] {
  return state.fighters.filter((o) => isValidTarget(f, o))
}

/**
 * Choose who `fighterId` attacks (explicit action: the player's aim / a tap on a
 * target chip, a bot's pick, the guest's choice online). Rejected (no change, no
 * event) unless `targetId` is a living opponent. `null` clears the choice.
 */
export function setTarget(state: GameState, fighterId: string, targetId: string | null): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!f) return []
  if (targetId === null) {
    f.targetId = null
    return []
  }
  if (!isValidTarget(f, getFighter(state, targetId)) || f.targetId === targetId) return []
  f.targetId = targetId
  return [{ type: 'target', fighterId, targetId }]
}

export function heldWeapon(f: Fighter): Weapon | null {
  return f.held ? getWeapon(f.held.weaponId) : null
}

/** The shield a fighter is holding right now, if any. */
export function activeShield(f: Fighter): { weapon: Weapon; held: Held } | null {
  const w = heldWeapon(f)
  return w && w.use === 'shield' && f.held && f.held.charges > 0 ? { weapon: w, held: f.held } : null
}

/**
 * Đỡ hoàn hảo: the shield came up just before the attack reached it — the
 * defender read the wind-up and raised it in time (holding one up all along
 * doesn't count).
 */
export function isPerfectBlock(state: GameState, held: Held): boolean {
  return state.time - held.since <= C.shield.perfectWindowMs
}

/** A drawing at least this clean counts as perfect. */
export function isPerfectDraw(quality: number): boolean {
  return quality >= C.perfect.quality
}

/** Damage multiplier from the attacker's current combo. */
export function comboMultiplier(f: Fighter): number {
  return 1 + C.combo.stepBonus * Math.min(f.combo, C.combo.maxStacks)
}

/** Drawing quality → power multiplier (0.7× sloppy … 1.2× perfect). */
export function qualityMultiplier(quality: number): number {
  return C.qualityPowerMin + C.qualityPowerRange * Math.max(0, Math.min(1, quality))
}

/**
 * Launch velocity that makes a projectile starting at `from` pass through `to`
 * after flying for distance/speed seconds, under the given gravity scale.
 */
export function aimVelocity(from: Vec3, to: Vec3, speed: number, gravityScale: number): Vec3 {
  const d = sub(to, from)
  const t = Math.max(0.15, len(d) / Math.max(1, speed))
  const v = scale(d, 1 / t)
  return { x: v.x, y: v.y + 0.5 * W.gravity * gravityScale * t, z: v.z }
}

// ── Actions ───────────────────────────────────────────────────

export function castSpell(state: GameState, fighterId: string, slotIndex: number, quality: number): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!f || !isAlive(f)) return []
  if (state.phase !== 'fight') return [{ type: 'fizzle', fighterId, reason: 'not-fighting' }]
  if (hasStatus(state, f, 'stun')) {
    f.stats.fizzles++
    return [{ type: 'fizzle', fighterId, reason: 'stunned' }]
  }
  if (state.time < f.drawReadyAt) return [{ type: 'fizzle', fighterId, reason: 'cooldown' }]
  const slot = f.cards[slotIndex]
  if (!slot || !isSlotReady(state, slot)) return [{ type: 'fizzle', fighterId, reason: 'not-ready' }]
  const drawn = getWeapon(slot.weaponId)
  // Hợp Thể: drawing the partner of what you're holding fuses the two.
  const fusedId = f.held ? fusionOf(f.held.weaponId, drawn.id) : null
  const heldBefore = f.held
  const weapon = fusedId ? getWeapon(fusedId) : drawn
  const q = Math.max(0, Math.min(1, fusedId && heldBefore ? Math.max(quality, heldBefore.quality) : quality))
  f.stats.casts++
  f.stats.qualitySum += q
  f.stats.bestQuality = Math.max(f.stats.bestQuality, q)
  f.intent = null

  const perfect = isPerfectDraw(q)
  slot.weaponId = dealWeaponId(state, f, slotIndex, fusedId ? undefined : weapon.id)
  slot.readyAt =
    state.time +
    C.spinMs *
      (hasStatus(state, f, 'haste') ? C.hasteSpinMultiplier : 1) *
      (hasStatus(state, f, 'chill') ? C.chill.spin : 1) *
      (perfect ? C.perfect.spinMultiplier : 1) *
      f.mods.spin

  f.drawReadyAt = state.time + drawCooldownFor(state, f, weapon)
  f.held = makeHeld(state, f, weapon, q)
  const events: GameEvent[] = [{ type: 'cast', fighterId, weaponId: weapon.id, quality: q, perfect }]
  if (fusedId && heldBefore) events.push({ type: 'fused', fighterId, from: [heldBefore.weaponId, drawn.id], weaponId: fusedId })
  return events
}

/** A weapon appearing in f's hand (drawn, or caught with the magnet). */
function makeHeld(state: GameState, f: Fighter, weapon: Weapon, q: number): Held {
  const lifetime = heldLifetimeMs(weapon, q)
  return {
    ...(weapon.shield?.throws ? { throwsLeft: weapon.shield.throws } : {}),
    weaponId: weapon.id,
    quality: q,
    since: state.time,
    expiresAt: lifetime === null ? null : state.time + lifetime,
    ammo: weapon.ammo ?? 1,
    charges: weapon.shield ? weapon.shield.charges + f.mods.shieldCharges : 0,
    beamOn: false,
    beamOrigin: f.hand,
    beamDir: { ...facingOf(f) },
    beamAccum: 0,
    beamLastTick: state.time,
  }
}

/**
 * How long `weapon` stays in your hand before it fades, or null if it stays until used.
 * Only defensive items time out (a shield is a timed window you have to place well);
 * attacks, food and summons are spent by using them (a gun by its shots, the laser by its beam time).
 */
export function heldLifetimeMs(weapon: Weapon, quality: number): number | null {
  if (!weapon.shield) return null
  const L = C.heldLifetime
  return weapon.shield.durationMs * (L.shieldQualityBase + L.shieldQualitySpan * Math.max(0, Math.min(1, quality)))
}

/** How long drawing is locked after `weapon` appears in f's hand. */
export function drawCooldownFor(state: GameState, f: Fighter, weapon: Weapon): number {
  return (
    C.drawCooldownMs[weapon.category] *
    (hasStatus(state, f, 'haste') ? C.hasteSpinMultiplier : 1) *
    (hasStatus(state, f, 'soaked') ? C.soakedCooldown : 1) *
    (hasStatus(state, f, 'chill') ? C.chill.cooldown : 1) *
    f.mods.cooldown
  )
}

/** Ms left before fighter f may draw again (0 = ready). */
export function drawCooldownLeft(state: GameState, f: Fighter): number {
  return Math.max(0, f.drawReadyAt - state.time)
}

export function recordFizzle(state: GameState, fighterId: string, reason: FizzleReason = 'unrecognized'): GameEvent {
  const f = getFighter(state, fighterId)
  if (f) f.stats.fizzles++
  return { type: 'fizzle', fighterId, reason }
}

/** Update where a fighter's hand is (and how fast it moves) — drives shields, beams and launch points. */
export function setHand(state: GameState, fighterId: string, pos: Vec3, vel: Vec3) {
  const f = getFighter(state, fighterId)
  if (!f) return
  f.hand = pos
  f.handVel = vel
}

/** Move a fighter sideways to lateral position x (the opponent strafes to dodge; duel: world x). */
export function setBodyX(state: GameState, fighterId: string, x: number) {
  const f = getFighter(state, fighterId)
  if (!f) return
  moveLateral(f, Math.max(-W.opponentStrafe, Math.min(W.opponentStrafe, x)))
}

// ── Nghiêng & né (side-step dodge) ────────────────────────────

const DG = C.dodge
const easeOut = (k: number) => 1 - (1 - k) * (1 - k)
const smooth = (k: number) => k * k * (3 - 2 * k)
const clamp01 = (k: number) => Math.max(0, Math.min(1, k))

/** Game time at which dodge d has finished moving. */
export function dodgeEndsAt(d: Dodge): number {
  return d.startedAt + DG.leanMs + DG.moveMs
}

/** Where (x) a dodging body is at game time t: a short lean that starts the shift, then a smooth step. */
export function dodgeX(d: Dodge, t: number): number {
  const e = t - d.startedAt
  if (e <= 0) return d.fromX
  const k = e < DG.leanMs ? DG.leanShare * easeOut(e / DG.leanMs) : DG.leanShare + (1 - DG.leanShare) * smooth(clamp01((e - DG.leanMs) / DG.moveMs))
  return d.fromX + (d.toX - d.fromX) * k
}

/**
 * How far over the dodger leans at time t, signed by direction (-1…1): tips
 * in during the lean, holds through the start of the step, straightens up by
 * the end (+ recoverMs). Presentation multiplies it by DUEL_CONFIG.dodge.leanDeg.
 */
export function dodgeLean(d: Dodge | null | undefined, t: number): number {
  if (!d) return 0
  const e = t - d.startedAt
  if (e <= 0) return 0
  let k: number
  if (e < DG.leanMs) k = easeOut(e / DG.leanMs)
  else if (e < DG.leanMs + DG.moveMs * 0.5) k = 1
  else k = 1 - smooth(clamp01((e - DG.leanMs - DG.moveMs * 0.5) / (DG.moveMs * 0.5 + DG.recoverMs)))
  return k * d.dir
}

/** Is fighter f in the middle of a side-step at game time t? */
export function isDodging(f: Fighter, t: number): boolean {
  return !!f.dodge && t >= f.dodge.startedAt && t < dodgeEndsAt(f.dodge)
}

/** Ms left before fighter f may dodge again (0 = ready). */
export function dodgeCooldownLeft(state: GameState, f: Fighter): number {
  return Math.max(0, (f.dodgeReadyAt ?? 0) - state.time)
}

/** How far sideways fighter f may stand (people: dodge.maxX; bots: the strafe range). */
export function dodgeBound(f: Fighter): number {
  return f.isBot ? W.opponentStrafe : DG.maxX
}

/** Could f dodge towards dir right now (fighting, not stunned or webbed, off cooldown, not against the edge)? */
export function canDodge(state: GameState, f: Fighter | undefined, dir: 1 | -1): f is Fighter {
  if (!f || !isAlive(f) || state.phase !== 'fight' || hasStatus(state, f, 'stun') || hasStatus(state, f, 'webbed')) return false
  if (state.time < (f.dodgeReadyAt ?? 0)) return false
  const b = dodgeBound(f)
  const x = lateralPos(f)
  const to = Math.max(-b, Math.min(b, x + dir * DG.distance))
  return Math.abs(to - x) >= DG.minStep
}

/**
 * Lean, then step `dir` (±1 along the fighter's lateral axis: world x in the duel,
 * the fighter's own right in the circle) a fixed distance — shots aimed where you stood fly past.
 */
export function dodge(state: GameState, fighterId: string, dir: 1 | -1): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canDodge(state, f, dir)) return []
  const b = dodgeBound(f)
  const fromX = lateralPos(f)
  const toX = Math.max(-b, Math.min(b, fromX + dir * DG.distance))
  f.dodge = { dir, startedAt: state.time, fromX, toX, seq: (f.dodge?.seq ?? 0) + 1 }
  f.dodgeReadyAt = state.time + DG.cooldownMs
  return [{ type: 'dodge', fighterId: f.id, dir }]
}

/** Move every dodging body to where its step has got to at game time t (the hand goes along). */
function stepDodges(state: GameState, t: number, h: number) {
  for (const f of state.fighters) {
    const d = f.dodge
    // Ends exactly on toX, then leaves the body alone (bots strafe, people stay put).
    if (!d || t < d.startedAt || t - h >= dodgeEndsAt(d)) continue
    moveLateral(f, dodgeX(d, t))
  }
}

/**
 * A shot that just crossed the target's body plane without hitting: would it
 * have hit where the target stood before its latest dodge? Then the dodge
 * gets the credit ("Né!" / "Né đẹp!").
 */
function dodgeCredit(state: GameState, p: Projectile, target: Fighter, prev: Vec3): GameEvent[] {
  const d = target.dodge
  // Only shots already on their way (or thrown a beat after) were aimed at the old spot.
  if (!d || p.dodged || state.time < d.startedAt || p.bornAt > dodgeEndsAt(d) + DG.creditMs) return []
  const axis = axisOf(state, p, target)
  const cross = crossPlane(prev, p.pos, target.body, axis)
  if (!cross) return []
  const stood = bodyAtLateral(target, d.fromX)
  const wouldHit =
    p.kind === 'ground'
      ? Math.abs(dot(sub(cross.point, stood), rightOf(axis))) < p.laneWidth / 2 + 0.25
      : segmentPointDistance(prev, p.pos, stood).d < target.hitRadius + p.radius
  if (!wouldHit) return []
  p.dodged = true
  return [{ type: 'dodged', fighterId: target.id, ownerId: p.ownerId, weaponId: p.weaponId, pos: cross.point, perfect: state.time - d.startedAt <= DG.perfectMs }]
}

export function dropHeld(state: GameState, fighterId: string) {
  const f = getFighter(state, fighterId)
  if (f) f.held = null
}

function canUse(state: GameState, f: Fighter | undefined, use: Weapon['use']): f is Fighter {
  return !!f && isAlive(f) && state.phase === 'fight' && !!f.held && getWeapon(f.held.weaponId).use === use && !hasStatus(state, f, 'stun')
}

function spawnMissile(
  state: GameState,
  owner: Fighter,
  target: Fighter,
  weapon: Weapon,
  spec: ProjectileSpec,
  from: Vec3,
  velocity: Vec3,
  damage: number
): GameEvent {
  // Dính tơ: everything it launches is slower — same path (gravity and homing × k²), more time to react.
  const k = hasStatus(state, owner, 'webbed') ? C.heroes.webbedSpeed : 1
  const p: Projectile = {
    id: state.nextId++,
    weaponId: weapon.id,
    ownerId: owner.id,
    targetId: target.id,
    kind: 'missile',
    pos: from,
    vel: k === 1 ? velocity : scale(velocity, k),
    radius: spec.radius,
    damage: Math.max(1, Math.round(damage)),
    gravity: spec.gravity * state.rules.gravity * k * k,
    homing: (spec.homing ?? 0) * k * k,
    onHit: spec.onHit ?? null,
    chaos: !!spec.chaos,
    reflected: false,
    bornAt: state.time,
    laneWidth: 0,
    axis: attackAxis(owner, target),
  }
  if (spec.split) p.splitAt = state.time + spec.split.afterMs
  if (spec.returns && owner.held) p.returnQuality = owner.held.quality
  if (spec.pierce) p.pierce = spec.pierce
  if (spec.bounces) p.bounces = spec.bounces
  state.projectiles.push(p)
  return { type: 'launch', projectileId: p.id, ownerId: owner.id, weaponId: weapon.id }
}

/** Khiên Bay Hồi Lực: a held shield that can still be flicked at the opponent. */
export function canThrowShield(f: Fighter): boolean {
  const w = heldWeapon(f)
  return !!w && !!f.held && w.use === 'shield' && !!w.shield?.throws && !!w.projectile && (f.held.throwsLeft ?? 0) > 0
}

/** Throw the held weapon with the given launch velocity (m/s). A throwable shield flies and comes back. */
export function throwHeld(state: GameState, fighterId: string, velocity: Vec3, power = 1): GameEvent[] {
  const f = getFighter(state, fighterId)
  const shieldThrow = !!f && canThrowShield(f)
  if (!canUse(state, f, shieldThrow ? 'shield' : 'throw') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  if (!weapon.projectile || !target) return []
  const held = f.held
  const dmg = weapon.projectile.damage * qualityMultiplier(held.quality) * Math.max(0.7, Math.min(1.2, power))
  const ev = spawnMissile(state, f, target, weapon, weapon.projectile, f.hand, velocity, dmg)
  if (shieldThrow && weapon.projectile.boomerang) {
    // Flicks left after this one: at 0 it is used up and doesn't come back.
    const throwsLeft = (held.throwsLeft ?? 1) - 1
    const p = state.projectiles[state.projectiles.length - 1]
    if (throwsLeft > 0 && p) p.returnHeld = { charges: held.charges, throwsLeft, expiresAt: held.expiresAt, quality: held.quality }
  }
  f.held = null
  return [ev]
}

/** Fire one shot of the held gun. */
export function fireShot(state: GameState, fighterId: string, velocity: Vec3): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'gun') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  if (!weapon.projectile || !target) return []
  const ev = spawnMissile(state, f, target, weapon, weapon.projectile, f.hand, velocity, weapon.projectile.damage * qualityMultiplier(f.held.quality))
  f.held.ammo--
  if (f.held.ammo <= 0) f.held = null
  return [ev]
}

/** Release the bow string. `charge` 0..1 is how far it was pulled. */
export function releaseBow(state: GameState, fighterId: string, velocity: Vec3, charge: number): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'bow') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  if (!weapon.projectile || !target) return []
  const c = Math.max(0.2, Math.min(1, charge))
  const dmg = weapon.projectile.damage * qualityMultiplier(f.held.quality) * (0.35 + 0.65 * c)
  f.held = null
  return [spawnMissile(state, f, target, weapon, weapon.projectile, f.hand, velocity, dmg)]
}

/**
 * Găng Phản Lực: fire one charged blast (`charge` 0..1 = how long the palm sign / press was held,
 * see DUEL_CONFIG.heroes). Below blastMinCharge nothing comes out.
 */
export function fireBlast(state: GameState, fighterId: string, velocity: Vec3, charge: number): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'blast') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  const H = C.heroes
  if (!weapon.projectile || !target || !(charge >= H.blastMinCharge)) return []
  const c = Math.min(1, charge)
  const dmg = weapon.projectile.damage * qualityMultiplier(f.held.quality) * (H.blastBase + H.blastSpan * c)
  const ev = spawnMissile(state, f, target, weapon, weapon.projectile, f.hand, velocity, dmg)
  f.held.ammo--
  if (f.held.ammo <= 0) f.held = null
  return [ev]
}

/**
 * Găng Lục Ngọc: snap — the target drops whatever it holds (its shield too) and takes the hit,
 * unless it is in the middle of a side-step (the only answer: read the telegraph and lean).
 * One use either way.
 */
export function snapFingers(state: GameState, fighterId: string): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'snap') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  if (!weapon.snap || !target) return []
  const q = f.held.quality
  f.held = null
  const pos = { ...target.body }
  if (isDodging(target, state.time)) {
    return [
      { type: 'snap', fighterId: f.id, targetId: target.id, hit: false, stripped: null, pos },
      { type: 'dodged', fighterId: target.id, ownerId: f.id, weaponId: weapon.id, pos, perfect: true },
    ]
  }
  const stripped = target.held ? target.held.weaponId : null
  target.held = null
  const events: GameEvent[] = [{ type: 'snap', fighterId: f.id, targetId: target.id, hit: true, stripped, pos }]
  events.push(...damageFighter(state, target, f, weapon.id, weapon.snap.damage * qualityMultiplier(q), null, pos))
  return events
}

/**
 * Slam the held hammer: a shockwave runs along the ground from the attacker's seat
 * towards the target's, in lane `laneX` — a sideways offset (m) from that line along
 * the attacker's lateral side (duel: world x). `slamLaneAt` turns a point into one.
 */
export function slam(state: GameState, fighterId: string, laneX: number): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'slam') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  if (!weapon.ground || !target) return []
  const g = weapon.ground
  const axis = attackAxis(f, target)
  const perp = lanePerp(axis, lateralOf(f))
  const A = anchorOf(f)
  const p: Projectile = {
    id: state.nextId++,
    weaponId: weapon.id,
    ownerId: f.id,
    targetId: target.id,
    kind: 'ground',
    pos: v3(A.x + axis.x * 0.8 + perp.x * laneX, W.groundY, A.z + axis.z * 0.8 + perp.z * laneX),
    vel: v3(axis.x * g.speed, 0, axis.z * g.speed),
    radius: 0.3,
    damage: Math.round(g.damage * qualityMultiplier(f.held.quality)),
    gravity: 0,
    homing: 0,
    onHit: g.onHit ?? null,
    chaos: false,
    reflected: false,
    bornAt: state.time,
    laneWidth: g.laneWidth,
    axis,
  }
  f.held = null
  state.projectiles.push(p)
  const events: GameEvent[] = [{ type: 'launch', projectileId: p.id, ownerId: f.id, weaponId: weapon.id }]
  // Nắm Đấm Cuồng Nộ: the rage carries on into your hands.
  if (weapon.selfStatus) events.push(applyStatus(state, f, weapon.selfStatus))
  return events
}

/** Swipe the held claws: one flying wave per velocity. */
export function slash(state: GameState, fighterId: string, velocities: Vec3[]): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'slash') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  if (!weapon.projectile || !target) return []
  const dmg = weapon.projectile.damage * qualityMultiplier(f.held.quality)
  const spec = weapon.projectile
  f.held = null
  return velocities.map((v) => spawnMissile(state, f, target, weapon, spec, f.hand, v, dmg))
}

/** Turn the held beam on/off and aim it (origin + direction in world space). */
export function setBeam(state: GameState, fighterId: string, on: boolean, origin: Vec3, dir: Vec3) {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'beam') || !f.held) return
  f.held.beamOn = on
  f.held.beamOrigin = origin
  f.held.beamDir = norm(dir)
}

/** Eat / drink the held food. */
export function eat(state: GameState, fighterId: string): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'eat') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const events: GameEvent[] = [{ type: 'eaten', fighterId: f.id, weaponId: weapon.id }]
  if (weapon.heal) events.push(heal(f, Math.round(weapon.heal * qualityMultiplier(f.held.quality))))
  if (weapon.status) events.push(applyStatus(state, f, weapon.status))
  if (weapon.cleanse) {
    const cleared = BAD_STATUSES.filter((id) => f.status[id] > state.time)
    for (const id of BAD_STATUSES) f.status[id] = 0
    events.push({ type: 'cleansed', fighterId: f.id, statuses: cleared })
  }
  f.held = null
  if (weapon.lucky) events.push(...openLiXi(state, f))
  return events
}

/** Bao Lì Xì: roll what's inside. */
export function openLiXi(state: GameState, f: Fighter, forced?: LiXiOutcome['id']): GameEvent[] {
  const L = C.liXi
  const outcome = (forced && LIXI_OUTCOMES.find((o) => o.id === forced)) || pickWeighted(state, LIXI_OUTCOMES)
  const events: GameEvent[] = []
  let weaponId: string | undefined
  if (outcome.id === 'fusion') {
    const w = FUSIONS[Math.floor(random(state) * FUSIONS.length) % FUSIONS.length]
    f.held = makeHeld(state, f, w, L.fusionQuality)
    f.intent = null
    weaponId = w.id
  } else if (outcome.id === 'jackpot') {
    events.push(heal(f, L.jackpotHeal))
  } else if (outcome.id === 'haste') {
    events.push(applyStatus(state, f, { id: 'haste', durationMs: L.hasteMs }))
    events.push(applyStatus(state, f, { id: 'regen', durationMs: L.regenMs }))
  } else {
    events.push(heal(f, L.emptyHeal))
  }
  events.unshift({ type: 'li-xi', fighterId: f.id, outcome: outcome.id, label: outcome.label, ...(weaponId ? { weaponId } : {}) })
  return events
}

/** Release the held creature. */
export function summon(state: GameState, fighterId: string): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!canUse(state, f, 'summon') || !f.held) return []
  const weapon = getWeapon(f.held.weaponId)
  const target = enemyOf(state, f)
  if (!weapon.creature || !target) return []
  const side = random(state) < 0.5 ? -1 : 1
  const c: Creature = {
    id: state.nextId++,
    weaponId: weapon.id,
    ownerId: f.id,
    targetId: target.id,
    pos: { ...f.hand },
    hp: Math.round(weapon.creature.hp * qualityMultiplier(f.held.quality)),
    maxHp: Math.round(weapon.creature.hp * qualityMultiplier(f.held.quality)),
    bornAt: state.time,
    expiresAt: state.time + weapon.creature.lifeMs,
    nextFireAt: state.time + (weapon.creature.guardHeal ? 800 : 1800),
    side,
  }
  f.held = null
  state.creatures.push(c)
  return [{ type: 'summon', creatureId: c.id, ownerId: f.id }]
}

// ── Damage & effects ──────────────────────────────────────────

function heal(f: Fighter, amount: number): GameEvent {
  const before = f.hp
  f.hp = Math.min(f.maxHp, f.hp + Math.round(amount * f.mods.heal))
  return { type: 'heal', fighterId: f.id, amount: f.hp - before }
}

function applyStatus(state: GameState, f: Fighter, s: StatusOnHit): GameEvent {
  f.status[s.id] = Math.max(f.status[s.id], state.time + s.durationMs)
  if (s.id === 'stun') f.held = null
  return { type: 'status', fighterId: f.id, status: s.id }
}

function damageFighter(
  state: GameState,
  target: Fighter,
  owner: Fighter | undefined,
  weaponId: string,
  damage: number,
  onHit: StatusOnHit | null,
  pos: Vec3,
  /** Discrete hits build combos; beam ticks don't (they still break the target's). */
  countsForCombo = true
): GameEvent[] {
  const events: GameEvent[] = []
  const byEnemy = !!owner && owner.team !== target.team && isAlive(owner)
  const boost =
    byEnemy && owner ? (countsForCombo ? comboMultiplier(owner) : 1) * owner.mods.damage * (hasStatus(state, owner, 'spicy') ? C.spicyDamage : 1) : 1
  const dealt = Math.min(target.hp, Math.max(0, Math.round(damage * boost)))
  if (dealt > 0 && target.combo > 0) {
    if (target.combo >= 2) events.push({ type: 'combo-broken', fighterId: target.id, count: target.combo })
    target.combo = 0
  }
  if (byEnemy && countsForCombo && owner && dealt > 0) {
    // Several pieces of one attack (sparks, claw waves, a burst of shots) landing together count once.
    const lastHitAt = owner.comboUntil - C.combo.windowMs
    const sameVolley = owner.combo > 0 && state.time - lastHitAt < C.combo.minGapMs
    if (!sameVolley) owner.combo++
    owner.comboUntil = state.time + C.combo.windowMs
    if (owner.combo >= 2 && !sameVolley) events.push({ type: 'combo', fighterId: owner.id, count: owner.combo })
  }
  target.hp -= dealt
  target.stats.damageTaken += dealt
  if (owner && owner.id !== target.id) owner.stats.damageDealt += dealt
  if (byEnemy && owner && owner.mods.lifesteal > 0 && dealt > 0) {
    const back = Math.round(dealt * owner.mods.lifesteal)
    if (back > 0) events.push(heal(owner, back))
  }
  events.push({ type: 'hit', targetId: target.id, ownerId: owner?.id ?? target.id, weaponId, damage: dealt, status: onHit?.id ?? null, pos })
  if (onHit && target.hp > 0) events.push(applyStatus(state, target, onHit))
  if (target.hp <= 0) {
    target.intent = null
    target.held = null
    target.outAt = state.time
    events.push({ type: 'ko', fighterId: target.id })
    if (state.circle) events.push(...eliminate(state, target))
    const aliveTeams = new Set(state.fighters.filter(isAlive).map((f) => f.team))
    if (aliveTeams.size <= 1 && state.phase !== 'over') {
      state.phase = 'over'
      state.winnerTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : null
      events.push({ type: 'game-over', winnerTeam: state.winnerTeam })
    }
  }
  return events
}

/**
 * Party: a player left the match for good (their phone dropped, they walked
 * out): they go down where they stand — KO, eliminated, and the match ends if
 * only one side is left. Nothing happens to a fighter already down or once the
 * match is over.
 */
export function forfeit(state: GameState, fighterId: string): GameEvent[] {
  const f = getFighter(state, fighterId)
  if (!f || !isAlive(f) || state.phase === 'over') return []
  f.hp = 0
  f.intent = null
  f.held = null
  f.outAt = state.time
  const events: GameEvent[] = [{ type: 'ko', fighterId: f.id }]
  if (state.circle) events.push(...eliminate(state, f))
  const aliveTeams = new Set(state.fighters.filter(isAlive).map((o) => o.team))
  if (aliveTeams.size <= 1) {
    state.phase = 'over'
    state.winnerTeam = aliveTeams.size === 1 ? Array.from(aliveTeams)[0] : null
    events.push({ type: 'game-over', winnerTeam: state.winnerTeam })
  }
  return events
}

/**
 * Party: `out` just went down — it finishes behind everyone still standing, and
 * whoever was attacking it turns to the nearest opponent in front of them.
 */
function eliminate(state: GameState, out: Fighter): GameEvent[] {
  const events: GameEvent[] = [{ type: 'eliminated', fighterId: out.id, place: state.fighters.filter(isAlive).length + 1 }]
  for (const f of state.fighters) {
    if (!isAlive(f) || f.targetId !== out.id) continue
    f.targetId = null
    const next = autoTarget(state, f)
    if (next) {
      f.targetId = next.id
      events.push({ type: 'target', fighterId: f.id, targetId: next.id })
    }
  }
  return events
}

/** The nearest living opponent in front of f (anyone, if nobody is in front). */
export function autoTarget(state: GameState, f: Fighter): Fighter | undefined {
  const F = facingOf(f)
  const foes = opponentsOf(state, f)
  const ahead = foes.filter((o) => dot(sub(o.body, f.body), F) > 0)
  let best: Fighter | undefined
  let bestD = Infinity
  for (const o of ahead.length ? ahead : foes) {
    const d = dist(o.body, f.body)
    if (d < bestD - 1e-9) {
      best = o
      bestD = d
    }
  }
  return best
}

/**
 * Finishing order (1 = best): fighters still standing first — the winning team
 * ahead, then by HP share — then the knocked-out ones, last out first. For a
 * results screen; in teams mode the team result is `winnerTeam`.
 */
export function placements(state: GameState): { fighterId: string; team: number; place: number; outAt: number | null }[] {
  const share = (f: Fighter) => (f.maxHp > 0 ? f.hp / f.maxHp : 0)
  const ranked = state.fighters
    .map((f, i) => ({ f, i }))
    .sort((a, b) => {
      const aa = isAlive(a.f)
      const ba = isAlive(b.f)
      if (aa !== ba) return aa ? -1 : 1
      if (aa) {
        const aw = a.f.team === state.winnerTeam
        const bw = b.f.team === state.winnerTeam
        if (aw !== bw) return aw ? -1 : 1
        return share(b.f) - share(a.f) || a.i - b.i
      }
      return (b.f.outAt ?? 0) - (a.f.outAt ?? 0) || a.i - b.i
    })
  return ranked.map(({ f }, k) => ({ fighterId: f.id, team: f.team, place: k + 1, outAt: f.outAt ?? null }))
}

function resolveChicken(state: GameState, p: Projectile, target: Fighter, owner: Fighter | undefined, pos: Vec3): GameEvent[] {
  const outcome = pickWeighted(state, CHICKEN_OUTCOMES)
  const events: GameEvent[] = [{ type: 'chicken', ownerId: p.ownerId, outcome: outcome.id, label: outcome.label, pos }]
  if (outcome.id === 'peck') events.push(...damageFighter(state, target, owner, p.weaponId, p.damage, null, pos))
  else if (outcome.id === 'giant') events.push(...damageFighter(state, target, owner, p.weaponId, p.damage * C.chicken.giantMultiplier, null, pos))
  else if (outcome.id === 'egg' && owner) events.push(heal(owner, C.chicken.eggHeal))
  else if (outcome.id === 'betrayal' && owner) events.push(...damageFighter(state, owner, owner, p.weaponId, C.chicken.betrayalDamage, null, owner.body))
  return events
}

/**
 * Did projectile p (moving prev → p.pos) run into the target's shield?
 * With `ahead`, the path is extended forward to the shield plane — used when
 * a big projectile touches the body sphere before reaching a shield that is
 * held in front of it.
 */
function shieldContact(target: Fighter, prev: Vec3, p: Projectile, axis: Vec3, ahead = false): Vec3 | null {
  const sh = activeShield(target)
  if (!sh || !sh.weapon.shield) return null
  const r = sh.weapon.shield.radius
  const hand = target.hand
  // The shield is a disc across the line of attack, wherever the hand holds it.
  let cross = crossPlane(prev, p.pos, hand, axis)
  const moved = dot(sub(p.pos, prev), axis)
  if (!cross && ahead && moved !== 0) {
    const toHand = dot(sub(hand, prev), axis)
    const t = toHand / moved
    // Only if the shield plane lies between the projectile and the body centre.
    const between = toHand * dot(sub(target.body, hand), axis) >= 0
    if (t >= 0 && between) cross = { point: add(prev, scale(sub(p.pos, prev), t)), t }
  }
  if (!cross) return null
  const off = sub(cross.point, hand)
  const side = dot(off, rightOf(axis))
  if (p.kind === 'ground') {
    const low = sh.weapon.shield.sweep || hand.y <= target.body.y - W.lowShieldDrop
    return low && Math.abs(side) < r + p.laneWidth / 2 ? cross.point : null
  }
  const dxy = Math.hypot(side, off.y)
  return dxy < r + p.radius * 0.6 ? cross.point : null
}

/**
 * Handle projectile p having reached the target's shield. Returns events and
 * whether p is consumed.
 */
function resolveShield(state: GameState, p: Projectile, target: Fighter, at: Vec3): GameEvent[] {
  const sh = activeShield(target)
  if (!sh || !sh.weapon.shield) return []
  const spec = sh.weapon.shield
  const caught = getWeapon(p.weaponId)
  const sender = getFighter(state, p.ownerId)
  if (spec.portal && p.kind === 'missile' && !p.spark && sender && isAlive(sender) && sender.team !== target.team) {
    return portalRedirect(state, p, target, sender, sh.held, sh.weapon, at)
  }
  if (spec.catch && p.kind === 'missile' && !p.spark && caught.use === 'throw' && isAlive(target)) {
    // The magnet keeps it: the shield is gone and the item is in your hand, ready to throw back.
    target.stats.blocks++
    target.held = makeHeld(state, target, caught, p.returnQuality ?? p.returnHeld?.quality ?? 0.7)
    p.returnHeld = undefined
    return [{ type: 'caught', fighterId: target.id, weaponId: caught.id, pos: at }]
  }
  const swinging = len(target.handVel) >= C.shield.reflectSpeed
  const perfect = isPerfectBlock(state, sh.held)
  // Quạt Mo: a block made while fanning is free. Đỡ hoàn hảo: so is one made just after raising the shield.
  const free = (!!spec.sweep && swinging) || perfect
  if (!free) sh.held.charges--
  target.stats.blocks++
  const events: GameEvent[] = []
  const owner = getFighter(state, p.ownerId)
  if (perfect) {
    events.push({ type: 'perfect-block', fighterId: target.id, weaponId: p.weaponId, shieldWeaponId: sh.weapon.id, pos: at })
    target.drawReadyAt = Math.min(target.drawReadyAt, state.time)
  }
  const sendBack = spec.autoReflect || (spec.reflect && swinging) || perfect
  if (sendBack && !p.reflected && p.kind === 'missile' && owner && isAlive(owner)) {
    target.stats.reflects++
    const speed = len(p.vel) * C.shield.reflectSpeedBoost
    state.projectiles.push({
      ...p,
      id: state.nextId++,
      ownerId: target.id,
      targetId: owner.id,
      pos: at,
      vel: aimVelocity(at, owner.body, speed, p.gravity),
      axis: attackAxis(target, owner),
      damage: perfect ? Math.round(p.damage * C.shield.perfectReflectDamage) : p.damage,
      homing: 0,
      reflected: true,
      bornAt: state.time,
      splitAt: undefined,
      returnQuality: undefined,
      returnHeld: undefined,
    })
    // Batted away: a thrown boomerang-shield is lost.
    p.returnHeld = undefined
    events.push({ type: 'reflected', targetId: target.id, ownerId: owner.id, weaponId: p.weaponId, pos: at })
  } else {
    events.push({ type: 'blocked', targetId: target.id, weaponId: p.weaponId, shieldWeaponId: sh.weapon.id, pos: at, ...(free ? { free: true } : {}) })
  }
  // Bánh Chưng: a bite for every block.
  if (spec.healOnBlock && isAlive(target)) events.push(heal(target, spec.healOnBlock))
  // Tường Băng: whoever hit it is chilled.
  if (spec.chillOnBlock && owner && isAlive(owner) && owner.team !== target.team) {
    events.push(applyStatus(state, owner, { id: 'chill', durationMs: spec.chillOnBlock }))
  }
  if (sh.held.charges <= 0) {
    events.push({ type: 'shield-broken', fighterId: target.id, weaponId: sh.weapon.id })
    target.held = null
  }
  return events
}

/**
 * Vòng Cổng Không Gian: swallow the attack and drop it on whoever sent it, from above —
 * it is now the portal holder's attack, can't be reflected again and no shield stops it.
 */
function portalRedirect(state: GameState, p: Projectile, target: Fighter, sender: Fighter, held: Held, shield: Weapon, at: Vec3): GameEvent[] {
  const H = C.heroes
  held.charges--
  target.stats.blocks++
  const sf = facingOf(sender)
  const drop = add(sender.body, v3(sf.x * 0.4, H.portalDropHeight, sf.z * 0.4))
  state.projectiles.push({
    ...p,
    id: state.nextId++,
    ownerId: target.id,
    targetId: sender.id,
    pos: drop,
    vel: aimVelocity(drop, sender.body, H.portalDropSpeed, p.gravity),
    axis: attackAxis(target, sender),
    homing: 0,
    reflected: true,
    portaled: true,
    bornAt: state.time,
    splitAt: undefined,
    returnQuality: undefined,
    returnHeld: undefined,
    bounces: undefined,
    bouncedAt: undefined,
    pierce: undefined,
    pierced: undefined,
  })
  // The thrown boomerang-shield is gone into the portal (it doesn't fly home).
  p.returnHeld = undefined
  const events: GameEvent[] = [
    { type: 'portal', fighterId: target.id, targetId: sender.id, weaponId: p.weaponId, pos: at },
    { type: 'portal-exit', targetId: sender.id, weaponId: p.weaponId, pos: drop },
  ]
  if (held.charges <= 0) {
    events.push({ type: 'shield-broken', fighterId: target.id, weaponId: shield.id })
    target.held = null
  }
  return events
}

/** Khiên Bay Hồi Lực: done flying (hit, blocked or missed) — back into its thrower's free hand, if it hasn't faded meanwhile. */
function returnShield(state: GameState, p: Projectile): GameEvent[] {
  const back = p.returnHeld
  const owner = getFighter(state, p.ownerId)
  p.returnHeld = undefined
  if (!back || !owner || !isAlive(owner) || owner.held || hasStatus(state, owner, 'stun')) return []
  if (back.expiresAt !== null && state.time >= back.expiresAt) return []
  owner.held = {
    weaponId: p.weaponId,
    quality: back.quality,
    // Coming back is not "raising it just in time": no free perfect-block window.
    since: state.time - C.shield.perfectWindowMs - 1,
    expiresAt: back.expiresAt,
    ammo: 1,
    charges: back.charges,
    beamOn: false,
    beamOrigin: owner.hand,
    beamDir: { ...facingOf(owner) },
    beamAccum: 0,
    beamLastTick: state.time,
    throwsLeft: back.throwsLeft,
  }
  return [{ type: 'returned', fighterId: owner.id, weaponId: p.weaponId }]
}

/**
 * Đèn Ông Sao: after a plain block (not reflected / caught) it keeps flying —
 * knocked up and back, then its homing brings it round for another go.
 */
function shieldOutcome(state: GameState, p: Projectile, target: Fighter, at: Vec3, dead: Set<number>): GameEvent[] {
  const events = resolveShield(state, p, target, at)
  if (p.bounces && p.bounces > 0 && isAlive(target) && events.some((e) => e.type === 'blocked')) {
    p.bounces--
    p.bouncedAt = state.time
    p.pos = at
    p.vel = v3(-p.vel.x * C.lantern.bounceBack, C.lantern.bounceUp, -p.vel.z * C.lantern.bounceBack)
    events.push({ type: 'bounced', weaponId: p.weaponId, targetId: target.id, pos: at })
  } else dead.add(p.id)
  return events
}

/** Ná thun: punch through the shield (using up one of its hits) and fly on, weaker. */
function pierceShield(state: GameState, p: Projectile, target: Fighter, at: Vec3): GameEvent[] {
  const sh = activeShield(target)
  if (!sh) return []
  p.pierced = true
  p.damage = Math.max(1, Math.round(p.damage * (p.pierce ?? 1)))
  sh.held.charges--
  const events: GameEvent[] = [{ type: 'pierced', targetId: target.id, weaponId: p.weaponId, pos: at }]
  if (sh.held.charges <= 0) {
    events.push({ type: 'shield-broken', fighterId: target.id, weaponId: sh.weapon.id })
    target.held = null
  }
  return events
}

/** A shield a pebble can't punch through: it gets stuck to a magnet / swallowed by a portal. */
function swallows(target: Fighter): boolean {
  const s = activeShield(target)?.weapon.shield
  return !!s && (!!s.catch || !!s.portal)
}

function stepProjectiles(state: GameState, dtMs: number): GameEvent[] {
  const events: GameEvent[] = []
  const h = dtMs / 1000
  const dead = new Set<number>()
  const windAx = state.hazard?.id === 'wind' ? state.windDir * C.wind.accel : 0
  const wind = state.windAxis ?? v3(1, 0, 0)
  const wx = wind.x * windAx
  const wz = wind.z * windAx

  for (const p of state.projectiles) {
    if (dead.has(p.id)) continue
    const prev = p.pos
    const target = getFighter(state, p.targetId)
    if (p.splitAt !== undefined && state.time >= p.splitAt && target) {
      dead.add(p.id)
      events.push(...burstFirework(state, p, target))
      continue
    }
    if (p.kind === 'missile') {
      let vel = { x: p.vel.x + wx * h, y: p.vel.y - W.gravity * p.gravity * h, z: p.vel.z + wz * h }
      if (p.homing > 0 && target) {
        const speed = len(vel)
        const desired = scale(norm(sub(target.body, p.pos)), speed)
        const steer = sub(desired, vel)
        const max = p.homing * h
        const sl = len(steer)
        vel = add(vel, sl > max ? scale(steer, max / sl) : steer)
      }
      p.vel = vel
    }
    p.pos = add(p.pos, scale(p.vel, h))

    // 1. Opposing projectiles annihilate each other.
    for (const o of state.projectiles) {
      if (o === p || dead.has(o.id) || o.ownerId === p.ownerId || o.kind !== p.kind) continue
      const owner = getFighter(state, p.ownerId)
      const other = getFighter(state, o.ownerId)
      if (owner && other && owner.team === other.team) continue
      if (dist(p.pos, o.pos) < (p.radius + o.radius) * C.interceptFactor + 0.05) {
        dead.add(p.id)
        dead.add(o.id)
        if (owner) owner.stats.intercepts++
        if (other) other.stats.intercepts++
        events.push({ type: 'intercept', weaponA: p.weaponId, weaponB: o.weaponId, pos: p.pos })
        break
      }
    }
    if (dead.has(p.id)) continue

    // 1b. 🎁 The gift: the first missile through it wins it for its thrower (the missile flies on).
    if (state.gift && p.kind === 'missile' && !p.spark && !p.reflected) {
      const g = state.gift
      if (segmentPointDistance(prev, p.pos, g.pos).d < C.gifts.radius + p.radius) {
        events.push(...takeGift(state, p.ownerId))
      }
    }

    if (!target || !isAlive(target)) {
      dead.add(p.id)
      continue
    }

    // 2. Shield.
    // A pebble that already punched through flies on: the shield can't catch it twice.
    const axis = axisOf(state, p, target)
    const shieldAt = p.pierced || p.portaled ? null : shieldContact(target, prev, p, axis)
    if (shieldAt && p.pierce && !p.pierced && !swallows(target)) {
      events.push(...pierceShield(state, p, target, shieldAt))
    } else if (shieldAt) {
      events.push(...shieldOutcome(state, p, target, shieldAt, dead))
      continue
    }

    // 3. Enemy creatures get in the way.
    const owner = getFighter(state, p.ownerId)
    let hitCreature = false
    for (const c of state.creatures) {
      const cOwner = getFighter(state, c.ownerId)
      if (!owner || !cOwner || cOwner.team === owner.team || p.kind !== 'missile') continue
      if (segmentPointDistance(prev, p.pos, c.pos).d < 0.5 + p.radius) {
        dead.add(p.id)
        hitCreature = true
        c.hp -= p.damage
        events.push({ type: 'creature-hit', creatureId: c.id, damage: p.damage, pos: c.pos })
        break
      }
    }
    if (hitCreature) continue

    // 4. Body.
    const hitRadius = target.hitRadius
    if (p.kind === 'ground') {
      // The wave reaches the plane across its lane at the target's body: inside the lane = hit.
      const cross = crossPlane(prev, p.pos, target.body, axis)
      if (cross) {
        dead.add(p.id)
        if (Math.abs(dot(sub(cross.point, target.body), rightOf(axis))) < p.laneWidth / 2 + 0.25) {
          events.push(...damageFighter(state, target, owner, p.weaponId, p.damage, p.onHit, v3(target.body.x, W.groundY + 0.4, target.body.z)))
        } else {
          events.push(...dodgeCredit(state, p, target, prev))
          events.push({ type: 'miss', ownerId: p.ownerId, weaponId: p.weaponId, pos: cross.point })
        }
        continue
      }
    } else {
      const seg = segmentPointDistance(prev, p.pos, target.body)
      if (seg.d < hitRadius + p.radius) {
        dead.add(p.id)
        const guard = p.pierced || p.portaled ? null : shieldContact(target, prev, p, axis, true)
        if (guard && p.pierce && !p.pierced && !swallows(target)) {
          events.push(...pierceShield(state, p, target, guard))
        } else if (guard) {
          dead.delete(p.id)
          events.push(...shieldOutcome(state, p, target, guard, dead))
          continue
        }
        const at = add(prev, scale(sub(p.pos, prev), seg.t))
        if (p.chaos) events.push(...resolveChicken(state, p, target, owner, at))
        else events.push(...damageFighter(state, target, owner, p.weaponId, p.damage, p.onHit, at))
        continue
      }
    }

    // 4b. Slipped past a dodging target.
    if (p.kind === 'missile' && target.dodge) events.push(...dodgeCredit(state, p, target, prev))

    // 5. Out of play.
    // A lantern knocked off a shield may float away for a moment before it turns back.
    const floating = p.bouncedAt !== undefined && state.time - p.bouncedAt < C.lantern.returnMs
    // More than 1.5 m beyond the target along the line of attack, still going (duel: along z).
    const along = Math.sign(dot(p.vel, axis)) || Math.sign(axis.z) || 1
    const pastTarget = !floating && dot(sub(p.pos, target.body), axis) * along > 1.5
    if (p.pos.y < 0 || pastTarget || outOfArena(state, p.pos)) {
      dead.add(p.id)
      events.push({ type: 'miss', ownerId: p.ownerId, weaponId: p.weaponId, pos: p.pos })
      if (p.returnQuality !== undefined && owner) events.push(...returnToHand(state, owner, p))
    }
  }
  if (dead.size) {
    // Khiên Bay Hồi Lực: whatever stopped it (a body, a shield, a creature, another shot, the floor), it flies home.
    for (const p of state.projectiles) if (dead.has(p.id) && p.returnHeld) events.push(...returnShield(state, p))
    state.projectiles = state.projectiles.filter((p) => !dead.has(p.id))
  }
  return events
}

/**
 * Where (and in how many seconds) projectile p will cross the plane through
 * `point` with normal `normal` — ignores homing and wind, like bot.ts'
 * predictCrossing (which is this with the plane z = const). Null if it never will.
 */
export function predictCrossingAt(p: Projectile, point: Vec3, normal: Vec3): { pos: Vec3; t: number } | null {
  const vn = dot(p.vel, normal)
  if (Math.abs(vn) < 1e-3) return null
  const t = dot(sub(point, p.pos), normal) / vn
  if (t < 0) return null
  const y = p.kind === 'ground' ? p.pos.y : p.pos.y + p.vel.y * t - 0.5 * W.gravity * p.gravity * t * t
  return { pos: v3(p.pos.x + p.vel.x * t, y, p.pos.z + p.vel.z * t), t }
}

/**
 * The plane a shield must be held in to stop p: across p's line of attack,
 * `C.shield.holdDistance` in front of its target (in whatever frame `state` is —
 * world or a seat view). For the "hold your shield here" ring. Null without a living target.
 */
export function shieldPlaneFor(state: GameState, p: Projectile): { point: Vec3; normal: Vec3 } | null {
  const target = getFighter(state, p.targetId)
  if (!target || !isAlive(target)) return null
  const axis = axisOf(state, p, target)
  return { point: sub(target.body, scale(axis, C.shield.holdDistance)), normal: axis }
}

/** Far outside the arena (duel: the old box; circle: well beyond the ring). */
function outOfArena(state: GameState, pos: Vec3): boolean {
  const c = state.circle
  if (c) return Math.hypot(pos.x - c.centre.x, pos.z - c.centre.z) > c.radius + W.outOfBounds
  return Math.abs(pos.x) > W.outOfBounds || Math.abs(pos.z) > W.outOfBounds + W.arenaLength
}

/** The gift goes to `fighterId`: a random fusion weapon appears in its hand. */
export function takeGift(state: GameState, fighterId: string): GameEvent[] {
  const g = state.gift
  const f = getFighter(state, fighterId)
  if (!g || !f || !isAlive(f)) return []
  state.gift = null
  state.nextGiftAt = state.time + randomRange(state, C.gifts.gapMs[0], C.gifts.gapMs[1]) * state.rules.giftGap
  const weapon = FUSIONS[Math.floor(random(state) * FUSIONS.length) % FUSIONS.length]
  f.held = makeHeld(state, f, weapon, C.gifts.quality)
  f.intent = null
  return [{ type: 'gift-taken', fighterId, weaponId: weapon.id, pos: g.pos }]
}

function stepGifts(state: GameState): GameEvent[] {
  if (!state.giftsEnabled) return []
  const g = state.gift
  if (g) {
    if (state.time < g.expiresAt) return []
    state.gift = null
    state.nextGiftAt = state.time + randomRange(state, C.gifts.gapMs[0], C.gifts.gapMs[1]) * state.rules.giftGap
    return [{ type: 'gift-expired', pos: g.pos }]
  }
  if (state.time < state.nextGiftAt) return []
  if (state.circle) {
    // Party: it floats near the middle of the circle, off any seat-to-seat line through the centre.
    const c = state.circle
    const a = random(state) * Math.PI * 2
    const r = randomRange(state, C.party.giftOffset[0], C.party.giftOffset[1])
    const pos = v3(c.centre.x + Math.sin(a) * r, randomRange(state, C.gifts.y[0], C.gifts.y[1]), c.centre.z + Math.cos(a) * r)
    state.gift = { id: state.nextId++, pos, spawnedAt: state.time, expiresAt: state.time + C.gifts.lifeMs }
    return [{ type: 'gift-spawn', pos }]
  }
  const [p0, p1] = state.fighters
  const z0 = p0 ? p0.body.z : 0
  const z1 = p1 ? p1.body.z : -W.arenaLength
  const share = randomRange(state, C.gifts.zShare[0], C.gifts.zShare[1])
  const side = random(state) < 0.5 ? -1 : 1
  const pos = v3(side * randomRange(state, C.gifts.xMin, C.gifts.xMax), randomRange(state, C.gifts.y[0], C.gifts.y[1]), z0 + (z1 - z0) * share)
  state.gift = { id: state.nextId++, pos, spawnedAt: state.time, expiresAt: state.time + C.gifts.lifeMs }
  return [{ type: 'gift-spawn', pos }]
}

/** A firework reaches its burst point: sparks fan out around the target. */
function burstFirework(state: GameState, p: Projectile, target: Fighter): GameEvent[] {
  const spec = getWeapon(p.weaponId).projectile
  const split = spec?.split
  if (!spec || !split) return []
  const scaleDmg = p.damage / spec.damage
  // Sparks fan out across the line of attack (duel: in the x-y plane).
  const owner = getFighter(state, p.ownerId)
  const across = lanePerp(axisOf(state, p, target), lateralOf(owner ?? target))
  for (let i = 0; i < split.count; i++) {
    const a = (i / split.count) * Math.PI * 2 + random(state) * 0.5
    const r = i === 0 ? 0 : split.spread
    const sx = Math.cos(a) * r
    const aim = add(target.body, v3(across.x * sx, Math.sin(a) * r * 0.7, across.z * sx))
    state.projectiles.push({
      ...p,
      id: state.nextId++,
      vel: aimVelocity(p.pos, aim, split.speed, 0.1 * state.rules.gravity),
      radius: 0.09,
      damage: Math.max(1, Math.round(split.damage * scaleDmg)),
      gravity: 0.1 * state.rules.gravity,
      homing: 0,
      bornAt: state.time,
      splitAt: undefined,
      spark: true,
      returnQuality: undefined,
    })
  }
  return [{ type: 'burst', weaponId: p.weaponId, pos: p.pos, count: split.count }]
}

/** A boomerang that missed flies back into its owner's free hand. */
function returnToHand(state: GameState, owner: Fighter, p: Projectile): GameEvent[] {
  if (!isAlive(owner) || owner.held || hasStatus(state, owner, 'stun') || p.reflected) return []
  owner.held = {
    weaponId: p.weaponId,
    quality: p.returnQuality ?? 0.6,
    since: state.time,
    expiresAt: null,
    ammo: 1,
    charges: 0,
    beamOn: false,
    beamOrigin: owner.hand,
    beamDir: { ...facingOf(owner) },
    beamAccum: 0,
    beamLastTick: state.time,
  }
  return [{ type: 'returned', fighterId: owner.id, weaponId: p.weaponId }]
}

/** Hover spot for a creature: off to one side (along the target's lateral axis), in front of its target. */
export function creatureHoverPoint(c: Creature, target: Fighter): Vec3 {
  const L = lateralOf(target)
  const F = facingOf(target)
  const b = target.body
  return v3(b.x + L.x * (c.side * 1.1) + F.x * 2.6, b.y + 0.75, b.z + L.z * (c.side * 1.1) + F.z * 2.6)
}

/** Mèo Thần Tài sits up beside its owner, a little in front and off to one side. */
export function guardPoint(c: Creature, owner: Fighter): Vec3 {
  const L = lateralOf(owner)
  const F = facingOf(owner)
  const b = owner.body
  const s = c.side * C.creatures.guardSide
  return v3(b.x + L.x * s + F.x * C.creatures.guardAhead, b.y + C.creatures.guardUp, b.z + L.z * s + F.z * C.creatures.guardAhead)
}

/** Where a creature is heading right now. */
export function creatureGoal(state: GameState, c: Creature): Vec3 {
  if (getWeapon(c.weaponId).creature?.guardHeal) {
    const owner = getFighter(state, c.ownerId)
    if (owner) return guardPoint(c, owner)
  }
  const target = getFighter(state, c.targetId)
  return target ? creatureHoverPoint(c, target) : c.pos
}

function stepCreatures(state: GameState, dtMs: number): GameEvent[] {
  const events: GameEvent[] = []
  const h = dtMs / 1000
  const alive: Creature[] = []
  for (const c of state.creatures) {
    let target = getFighter(state, c.targetId)
    const owner = getFighter(state, c.ownerId)
    // Party: its target is out — it goes after whoever its owner fights now.
    if (state.circle && owner && isAlive(owner) && c.hp > 0 && (!target || !isAlive(target))) {
      const next = enemyOf(state, owner)
      if (next) {
        c.targetId = next.id
        target = next
      }
    }
    if (c.hp <= 0 || state.time >= c.expiresAt || !target || !isAlive(target) || !owner || !isAlive(owner)) {
      events.push({ type: 'creature-down', creatureId: c.id, ownerId: c.ownerId, pos: c.pos, weaponId: c.weaponId })
      continue
    }
    const goal = creatureGoal(state, c)
    const to = sub(goal, c.pos)
    const d = len(to)
    const step = Math.min(d, 5 * h)
    c.pos = d > 1e-3 ? add(c.pos, scale(norm(to), step)) : c.pos
    const weapon = getWeapon(c.weaponId)
    if (weapon.creature?.guardHeal) {
      if (d < 0.4 && state.time >= c.nextFireAt) {
        c.nextFireAt = state.time + weapon.creature.fireEveryMs
        events.push(heal(owner, weapon.creature.guardHeal))
        events.push({ type: 'creature-fire', creatureId: c.id })
      }
    } else if (weapon.creature && d < 0.4 && state.time >= c.nextFireAt) {
      c.nextFireAt = state.time + weapon.creature.fireEveryMs
      const spec = weapon.creature.fire
      const aimAt = target.forwardZ === -1 || state.circle ? target.body : add(target.body, v3(0, 0.1, 0))
      const tf = facingOf(target)
      state.projectiles.push({
        id: state.nextId++,
        weaponId: c.weaponId,
        ownerId: c.ownerId,
        targetId: target.id,
        kind: 'missile',
        pos: c.pos,
        vel: aimVelocity(c.pos, aimAt, spec.speed, spec.gravity * state.rules.gravity),
        radius: spec.radius,
        damage: spec.damage,
        gravity: spec.gravity * state.rules.gravity,
        homing: 0,
        onHit: spec.onHit ?? null,
        chaos: false,
        reflected: false,
        bornAt: state.time,
        laneWidth: 0,
        // It hovers in front of the target, so it attacks along the target's facing.
        axis: v3(-tf.x || 0, 0, -tf.z || 0),
      })
      events.push({ type: 'creature-fire', creatureId: c.id })
    }
    alive.push(c)
  }
  state.creatures = alive
  return events
}

function stepBeams(state: GameState, dtMs: number): GameEvent[] {
  const events: GameEvent[] = []
  for (const f of state.fighters) {
    const held = f.held
    if (!held || !held.beamOn || !isAlive(f)) continue
    const w = getWeapon(held.weaponId)
    if (w.use !== 'beam') continue
    held.ammo -= dtMs
    const target = enemyOf(state, f)
    if (target) {
      let blocked = false
      const sh = activeShield(target)
      if (sh && sh.weapon.shield) {
        // Where the beam meets the shield's plane (across the line of attack, through the hand).
        const n = attackAxis(f, target)
        const dn = dot(held.beamDir, n) || (n.z < 0 ? -1e-6 : 1e-6)
        const s = dot(sub(target.hand, held.beamOrigin), n) / dn
        if (s > 0) {
          const pt = add(held.beamOrigin, scale(held.beamDir, s))
          const off = sub(pt, target.hand)
          blocked = Math.hypot(dot(off, rightOf(n)), off.y) < sh.weapon.shield.radius
        }
      }
      const hitRadius = target.hitRadius
      if (!blocked && rayPointDistance(held.beamOrigin, held.beamDir, target.body).d < hitRadius) {
        held.beamAccum += ((w.beamDps ?? 10) * qualityMultiplier(held.quality) * dtMs) / 1000
      }
    }
    if (state.time - held.beamLastTick >= 250 || held.ammo <= 0) {
      held.beamLastTick = state.time
      const dmg = Math.floor(held.beamAccum)
      if (dmg > 0 && target) {
        held.beamAccum -= dmg
        const ev = damageFighter(state, target, f, w.id, dmg, null, target.body, false)
        events.push(...ev, { type: 'beam-hit', targetId: target.id, ownerId: f.id, damage: dmg })
      }
    }
    if (f.held && f.held.ammo <= 0) f.held = null
  }
  return events
}

function shuffleCards(state: GameState, f: Fighter) {
  for (let i = f.cards.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1))
    const tmp = f.cards[i]
    f.cards[i] = f.cards[j]
    f.cards[j] = tmp
  }
}

function stepHazards(state: GameState): GameEvent[] {
  const events: GameEvent[] = []
  if (!state.hazardsEnabled || state.phase !== 'fight') return events
  if (state.hazard && state.time >= state.hazard.endsAt) {
    events.push({ type: 'hazard-end', hazard: state.hazard.id })
    state.hazard = null
    state.windDir = 0
    state.nextHazardAt = state.time + randomRange(state, C.hazards.gapMs[0], C.hazards.gapMs[1]) * state.rules.hazardGap
  }
  if (!state.hazard && state.time >= state.nextHazardAt) {
    const pool = state.rules.hazardPool ?? HAZARD_IDS
    const fresh = pool.filter((h) => h !== state.lastHazard)
    const choices = fresh.length ? fresh : pool
    // Every hazard switched off in the lobby: nothing happens (and nothing is drawn from the RNG).
    if (choices.length === 0) return events
    const id = choices[Math.floor(random(state) * choices.length)]
    state.hazard = { id, startedAt: state.time, endsAt: state.time + HAZARDS[id].durationMs }
    state.lastHazard = id
    state.lastQuakeShuffle = state.time
    state.windDir = id === 'wind' ? (random(state) < 0.5 ? -1 : 1) : 0
    events.push({ type: 'hazard-start', hazard: id })
  }
  if (state.hazard?.id === 'quake' && state.time - state.lastQuakeShuffle >= C.hazards.quakeShuffleMs) {
    state.lastQuakeShuffle = state.time
    for (const f of state.fighters) {
      if (!isAlive(f)) continue
      shuffleCards(state, f)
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
      for (const f of state.fighters) for (const s of f.cards) s.readyAt = Math.min(s.readyAt, state.time)
      events.push({ type: 'fight-start' })
    }
    return events
  }

  for (const f of state.fighters) {
    if (f.combo > 0 && state.time >= f.comboUntil) f.combo = 0
    // Regeneration (phở): a little health every tick while it lasts.
    if (isAlive(f) && f.status.regen > state.time - dtMs) {
      const every = C.regen.everyMs
      if (Math.floor(state.time / every) > Math.floor((state.time - dtMs) / every) && f.hp < f.maxHp) {
        events.push(heal(f, C.regen.perTick))
      }
    }
    if (f.held && f.held.expiresAt !== null && state.time >= f.held.expiresAt) {
      events.push({ type: 'held-expired', fighterId: f.id, weaponId: f.held.weaponId })
      f.held = null
    }
  }

  let remaining = dtMs
  while (remaining > 0 && (state.phase as GamePhase) !== 'over') {
    const h = Math.min(SUBSTEP_MS, remaining)
    remaining -= h
    stepDodges(state, state.time - remaining, h)
    events.push(...stepProjectiles(state, h))
  }
  if ((state.phase as GamePhase) !== 'over') events.push(...stepCreatures(state, dtMs))
  if ((state.phase as GamePhase) !== 'over') events.push(...stepBeams(state, dtMs))
  if ((state.phase as GamePhase) !== 'over') events.push(...stepBoss(state))
  if ((state.phase as GamePhase) !== 'over') events.push(...stepGifts(state))
  events.push(...stepHazards(state))
  if ((state.phase as GamePhase) === 'fight' && state.endsAt !== null && state.time >= state.endsAt) events.push(...timeUp(state))
  return events
}

/** Time's up: the team with the bigger share of its HP left wins (a tie is a draw). */
function timeUp(state: GameState): GameEvent[] {
  const share = new Map<number, number>()
  for (const f of state.fighters) share.set(f.team, Math.max(share.get(f.team) ?? 0, f.maxHp ? f.hp / f.maxHp : 0))
  const ranked = Array.from(share.entries()).sort((a, b) => b[1] - a[1])
  state.phase = 'over'
  state.winnerTeam = ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1]) ? ranked[0][0] : null
  return [{ type: 'time-up' }, { type: 'game-over', winnerTeam: state.winnerTeam }]
}

export function setIntent(state: GameState, fighterId: string, intent: Intent | null) {
  const f = getFighter(state, fighterId)
  if (f) f.intent = intent
}
