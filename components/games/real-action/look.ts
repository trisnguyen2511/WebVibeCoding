// Real Action — what both versions of the TV picture share: who has which colours, how the screen is divided, and where
// the camera looks at what moment. Everything is laid out on a screen 1080 units high, as wide as it happens to be.
import { fishOf, LINES } from '@/lib/games/real-action/fishing'
import { ropeAt } from '@/lib/games/real-action/rope'
import { CATCH } from '@/lib/games/real-action/fruit'
import { orderAt } from '@/lib/games/real-action/orders'
import { shownAt } from '@/lib/games/real-action/dance'
import { BALL } from '@/lib/games/real-action/sumo'
import { REACH } from '@/lib/games/real-action/raft'
import { hanging } from '@/lib/games/real-action/pots'
import { SKY_H, SKY_W } from '@/lib/games/real-action/birds'
import type { Player, Show } from '@/lib/games/real-action/show'

export interface View { w: number; h: number }
export interface Box { x: number; y: number; w: number; h: number }

/** A way to draw the show. `draw` is called every frame and only reads. */
export interface Stage {
  draw(show: Show, now: number): void
  resize(): void
  close(): void
}

/** A canvas that covers `host`. */
export function sheet(host: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;display:block'
  host.appendChild(canvas)
  return canvas
}

/** The sheet everything is drawn on, as the pages around the picture show it. */
export const PAGE = '#FFFFFF'
export const DOTS = 'radial-gradient(circle, rgba(31,26,32,0.2) 1.3px, transparent 1.8px)'

export interface FaceLook { name: string; main: string; /** Belly and lanes. */ soft: string; /** Walls and phones. */ back: string; floor: string }
/** Picture colours of the Mochi, in the order of `ANIMALS`; the app around the game keeps its own palette. */
export const FACES: readonly FaceLook[] = [
  { name: 'Mèo Mây', main: '#A9D6F2', soft: '#E4F4FD', back: '#D5ECF9', floor: '#B9DCF0' },
  { name: 'Cáo Cam', main: '#FFB184', soft: '#FFF0E0', back: '#FFE3CF', floor: '#FFD0B0' },
  { name: 'Ếch Sen', main: '#A6DB98', soft: '#E6F7DC', back: '#DBF1CF', floor: '#C0E4B0' },
  { name: 'Heo Dâu', main: '#FFB4C8', soft: '#FFE7EE', back: '#FFDCE6', floor: '#FFC6D5' },
  { name: 'Thỏ Cụp', main: '#C9B6F2', soft: '#F0EAFF', back: '#E6DDFB', floor: '#D3C5F4' },
  { name: 'Gấu Trúc', main: '#FFFDF8', soft: '#5E6480', back: '#DDE3EC', floor: '#C6CFDD' },
  { name: 'Gà Trứng', main: '#FFDD73', soft: '#FFF5CF', back: '#FFF0BF', floor: '#FFE08E' },
  { name: 'Khỉ Nâu', main: '#CF9F78', soft: '#FBE6CD', back: '#F1DFCB', floor: '#E2C7A8' },
]
/** Panda black is for ears and belts; its lane is pale like the others. */
export const laneOf = (face: number) => (face === 5 ? '#DADDE8' : FACES[face].soft)
/** From picture units, where an animal is 440 high, to the 230 of a Mochi. */
export const MOCHI = 1.55

/** From the first layer wound to the last: pink means that the roll is nearly empty. */
export const PAPER = [
  { upTo: 0.45, colour: '#FFFFFF' },
  { upTo: 0.78, colour: '#A9D6F2' },
  { upTo: 1, colour: '#FFB4C8' },
] as const
export const layer = (amount: number) => PAPER.find((p) => amount <= p.upTo) ?? PAPER[2]

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }
/** Shoots a little past the end and comes back. */
export const pop = (x: number) => { const t = clamp(x) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t }

/** A phone held upright as the TV. */
export const isTall = ({ w, h }: View) => h > w * 1.15
/** Pixels per drawing unit for a screen of this size. */
export const unitOf = (w: number, h: number) => (isTall({ w, h }) ? w / 1000 : Math.min(h / 1080, w / 1440))

