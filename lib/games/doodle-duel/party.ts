// Party (2–6 players online, standing in a circle) — pure, no DOM.
//
// WORLD: the host runs one engine game in the circle layout (createPartyGame).
//   Fighter i = seat i, id `p<i>` ('p0' … 'p5'); seat 0 is the host, at the
//   origin looking down -z; seats go clockwise seen from above (seat 1 stands on
//   seat 0's left). Teams: 'ffa' → team = seat; 'teams' → 0 (A) / 1 (B).
//
// SEAT VIEW: what one phone shows and simulates locally (toSeatView): the world
//   turned about the circle centre so that seat sits where the local player
//   always is — z = 0 looking down -z — with its fighter renamed 'me' (the
//   others keep their 'p<i>' ids), its team swapped with team 0, and the
//   fighters reordered me-first then clockwise. A side-step's dir, fromX/toX, a
//   slam's laneX and a creature's side are measured along each fighter's own
//   lateral axis, so they need no change between frames.
//
// WIRE: the host broadcasts WORLD-frame `world` snapshots and `wevents` (same
//   bytes for everyone — relay friendly); each guest turns them into its view.
//   Guests send `act` / `hand` in THEIR view; the host applies them with
//   applySeatAction / applySeatHand.
//
// The classic 2-player pvp duel (ids 'me'/'opp', no circle) is a special case:
// seat 0 is the identity, seat 1 is exactly `mirrorState` / `mirrorAction` / `mirrorEvent`.

import { DUEL_CONFIG } from './config'
import {
  Fighter,
  GameEvent,
  GameState,
  MatchRules,
  createGame,
  facingOf,
  getFighter,
  isAlive,
  opponentsOf,
} from './engine'
import {
  NET_ME,
  NET_VERSION,
  NetAction,
  NetCap,
  PlayerCard,
  applyNetAction,
  mirrorAction,
  mirrorDir,
  mirrorEvent,
  mirrorPoint,
  mirrorState,
  swapId,
} from './netcode'
import { Vec3, sub, v3, wrapAngle, yawOf } from './vec'

const P = DUEL_CONFIG.party
const RAD = Math.PI / 180

export type PartyMode = 'ffa' | 'teams'

/** Room rules every phone gets at the start. AR (the camera) is mandatory in friend rooms. */
export interface PartyRules {
  arOnly: true
  gifts: boolean
}

export const PARTY_RULES: PartyRules = { arOnly: true, gifts: true }

/** One seat in the lobby roster. */
export interface PartySeat {
  seat: number
  player: PlayerCard
  /** Team (ffa: = seat; teams: 0 = A, 1 = B). */
  team: number
  ready: boolean
  /** Camera opened on that phone (null = not known yet). AR is mandatory, so the host waits for true. */
  cam: boolean | null
}

/** Carried by `start` in a party room. */
export interface PartyStart {
  mode: PartyMode
  /** The receiving phone's seat. */
  you: number
  /** Seat order: players[i] plays as fighter `p<i>`. */
  players: PlayerCard[]
  /** Team per seat. */
  teams: number[]
  rules: PartyRules
}

/** Why a host turns a phone away. */
export type PartyRefusal = 'version' | 'full' | 'started' | 'needs-update' | 'kicked'

export const PARTY_REFUSAL_TEXT: Record<PartyRefusal, string> = {
  version: 'Hai máy đang dùng hai bản game khác nhau — tải lại trang rồi vào lại nhé.',
  full: 'Phòng đã đủ người rồi.',
  started: 'Phòng đang trong trận — chờ ván sau nhé.',
  'needs-update': 'Máy bạn đang dùng bản cũ, chỉ chơi được 1 đấu 1 — tải lại trang để vào phòng nhiều người.',
  kicked: 'Chủ phòng đã mời bạn ra khỏi phòng.',
}

/** A refusal reason off the wire (anything unknown → null). */
export function readRefusal(v: unknown): PartyRefusal | null {
  return typeof v === 'string' && v in PARTY_REFUSAL_TEXT ? (v as PartyRefusal) : null
}

// ── ids & teams ───────────────────────────────────────────────

/** World id of the fighter on `seat`. */
export const partyId = (seat: number): string => `p${seat}`

