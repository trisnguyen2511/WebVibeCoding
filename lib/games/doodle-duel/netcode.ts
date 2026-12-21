// Multiplayer netcode (pure, no DOM): the host runs the real game; the guest
// sees the arena from the other end. Everything that crosses the wire goes
// through `mirror*` — a 180° turn around the arena's middle that also swaps
// the two fighters' ids and teams — so each phone can keep thinking "I am
// 'me' at z = 0 looking down -z". Mirroring twice gives back the original.
//
// The 2–6 player party (circle layout) generalises the mirror to a seat frame —
// see party.ts; its messages are part of `NetMessage` below.

import { DUEL_CONFIG } from './config'
import type { InkMessage } from './ink'
import type { PartyRefusal, PartyRules, PartySeat, PartyStart, PartyMode } from './party'
import {
  GameEvent,
  GameState,
  castSpell,
  dodge,
  bodyAtLateral,
  dodgeEndsAt,
  dodgeX,
  dropHeld,
  eat,
  fireBlast,
  fireShot,
  getFighter,
  recordFizzle,
  releaseBow,
  setBeam,
  setHand,
  setIntent,
  setTarget,
  slam,
  slash,
  snapFingers,
  summon,
  throwHeld,
} from './engine'
import { HERO_IDS } from './weapons'
import { Vec3, v3 } from './vec'

const L = DUEL_CONFIG.world.arenaLength

export const NET_ME = 'me'
export const NET_OPP = 'opp'

/** How long a remote player's "drawing…" telegraph is shown for. */
export const REMOTE_INTENT_MS = 2200

// ── geometry ──────────────────────────────────────────────────

// (`|| 0` turns -0 into 0 so mirrored numbers compare cleanly.)
export const mirrorPoint = (p: Vec3): Vec3 => v3(-p.x || 0, p.y, -L - p.z || 0)
export const mirrorDir = (d: Vec3): Vec3 => v3(-d.x || 0, d.y, -d.z || 0)
export const swapId = (id: string): string => (id === NET_ME ? NET_OPP : id === NET_OPP ? NET_ME : id)
const swapTeam = (t: number): number => (t === 0 ? 1 : t === 1 ? 0 : t)

/** The game as seen from the other player's side (deep copy). */
export function mirrorState(s: GameState): GameState {
  const c = JSON.parse(JSON.stringify(s)) as GameState
  c.fighters = c.fighters
    .map((f) => ({
      ...f,
      id: swapId(f.id),
      team: swapTeam(f.team),
      body: mirrorPoint(f.body),
      forwardZ: -f.forwardZ,
      hand: mirrorPoint(f.hand),
      handVel: mirrorDir(f.handVel),
      held: f.held ? { ...f.held, beamOrigin: mirrorPoint(f.held.beamOrigin), beamDir: mirrorDir(f.held.beamDir) } : null,
      // `lateral` (world +x for both duel fighters) stays: the side-step numbers flip instead (below).
      ...(f.facing ? { facing: mirrorDir(f.facing) } : {}),
      ...(f.anchor ? { anchor: mirrorPoint(f.anchor) } : {}),
      ...(f.targetId ? { targetId: swapId(f.targetId) } : {}),
      ...(f.dodge ? { dodge: { ...f.dodge, dir: mirrorDodgeDir(f.dodge.dir), fromX: -f.dodge.fromX || 0, toX: -f.dodge.toX || 0 } } : {}),
    }))
    .reverse()
  c.projectiles = c.projectiles.map((p) => ({
    ...p,
    ownerId: swapId(p.ownerId),
    targetId: swapId(p.targetId),
    pos: mirrorPoint(p.pos),
    vel: mirrorDir(p.vel),
    ...(p.axis ? { axis: mirrorDir(p.axis) } : {}),
  }))
  c.creatures = c.creatures.map((k) => ({ ...k, ownerId: swapId(k.ownerId), targetId: swapId(k.targetId), pos: mirrorPoint(k.pos), side: -k.side }))
  if (c.gift) c.gift = { ...c.gift, pos: mirrorPoint(c.gift.pos) }
  c.windDir = -c.windDir
  c.winnerTeam = c.winnerTeam === null ? null : swapTeam(c.winnerTeam)
  return c
}