export function panels(n: number, view: View): Box[] {
  const { w, h } = view
  if (n <= 3 && isTall(view)) return Array.from({ length: n }, (_, i) => ({ x: 0, y: (h / n) * i, w, h: h / n }))
  if (n <= 3) return Array.from({ length: n }, (_, i) => ({ x: (w / n) * i, y: 0, w: w / n, h }))
  return Array.from({ length: n }, (_, i) => ({ x: (w / 2) * (i % 2), y: (h / 2) * Math.floor(i / 2), w: w / 2, h: h / 2 }))
}

/** Where everybody stands while waiting, and when the points are read out. */
export function row(show: Show, view: View): { p: Player; x: number; y: number; scale: number }[] {
  const { w, h } = view
  const tall = isTall(view)
  const people = show.phase === 'board' ? show.racers : show.players
  const lobby = show.phase === 'lobby'
  const left = lobby && !tall ? w * 0.43 : w * 0.06
  const wide = (lobby && !tall ? w * 0.97 : w * 0.94) - left
  const room = wide / Math.max(people.length, lobby ? 2 : 1)
  // Upright: in the lobby below the code, at the end between the title and the list.
  const scale = Math.min(lobby ? 1.1 : 0.95, room / 350, tall ? (lobby ? h * 0.36 - 150 : h * 0.5 - 330) / 560 : 9)
  const shift = (wide - room * people.length) / 2
  return people.map((p, i) => ({ p, x: left + shift + room * (i + 0.5), y: groundOf(show, view), scale }))
}

/** At the end everybody stands on cake, the best on the highest tier. */
export const tier = (p: Player, scale: number) => [170, 115, 72, 34][Math.min(4, Math.max(1, p.rank)) - 1] * scale

/** The height on the screen at which everybody stands. */
export const groundOf = (show: Show, view: View) => (!isTall(view) ? view.h * 0.8 : show.phase === 'lobby' ? view.h - 140 : view.h * 0.5)

/** From the sky of `birds.ts` to the screen. */
export function skyBox(view: View) {
  const { w, h } = view
  // Upright the same sky lies on its side: just as much room for every bird.
  if (isTall(view)) {
    const top = 260, bottom = 400
    const unit = Math.min((w - 40) / SKY_H, (h - top - bottom) / SKY_W)
    const x0 = (w - unit * SKY_H) / 2, y0 = top + (h - top - bottom - unit * SKY_W) / 2
    return { unit, at: (x: number, y: number) => ({ x: x0 + y * unit, y: y0 + x * unit }) }
  }
  const top = 150, bottom = 200
  const unit = Math.min((w - 60) / SKY_W, (h - top - bottom) / SKY_H)
  const x0 = (w - unit * SKY_W) / 2, y0 = top + (h - top - bottom - unit * SKY_H) / 2
  return { unit, at: (x: number, y: number) => ({ x: x0 + x * unit, y: y0 + y * unit }) }
}

// ── Quấn Giấy ─────────────────────────────────────────────────

/** wide: the whole animal · roll: closer · box: only the paper left, so nobody knows who leads · measure: the ruler · result */
export type Shot = 'wide' | 'roll' | 'box' | 'measure' | 'result'

/** Moments after the whistle, in seconds. */
export const WHISTLE = { ruler: 1.6, touch: 2.5, number: 2.7, known: 4.7, result: 5.1 }

export const amountOf = (p: Player, show: Show) => clamp(p.shown / show.goal)

export function shotOf(p: Player, show: Show, now: number): Shot {
  if (show.phase === 'reveal') {
    const t = (now - show.since) / 1000
    return t < WHISTLE.ruler ? 'box' : t < WHISTLE.result ? 'measure' : 'result'
  }
  if (show.phase !== 'play') return 'wide'
  const a = amountOf(p, show)
  return a > 0.7 ? 'box' : a > 0.28 ? 'roll' : 'wide'
}

/** The arms keep turning in the same rhythm as the count, and never stop dead. */
export const armAngle = (p: Player) => p.shown * Math.PI * 2

/** What the ruler says, 0–1 of the final number. */
export const measured = (show: Show, now: number) => ease(((now - show.since) / 1000 - WHISTLE.number) / (WHISTLE.known - WHISTLE.number - 0.3))