/** Seat of a world id ('p3' → 3), null for anything else. */
export function seatOfId(id: string): number | null {
  const m = /^p([0-9])$/.exec(id)
  return m ? Number(m[1]) : null
}

/** A valid team list for `n` seats in 'teams' mode: every entry 0 or 1, both teams used. */
export function validPartyTeams(teams: readonly number[] | undefined, n: number): boolean {
  return !!teams && teams.length === n && teams.every((t) => t === 0 || t === 1) && teams.includes(0) && teams.includes(1)
}

/**
 * Team per seat. 'ffa': everyone alone (team = seat). 'teams': the host's choice
 * when valid, else alternating A/B round the circle (teammates never side by side).
 */
export function partyTeams(mode: PartyMode, n: number, teams?: readonly number[]): number[] {
  if (mode === 'ffa') return Array.from({ length: n }, (_, i) => i)
  if (validPartyTeams(teams, n)) return [...(teams as number[])]
  return Array.from({ length: n }, (_, i) => i % 2)
}

export interface PartySetup {
  seed: number
  hazards: boolean
  gifts?: boolean
  mode: PartyMode
  /** Seat order (2–6 players; extras are dropped). */
  players: PlayerCard[]
  /** Team per seat ('teams' mode; see partyTeams). */
  teams?: number[]
  rules?: Partial<MatchRules>
}

/** The host's WORLD game for a party room: circle layout, fighters 'p0'…, all humans. */
export function createPartyGame(setup: PartySetup): GameState {
  const players = setup.players.slice(0, P.maxPlayers)
  const teams = partyTeams(setup.mode, players.length, setup.teams)
  return createGame(
    { seed: setup.seed, hazardsEnabled: setup.hazards, pvp: true, circle: {}, gifts: setup.gifts ?? PARTY_RULES.gifts, rules: setup.rules },
    players.map((p, i) => ({ id: partyId(i), name: p.name, avatar: p.avatar, team: teams[i], isBot: false })),
  )
}

/** The `start` payload for the phone on seat `you`. */
export function partyStartFor(you: number, mode: PartyMode, players: PlayerCard[], teams: number[], rules: PartyRules = PARTY_RULES): PartyStart {
  return { mode, you, players, teams: partyTeams(mode, players.length, teams), rules }
}

// ── joining ───────────────────────────────────────────────────

export type PartyJoinVerdict =
  /** Seat them (legacy: an older build — the room becomes a classic 1v1: lock it at 2 and use the mirror protocol). */
  | { ok: true; legacy: boolean }
  | { ok: false; reason: PartyRefusal }

/**
 * Host: can the phone that just said `hello` join? `room.players` counts the host
 * and everyone seated. An older build (no 'party' cap) can only make a 1v1 with
 * the host alone; once a legacy guest is in (`room.legacy`) nobody else joins.
 */
export function partyJoinCheck(
  hello: { v: number; caps?: readonly NetCap[] },
  room: { players: number; maxPlayers: number; started: boolean; legacy: boolean },
): PartyJoinVerdict {
  if (hello.v !== NET_VERSION) return { ok: false, reason: 'version' }
  if (room.started) return { ok: false, reason: 'started' }
  const max = Math.max(P.minPlayers, Math.min(P.maxPlayers, room.maxPlayers))
  if (room.legacy || room.players >= max) return { ok: false, reason: 'full' }
  if (hello.caps?.includes('party')) return { ok: true, legacy: false }
  return room.players === 1 ? { ok: true, legacy: true } : { ok: false, reason: 'needs-update' }
}

/** Snapshots per second for the host's `world` broadcast (see DUEL_CONFIG.party.snapshotHz). */
export function snapshotHz(link: 'direct' | 'relay', guests: number): number {
  const t = P.snapshotHz[link]
  return t[Math.max(1, Math.min(t.length - 1, Math.round(guests)))]
}

// ── seat frames ───────────────────────────────────────────────

/**
 * How one seat sees the world. `kind`: 'rotate' (circle; `cos`/`sin` turn world
 * offsets from `centre` into the view), 'mirror' (pvp duel's second fighter:
 * exactly mirrorState), 'identity' (the duel's first fighter).
 */
