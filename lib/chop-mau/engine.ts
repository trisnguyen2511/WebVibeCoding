// Chộp Màu — one phone's part in a room: it listens, keeps its copy of the board, runs its own clock.
// The host's phone also decides who is in, when a round starts and what the final score is.
// The rules themselves are in core.ts; this file is only timers and messages.

import {
  addPlayer, ALIVE_MS, BEAT_MS, COLORS, COUNTDOWN_MS, emptyBoard, finishRound, hit, HOP_TIMEOUT_MS, mergeBoard, newer, newRoom, parseMsg,
  isMember, join, removeMember, RESCUE_AFTER_MS, sameTile, setColor, setSettings, SETTLE_MS, skip, startRound, toLobby,
  type Board, type Msg, type RoomState, type Settings, type Tile,
} from './core'
import type { Wire } from './net'

/** `over` = this phone's clock ran out and the host has not sent the final score yet. */
export type LocalPhase = 'lobby' | 'countdown' | 'play' | 'over' | 'result'
export type Gone = 'kick' | 'full' | 'closed' | 'taken'

export interface View {
  room: RoomState | null
  phase: LocalPhase
  board: Board
  /** By this phone's clock (`Engine.now`). */
  startAt: number
  endAt: number
  /** Phones heard from just now, this one included. */
  online: string[]
  live: boolean
  hostLost: boolean
  /** Joining and nobody answered for a while: probably a wrong code. */
  notFound: boolean
  /** This phone is out of the room, and why. */
  gone: Gone | null
}

export interface EngineOptions {
  code: string
  me: string
  name: string
  host: boolean
  /** A spare phone: on the table, with no colour of its own. */
  extra?: boolean
  wire: Wire
  /** The host's room from before a reload. */
  saved?: RoomState | null
  onSave?: (room: RoomState) => void
  now?: () => number
  rnd?: () => number
}

const TICK_MS = 200
/** A new host listens this long first: if someone already runs a room with this code, it takes another. */
const CLAIM_MS = 1200
const HOST_LOST_MS = 6000
const NOT_FOUND_MS = 6000

export class Engine {
  readonly me: string
  readonly host: boolean
  readonly code: string
  readonly now: () => number
  private name: string
  private extra: boolean
  private wire: Wire
  private rnd: () => number
  private onSave: (room: RoomState) => void
  private room: RoomState | null = null
  private board: Board = emptyBoard()
  /** The round the clocks below are set for. */
  private armed = -1
  private startAt = 0
  private endAt = 0
  private seen = new Map<string, number>()
  /** When each colour last moved, by this phone's clock. */
  private moved: number[] = COLORS.map(() => 0)
  private hostId: string | null = null
  private lastHost = 0
  private born: number
  private claimUntil = 0
  private live = false
  private gone: Gone | null = null
  private banned = new Set<string>()
  private leaving = new Set<string>()
  private lastBeat = 0
  private jitter: number
  private timer: ReturnType<typeof setInterval> | null = null
  private listeners = new Set<() => void>()
  private view: View
  private key = ''

  constructor(o: EngineOptions) {
    this.me = o.me
    this.host = o.host
    this.code = o.code
    this.name = o.name
    this.extra = !o.host && o.extra === true
    this.wire = o.wire
    this.now = o.now ?? (() => performance.now())
    this.rnd = o.rnd ?? Math.random
    this.onSave = o.onSave ?? (() => undefined)
    this.born = this.now()
    this.jitter = this.rnd() * 1500
    if (o.host) {
      const saved = o.saved && o.saved.host === o.me ? o.saved : null
      // A round cannot be picked up after a reload: its clocks are gone.
      this.room = saved ? addPlayer(toLobby(saved), o.me, o.name) : newRoom(o.me, o.name)
      this.hostId = o.me
      this.claimUntil = saved ? 0 : this.born + CLAIM_MS
    }
    this.view = this.snapshot()
    this.wire.onMessage((p) => this.receive(p))
    this.wire.onLive((live) => {
      this.live = live
      this.emit()
    })
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  // ── For the screen ──────────────────────────────────────────

  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => { this.listeners.delete(cb) }
  }

  getView = () => this.view

  /** A finger on a colour on this phone. Returns the points it made (0 = nothing happened). */
  tap(color: number): number {
    if (this.phase() !== 'play' || !this.room) return 0
    const t = this.board[color]
    if (!t || t.at !== this.me) return 0
    const next = hit(this.board, color, this.phones(), this.me, this.rnd, this.room.settings.x2)
    if (!next) return 0
    this.move(color, next)
    return next.s - t.s
  }

  /** This phone changes its mind: a player's phone, or a spare one. The host decides when it hears of it. */
  setExtra(extra: boolean) {
    if (this.host || this.extra === extra) return
    this.extra = extra
    this.beat()
  }

  start(): boolean {
    if (!this.host || !this.room || this.now() < this.claimUntil) return false
    const t = this.now()
    const room = this.withoutLeavers(this.room)
    const next = startRound(room.phase === 'lobby' ? room : toLobby(room), this.online(), this.rnd)
    if (next.phase !== 'countdown') return false
    this.room = next
    this.board = next.board
    this.arm(next.round, t + COUNTDOWN_MS, next.settings.seconds)
    this.push()
    return true
  }