export type Mood = 'calm' | 'busy' | 'happy' | 'sad'
export function moodOf(p: Player, show: Show, now: number): Mood {
  const known = show.phase === 'board' || (show.phase === 'reveal' && (show.game === 'den-do' || show.game === 'huc-vang' || show.together || show.game === 'thuyen-rong' || show.game === 'bong-chuyen' || show.game === 'da-bong' || show.game === 'ru-ngu' || show.game === 'nem-vong' || show.game === 'bung-pho' || show.game === 'di-day' || show.game === 'chuyen-bom' || show.game === 'go-trong' || show.game === 'mochi-bao' || show.game === 'nhay-day' || show.game === 'cau-ca' || show.game === 'keo-co' || show.game === 'hung-qua' ? now - show.since > RUN_KNOWN_MS : show.game === 'quan-giay' && now - show.since > WHISTLE.result * 1000))
  if (known) return p.rank === 1 ? 'happy' : 'sad'
  return show.phase === 'play' && p.speed > 1.2 ? 'busy' : 'calm'
}

/** 0…1…0 while somebody jumps for fun. */
const HOP_MS = 520
export const hopOf = (p: Player, now: number) => (p.hopAt && now - p.hopAt < HOP_MS ? Math.sin(((now - p.hopAt) / HOP_MS) * Math.PI) : 0)

// ── Đèn Xanh Đèn Đỏ ───────────────────────────────────────────

/** After the end, until the ranks are shown. */
export const RUN_KNOWN_MS = 900
/** How long the animal is sorry for having been caught. */
export const OOPS_MS = 1000
export const oops = (p: Player, show: Show, now: number) => show.phase === 'play' && p.caughtAt > 0 && now - p.caughtAt < OOPS_MS
/** Colours of the air, for each light. */
export const AIR = { xanh: '#CDEBFA', vang: '#FFE7A3', do: '#FFC9BF' } as const

/** Where a runner's feet are, and how large the animal is. */
export interface Spot { x: number; y: number; scale: number }
export function road(n: number, view: View) {
  const { w, h } = view
  const top = isTall(view) ? h * 0.3 : h * 0.4, bottom = h - 30
  const each = (bottom - top) / n
  const scale = Math.min(0.8, (each * 1.3) / 440)
  const from = 90 + 130 * scale, to = w - 130 - 110 * scale
  return { top, bottom, each, finish: to + 110 * scale, spot: (i: number, done: number): Spot => ({ x: from + (to - from) * clamp(done), y: top + each * (i + 0.86), scale }) }
}