export interface SeatFrame {
  kind: 'identity' | 'mirror' | 'rotate'
  /** World id of the seat's fighter (shown as 'me' in the view). */
  worldId: string
  /** Index of that fighter in the world's fighters. */
  index: number
  centre: Vec3
  cos: number
  sin: number
  /** The seat's team — swapped with team 0 in the view. */
  team: number
}

/** The frame for `seat` (a fighter index or a world id), or null if there is no such fighter. */
export function seatFrame(state: GameState, seat: number | string): SeatFrame | null {
  const index = typeof seat === 'number' ? seat : state.fighters.findIndex((f) => f.id === seat)
  const f = state.fighters[index]
  if (!f) return null
  if (!state.circle) {
    return { kind: index === 0 ? 'identity' : 'mirror', worldId: f.id, index, centre: v3(0, 0, -DUEL_CONFIG.world.arenaLength / 2), cos: index === 0 ? 1 : -1, sin: 0, team: f.team }
  }
  // Turn the seat's facing onto (0, 0, -1): cos = -facing.z, sin = facing.x.
  const F = facingOf(f)
  return { kind: 'rotate', worldId: f.id, index, centre: { ...state.circle.centre }, cos: -F.z || 0, sin: F.x || 0, team: f.team }
}

const isTurn = (fr: SeatFrame) => fr.kind === 'rotate' && !(fr.cos === 1 && fr.sin === 0)

/** A world point as the seat sees it. */
export function pointToSeat(fr: SeatFrame, p: Vec3): Vec3 {
  if (fr.kind === 'mirror') return mirrorPoint(p)
  if (!isTurn(fr)) return { ...p }
  const dx = p.x - fr.centre.x
  const dz = p.z - fr.centre.z
  return v3(fr.centre.x + dx * fr.cos + dz * fr.sin, p.y, fr.centre.z + dz * fr.cos - dx * fr.sin)
}

/** A point in the seat's view, back in the world. */
export function pointFromSeat(fr: SeatFrame, p: Vec3): Vec3 {
  if (fr.kind === 'mirror') return mirrorPoint(p)
  if (!isTurn(fr)) return { ...p }
  const dx = p.x - fr.centre.x
  const dz = p.z - fr.centre.z
  return v3(fr.centre.x + dx * fr.cos - dz * fr.sin, p.y, fr.centre.z + dz * fr.cos + dx * fr.sin)
}

/** A world direction / velocity as the seat sees it. */
export function dirToSeat(fr: SeatFrame, d: Vec3): Vec3 {
  if (fr.kind === 'mirror') return mirrorDir(d)
  if (!isTurn(fr)) return { ...d }
  return v3(d.x * fr.cos + d.z * fr.sin, d.y, d.z * fr.cos - d.x * fr.sin)
}

/** A direction in the seat's view, back in the world. */
export function dirFromSeat(fr: SeatFrame, d: Vec3): Vec3 {
  if (fr.kind === 'mirror') return mirrorDir(d)
  if (!isTurn(fr)) return { ...d }
  return v3(d.x * fr.cos - d.z * fr.sin, d.y, d.z * fr.cos + d.x * fr.sin)
}

/** World id → id in the seat's view ('me' for the seat itself). */
export function idToSeat(fr: SeatFrame, id: string): string {
  if (fr.kind === 'mirror') return swapId(id)
  if (fr.kind === 'identity') return id
  return id === fr.worldId ? NET_ME : id
}

/** Id in the seat's view → world id. */
export function idFromSeat(fr: SeatFrame, id: string): string {
  if (fr.kind === 'mirror') return swapId(id)
  if (fr.kind === 'identity') return id
  return id === NET_ME ? fr.worldId : id
}

/** Team swap (seat's team ↔ 0); its own inverse. */
export function teamForSeat(fr: SeatFrame, t: number): number {
  return t === fr.team ? 0 : t === 0 ? fr.team : t
}