  /** The host calls the round off, or goes back to the waiting room after the score. */
  toLobby() {
    if (!this.host || !this.room) return
    const room = this.withoutLeavers(toLobby(this.room))
    this.room = room
    this.board = room.board
    this.push()
  }

  /** Phones that said goodbye mid-round leave the list once their colour is off the table. */
  private withoutLeavers(room: RoomState): RoomState {
    let next = room
    this.leaving.forEach((id) => { next = removeMember(next, id) })
    this.leaving.clear()
    return next
  }

  settings(patch: Partial<Settings>) {
    if (!this.host || !this.room) return
    this.room = setSettings(this.room, patch)
    this.push()
  }

  pickColor(color: number) {
    if (!this.room) return
    if (this.host) {
      this.room = setColor(this.room, this.me, color)
      this.push()
    } else this.send({ t: 'pick', from: this.me, color })
  }

  kick(id: string) {
    if (!this.host || !this.room || id === this.me) return
    this.banned.add(id)
    this.room = removeMember(this.room, id)
    this.send({ t: 'kick', from: this.me, to: id, why: 'kick' })
    this.push()
  }

  /** Leaving on purpose. A host that leaves closes the room. */
  leave() {
    this.send(this.host ? { t: 'closed', from: this.me } : { t: 'bye', from: this.me })
    this.dispose()
  }