/** People who asked their device for less movement get no shaking. */
let still: boolean | null = null
export const calmly = () => (still ??= window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

// ── Đập Niêu ──────────────────────────────────────────────────

/** Each player with a rope of their own. Feet on `y`; what hangs there is at `item`. */
export function fair(n: number, view: View) {
  const { w, h } = view
  const scale = Math.min(1, w / n / 440, (h * 0.78) / 760), ground = isTall(view) ? h * 0.72 : h * 0.9
  return { ground, scale, spot: (i: number) => { const x = (w / n) * (i + 0.5) - 60 * scale; return { x, y: ground, scale, item: { x: x + 200 * scale, y: ground - 470 * scale } } } }
}
/** What this player sees on the rope: after the blow nothing new comes. */
export function onRope(p: Player, show: Show): { kind: 'bee' | 'pot'; age: number; broken: number } | null {
  const ms = show.passed
  if (show.phase === 'try') return { kind: 'pot', age: 999, broken: -1 }
  if (show.phase !== 'play' && show.phase !== 'reveal') return null
  const it = hanging(show.cue, p.ms !== null ? Math.min(ms, p.ms) : ms)
  return it && { kind: it.kind, age: ms - it.at, broken: p.ms !== null && ms >= p.ms && p.blow !== 'early' ? ms - p.ms : -1 }
}
/** The arm with the stick: 0 held back, 1 all the way through. */
export const blowOf = (p: Player, show: Show, now: number) => {
  if (show.phase === 'try') return p.shown % 1 > 0.05 ? p.shown % 1 : 0
  if (p.ms === null || (show.phase !== 'play' && show.phase !== 'reveal')) return 0
  const t = (now - show.startAt - p.ms) / 130
  return t < 1 ? clamp(t) : 1 - ease((t - 4) / 4)
}

// ── Câu Cá ────────────────────────────────────────────────────

/** A pier across the picture, everybody with their own piece of water below. */
export function pond(n: number, view: View) {
  const { w, h } = view, tall = isTall(view)
  const pier = h * (tall ? 0.46 : 0.55), water = pier + 34, scale = Math.min(0.82, w / n / 470)
  return { pier, water, scale, spot: (i: number) => { const x = (w / n) * (i + 0.5) - 95 * scale; return { x, y: pier, tip: { x: x + 265 * scale, y: pier - 330 * scale }, float: { x: x + 285 * scale, y: water + (h - water) * 0.22 } } } }
}
export const lineOf = (p: Player) => LINES[p.count] ?? 'wait'
/** The fish this line is about, or the one that has just come up. */
export const fishOn = (p: Player, show: Show) => fishOf(show.luck, show.size, Math.max(0, Math.floor(p.turns) - (lineOf(p) === 'land' ? 1 : 0)))
export const sizeOfFish = (turns: number) => 0.62 + turns * 0.085

// ── Rót Trà ───────────────────────────────────────────────────

/** Everybody on the table next to a glass. Feet on `y`; the glass stands on `foot`, and the spout is always over its middle. */
export const GLASS = { w: 158, h: 270 }
export function teaTable(n: number, view: View) {
  const { w, h } = view, top = h * (isTall(view) ? 0.74 : 0.8), scale = Math.min(0.95, w / n / 510, (top - 190) / 560)
  return { top, scale, spot: (i: number) => { const c = (w / n) * (i + 0.5), x = c + 125 * scale, foot = top + 34 * scale; return { c, x: c - 125 * scale, y: top + 8 * scale, glass: { x, foot }, spout: { x: x - 14 * scale, y: foot - (GLASS.h + 112) * scale } } } }
}
/** Height over the foot of the glass, of a level in percent. */
export const fillOf = (level: number) => 16 + (Math.min(104, level) / 100) * (GLASS.h - 34)

// ── Kéo Co ────────────────────────────────────────────────────

/** Mud in the middle, a side on either hand: whoever is pulled through it has lost. `shift`: how far the rope has gone to the right. */
export function field(show: Show, view: View) {
  const { w, h } = view, ground = h * (isTall(view) ? 0.62 : 0.8), most = Math.max(...[0, 1].map((s) => show.racers.filter((p) => p.side === s).length)), scale = Math.min(0.86, w / (760 + most * 600)), way = 215 * scale, mid = w / 2
  const shift = show.phase === 'try' ? 0 : ropeAt(show.racers.map((p) => ({ side: p.side, turns: p.shown }))) * way
  return { ground, scale, mid, way, shift, spot: (p: Player) => { const nth = show.racers.filter((q) => q.side === p.side).indexOf(p), out = p.side ? 1 : -1; return { out, nth, x: mid + shift + out * (285 + nth * 300) * scale, y: ground + nth * 16 * scale } } }
}

// ── Mochi Bảo ─────────────────────────────────────────────────

/** Mochi on a box, its words beside it or above it, and everybody in front. */
export function court(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), ground = h * (tall ? 0.84 : 0.9), scale = Math.min(0.66, w / n / 470, (h * 0.4) / 440)
  return {
    ground, scale, wide: w / n, lane: (i: number) => (w / n) * (i + 0.5),
    boss: tall ? { x: w / 2, y: h * 0.47, k: 0.82 } : { x: w * 0.15, y: h * 0.46, k: 0.78 },
    words: tall ? { x: 50, y: 120, w: w - 100, h: 330 } : { x: w * 0.28, y: 70, w: w * 0.68, h: 330 },
  }
}
/** Mochi is whichever animal nobody plays. */
export const bossOf = (show: Show) => { for (let f = FACES.length - 1; f > 0; f--) if (!show.players.some((p) => p.face === f)) return f; return 0 }
/** Nhớ Điệu: the move Mochi shows right now, and how long already. */
export const danceStep = (show: Show) => { const i = show.phase === 'play' ? shownAt(show.dance, show.passed) : -1; return i < 0 ? null : { i, move: show.dance.moves[i], age: show.passed - show.dance.at[i], time: show.dance.shown } }
export const orderOf = (show: Show) => { const n = show.phase === 'play' ? orderAt(show.orders, show.passed) : -1; return n < 0 ? null : { ...show.orders[n], n, age: show.passed - show.orders[n].at } }

// ── Nhảy Dây ──────────────────────────────────────────────────

/** Two turn the rope at the edges, everybody else is in the middle. */
export function yard(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), ground = h * (tall ? 0.72 : 0.83), edge = w * (tall ? 0.1 : 0.085), room = (w - edge * 2 - (tall ? 130 : 250)) / n, scale = Math.min(0.72, room / 330)
  return { ground, scale, room, from: edge, to: w - edge, lane: (i: number) => w / 2 + (i - (n - 1) / 2) * room, turner: tall ? 0.42 : 0.66, above: Math.min(h * 0.5, 330 * scale * MOCHI + 90) }
}
// ── Đi Dây ────────────────────────────────────────────────────