/** The match as seat `seat` sees it (deep copy). Duel seat 1 = mirrorState. */
export function toSeatView(state: GameState, seat: number | string): GameState {
  const fr = seatFrame(state, seat)
  if (!fr || fr.kind === 'identity') return JSON.parse(JSON.stringify(state)) as GameState
  if (fr.kind === 'mirror') return mirrorState(state)
  const c = JSON.parse(JSON.stringify(state)) as GameState
  const P3 = (p: Vec3) => pointToSeat(fr, p)
  const D3 = (d: Vec3) => dirToSeat(fr, d)
  const id = (x: string) => idToSeat(fr, x)
  const fighters = c.fighters.map((f) => {
    const facing = D3(facingOf(f))
    const out: Fighter = {
      ...f,
      id: id(f.id),
      team: teamForSeat(fr, f.team),
      body: P3(f.body),
      hand: P3(f.hand),
      handVel: D3(f.handVel),
      facing,
      forwardZ: facing.z,
      held: f.held ? { ...f.held, beamOrigin: P3(f.held.beamOrigin), beamDir: D3(f.held.beamDir) } : null,
    }
    if (f.lateral) out.lateral = D3(f.lateral)
    if (f.anchor) out.anchor = P3(f.anchor)
    if (f.targetId) out.targetId = id(f.targetId)
    return out
  })
  // Me first, then the others clockwise from me.
  c.fighters = fighters.map((_, k) => fighters[(fr.index + k) % fighters.length])
  c.projectiles = c.projectiles.map((p) => ({
    ...p,
    ownerId: id(p.ownerId),
    targetId: id(p.targetId),
    pos: P3(p.pos),
    vel: D3(p.vel),
    ...(p.axis ? { axis: D3(p.axis) } : {}),
  }))
  c.creatures = c.creatures.map((k) => ({ ...k, ownerId: id(k.ownerId), targetId: id(k.targetId), pos: P3(k.pos) }))
  if (c.gift) c.gift = { ...c.gift, pos: P3(c.gift.pos) }
  c.windAxis = D3(state.windAxis ?? v3(1, 0, 0))
  c.winnerTeam = c.winnerTeam === null ? null : teamForSeat(fr, c.winnerTeam)
  if (c.boss) c.boss = { ...c.boss, fighterId: id(c.boss.fighterId) }
  return c
}

/** One world event as the seat sees it. */
export function eventToSeat(fr: SeatFrame, e: GameEvent): GameEvent {
  if (fr.kind === 'mirror') return mirrorEvent(e)
  if (fr.kind === 'identity') return { ...e }
  const out = { ...e } as GameEvent & Record<string, unknown>
  for (const k of ['fighterId', 'ownerId', 'targetId'] as const) {
    const v = out[k]
    if (typeof v === 'string') out[k] = idToSeat(fr, v)
  }
  if ('pos' in e) out.pos = pointToSeat(fr, e.pos)
  if (e.type === 'game-over') out.winnerTeam = e.winnerTeam === null ? null : teamForSeat(fr, e.winnerTeam)
  return out
}

/** One event in the seat's view, back in the world (e.g. a guest's predicted event). */
export function eventFromSeat(fr: SeatFrame, e: GameEvent): GameEvent {
  if (fr.kind === 'mirror') return mirrorEvent(e)
  if (fr.kind === 'identity') return { ...e }
  const out = { ...e } as GameEvent & Record<string, unknown>
  for (const k of ['fighterId', 'ownerId', 'targetId'] as const) {
    const v = out[k]
    if (typeof v === 'string') out[k] = idFromSeat(fr, v)
  }
  if ('pos' in e) out.pos = pointFromSeat(fr, e.pos)
  if (e.type === 'game-over') out.winnerTeam = e.winnerTeam === null ? null : teamForSeat(fr, e.winnerTeam)
  return out
}

/** World events worth sending, as `seat` sees them (frame-by-frame FX the phone runs itself are skipped). */
export function eventsForSeat(events: GameEvent[], state: GameState, seat: number | string): GameEvent[] {
  const fr = seatFrame(state, seat)
  const kept = events.filter((e) => e.type !== 'creature-fire')
  return fr ? kept.map((e) => eventToSeat(fr, e)) : kept
}