/** A side-step to +x on one phone is a side-step to -x on the other. */
export const mirrorDodgeDir = (d: 1 | -1): 1 | -1 => (d === 1 ? -1 : 1)

export function mirrorEvent(e: GameEvent): GameEvent {
  const out = { ...e } as GameEvent & Record<string, unknown>
  for (const k of ['fighterId', 'ownerId', 'targetId'] as const) {
    const v = out[k]
    if (typeof v === 'string') out[k] = swapId(v)
  }
  if ('pos' in e) out.pos = mirrorPoint(e.pos)
  if (e.type === 'dodge') out.dir = mirrorDodgeDir(e.dir)
  if (e.type === 'game-over') out.winnerTeam = e.winnerTeam === null ? null : swapTeam(e.winnerTeam)
  return out
}

// ── messages ──────────────────────────────────────────────────

/** Something a player did, in their OWN view of the arena. */
export type NetAction =
  | { a: 'cast'; slot: number; quality: number }
  | { a: 'fizzle' }
  | { a: 'throw'; velocity: Vec3; power: number }
  | { a: 'shot'; velocity: Vec3 }
  | { a: 'bow'; velocity: Vec3; charge: number }
  | { a: 'slam'; laneX: number }
  | { a: 'slash'; velocities: Vec3[] }
  | { a: 'beam'; on: boolean; origin: Vec3; dir: Vec3 }
  | { a: 'eat' }
  | { a: 'summon' }
  | { a: 'drop' }
  | { a: 'intent'; weaponId: string | null }
  /** Several opponents: who I'm attacking (a fighter id in MY view). */
  | { a: 'target'; id: string }
  /** Nghiêng & né: dir is ±1 along the sender's own x axis. */
  | { a: 'dodge'; dir: 1 | -1 }
  /** Găng Phản Lực (v116+; older hosts ignore it). */
  | { a: 'blast'; velocity: Vec3; charge: number }
  /** Găng Lục Ngọc (v116+; older hosts ignore it). */
  | { a: 'snap' }

export interface PlayerCard {
  name: string
  avatar: string
  glove: string
}

/**
 * Optional features a build understands, announced in `hello`. Older builds send
 * none — the room can then tell "this rival can't apply that rule" instead of
 * bumping NET_VERSION and refusing them outright.
 * 'party': understands the 2–6 player room (roster / world / wevents / ink messages, seat frames).
 */
export type NetCap = 'ar-only' | 'heroes' | 'party'
export const ALL_NET_CAPS: readonly NetCap[] = ['ar-only', 'heroes', 'party']
/** The classic 1v1 room's caps (what the previous build announced; the test-only legacy room still does). */
export const NET_CAPS: NetCap[] = ['ar-only', 'heroes']
/** What this build's friends' room announces (party-room.tsx): the party room on top of the 1v1 caps. */
export const NET_CAPS_PARTY: NetCap[] = [...NET_CAPS, 'party']

/**
 * A rival on a build without the Siêu Anh Hùng items ('heroes' not announced) couldn't even draw
 * them: the host then never deals them (deal weight 0). null = no change.
 */
export function heroWeightsFor(rivalCaps: readonly NetCap[] | null | undefined): Record<string, number> | null {
  if (rivalCaps && rivalCaps.includes('heroes')) return null
  return Object.fromEntries(HERO_IDS.map((id) => [id, 0]))
}

