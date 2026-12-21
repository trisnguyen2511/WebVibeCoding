// Realtime ink (pure, no DOM): optionally see what the other players are
// drawing, while they draw. Lossy and small on purpose — a few quantised points
// every ~66 ms (direct link) / ~250 ms (relay); a lost chunk just leaves a gap
// in the remote stroke, and the whole drawing is cleared when its owner casts.
//
// Coordinates are the drawing card's own 0..1 square (x right, y down), the same
// for every phone — no seat frame involved.
//
//   drawer:   sender = newInkSender(); each frame: { msg, sender } = inkChunk(sender, stroke, now, everyMs, penUp)
//             on cast / fizzle / clear: { msg, sender } = inkClear(sender)
//   host:     forwards a guest's `ink` to the other guests that want it (adds `from` = sender's seat)
//   receiver: board = mergeInk(board, decodeInk(raw), now) per remote seat; draw inkPolylines(board, now)

import { DUEL_CONFIG } from './config'

const I = DUEL_CONFIG.ink

/** A point on the drawing card, 0..1 each way. */
export type InkPoint = [number, number]

export interface InkMessage {
  t: 'ink'
  /** Sender's seat — set by the host when it forwards; a guest leaves it out (the host knows who sent it). */
  from?: number
  /** Stroke id (wraps at DUEL_CONFIG.ink.idWrap). A new id = a new pen-down stroke. */
  s: number
  /** Chunk number within the stroke (0, 1, …): the receiver can tell a lost or late chunk. */
  c: number
  /** Points flattened as x0, y0, x1, y1, … — integers 0..DUEL_CONFIG.ink.quant. Each chunk after the first repeats the previous chunk's last point. */
  p: number[]
  /** The pen went up: this stroke is finished. */
  done?: boolean
  /** The drawing is over (cast, fizzled, wiped): forget every stroke of this player. */
  clear?: boolean
}

// ── encode ────────────────────────────────────────────────────

const q = (v: number) => Math.round(Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)) * I.quant)

/** Thin `pts` evenly to at most `max` points, keeping the first and the last. */
export function thinInk(pts: InkPoint[], max: number = I.maxPoints): InkPoint[] {
  if (pts.length <= max) return pts
  if (max < 2) return pts.slice(-1)
  const out: InkPoint[] = []
  for (let i = 0; i < max; i++) out.push(pts[Math.round((i * (pts.length - 1)) / (max - 1))])
  return out
}

/** One ink message for these points (quantised, thinned to the size cap). */
export function encodeInk(points: InkPoint[], stroke: number, chunk: number, done = false): InkMessage {
  const p: number[] = []
  for (const [x, y] of thinInk(points)) p.push(q(x), q(y))
  return { t: 'ink', s: stroke, c: chunk, p, ...(done ? { done: true } : {}) }
}

/** The drawer's side: which stroke it is on and how much of it has gone out. */
export interface InkSender {
  stroke: number
  chunk: number
  /** Points of the current stroke already sent. */
  sent: number
  lastAt: number
}

export function newInkSender(): InkSender {
  return { stroke: 0, chunk: 0, sent: 0, lastAt: -Infinity }
}

/**
 * Called every frame while drawing with the WHOLE current stroke (0..1 points).
 * Returns a message when it is time to flush new points (every `everyMs`, or
 * right away when the pen goes up — `done`), else null. Pure: use the returned sender.
 */
export function inkChunk(sender: InkSender, stroke: InkPoint[], now: number, everyMs: number, done = false): { msg: InkMessage | null; sender: InkSender } {
  const fresh = stroke.length - sender.sent
  if (!done && (fresh <= 0 || now - sender.lastAt < everyMs)) return { msg: null, sender }
  if (done && fresh <= 0 && sender.chunk === 0) return { msg: null, sender: { ...sender, sent: 0 } }
  // Repeat the last point already sent so the remote line joins up.
  const from = Math.max(0, sender.sent - 1)
  const msg = encodeInk(stroke.slice(from), sender.stroke, sender.chunk, done)
  const next: InkSender = done
    ? { stroke: (sender.stroke + 1) % I.idWrap, chunk: 0, sent: 0, lastAt: now }
    : { stroke: sender.stroke, chunk: sender.chunk + 1, sent: stroke.length, lastAt: now }
  return { msg, sender: next }
}

/** The drawing is over (cast / fizzle / wiped): tell the others to drop it, and start a fresh stroke id. */
export function inkClear(sender: InkSender): { msg: InkMessage; sender: InkSender } {
  return {
    msg: { t: 'ink', s: sender.stroke, c: 0, p: [], clear: true },
    sender: { stroke: (sender.stroke + 1) % I.idWrap, chunk: 0, sent: 0, lastAt: sender.lastAt },
  }
}