/** An action a seat sent (in its own view) → the same action in the world. */
export function actionFromSeat(fr: SeatFrame, x: NetAction): NetAction {
  if (fr.kind === 'mirror') return mirrorAction(x)
  if (fr.kind === 'identity') return x
  switch (x.a) {
    case 'throw':
    case 'shot':
    case 'bow':
    case 'blast':
      return { ...x, velocity: dirFromSeat(fr, x.velocity) }
    case 'slash':
      return { ...x, velocities: x.velocities.map((v) => dirFromSeat(fr, v)) }
    case 'beam':
      return { ...x, origin: pointFromSeat(fr, x.origin), dir: dirFromSeat(fr, x.dir) }
    case 'target':
      return { ...x, id: idFromSeat(fr, x.id) }
    // slam laneX and dodge dir are along the sender's own lateral axis: the same in every frame.
    default:
      return x
  }
}

/** The same action, world → the seat's view (e.g. to replay a guest's input locally in tests or tools). */
export function actionToSeat(fr: SeatFrame, x: NetAction): NetAction {
  if (fr.kind === 'mirror') return mirrorAction(x)
  if (fr.kind === 'identity') return x
  switch (x.a) {
    case 'throw':
    case 'shot':
    case 'bow':
    case 'blast':
      return { ...x, velocity: dirToSeat(fr, x.velocity) }
    case 'slash':
      return { ...x, velocities: x.velocities.map((v) => dirToSeat(fr, v)) }
    case 'beam':
      return { ...x, origin: pointToSeat(fr, x.origin), dir: dirToSeat(fr, x.dir) }
    case 'target':
      return { ...x, id: idToSeat(fr, x.id) }
    default:
      return x
  }
}

/** Host: apply an action `seat` sent in its own view. Unknown seat → nothing. */
export function applySeatAction(state: GameState, seat: number | string, x: NetAction): GameEvent[] {
  const fr = seatFrame(state, seat)
  if (!fr) return []
  return applyNetAction(state, fr.worldId, actionFromSeat(fr, x))
}

/** Host: `seat`'s hand moved (given in its own view). */
export function applySeatHand(state: GameState, seat: number | string, pos: Vec3, vel: Vec3) {
  const fr = seatFrame(state, seat)
  const f = fr ? state.fighters[fr.index] : undefined
  if (!fr || !f) return
  f.hand = pointFromSeat(fr, pos)
  f.handVel = dirFromSeat(fr, vel)
}

// ── turn-to-aim ───────────────────────────────────────────────

/**
 * Where `fighterId` is as seen from `fromId` (default 'me'): radians relative to
 * that fighter's facing, 0 = straight ahead, positive = to the LEFT (same
 * convention as three.js `rotation.y` and targeting.ts' AimView.yaw), in (-π, π].
 * Null if either is missing. For UI arrows / a radar.
 */
export function bearingOf(view: GameState, fighterId: string, fromId: string = NET_ME): number | null {
  const me = getFighter(view, fromId)
  const o = getFighter(view, fighterId)
  if (!me || !o || me === o) return null
  return wrapAngle(yawOf(sub(o.body, me.body)) - yawOf(facingOf(me)))
}

export interface PickByYawOptions {
  /** Whose view (default 'me'). */
  from?: string
  /** Half-angle (deg) of the "looking at" cone. */
  coneDeg?: number
  /** A newcomer must be this many degrees nearer the view's centre to take over (hysteresis). */
  marginDeg?: number
}

/**
 * Turn-to-aim: the phone looks `yawRad` away from my facing (same convention as
 * bearingOf). Returns the living opponent nearest the view's centre within the
 * cone; the `current` target stays until another is `marginDeg` nearer the centre
 * (and while it is inside the cone + margin). Null if nobody is in the cone.
 */
export function pickTargetByYaw(view: GameState, yawRad: number, current: string | null, opts: PickByYawOptions = {}): string | null {
  const from = opts.from ?? NET_ME
  const me = getFighter(view, from)
  if (!me || !isAlive(me)) return null
  const cone = (opts.coneDeg ?? P.targetConeDeg) * RAD
  const margin = (opts.marginDeg ?? DUEL_CONFIG.targeting.switchMarginDeg) * RAD
  const off = (o: Fighter) => Math.abs(wrapAngle((bearingOf(view, o.id, from) ?? 0) - yawRad))
  let best: Fighter | null = null
  let bestOff = Infinity
  for (const o of opponentsOf(view, me)) {
    const a = off(o)
    if (a < bestOff - 1e-9) {
      best = o
      bestOff = a
    }
  }
  const cur = current ? opponentsOf(view, me).find((o) => o.id === current) : undefined
  if (cur) {
    const a = off(cur)
    if (a <= cone + margin && bestOff > a - margin) return cur.id
  }
  return best && bestOff <= cone ? best.id : null
}