/** A wire for everybody, one above the other, from cliff to cliff. */
export function wires(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), top = h * (tall ? 0.24 : 0.25), bottom = h - (tall ? 130 : 70), each = (bottom - top) / n, scale = Math.min(0.72, each / 400), cliff = w * (tall ? 0.13 : 0.1)
  const from = cliff + 30 * scale, to = w - cliff - 30 * scale
  return { scale, each, cliff, from, to, top, wire: (i: number) => top + each * (i + 0.9), spot: (i: number, done: number): Spot => ({ x: from + (to - from) * clamp(done), y: top + each * (i + 0.9), scale }) }
}

// ── Bơm Bóng ──────────────────────────────────────────────────

/** Everybody beside a pump, the balloon over its mouth. `cm`: picture units to a centimetre. */
export function pumps(n: number, view: View) {
  const { w, h } = view, ground = h * (isTall(view) ? 0.74 : 0.84), scale = Math.min(1, w / n / 450, (ground - 210) / 690)
  return { ground, scale, cm: 4.3 * scale, spot: (i: number) => { const c = (w / n) * (i + 0.5); return { c, x: c - 88 * scale, y: ground, mouth: { x: c, y: ground - 268 * scale } } } }
}

// ── Chuyền Bom ────────────────────────────────────────────────

/** Everybody in a row; the bomb sits on top of whoever has it. */
export function bombers(n: number, view: View) {
  const { w, h } = view, ground = h * (isTall(view) ? 0.72 : 0.84), scale = Math.min(1.25, w / n / 410, (ground - 300) / 480)
  return { ground, scale, spot: (i: number) => { const x = (w / n) * (i + 0.5); return { x, y: ground, top: ground - 338 * scale } } }
}

// ── Gõ Trống ──────────────────────────────────────────────────

/** Everybody behind a drum, and above them the board along which the buns roll to the ring. */
export function band(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), ground = h * (tall ? 0.74 : 0.9), scale = Math.min(1.1, w / n / 400, (ground - h * 0.42) / 400), lane = h * (tall ? 0.26 : 0.24), ring = w * (tall ? 0.16 : 0.14)
  return { ground, scale, lane, ring, size: tall ? 0.8 : 1, /** Picture units in a millisecond. */ pace: (w - ring) / (tall ? 2000 : 2600), spot: (i: number) => ({ x: (w / n) * (i + 0.5), y: ground }) }
}

/** Two that nobody plays. */
export const turnersOf = (show: Show) => FACES.map((_, f) => f).filter((f) => !show.players.some((p) => p.face === f)).slice(-2)

// ── Hứng Quả ──────────────────────────────────────────────────

/** Trees along the top, everybody with a strip of grass of their own to run on. `basket`: half of its width. */
export function orchard(n: number, view: View) {
  const { w, h } = view, wide = w / n, scale = Math.min(0.78, wide / 500, h / 1300), ground = h * (isTall(view) ? 0.8 : 0.88)
  const range = Math.min(430, wide / 2 - 105 * scale), basket = Math.max(62 * scale, CATCH * range + 8)
  // The basket sits on the head.
  return { ground, scale, wide, range, top: 120, y: ground - 332 * scale - basket * 0.88, basket, lane: (i: number) => wide * (i + 0.5) }
}

// ── Ném Vòng ──────────────────────────────────────────────────

/** The ring of each: strong, for it is small. */
export const ringOf = (face: number) => (face === 5 ? '#5E6480' : FACES[face].main)
/** A pond all across, everybody on the near bank. */
export function duckPond(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), ground = h * (tall ? 0.86 : 0.93), scale = Math.min(0.72, w / n / 480, h / 1400)
  return { ground, scale, wide: w / n, top: h * (tall ? 0.24 : 0.2), bottom: h * (tall ? 0.56 : 0.56), water: h * (tall ? 0.42 : 0.41), duck: tall ? 0.95 : 1.15, lane: (i: number) => (w / n) * (i + 0.5), x: (x: number) => w / 2 + x * (w / 2 - 90) }
}

// ── Húc Văng ──────────────────────────────────────────────────