/** Host: the copy of a guest's ink it forwards to the others. */
export function forwardInk(msg: InkMessage, fromSeat: number): InkMessage {
  return { ...msg, from: fromSeat }
}

// ── decode ────────────────────────────────────────────────────

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

/** Validate an ink message off the wire (anything odd → null; never throws). */
export function decodeInk(v: unknown): InkMessage | null {
  if (!v || typeof v !== 'object') return null
  const m = v as Record<string, unknown>
  if (m.t !== 'ink' || !isInt(m.s, 0, I.idWrap - 1) || !isInt(m.c, 0, 1e6) || !Array.isArray(m.p)) return null
  const p = m.p as unknown[]
  if (p.length % 2 !== 0 || p.length > I.maxPoints * 2 || !p.every((x) => isInt(x, 0, I.quant))) return null
  if (m.from !== undefined && !isInt(m.from, 0, DUEL_CONFIG.party.maxPlayers - 1)) return null
  return {
    t: 'ink',
    s: m.s,
    c: m.c,
    p: p as number[],
    ...(m.from !== undefined ? { from: m.from as number } : {}),
    ...(m.done === true ? { done: true } : {}),
    ...(m.clear === true ? { clear: true } : {}),
  }
}

/** The points of a message, back in 0..1. */
export function inkPoints(msg: InkMessage): InkPoint[] {
  const out: InkPoint[] = []
  for (let i = 0; i + 1 < msg.p.length; i += 2) out.push([msg.p[i] / I.quant, msg.p[i + 1] / I.quant])
  return out
}

// ── one remote player's board ─────────────────────────────────

export interface InkStroke {
  id: number
  /** Chunks received so far, sorted by chunk number (duplicates dropped). */
  chunks: { c: number; pts: InkPoint[] }[]
  done: boolean
  /** Game/clock time of the last update (for fading). */
  at: number
}

export interface InkBoard {
  strokes: InkStroke[]
}

export const emptyInkBoard = (): InkBoard => ({ strokes: [] })

/** Add a message to one remote player's board (pure: returns a new board). */
export function mergeInk(board: InkBoard, msg: InkMessage | null, now: number): InkBoard {
  if (!msg) return board
  if (msg.clear) return emptyInkBoard()
  const pts = inkPoints(msg)
  const existing = board.strokes.find((s) => s.id === msg.s)
  let strokes: InkStroke[]
  if (existing) {
    const dup = existing.chunks.some((k) => k.c === msg.c)
    const chunks = dup ? existing.chunks : [...existing.chunks, { c: msg.c, pts }].sort((a, b) => a.c - b.c)
    strokes = board.strokes.map((s) => (s === existing ? { ...s, chunks, done: s.done || !!msg.done, at: now } : s))
  } else {
    strokes = [...board.strokes, { id: msg.s, chunks: [{ c: msg.c, pts }], done: !!msg.done, at: now }]
  }
  return { strokes: strokes.slice(-I.maxStrokes) }
}

/** Drop strokes that finished fading. */
export function pruneInk(board: InkBoard, now: number): InkBoard {
  const strokes = board.strokes.filter((s) => now - s.at < I.fadeMs)
  return strokes.length === board.strokes.length ? board : { strokes }
}

/**
 * What to draw: one polyline per unbroken run of chunks (a lost chunk splits
 * the stroke), with an opacity that fades out over DUEL_CONFIG.ink.fadeMs.
 */
export function inkPolylines(board: InkBoard, now: number): { points: InkPoint[]; alpha: number }[] {
  const out: { points: InkPoint[]; alpha: number }[] = []
  for (const s of board.strokes) {
    const alpha = Math.max(0, Math.min(1, 1 - (now - s.at) / I.fadeMs))
    if (alpha <= 0) continue
    let line: InkPoint[] = []
    let prev = -2
    for (const k of s.chunks) {
      if (k.c === prev + 1 && line.length) line.push(...k.pts.slice(1))
      else {
        if (line.length) out.push({ points: line, alpha })
        line = [...k.pts]
      }
      prev = k.c
    }
    if (line.length) out.push({ points: line, alpha })
  }
  return out
}

/** How often a drawer flushes ink on this kind of link. */
export function inkFlushMs(link: 'direct' | 'relay'): number {
  return I.sendEveryMs[link]
}

/** Host: which guest seats get `fromSeat`'s ink — those who switched it on, never the drawer itself. */
export function inkRecipients(wantsInk: Record<number, boolean>, fromSeat: number): number[] {
  return Object.entries(wantsInk)
    .filter(([seat, on]) => on && Number(seat) !== fromSeat)
    .map(([seat]) => Number(seat))
    .sort((a, b) => a - b)
}