// ── the host's own view ───────────────────────────────────────
//
// The host runs the engine on ITS seat view (seat 0: the world with 'p0'
// renamed 'me' and its team swapped with 0 — no turn, since seat 0 already sits
// at z = 0 looking -z), so the battle screen's "I am 'me'" code works as-is.
// What goes on the wire is the WORLD: these helpers convert both ways.

/** World id of a fighter in the host's view ('me' → 'p0'). */
export const worldIdOfHost = (id: string): string => (id === NET_ME ? partyId(0) : id)
/** Host-view id of a world id ('p0' → 'me'). */
export const hostIdOfWorld = (id: string): string => (id === partyId(0) ? NET_ME : id)

/**
 * The host's view → the WORLD state to broadcast (deep copy). `hostTeam` is seat 0's
 * world team (FFA: 0; teams: the host's team, 0 or 1).
 */
export function hostViewToWorld(view: GameState, hostTeam: number): GameState {
  const c = JSON.parse(JSON.stringify(view)) as GameState
  const id = worldIdOfHost
  const team = (t: number) => (t === 0 ? hostTeam : t === hostTeam ? 0 : t)
  c.fighters = c.fighters.map((f) => {
    const out: Fighter = { ...f, id: id(f.id), team: team(f.team) }
    if (f.targetId) out.targetId = id(f.targetId)
    return out
  })
  c.projectiles = c.projectiles.map((p) => ({ ...p, ownerId: id(p.ownerId), targetId: id(p.targetId) }))
  c.creatures = c.creatures.map((k) => ({ ...k, ownerId: id(k.ownerId), targetId: id(k.targetId) }))
  c.winnerTeam = c.winnerTeam === null ? null : team(c.winnerTeam)
  if (c.boss) c.boss = { ...c.boss, fighterId: id(c.boss.fighterId) }
  return c
}

/** One event of the host's view, in the WORLD (ids renamed, team swapped back). */
export function hostEventToWorld(e: GameEvent, hostTeam: number): GameEvent {
  const out = { ...e } as GameEvent & Record<string, unknown>
  for (const k of ['fighterId', 'ownerId', 'targetId'] as const) {
    const v = out[k]
    if (typeof v === 'string') out[k] = worldIdOfHost(v)
  }
  if (e.type === 'game-over' && e.winnerTeam !== null) out.winnerTeam = e.winnerTeam === 0 ? hostTeam : e.winnerTeam === hostTeam ? 0 : e.winnerTeam
  return out
}

/** World events to broadcast for what just happened in the host's view (frame-by-frame FX the phones run themselves are skipped). */
export function hostEventsToWorld(events: GameEvent[], hostTeam: number): GameEvent[] {
  return events.filter((e) => e.type !== 'creature-fire').map((e) => hostEventToWorld(e, hostTeam))
}

/**
 * Host: apply an action the guest on `seat` sent (in that guest's own view) to the
 * host's view. Geometry turns like applySeatAction; ids go guest view → world →
 * host view (the guest calls the host 'p0', the host calls itself 'me').
 */
export function applyGuestAction(view: GameState, seat: number, x: NetAction): GameEvent[] {
  if (seat <= 0) return []
  const fr = seatFrame(view, seat)
  if (!fr) return []
  let a = actionFromSeat(fr, x)
  if (a.a === 'target') a = { ...a, id: hostIdOfWorld(a.id) }
  return applyNetAction(view, fr.worldId, a)
}

/** Host: the guest on `seat` moved their hand (given in their own view). */
export function applyGuestHand(view: GameState, seat: number, pos: Vec3, vel: Vec3) {
  if (seat > 0) applySeatHand(view, seat, pos, vel)
}