export type NetMessage =
  | { t: 'hello'; v: number; player: PlayerCard; caps?: NetCap[] }
  /**
   * `arOnly` (host's room rule): both phones may only draw with the camera. Missing = off (older host).
   * `party` (party room only, never sent to an older build): seats, teams, mode, and which seat you are.
   */
  | { t: 'start'; seed: number; hazards: boolean; arOnly?: boolean; party?: PartyStart }
  /** Host → guest, in the lobby: the room's rules changed (sent on connect and on every change). */
  | { t: 'rules'; arOnly: boolean }
  /** Guest → host, in the lobby: whether my camera opened (AR-only rooms need it). */
  | { t: 'cam'; ok: boolean }
  | { t: 'snap'; state: GameState }
  | { t: 'events'; events: GameEvent[] }
  | { t: 'act'; action: NetAction }
  | { t: 'hand'; pos: Vec3; vel: Vec3 }
  | { t: 'ready' }
  | { t: 'rematch' }
  | { t: 'leave' }
  /** `from`: the sender's seat, set by a party host when it forwards one guest's emote to the others. */
  | { t: 'emote'; id: EmoteId; from?: number }
  // ── party room (2–6 players; only between builds announcing 'party') ──
  /** Host → each guest, in the lobby, on join and on every change: who sits where, teams, mode; `you` = the receiver's seat. */
  | { t: 'roster'; you: number; seats: PartySeat[]; mode: PartyMode; maxPlayers: number; rules: PartyRules }
  /** Host → a phone it can't seat (then it closes that link). */
  | { t: 'refuse'; reason: PartyRefusal }
  /** Host → everyone: the match in the WORLD frame (same bytes for all; each phone calls `toSeatView`). */
  | { t: 'world'; state: GameState }
  /** Host → everyone: what just happened, WORLD frame (each phone calls `eventsForSeat`). */
  | { t: 'wevents'; events: GameEvent[] }
  /** Realtime ink: a few points of what someone is drawing (lossy; see ink.ts). */
  | InkMessage
  /** Guest → host: do I want to see the others' ink (each player chooses)? The host forwards ink only to those who do. */
  | { t: 'inkpref'; on: boolean }

/** Quick chat in online matches (no free text — nothing to moderate). */
export const EMOTES = [
  { id: 'hi', emoji: '👋', text: 'Chào nha!' },
  { id: 'lol', emoji: '😂', text: 'Haha!' },
  { id: 'wow', emoji: '😱', text: 'Ối dồi ôi!' },
  { id: 'fire', emoji: '🔥', text: 'Gắt quá!' },
  { id: 'gg', emoji: '🤝', text: 'GG!' },
  { id: 'sleep', emoji: '😴', text: 'Nhanh lên coi…' },
] as const

export type EmoteId = (typeof EMOTES)[number]['id']

export function isEmoteId(v: unknown): v is EmoteId {
  return EMOTES.some((e) => e.id === v)
}

/** Seconds between two emotes from the same player. */
export const EMOTE_COOLDOWN_MS = 1500

/** Bump when the message format changes so old clients refuse politely. */
export const NET_VERSION = 1

/** Snapshots per second the host sends (direct link / relay). */
export const SNAPSHOT_HZ = { direct: 20, relay: 7 }

/** Turn an action from the other player's view into this (host) view. */
export function mirrorAction(x: NetAction): NetAction {
  switch (x.a) {
    case 'throw':
      return { ...x, velocity: mirrorDir(x.velocity) }
    case 'shot':
      return { ...x, velocity: mirrorDir(x.velocity) }
    case 'bow':
      return { ...x, velocity: mirrorDir(x.velocity) }
    case 'slam':
      return { ...x, laneX: -x.laneX }
    case 'slash':
      return { ...x, velocities: x.velocities.map(mirrorDir) }
    case 'beam':
      return { ...x, origin: mirrorPoint(x.origin), dir: mirrorDir(x.dir) }
    case 'target':
      return { ...x, id: swapId(x.id) }
    case 'dodge':
      return { ...x, dir: mirrorDodgeDir(x.dir) }
    case 'blast':
      return { ...x, velocity: mirrorDir(x.velocity) }
    default:
      return x
  }
}