  dispose() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.listeners.clear()
    // Give the goodbye a moment to go out.
    const wire = this.wire
    setTimeout(() => wire.close(), 150)
  }

  // ── Clock ───────────────────────────────────────────────────

  private phase(): LocalPhase {
    const r = this.room
    if (!r || r.phase === 'lobby') return 'lobby'
    if (r.phase === 'result') return 'result'
    const t = this.now()
    return t < this.startAt ? 'countdown' : t < this.endAt ? 'play' : 'over'
  }

  private arm(round: number, startAt: number, seconds: number) {
    this.armed = round
    this.startAt = startAt
    this.endAt = startAt + seconds * 1000
    // Nothing times out before the colours are even on screen.
    this.moved = COLORS.map(() => Math.max(startAt, this.now()))
  }

  private alive = (id: string) => id === this.me || this.now() - (this.seen.get(id) ?? -Infinity) < ALIVE_MS
  private online = () => [...(this.room?.players ?? []), ...(this.room?.extras ?? [])].map((m) => m.id).filter(this.alive)
  /** Phones a colour can jump to right now. */
  private phones = () => (this.room?.seats ?? []).filter(this.alive)

  private tick() {
    if (this.gone) return
    const t = this.now()
    if (this.host && t < this.claimUntil) return
    const r = this.room
    if (this.host && r) {
      if (r.phase === 'countdown' && t >= this.startAt) {
        this.room = { ...r, phase: 'play' }
        this.push()
      } else if (r.phase === 'play' && t >= this.endAt + SETTLE_MS) {
        this.room = this.withoutLeavers(finishRound(r, this.board))
        this.push()
      }
    }
    if (this.phase() === 'play') {
      this.board.forEach((tile, c) => {
        if (!tile) return
        const idle = t - this.moved[c]
        if (tile.at === this.me) {
          if (idle >= HOP_TIMEOUT_MS) this.relocate(c, this.me)
        } else if (!this.alive(tile.at) && idle >= RESCUE_AFTER_MS + this.jitter) this.relocate(c, tile.at)
      })
    }
    if (t - this.lastBeat >= BEAT_MS) this.beat()
    this.emitIfChanged()
  }

  private relocate(color: number, from: string) {
    const next = skip(this.board, color, this.phones(), from, this.rnd)
    if (next) this.move(color, next)
  }

  /** This phone moves a colour on and tells the others. */
  private move(color: number, tile: Tile) {
    this.board = this.board.map((t, c) => (c === color ? tile : t))
    this.moved[color] = this.now()
    this.send({ t: 'hit', from: this.me, r: this.armed, c: color, tile })
    this.emit()
  }

  // ── Messages ────────────────────────────────────────────────

  private send(msg: Msg) {
    this.wire.send(msg)
  }

  private beat() {
    const t = this.now()
    this.lastBeat = t
    if (this.host) {
      if (!this.room) return
      const p = this.room.phase
      const msLeft = Math.round(Math.max(0, p === 'countdown' ? this.startAt - t : p === 'play' ? this.endAt - t : 0))
      this.send({ t: 'room', from: this.me, room: { ...this.room, msLeft, board: this.board } })
      return
    }
    const playing = this.phase() === 'play' || this.phase() === 'over'
    this.send({ t: 'beat', from: this.me, name: this.name, extra: this.extra, r: Math.max(0, this.armed), board: playing ? this.board : null })
  }

  /** The host changed the room: save it, say it now, show it. */
  private push() {
    if (this.room) this.onSave(this.room)
    this.beat()
    this.emit()
  }

  private apply(color: number, tile: Tile) {
    const cur = this.board[color]
    if (!cur) return
    const win = newer(cur, tile)
    if (sameTile(win, cur)) return
    this.board = this.board.map((t, c) => (c === color ? win : t))
    this.moved[color] = this.now()
    this.emit()
  }

  private merge(theirs: Board) {
    const next = mergeBoard(this.board, theirs)
    let changed = false
    next.forEach((tile, c) => {
      // A colour that is not in this round stays out of it, whatever a stray message says.
      if (!this.board[c]) next[c] = null
      else if (!sameTile(tile, this.board[c])) {
        changed = true
        this.moved[c] = this.now()
      }
    })
    if (!changed) return
    this.board = next
    this.emit()
  }

  private receive(payload: unknown) {
    if (this.gone) return
    const msg = parseMsg(payload)
    if (!msg || msg.from === this.me) return
    const t = this.now()
    this.seen.set(msg.from, t)
    const inRound = (r: number) => r === this.armed && (this.phase() === 'play' || this.phase() === 'over')

    if (msg.t === 'hit') {
      if (inRound(msg.r)) this.apply(msg.c, msg.tile)
      return
    }
    if (msg.t === 'beat') {
      if (msg.board && inRound(msg.r)) this.merge(msg.board)
      if (this.host && this.room && t >= this.claimUntil && !this.banned.has(msg.from)) {
        this.leaving.delete(msg.from)
        const next = join(this.room, msg.from, msg.name, msg.extra)
        if (next !== this.room) {
          this.room = next
          this.push()
        } else if (!isMember(next, msg.from)) this.send({ t: 'kick', from: this.me, to: msg.from, why: 'full' })
      }
      return
    }
    if (msg.t === 'room') {
      if (this.host) {
        // Two rooms on one code: the one that was here first keeps it.
        if (t < this.claimUntil) this.leaveAs('taken')
        return
      }
      if (this.hostId && msg.from !== this.hostId) return
      this.hostId = msg.from
      this.lastHost = t
      this.hear(msg.room)
      return
    }
    if (msg.t === 'pick') {
      if (!this.host || !this.room) return
      const next = setColor(this.room, msg.from, msg.color)
      if (next !== this.room) {
        this.room = next
        this.push()
      }
      return
    }
    if (msg.t === 'bye') {
      this.seen.delete(msg.from)
      if (this.host && this.room) {
        // Mid-round its colour is still on the table; it goes when the round is over.
        if (this.room.phase === 'countdown' || this.room.phase === 'play') this.leaving.add(msg.from)
        else {
          this.room = removeMember(this.room, msg.from)
          this.push()
        }
      }
      this.emitIfChanged()
      return
    }
    if (msg.t === 'kick') {
      if (!this.host && msg.to === this.me && (!this.hostId || msg.from === this.hostId)) this.leaveAs(msg.why)
      return
    }
    if (msg.t === 'closed') {
      if (!this.host && msg.from === this.hostId) this.leaveAs('closed')
    }
  }

  /** The host's word on the room reached this phone. */
  private hear(r: RoomState) {
    const t = this.now()
    this.room = r
    if (r.phase === 'lobby') {
      this.board = emptyBoard()
      this.armed = -1
    } else if (r.phase === 'result') {
      this.board = r.board
      this.armed = r.round
    } else if (this.armed !== r.round) {
      this.board = r.board
      const startAt = r.phase === 'countdown' ? t + r.msLeft : t + r.msLeft - r.settings.seconds * 1000
      this.arm(r.round, startAt, r.settings.seconds)
    } else {
      // A message can only be late, never early: the earliest reading of the clock is the closest to the host's.
      const startAt = r.phase === 'countdown' ? t + r.msLeft : t + r.msLeft - r.settings.seconds * 1000
      if (startAt < this.startAt) {
        this.endAt -= this.startAt - startAt
        this.startAt = startAt
      }
      if (r.phase === 'play') this.merge(r.board)
    }
    this.emit()
  }

  private leaveAs(why: Gone) {
    this.gone = why
    this.emit()
  }

  // ── Telling the screen ──────────────────────────────────────

  private snapshot(): View {
    const t = this.now()
    return {
      room: this.room,
      phase: this.phase(),
      board: this.board,
      startAt: this.startAt,
      endAt: this.endAt,
      online: this.online(),
      live: this.live,
      hostLost: !this.host && !!this.room && t - this.lastHost > HOST_LOST_MS,
      notFound: !this.host && !this.room && t - this.born > NOT_FOUND_MS,
      gone: this.gone,
    }
  }

  private emit() {
    this.view = this.snapshot()
    const v = this.view
    this.key = `${v.phase}|${v.online.join()}|${v.hostLost}|${v.notFound}`
    this.listeners.forEach((cb) => cb())
  }

  /** The clock alone can change what the screen shows (a phase, who is here). */
  private emitIfChanged() {
    const v = this.snapshot()
    if (`${v.phase}|${v.online.join()}|${v.hostLost}|${v.notFound}` !== this.key) this.emit()
  }
}