/** A round floor above the clouds, seen from the front and a good deal from above. `r`: its radius at the start. */
export function stand(view: View) {
  const { w, h } = view, tall = isTall(view), r = Math.min(w * (tall ? 0.45 : 0.36), h * 0.62), flat = tall ? 0.72 : 0.5, cx = w / 2, cy = h * (tall ? 0.47 : 0.58)
  return { cx, cy, r, flat, ball: BALL * r, at: (x: number, y: number) => ({ x: cx + x * r, y: cy + y * r * flat }), /** In a row at the end, each with so much room. */ line: (i: number, n: number) => { const room = Math.min(w / n, r * 1.9 / Math.max(3, n)); return { x: cx + (i - (n - 1) / 2) * room, y: cy + 0.4 * r * flat, room, k: Math.min(1.25 * BALL * r / 100, room / 290) } } }
}

// ── Chèo Thuyền ───────────────────────────────────────────────

/** A river from the top of the picture to the bottom, and the one boat on it. `reach`: half of its length. */
export function stream(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), half = tall ? w * 0.44 : Math.min(w * 0.38, 760), mid = w / 2, range = half * 0.8, reach = REACH * range, seat = Math.min(150, (reach * 1.75) / Math.max(1, n))
  return { mid, half, range, reach, boat: h * (tall ? 0.7 : 0.74), top: -80, seat, k: Math.min(reach / 330, (seat * 1.5) / 250), hull: reach / 200, x: (x: number) => mid + x * range }
}

// ── Games for a whole crew ────────────────────────────────────