/** Host: apply an action (already in host coordinates) for fighter `id`. */
export function applyNetAction(state: GameState, id: string, x: NetAction): GameEvent[] {
  switch (x.a) {
    case 'cast':
      return castSpell(state, id, x.slot, x.quality)
    case 'fizzle':
      return [recordFizzle(state, id)]
    case 'throw':
      return throwHeld(state, id, x.velocity, x.power)
    case 'shot':
      return fireShot(state, id, x.velocity)
    case 'bow':
      return releaseBow(state, id, x.velocity, x.charge)
    case 'slam':
      return slam(state, id, x.laneX)
    case 'slash':
      return slash(state, id, x.velocities)
    case 'beam':
      setBeam(state, id, x.on, x.origin, x.dir)
      return []
    case 'eat':
      return eat(state, id)
    case 'summon':
      return summon(state, id)
    case 'drop':
      dropHeld(state, id)
      return []
    case 'target':
      return setTarget(state, id, x.id)
    case 'dodge':
      return dodge(state, id, x.dir)
    case 'blast':
      return fireBlast(state, id, x.velocity, x.charge)
    case 'snap':
      return snapFingers(state, id)
    case 'intent': {
      const f = getFighter(state, id)
      if (!f) return []
      if (!x.weaponId) setIntent(state, id, null)
      else if (f.intent?.weaponId !== x.weaponId) setIntent(state, id, { weaponId: x.weaponId, startedAt: state.time, castAt: state.time + REMOTE_INTENT_MS })
      return []
    }
    default:
      // A newer peer may send actions this build doesn't know: ignore them instead of crashing.
      return []
  }
}

/** Host: the remote player's hand moved (given in their own view). */
export function applyRemoteHand(state: GameState, id: string, pos: Vec3, vel: Vec3) {
  setHand(state, id, mirrorPoint(pos), mirrorDir(vel))
}

/** Events worth sending to the guest (pure FX for the host's own frame-by-frame stuff is skipped). */
export function eventsForGuest(events: GameEvent[]): GameEvent[] {
  return events.filter((e) => e.type !== 'creature-fire').map(mirrorEvent)
}

/** Guest: keep the local fighter's hand where the local player has it (the snapshot is a few ms old). */
export function keepLocalHand(next: GameState, prev: GameState, id: string) {
  const a = getFighter(next, id)
  const b = getFighter(prev, id)
  if (a && b) {
    a.hand = b.hand
    a.handVel = b.handVel
  }
}

/**
 * Guest: a side-step the local player just made is shown straight away
 * (predicted), before the host's snapshot has it. While that step is moving —
 * and, once the host has the same step (same `seq`), until the host's copy has
 * finished too — snapshots keep the local one, so the camera never jumps back.
 * After that the host's numbers take over (both end on the same spot). The host
 * still decides what hits: it runs the same step from the same place, a few ms later.
 */
export function keepLocalDodge(next: GameState, prev: GameState, id: string) {
  const a = getFighter(next, id)
  const b = getFighter(prev, id)
  const d = b?.dodge
  if (!a || !b || !d) return
  const hostSeq = a.dodge?.seq ?? 0
  // The host is already past this step (or never heard of a prediction this old): trust it.
  if (hostSeq > d.seq) return
  const until = hostSeq === d.seq && a.dodge ? Math.max(dodgeEndsAt(d), dodgeEndsAt(a.dodge)) : dodgeEndsAt(d)
  if (next.time >= until) return
  // (The hand isn't moved: it is the local player's own hand, already placed from the moved camera.)
  a.body = bodyAtLateral(a, dodgeX(d, next.time))
  a.dodge = { ...d }
  a.dodgeReadyAt = Math.max(a.dodgeReadyAt ?? 0, b.dodgeReadyAt ?? 0)
}