/** Tâng Bóng: everybody in a row, with a lot of sky above them. */
export function squad(n: number, view: View) {
  const { w, h } = view, ground = h * (isTall(view) ? 0.78 : 0.87), scale = Math.min(0.86, w / n / 390)
  return { ground, scale, wide: w / n, spot: (i: number) => ({ x: (w / n) * (i + 0.5), y: ground, top: ground - 356 * scale }) }
}
/** Đánh Quái: the monster behind, everybody in front of it. */
export function den(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), scale = Math.min(tall ? 0.7 : 0.62, w / n / 390), ground = h * (tall ? 0.85 : 0.915)
  return { ground, scale, wide: w / n, x: w / 2, base: h * (tall ? 0.54 : 0.66), k: tall ? 1.35 : 0.98, spot: (i: number) => ({ x: (w / n) * (i + 0.5), y: ground, top: ground - 356 * scale }) }
}
/** Xếp Bánh: the tower in the middle, its builders beside it, or below it on a narrow picture. `unit`: a whole cake. */
export function site(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), x = w / 2, unit = tall ? w * 0.36 : Math.min(w * 0.19, 340), ground = h * (tall ? 0.64 : 0.84), k = tall ? Math.min(0.6, w / n / 390) : 0.62
  return {
    x, unit, ground, tier: unit * 0.25, shown: tall ? 7 : 4, hang: h * (tall ? 0.2 : 0.23), wide: tall ? w / n : (w / 2 - unit * 0.6) / 2,
    spot: (i: number) => (tall ? { x: (w / n) * (i + 0.5), y: h * 0.88, k } : { x: x + (i % 2 ? 1 : -1) * (unit * 0.6 + ((w / 2 - unit * 0.6) * (Math.floor(i / 2) + (n > 2 ? 0.5 : 0.8))) / 2), y: h * 0.885, k }),
  }
}
/** Kéo Cưa: the log in the middle, a crew on either side, its own people one behind the other. */
export function yardOf(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), x = w / 2, ground = h * (tall ? 0.66 : 0.84), k = tall ? w / 1280 : 1.12, log = 130 * k
  return { x, ground, k, log, /** Half of the saw. */ half: log + 130 * k, wide: w / Math.max(2, n), spot: (side: 0 | 1, nth: number) => { const out = side ? 1 : -1; return { out, x: x + out * (log + (255 + nth * (tall ? -60 : 250)) * k), y: ground + nth * (tall ? 330 : 24) * k } } }
}
/** Bóng Chuyền: the net in the middle, a side on either hand. */
export function beach(view: View) {
  const { w, h } = view, tall = isTall(view), ground = h * (tall ? 0.66 : 0.86), scale = tall ? 0.52 : 0.72
  return { ground, scale, x: w / 2, net: 430 * scale, sand: h * (tall ? 0.52 : 0.64), top: ground - 356 * scale, spot: (side: 0 | 1, nth: number, of: number) => w / 2 + (side ? 1 : -1) * (w / 2) * (of > 1 ? (nth ? 0.76 : 0.34) : 0.52) }
}
/** Đá Bóng: the field from above, `m` is one unit of it. */
export function pitch(view: View, half: { x: number; y: number }, net: number) {
  const { w, h } = view, tall = isTall(view), m = tall ? (w * 0.97) / (half.x + net) / 2 : Math.min((w * 0.94) / (half.x + net) / 2, (h * 0.76) / half.y / 2), cx = w / 2, cy = h * (tall ? 0.48 : 0.565)
  return { m, cx, cy, k: (tall ? 0.00105 : 0.00096) * m, at: (p: { x: number; y: number }) => ({ x: cx + p.x * m, y: cy + p.y * m }) }
}
/** Diễn Đi Đoán Nào: the stage in the middle, four words around it, the others in front. */
export function theatre(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), scale = tall ? Math.min(0.5, w / n / 400) : 0.46
  return {
    x: w / 2, floor: h * (tall ? 0.64 : 0.725), k: tall ? 1.05 : 0.98, scale, wide: w / n, half: tall ? w * 0.46 : w * 0.24,
    card: (i: number) => (tall ? { x: w * (i % 2 ? 0.74 : 0.26), y: h * (i < 2 ? 0.17 : 0.24) } : { x: w * (i % 2 ? 0.865 : 0.135), y: h * (i < 2 ? 0.3 : 0.52) }), cardW: tall ? w * 0.46 : w * 0.24,
    /** Those who guess, `of` of them. */
    spot: (i: number, of: number) => ({ x: w / 2 + (i - (of - 1) / 2) * Math.min(w / Math.max(1, of), tall ? 330 : 430), y: h * (tall ? 0.87 : 0.92) }),
  }
}
/** Phi Thuyền: a ship with a window for everybody, lying on a wide picture, upright on a tall one. */
export function cabin(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), r = tall ? Math.min(165, (h * 0.5) / n / 2.3) : Math.min(150, (w - 680) / n / 2.14), step = r * (tall ? 2.35 : Math.min(2.45, (w - 680) / n / r)), long = step * n + (tall ? 130 : 190), x = tall ? w / 2 : w * 0.49, y = h * (tall ? 0.55 : 0.58)
  return { x, y, r, long, high: r * 2 + (tall ? 170 : 130), wide: tall ? w * 0.6 : step, spot: (i: number) => { const off = (i - (n - 1) / 2) * step; return tall ? { x, y: y + off } : { x: x + off, y } } }
}
/** Nghiêng Mâm: the tray in the middle, its bearers around it. */
export function table(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), flat = tall ? 0.9 : 0.72, r = tall ? w * 0.44 : Math.min(w * 0.25, (h * 0.35) / flat), cx = w / 2, cy = h * (tall ? 0.42 : 0.56), k = tall ? Math.min(0.68, w / n / 390) : 0.74
  return {
    r, flat, cx, cy, k, wide: tall ? w / n : (w / 2 - r) / (n > 2 ? 2 : 1), at: (x: number, y: number) => ({ x: cx + x * r, y: cy + y * r * flat }),
    spot: (i: number) => (tall ? { x: (w / n) * (i + 0.5), y: h * 0.86 } : n === 1 ? { x: cx - r - (w / 2 - r) * 0.45, y: h * 0.84 } : { x: cx + (i % 2 ? 1 : -1) * (r + (w / 2 - r) * (i < 2 ? (n > 2 ? 0.3 : 0.45) : 0.7)), y: h * (i < 2 ? 0.88 : 0.64) }),
  }
}
/** Mê Cung Tối: the maze in the middle, everybody beside it. `cell` in picture units. */
export function cave(n: number, cols: number, rows: number, view: View) {
  const { w, h } = view, tall = isTall(view), cell = tall ? Math.min((w * 0.92) / cols, (h * 0.42) / rows) : Math.min((w * 0.56) / cols, (h * 0.74) / rows), cx = w / 2, cy = h * (tall ? 0.42 : 0.53), side = w * 0.2, k = tall ? Math.min(0.68, w / n / 390) : 0.62
  return { cell, k, x: cx - (cols * cell) / 2, y: cy - (rows * cell) / 2, wide: tall ? w / n : side, spot: (i: number) => (tall ? { x: (w / n) * (i + 0.5), y: h * 0.86 } : { x: i % 2 ? w - side * 0.52 : side * 0.52, y: n > 2 ? h * (i < 2 ? 0.48 : 0.9) : h * 0.7 }) }
}
/** Ban Nhạc: one place for everybody, the notes come down to `ring`. */
export function gig(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), wide = Math.min(w / n, 470), k = Math.min(tall ? 0.85 : 0.8, wide / 400), ground = h * (tall ? 0.8 : 0.9)
  return { wide, k, ground, ring: ground - 356 * k - 110 * Math.max(0.7, k), top: h * (tall ? 0.22 : 0.24), spot: (i: number) => ({ x: w / 2 + (i - (n - 1) / 2) * wide, y: ground }) }
}
/** Bắt Ma: the attic over the whole picture, those with the torches along the bottom. `m` is one unit of the room. */
export function attic(n: number, view: View, half: { x: number; y: number }) {
  const { w, h } = view, tall = isTall(view), wide = Math.min(w / n, tall ? w : 440), m = tall ? Math.min((w * 0.94) / half.x / 2, (h * 0.5) / half.y / 2) : Math.min((w * 0.9) / half.x / 2, (h * 0.6) / half.y / 2), cx = w / 2, cy = h * (tall ? 0.42 : 0.455)
  return { m, cx, cy, wide, k: tall ? Math.min(0.6, wide / 390) : 0.4, at: (p: { x: number; y: number }) => ({ x: cx + p.x * m, y: cy + p.y * m }), spot: (i: number) => ({ x: w / 2 + (i - (n - 1) / 2) * wide, y: h * (tall ? 0.87 : 0.925) }) }
}
/** Tâm Đầu Ý Hợp: a card on each side, everybody along the bottom; who has chosen goes to stand on it. */
export function parlour(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), wide = Math.min(w / n, tall ? w : 420), k = tall ? Math.min(0.62, wide / 390) : 0.46, cx = w / 2, cy = h * (tall ? 0.46 : 0.52), dx = tall ? w * 0.25 : w * 0.27, dy = h * (tall ? 0.145 : 0.2), cardW = tall ? w * 0.48 : 620
  const card = (way: number) => ({ x: cx + [0, dx, 0, -dx][way], y: cy + [-dy, 0, dy, 0][way] }), spot = (i: number) => ({ x: cx + (i - (n - 1) / 2) * wide, y: h * (tall ? 0.87 : 0.925) })
  return { cx, cy, k, wide, cardW, card, spot, /** The `of`-th of so many on that card. */ on: (way: number, i: number, of: number) => { const at = card(way); return { x: at.x + (i - (of - 1) / 2) * Math.min(150 * k * 1.6, cardW / of), y: at.y - 62 } } }
}
/** Đua Thuyền Rồng: one boat above the other, both going to the right. `metre` in picture units. */
export function canal(crews: readonly number[], view: View) {
  const { w, h } = view, tall = isTall(view), most = Math.max(1, ...crews), bank = h * (tall ? 0.32 : 0.34), k = Math.min(tall ? 1.1 : 0.98, (w * 0.62) / (most * 190 + 400)), seat = 190 * k
  return { bank, k, seat, long: most * 190 + 400, front: w * (tall ? 0.8 : 0.72), metre: w / 15, lane: (side: 0 | 1) => h * (tall ? (side ? 0.78 : 0.54) : side ? 0.89 : 0.6) }
}

// ── Ru Ngủ ────────────────────────────────────────────────────

/** Everybody behind a cradle, the gauge above. */
export function nursery(n: number, view: View) {
  const { w, h } = view, tall = isTall(view), wide = w / n, scale = Math.min(1, wide / (tall ? 400 : 440), h / 1150), ground = h * (tall ? 0.74 : 0.84)
  return { wide, scale, ground, gauge: { y: ground - 560 * scale, w: Math.min(wide - 50, 400 * scale + 20), h: 46 * Math.max(0.7, scale) }, lane: (i: number) => wide * (i + 0.5) }
}

// ── Đếm Chim ──────────────────────────────────────────────────

/** How many birds the TV has called so far. */
export const called = (show: Show, now: number) => (show.phase === 'reveal' ? clamp(Math.floor((now - show.since - 500) / show.callMs) + 1, 0, show.birds) : 0)
export const answerKnown = (show: Show, now: number) => show.phase === 'reveal' && now - show.since > 500 + show.birds * show.callMs + 200
