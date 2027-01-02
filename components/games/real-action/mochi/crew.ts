// Real Action — the pictures of the games for a whole crew: balloons, the jelly monster, the cake tower and the dragon boats.
import { leadOf, type Beast, type Done } from '@/lib/games/real-action/beast'
import type { Ball } from '@/lib/games/real-action/keep'
import { readX } from '@/lib/games/real-action/fruit'
import { DROP_MS } from '@/lib/games/real-action/tower'
import { dotsOf, PAPER, PICTURES } from '@/lib/games/real-action/sketch'
import { BALL, FIELD, NET } from '@/lib/games/real-action/soccer'
import { GUEST } from '@/lib/games/real-action/mind'
import { BAND_LEAD_MS } from '@/lib/games/real-action/band'
import { BEAM, ROOM, type Ghosts } from '@/lib/games/real-action/ghosts'
import { planOf, type Plan } from '@/lib/games/real-action/maze'
import { BEAD, GONE_MS, HOLE, SWEET } from '@/lib/games/real-action/platter'
import { readTilt } from '@/lib/games/real-action/sumo'
import type { Player, Show } from '@/lib/games/real-action/show'
import { attic, beach, bossOf, cabin, calmly, canal, cave, clamp, den, ease, FACES, moodOf, MOCHI, parlour, pitch, RUN_KNOWN_MS, site, gig, squad, table, theatre, yardOf, type View } from '../look'
import { box, INK, oval, type Crayon, type Pt } from './crayon'
import { friend, idle, type Pose } from './friends'
import { balloon, BALLOONS, bush, cloud, confetti, meadow, puff, sun, twinkle } from './things'

/** What a scene gets from the stage. */
export interface Scene { pen: Crayon; view: View; show: Show; now: number; friend(p: Player, x: number, y: number, k: number, pose: Pose): void }

const paste = (pen: Crayon, x: number, y: number, draw: () => void, turn = 0) => { const { c } = pen; c.save(); c.translate(x, y); if (turn) c.rotate(turn); draw(); c.restore() }
/** The arm has just come down. */
const STRIKE_MS = 320
const known = ({ show, now }: Scene) => show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
const struck = (p: Player, { show, now }: Scene) => (show.phase === 'play' && p.turns > 0 ? clamp((now - show.startAt - p.turns) / STRIKE_MS) : 1)
const party = (s: Scene) => { if (known(s)) confetti(s.pen, s.view.w, s.view.h, (s.now - s.show.since - RUN_KNOWN_MS) / 1000, s.show.stars === 3 ? 60 : 24) }

// ── Tâng Bóng ─────────────────────────────────────────────────
function ballAt(b: Ball, ms: number, show: Show, view: View) {
  const g = squad(show.racers.length, view), nth = (id: string | null) => show.racers.findIndex((p) => p.id === id), to = g.spot(Math.max(0, nth(b.to))), from = nth(b.from), head = to.top - 86 * g.scale
  if (ms >= b.due) { const q = clamp((ms - b.due) / (b.end - b.due)); return { x: to.x, y: head + (g.ground - 90 * g.scale - head) * q, head, to } }
  const q = clamp((ms - b.start) / Math.max(1, b.due - b.start)), start = from < 0 ? { x: to.x, y: -160 } : { x: g.spot(from).x, y: g.spot(from).top - 86 * g.scale }
  // Quick up, slow down, like a balloon.
  const up = from < 0 ? 0 : Math.sin(Math.PI * q ** 0.62) * Math.min(start.y - 130, 560 * g.scale)
  return { x: start.x + (to.x - start.x) * ease(q ** 0.8), y: start.y + (head - start.y) * q - up, head, to }
}
export function keepScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, keep } = show, g = squad(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly()
  pen.still('keep', () => { meadow(pen, view.w, view.h, g.ground - 60, ''); sun(pen, view.w * 0.9, 150); cloud(pen, view.w * 0.14, view.h * 0.22, 1); cloud(pen, view.w * 0.8, view.h * 0.3, 0.9); for (const [x, k] of [[0.02, 1], [0.98, 1.1]] as const) bush(pen, view.w * x, g.ground - 46, k, '#9FD692') })
  const balls = (playing && keep ? keep.balls : []).map((b) => ({ b, ...ballAt(b, ms, show, view) }))
  racers.forEach((p, i) => {
    const { x, y } = g.spot(i), q = struck(p, s), mine = balls.find(({ b }) => b.to === p.id && b.burst === null), near = mine ? clamp(1 - (mine.b.due - ms) / 900) : 0
    const sad = balls.some(({ b }) => b.to === p.id && b.burst !== null)
    s.friend(p, x, y, g.scale * MOCHI, known(s) ? idle(t, p.face, 'happy')
      : q < 1 ? { mood: 'busy', arms: [1, 1], hop: still ? 0 : Math.sin(q * Math.PI) * 62, squash: -0.04 }
        : sad ? { mood: 'sad', arms: [0.1, 0.1] } : mine ? { mood: 'calm', look: clamp((mine.x - x) / 260, -1, 1), arms: [0.3 + near * 0.4, 0.3 + near * 0.4], squash: near * 0.05 } : idle(t, p.face, 'calm'))
  })
  for (const { b, x, y, head, to } of balls) {
    const k = g.scale * 0.92, colour = BALLOONS[b.n % BALLOONS.length]
    if (b.burst !== null) {
      const q = clamp((ms - b.burst) / 500)
      c.globalAlpha = 1 - q
      for (let n = 0; n < 8; n++) twinkle(pen, to.x + Math.cos(n * 0.785) * 190 * ease(q) * g.scale, g.ground - 70 * g.scale + Math.sin(n * 0.785) * 120 * ease(q) * g.scale, 30 * g.scale, colour)
      c.globalAlpha = 1
      continue
    }
    // A ring over the head of whoever is next, closing in until it is time.
    if (b.due - ms < 1100) {
      const left = clamp((b.due - ms) / 1100), now_ = left === 0
      c.beginPath(); c.arc(to.x, now_ ? y : head, (122 + left * 170) * k, 0, 7); c.lineWidth = now_ ? 14 : 9; c.strokeStyle = now_ ? '#4DB868' : '#FF8F7C'; c.globalAlpha = now_ ? 1 : 0.35 + (1 - left) * 0.65; c.stroke(); c.globalAlpha = 1
    }
    paste(pen, x, y, () => balloon(pen, colour, k, true), still ? 0 : Math.sin(t * 2.6 + b.n) * 0.12)
  }
  const last = playing ? keep?.last : null
  if (last && !last.wild && ms - last.at < 420) { const i = racers.findIndex((p) => p.id === last.id), q = (ms - last.at) / 420, { x, top } = g.spot(Math.max(0, i)); for (let n = 0; n < (last.fine ? 7 : 3); n++) twinkle(pen, x + Math.cos(n * 0.9) * (60 + q * 130) * g.scale, top - 86 * g.scale + Math.sin(n * 0.9) * (60 + q * 130) * g.scale, 30 * (1 - q)) }
  party(s)
}

// ── Đánh Quái ─────────────────────────────────────────────────
const JELLY = ['#B9A2F0', '#FF9EBB', '#7FD1C0'] as const
type Face = 'calm' | 'angry' | 'hurt'
/** Stands on 0, about 520 wide and 470 high. */
const monster = (pen: Crayon, size: number, face: Face, k: number) => pen.spot(`beast${size}${face}`, k, [-340, -600, 340, 40], () => {
  const fill = JELLY[size]
  for (const s of [-1, 1]) {
    pen.shape([[s * 96, -420], [s * 130, -540], [s * 176, -566], [s * 190, -380]], '#FFE08E', 8, 3)
    pen.shape(face === 'hurt' ? [[s * 220, -230], [s * 318, -350], [s * 300, -392], [s * 196, -310]] : [[s * 220, -230], [s * 316, -196], [s * 318, -142], [s * 214, -150]], fill, 8, 3)
  }
  pen.shape([[0, -470], [130, -452], [214, -372], [248, -230], [262, -90], [236, -6], [170, -26], [110, 4], [40, -22], [-40, 6], [-110, -22], [-180, 2], [-240, -10], [-262, -90], [-248, -230], [-214, -372], [-130, -452]], fill, 11, 4)
  pen.shape(oval(0, -128, 138, 92, 0, 18), '#FFFFFF', 0)
  for (const [x, y, r, f] of [[-150, -350, 17, '#FFE08E'], [150, -300, 20, '#FFFFFF'], [-186, -200, 15, '#FFFFFF'], [176, -96, 17, '#FFE08E'], [20, -430, 14, '#FFFFFF']] as const) pen.shape(oval(x, y, r, r, 0, 9), f, 4, 1)
  for (const s of [-1, 1]) {
    const x = s * 82
    if (face === 'hurt') { pen.line([[x - 30, -322], [x + 30, -270]], 13); pen.line([[x + 30, -322], [x - 30, -270]], 13); continue }
    pen.shape(oval(x, -294, 47, 52, 0, 14), '#FFFFFF', 7, 2)
    pen.shape(oval(x - s * 8, -284, 20, 25, 0, 12), INK, 0)
    if (face === 'angry') pen.line([[x + s * 52, -378], [x - s * 36, -338]], 17)
  }
  if (face === 'angry') { pen.shape([[-84, -206], [0, -220], [84, -206], [66, -140], [0, -118], [-66, -140]], '#7A3F55', 9, 3); for (const x of [-44, 0, 44]) pen.shape([[x - 17, -210], [x + 17, -210], [x, -176]], '#FFFFFF', 4, 1) }
  else if (face === 'hurt') pen.shape(oval(0, -176, 34, 42, 0, 14), '#7A3F55', 8, 2)
  else pen.line([[-60, -196], [-24, -170], [0, -182], [24, -170], [60, -196]], 11)
})
const jelly = (pen: Crayon, k: number, fill: string) => pen.spot(`spit${fill}`, k, [-60, -60, 60, 60], () => { pen.shape(oval(0, 0, 46, 46, 0, 14), fill, 8, 3); pen.line([[-22, -14], [-8, -28]], 9, '#FFFFFF', 1) })
/** What it looks like right now, and how flat it has been beaten. */
function temper(beast: Beast, ms: number): { face: Face; hit: number } {
  const hit = beast.last && beast.last.harm > 0 ? (ms - beast.last.at) / 620 : 1
  return { face: beast.beaten !== null || hit < 1 ? 'hurt' : beast.turn(ms)?.act !== 'dap' && beast.turn(ms) ? 'angry' : 'calm', hit: clamp(hit) }
}
export function beastScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, beast, size } = show, g = den(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s)
  pen.still('beast', () => { meadow(pen, view.w, view.h, g.base - 40, '', '#CDE8A8'); cloud(pen, view.w * 0.12, view.h * 0.2, 1); cloud(pen, view.w * 0.88, view.h * 0.26, 1.1); for (const [x, k, f] of [[0.05, 1.3, '#FFC3D3'], [0.2, 0.9, '#9FD692'], [0.82, 1, '#9FD692'], [0.96, 1.3, '#C9B6F2']] as const) bush(pen, view.w * x, g.base - 10, k, f) })
  const turn = playing && beast ? beast.turn(ms) : null, { face, hit } = beast && playing ? temper(beast, ms) : { face: (done && beast?.beaten ? 'hurt' : 'calm') as Face, hit: 1 }
  // Beaten: it melts away.
  const gone = beast?.beaten !== null && beast?.beaten !== undefined ? (show.phase === 'reveal' ? 1 : clamp((ms - beast.beaten - 500) / 900)) : 0, fled = done && beast?.beaten === null
  if (gone < 1 && !fled) {
    const breathe = still ? 0 : Math.sin(t * 2.2) * 0.02, hurt = Math.sin(hit * Math.PI * 3) * (1 - hit) * 0.16
    c.save(); c.translate(g.x + (still ? 0 : Math.sin(hit * 40) * (1 - hit) * 22), g.base); c.scale(1 + breathe + hurt + gone * 0.5, (1 - breathe - hurt) * (1 - gone)); monster(pen, size, face, g.k); c.restore()
  }
  if (gone > 0 && gone < 1) for (let n = 0; n < 8; n++) puff(pen, g.x + Math.cos(n * 0.8) * 260 * gone * g.k, g.base - 120 * g.k + Math.sin(n * 0.8) * 150 * gone * g.k, 50 * (1 - gone))
  const swipe = turn && turn.act !== 'dap' ? turn : null, last: Done | null = playing ? beast?.last ?? null : null
  racers.forEach((p, i) => {
    const { x, y } = g.spot(i), q = struck(p, s), lean = show.phase === 'try' || playing ? readX(p.count) : 0, dizzy = playing && !!beast?.dizzy.includes(p.id)
    s.friend(p, x + lean * 54 * g.scale, y, g.scale * MOCHI, done ? idle(t, p.face, beast?.beaten ? 'happy' : 'sad')
      : q < 1 ? { mood: 'busy', arms: [1, 1], hop: still ? 0 : Math.sin(q * Math.PI) * 74 }
        : dizzy ? { mood: 'sad', arms: [0.1, 0.1], lean: still ? 0 : Math.sin(t * 5) * 0.09 } : { ...idle(t, p.face, 'calm'), lean: lean * 0.42, look: lean, arms: swipe ? [0.7, 0.7] : turn ? [0.5, 0.5] : [0, 0] })
    if (dizzy && !still) for (let n = 0; n < 3; n++) twinkle(pen, x + Math.cos(t * 4 + n * 2.1) * 90 * g.scale, y - 360 * g.scale + Math.sin(t * 4 + n * 2.1) * 26 * g.scale, 22 * g.scale)
    // What it spits comes down on one side of everybody.
    if (swipe) { const f = clamp(1 - (swipe.at - ms) / Math.min(900, leadOf(size))), side = swipe.act === 'trai' ? 1 : -1, tx = x + side * 74 * g.scale, ty = y - 120 * g.scale; if (f > 0) paste(pen, g.x + (tx - g.x) * f, g.base - 190 * g.k + (ty - g.base + 190 * g.k) * f - Math.sin(f * Math.PI) * 170, () => jelly(pen, g.scale * (0.8 + f * 0.8), '#FFD35E')) }
    else if (last && last.turn.act !== 'dap' && ms - last.at < 500) { const f = (ms - last.at) / 500, side = last.turn.act === 'trai' ? 1 : -1; c.globalAlpha = 1 - f; for (let n = 0; n < 5; n++) paste(pen, x + side * 74 * g.scale + Math.cos(-0.5 - n * 0.55) * 120 * f * g.scale, y - 60 * g.scale + Math.sin(-0.5 - n * 0.55) * 120 * f * g.scale, () => jelly(pen, 0.3 * g.scale, '#FFD35E')); c.globalAlpha = 1 }
  })
  if (playing && beast) for (const f of beast.fists) {
    const i = racers.findIndex((p) => p.id === f.id), q = (ms - f.at) / 260
    if (i < 0 || q < 0 || q > 1) continue
    const { x, top } = g.spot(i)
    twinkle(pen, x + (g.x - x) * q, top + (g.base - 220 * g.k - top) * q, 46, '#FFD84A')
  }
  if (last && last.harm > 0 && hit < 1) for (let n = 0; n < (last.united ? 12 : 5); n++) twinkle(pen, g.x + Math.cos(n * 0.53 + 0.3) * (150 + hit * 260) * g.k, g.base - 240 * g.k + Math.sin(n * 0.53 + 0.3) * (150 + hit * 220) * g.k, (last.united ? 50 : 32) * (1 - hit), n % 2 ? '#FFD84A' : '#FF9C88')
  if (done && beast?.beaten) party(s)
}

/** A life at the tower. */
export const heart = (pen: Crayon, x: number, y: number, k: number) => paste(pen, x, y, () => pen.spot('heart', k, [-44, -42, 44, 48], () => pen.shape([[0, -14], [-16, -36], [-36, -20], [-34, 4], [0, 40], [34, 4], [36, -20], [16, -36]], '#FF7F8C', 7, 2)))

// ── Xếp Bánh ──────────────────────────────────────────────────
const CAKES = ['#FFB4C8', '#FFE08E', '#A9D6F2', '#C9B6F2', '#FFB184', '#A6DB98'] as const
/** `w` wide, `h` high, from its upper edge down. */
function slab(pen: Crayon, n: number, w: number, h: number) {
  const W = Math.max(24, Math.round(w / 12) * 12), fill = CAKES[n % CAKES.length]
  pen.spot(`slab${fill}${W}`, 1, [-W / 2 - 16, -22, W / 2 + 16, h + 14], () => {
    pen.shape(box(-W / 2, 0, W, h, Math.min(18, W * 0.3)), fill, 8, 2)
    const drips = Math.max(2, Math.round(W / 46)), cream: Pt[] = [[-W / 2, 20], [-W / 2 - 3, -4], [0, -9], [W / 2 + 3, -4], [W / 2, 20]]
    for (let i = drips - 1; i >= 0; i--) cream.push([-W / 2 + ((i + 0.5) * W) / drips, i % 2 ? 18 : 36])
    pen.shape(cream, '#FFFFFF', 6, 1)
  })
}
export function towerScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, tower } = show, g = site(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s)
  pen.still('tower', () => { pen.sky(view.w, view.h) })
  const last = tower?.last ?? null, since = last && playing ? ms - last.at : Infinity, high = tower?.height ?? 0, falling = !!last && since < DROP_MS && last.w > 0
  // Whatever is above the fifth tier lifts the camera.
  const up = (n: number) => Math.max(0, n - g.shown) * g.tier, cam = last && last.w > 0 && since < DROP_MS + 400 ? up(high - 1) + (up(high) - up(high - 1)) * ease((since - DROP_MS) / 400) : up(high)
  c.save(); c.translate(0, cam * 0.35)
  for (let i = 0; i < 6; i++) { const y = view.h * 0.2 + (i % 2) * 130 - i * 330; if (y + cam * 0.35 > -100) cloud(pen, view.w * ((i * 0.37 + 0.1) % 1), y, 0.9 + (i % 3) * 0.15) }
  c.restore()
  c.save(); c.translate(0, cam)
  pen.shape([[-60, g.ground + 40], [view.w * 0.3, g.ground + 22], [view.w * 0.7, g.ground + 22], [view.w + 60, g.ground + 40], [view.w + 60, view.h + 200], [-60, view.h + 200]], '#A3DB9E', 7, 0)
  paste(pen, g.x, g.ground, () => pen.spot('cakestand', g.unit / 330, [-260, -20, 260, 70], () => { pen.shape([[-46, 12], [46, 12], [76, 60], [-76, 60]], '#D9A77C', 8, 2); pen.shape(oval(0, 8, 236, 20, 0, 20), '#FFF3D6', 8, 2) }))
  c.restore()
  const X = (x: number) => g.x + x * g.unit, top = (n: number) => g.ground - n * g.tier + cam
  if (tower) {
    tower.tiers.forEach((b, i) => {
      const y = top(i + 1)
      if (y > view.h + 20 || y < -200 || (falling && i === high - 1)) return
      const fresh = i === high - 1 && since > DROP_MS && since < DROP_MS + 260 && !still ? Math.sin(((since - DROP_MS) / 260) * Math.PI) * 7 : 0
      paste(pen, X(b.x), y + fresh, () => slab(pen, i, b.w * g.unit, g.tier))
    })
    if (last && since < 900) {
      const land = top(high - (last.w > 0 ? 0 : -1)), q = clamp(since / DROP_MS), n = last.w > 0 ? high - 1 : high
      if (last.w > 0 && q < 1) paste(pen, X(last.x), g.hang + (land - g.hang) * q * q, () => slab(pen, n, last.was * g.unit, g.tier))
      else if (last.w <= 0) { const f = since / DROP_MS; paste(pen, X(last.x), g.hang + (land - g.hang) * f * f, () => slab(pen, n, last.was * g.unit, g.tier), (f > 1 ? f - 1 : 0) * 0.5 * Math.sign(last.x - tower.x)) }
      // What was cut off falls down beside it.
      else if (!last.perfect && last.was - last.w > 0.03) { const f = (since - DROP_MS) / 500, piece = last.was - last.w, side = Math.sign(last.x - tower.tiers[high - 1].x) || 1; paste(pen, X(tower.tiers[high - 1].x + side * (last.w + piece) / 2) + side * f * 70, land + f * f * 700, () => slab(pen, n, piece * g.unit, g.tier), side * f * 1.4) }
      else if (last.perfect) for (let i = 0; i < 8; i++) { const f = clamp((since - DROP_MS) / 500); twinkle(pen, X(last.x) + Math.cos(i * 0.785) * (last.w * g.unit * 0.5 + f * 90), land + g.tier / 2 + Math.sin(i * 0.785) * (50 + f * 60), 32 * (1 - f)) }
    }
  }
  if (tower && playing && tower.hanging(ms)) {
    const x = X(tower.swing(ms)), come = ease((ms - tower.from) / 220), y = g.hang - (1 - come) * 220
    c.beginPath(); c.moveTo(g.x + (x - g.x) * 0.72, y - 190); c.lineTo(x, y); c.lineWidth = 9; c.strokeStyle = '#9A7B6A'; c.stroke()
    paste(pen, x, y, () => slab(pen, high, tower.w * g.unit, g.tier))
    cloud(pen, g.x + (x - g.x) * 0.72, y - 190, 1)
  }
  racers.forEach((p, i) => {
    const { x, y, k } = g.spot(i), mine = playing && tower?.turn === p.id, q = struck(p, s), mine_ = last?.by === p.id && since < 1100
    // High up there is no ground to stand on.
    if (cam > 20) { c.globalAlpha = clamp(cam / 160); cloud(pen, x, y + 26 * k, k * 1.9); c.globalAlpha = 1 }
    s.friend(p, x, y, k * MOCHI, done ? idle(t, p.face, 'happy') : mine_ && since > DROP_MS ? { mood: last.w > 0 ? 'happy' : 'sad', arms: last.w > 0 ? [0.9, 0.9] : [0.1, 0.1] }
      : q < 1 ? { mood: 'busy', arms: [1, 1], hop: still ? 0 : Math.sin(q * Math.PI) * 50 } : mine ? { mood: 'calm', arms: [0.8, 0.8], look: clamp((g.x - x) / 300, -1, 1), squash: 0.03 } : { ...idle(t, p.face, 'calm'), look: clamp((g.x - x) / 300, -1, 1) })
  })
  party(s)
}

// ── Kéo Cưa ───────────────────────────────────────────────────
/** On its trestle, the cut end towards us: 260 across. The blade goes in behind the slice in front. */
function logOf(pen: Crayon, k: number, back: boolean) {
  pen.spot(back ? 'log' : 'slice', k, [-190, -320, 190, 40], () => {
    if (back) {
      for (const s of [-1, 1]) { pen.line([[s * 90 - 64, 20], [s * 90 + 40, -110]], 20, '#9A6A45', 2); pen.line([[s * 90 + 64, 20], [s * 90 - 40, -110]], 20, '#B98555', 2) }
      return pen.shape(oval(20, -186, 126, 122, 0, 26), '#B87D50', 10, 3)
    }
    pen.shape(oval(0, -180, 130, 126, 0, 28), '#C98F5E', 10, 3)
    pen.shape(oval(0, -180, 108, 104, 0, 26), '#F2C79B', 0, 3)
    for (const r of [78, 48, 18]) { const ring = oval(0, -180, r, r * 0.96, 0.3, 18); pen.line([...ring, ring[0]], 7, '#C98F5E', 1) }
  })
}
const sawOf = (pen: Crayon, long: number, k: number) => pen.spot(`saw${Math.round(long)}`, k, [-long - 60, -60, long + 60, 50], () => {
  const teeth: Pt[] = []
  for (let x = long; x >= -long; x -= 22) teeth.push([x, 14], [x - 11, 34])
  pen.shape([[-long, -22], [0, -34], [long, -22], ...teeth, [-long, 14]], '#D5DCE6', 7, 1)
  for (const s of [-1, 1]) pen.shape(box(s * (long + 16) - 15, -52, 30, 88, 13), '#F0575F', 7, 2)
})
export function sawScene(s: Scene) {
  const { pen, view, show, now } = s, { racers, saw } = show, g = yardOf(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), tall = view.h > view.w
  pen.still('saw', () => { meadow(pen, view.w, view.h, g.ground - 70, ''); sun(pen, view.w * 0.9, 150); cloud(pen, view.w * 0.16, view.h * 0.2, 1); cloud(pen, view.w * 0.72, view.h * 0.15, 0.9); for (const [x, k] of [[0.03, 1.3], [0.14, 0.9], [0.97, 1.2]] as const) bush(pen, view.w * x, g.ground - 50, k, '#7CC47E') })
  // What is done lies behind.
  const logs = Math.floor(saw?.logs ?? 0), part = (saw?.logs ?? 0) - logs, fell = saw ? ms - saw.fell : Infinity
  for (let i = 0, n = Math.min(tall ? 12 : 16, logs); i < n; i++) paste(pen, g.x + (tall ? ((i % 6) - (Math.min(6, n) - 1) / 2) * 130 : i * 78 - (n - 1) * 39) * g.k, g.ground + (tall ? 660 + Math.floor(i / 6) * 120 : 112) * g.k, () => pen.spot('stump', g.k, [-46, -46, 46, 46], () => { pen.shape(oval(0, 0, 37, 36, 0, 16), '#F2C79B', 9, 2); pen.line(oval(0, 0, 19, 18, 0, 12).concat([[19, 0]]), 5, '#C98F5E', 1) }))
  // The blade goes to whoever pulls, and is there on the beat.
  const pull = saw && playing ? saw.now : null, from = pull ? (pull.side ? -1 : 1) : 0, q = pull ? ease(1 - (pull.at - ms) / (pull.gap * 0.72)) : 0, jam = saw?.last && saw.last.share === 0 && ms - saw.last.seen < 420 && playing ? 1 - (ms - saw.last.seen) / 420 : 0
  const at = pull ? from + (-from * 2) * q : 0, shift = at * 62 * g.k * (1 - jam) + (still ? 0 : Math.sin(ms / 14) * 8 * jam), y = g.ground - (296 - clamp(playing || done ? part : 0) * 190) * g.k
  const people = racers.map((p, i) => { const side = saw && show.phase !== 'try' && show.phase !== 'count' ? saw.sideOf(p.id) : ((i % 2) as 0 | 1); return { p, side } }), crews = ([0, 1] as const).map((side) => people.filter((q) => q.side === side).map((q) => q.p))
  for (const side of [0, 1] as const) {
    const mine = pull?.side === side, heave = mine ? q : pull ? 1 - q : 0, out = side ? 1 : -1, hands = (): Pose => ({ mood: jam ? 'sad' : mine && q > 0.5 ? 'busy' : 'calm', look: -out * 0.7, lean: still ? 0 : out * (heave - 0.35) * 0.26, arms: [0.5, 0.5] })
    for (let i = crews[side].length - 1; i >= 0; i--) { const spot = g.spot(side, i), p = crews[side][i]; s.friend(p, spot.x + shift, spot.y, g.k * 0.98, done ? idle(t, p.face, 'happy') : hands()) }
    // Nobody there: a Mochi that nobody plays.
    if (!crews[side].length) { const spot = g.spot(side, 0); friend(pen, bossOf(show), spot.x + shift, spot.y, g.k * 0.98, t, done ? idle(t, bossOf(show), 'happy') : hands(), false) }
  }
  paste(pen, g.x, g.ground, () => logOf(pen, g.k, true))
  paste(pen, g.x + shift, y, () => sawOf(pen, (g.half - 20 * g.k) / g.k, g.k))
  paste(pen, g.x, g.ground, () => logOf(pen, g.k, false))
  // How far it has come, for who sits far away.
  if (playing && part > 0.02) { const wide = Math.sqrt(Math.max(0, 1 - ((296 - part * 190 - 180) / 126) ** 2)) * 118 * g.k; pen.c.save(); pen.c.strokeStyle = '#5A3A28'; pen.c.lineWidth = 9 * g.k; pen.c.setLineDash([16, 13]); pen.c.beginPath(); pen.c.moveTo(g.x - wide, y); pen.c.lineTo(g.x + wide, y); pen.c.stroke(); pen.c.restore() }
  // The slice that came off rolls away.
  if (fell < 800 && playing) { const f = fell / 800; pen.c.save(); pen.c.globalAlpha = 1 - f * f; pen.c.translate(g.x, g.ground - 180 * g.k + f * f * 420 * g.k); pen.c.rotate(still ? 0 : f * 2); pen.c.translate(0, 180 * g.k); logOf(pen, g.k, false); pen.c.restore() }
  if (playing && saw?.last && saw.last.share > 0 && ms - saw.last.seen < 420) { const f = (ms - saw.last.seen) / 420; for (let n = 0; n < 7; n++) paste(pen, g.x + Math.cos(n * 0.9) * 90 * f * g.k, y + (20 + f * 90 + (n % 3) * 16) * g.k, () => pen.spot('dust', (1 - f) * g.k, [-16, -16, 16, 16], () => pen.shape(oval(0, 0, 10, 9, 0, 8), '#FFE08E', 4, 1))) }
  if (fell < 700) for (let n = 0; n < 8; n++) twinkle(pen, g.x + Math.cos(n * 0.785) * (120 + fell * 0.22) * g.k, g.ground - 170 * g.k + Math.sin(n * 0.785) * (90 + fell * 0.16) * g.k, 40 * (1 - fell / 700))
  party(s)
}

// ── Nghiêng Mâm ───────────────────────────────────────────────
const CANDY = ['#FF7F8C', '#FFC53D', '#62C46C', '#9B7BEA'] as const
export function platterScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, platter } = show, g = table(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), tall = view.h > view.w
  pen.still('platter', () => { meadow(pen, view.w, view.h, view.h * (tall ? 0.66 : 0.72), '#FFE9A3'); cloud(pen, view.w * 0.1, view.h * 0.16, 1); cloud(pen, view.w * 0.9, view.h * 0.2, 1.1) })
  const mean = (f: (p: Player) => number) => (racers.length ? racers.reduce((sum, p) => sum + f(p), 0) / racers.length : 0)
  const lean = playing && platter ? platter.tilt : { x: mean((p) => readTilt(p.count).x), y: mean((p) => readTilt(p.count).y) }
  c.save()
  c.translate(g.cx, g.cy)
  // It dips where everybody leans.
  if (!still && !done) { c.rotate(lean.x * 0.05); c.scale(1, 1 - lean.y * 0.05) }
  const rim = platter?.rim ?? true, r = g.r
  pen.spot(`tray${Math.round(r)}${g.flat}${rim}`, 1, [-r * 1.14, -r * g.flat * 1.14, r * 1.14, r * g.flat * 1.14 + 70], () => {
    pen.shape(oval(0, 34, r * 1.04, r * g.flat * 1.04, 0, 40), '#B8703F', 9, 3)
    pen.shape(oval(0, 0, r * 1.07, r * g.flat * 1.07, 0, 40), rim ? '#F0575F' : '#F2C79B', 10, 3)
    pen.shape(oval(0, 0, r * (rim ? 0.99 : 1.02), r * g.flat * (rim ? 0.99 : 1.02), 0, 40), '#FFE9B8', 8, 3, true)
    const ring = oval(0, 0, r * 0.3, r * g.flat * 0.3, 0, 24); pen.line([...ring, ring[0]], 8, '#FFC46B', 1)
  })
  const at = (x: number, y: number) => ({ x: x * r, y: y * r * g.flat })
  if (platter && show.phase !== 'try') {
    for (const h of platter.holes) { const p = at(h.x, h.y); paste(pen, p.x, p.y, () => pen.spot('hole', (HOLE * r) / 100, [-116, -110, 116, 110], () => { pen.shape(oval(0, 0, 100, 100 * g.flat, 0, 22), '#5E4A6B', 9, 2); pen.shape(oval(0, 14, 74, 62 * g.flat, 0, 18), '#3A2C45', 0) })) }
    if (!done) for (const q of platter.sweets) { const p = at(q.x, q.y), big = clamp((ms - q.at) / 260), fill = CANDY[q.n % 4]; paste(pen, p.x, p.y - 10 - (still ? 0 : Math.sin(t * 3 + q.n) * 5), () => pen.spot(`candy${fill}`, ((SWEET * r) / 48) * big, [-80, -50, 80, 50], () => { for (const d of [-1, 1]) pen.shape([[d * 34, 0], [d * 70, -30], [d * 62, 0], [d * 70, 30]], fill, 6, 2); pen.shape(oval(0, 0, 42, 40, 0, 16), fill, 8, 2); pen.line([[-16, -20], [4, -26]], 8, '#FFFFFF', 1) })) }
    const { bead, gone, ate } = platter, p = at(bead.x, bead.y), q = gone === null ? 0 : clamp((ms - gone) / 380), k = (BEAD * r) / 100
    if (!done && q < 1) {
      c.fillStyle = 'rgba(31,26,32,0.16)'; c.beginPath(); c.ellipse(p.x + 5, p.y + BEAD * r * 0.5, BEAD * r, BEAD * r * 0.6, 0, 0, 7); c.fill()
      paste(pen, p.x, p.y - BEAD * r * 0.5 + q * 40, () => pen.spot('bead', k * 1.25 * (1 - q), [-116, -116, 116, 116], () => { pen.shape(oval(0, 0, 100, 100, 0, 26), '#7FC4F0', 11, 3); pen.shape(oval(-34, -40, 20, 16, -0.6, 10), '#FFFFFF', 0); for (const d of [-1, 1]) { pen.c.fillStyle = INK; pen.c.beginPath(); pen.c.ellipse(d * 32, 4, 9, 13, 0, 0, 7); pen.c.fill() } pen.line([[-16, 28], [0, 38], [16, 28]], 8) }))
    }
    if (ate && ms - ate.at < 420) { const f = (ms - ate.at) / 420, o = at(ate.x, ate.y); for (let n = 0; n < 6; n++) twinkle(pen, o.x + Math.cos(n * 1.05) * (30 + f * 90), o.y + Math.sin(n * 1.05) * (24 + f * 70), 28 * (1 - f)) }
    if (gone !== null && ms - gone < GONE_MS && q < 1) puff(pen, p.x, p.y, 30 * (1 - q))
  }
  c.restore()
  racers.forEach((p, i) => {
    const { x, y } = g.spot(i), tilt = readTilt(p.count), sad = playing && platter?.gone !== null && platter?.gone !== undefined, glad = playing && !!platter?.ate && ms - platter.ate.at < 420
    s.friend(p, x, y, g.k * (tall ? 1.3 : 1.35), done ? idle(t, p.face, 'happy') : { mood: sad ? 'sad' : glad ? 'happy' : 'calm', lean: still ? 0 : tilt.x * 0.24, squash: still ? 0 : tilt.y * 0.05, look: clamp((g.cx - x) / 300, -1, 1), arms: [0.6, 0.6] })
    // Who leans where: the crew has to agree.
    const far = Math.hypot(tilt.x, tilt.y)
    if (!done && far > 0.2) { c.save(); c.translate(x, y - (tall ? 365 : 355) * g.k); c.rotate(Math.atan2(tilt.y, tilt.x)); c.fillStyle = FACES[p.face].main; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(26 + far * 46, 0); c.lineTo(8 + far * 20, -22); c.lineTo(8 + far * 20, 22); c.closePath(); c.fill(); c.stroke(); c.restore() }
  })
  party(s)
}

// ── Bút Chung ─────────────────────────────────────────────────
const STROKES = ['#E0455A', '#2F8F7E', '#5A62D6', '#E06A1F'] as const
const SHEET = 300
/** A picture as it should look, coloured in, in units of `SHEET`. */
const painted = (pen: Crayon, pic: number, k: number) => pen.spot(`pic${pic}`, k, [-SHEET * 1.1, -SHEET, SHEET * 1.1, SHEET], () => pen.shape(dotsOf(PICTURES[pic].line).map((d) => [d.x * SHEET, d.y * SHEET] as Pt), PICTURES[pic].fill, 12, 3))
export function sketchScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, sketch } = show
  if (!sketch) return
  const g = attic(racers.length, view, PAPER), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), w = PAPER.x * g.m, h = PAPER.y * g.m, ink = STROKES[sketch.done.length % 4]
  pen.still('sketch', () => {
    pen.sky(view.w, view.h)
    pen.shape([[-900, -900], [view.w + 900, -900], [view.w + 900, view.h + 900], [-900, view.h + 900]], '#FFE9B8', 10, 3, true)
    c.fillStyle = 'rgba(31,26,32,0.14)'; c.fillRect(g.cx - w + 12, g.cy - h + 14, w * 2, h * 2)
  })
  c.fillStyle = '#FFFFFF'; c.strokeStyle = INK; c.lineWidth = 9; c.beginPath(); c.rect(g.cx - w, g.cy - h, w * 2, h * 2); c.fill(); c.stroke()
  for (const d of [-1, 1]) paste(pen, g.cx + d * w, g.cy - h, () => pen.spot('tape', 1, [-70, -30, 70, 30], () => pen.shape(box(-60, -18, 120, 36, 4), '#FFE08E', 6, 1)), d * 0.7)
  if (done) {
    // All of them on the wall.
    const all = sketch.done.slice(-6), cols = Math.min(3, Math.max(1, all.length)), rows = Math.max(1, Math.ceil(all.length / 3)), k = Math.min((w * 1.8) / cols / (SHEET * 2.3), (h * 1.75) / rows / (SHEET * 2))
    c.globalAlpha = 0.55
    all.forEach((q, i) => paste(pen, g.cx + ((i % 3) - (cols - 1) / 2) * ((w * 1.8) / cols), g.cy + (Math.floor(i / 3) - (rows - 1) / 2) * ((h * 1.75) / rows), () => painted(pen, q.pic, k)))
    c.globalAlpha = 1
  } else {
    const rest = playing && sketch.resting, at = sketch.last?.at ?? 0
    if (rest) paste(pen, g.cx, g.cy, () => { const f = clamp((ms - at) / 260); c.globalAlpha = f; painted(pen, sketch.pic, g.m / SHEET); c.globalAlpha = 1 })
    else {
      c.save(); c.strokeStyle = '#C9C2DC'; c.lineWidth = 7; c.setLineDash([2, 17]); c.lineCap = 'round'; c.beginPath()
      PICTURES[sketch.pic].line.forEach(([x, y], i) => { const p = g.at({ x, y }); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y) })
      c.stroke(); c.restore()
      for (const d of sketch.dots) { const p = g.at(d); c.beginPath(); c.arc(p.x, p.y, d.hit ? 7 : 10, 0, 7); c.fillStyle = d.hit ? '#FFD84A' : '#8A7BA8'; c.fill() }
    }
    if (playing) {
      c.save(); c.strokeStyle = ink; c.lineWidth = 15; c.lineCap = c.lineJoin = 'round'; c.globalAlpha = rest ? 0.5 : 0.9; c.beginPath()
      sketch.line.forEach(([x, y], i) => { const p = g.at({ x, y }); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y) })
      const tip = g.at(sketch); if (!rest) c.lineTo(tip.x, tip.y)
      c.stroke(); c.restore()
      if (rest && sketch.last) for (let i = 0; i < sketch.last.hearts; i++) { const f = clamp((ms - at - 200 - i * 180) / 220); if (f > 0) paste(pen, g.cx + (i - (sketch.last.hearts - 1) / 2) * 120, g.cy + h - 90, () => pen.spot('heart', 0.3 * f * (1 + (1 - f) * 0.6), [-190, -190, 190, 190], () => pen.shape(dotsOf(PICTURES[5].line).map((d) => [d.x * 190, d.y * 190] as Pt), '#F0575F', 22, 2))) }
    }
    if (!rest) {
      const p = g.at(sketch)
      paste(pen, p.x, p.y, () => pen.spot(`crayon${ink}`, 0.9, [-60, -260, 150, 20], () => { pen.shape([[0, 0], [14, -56], [46, -38]], ink, 8, 2); pen.shape([[14, -56], [46, -38], [124, -196], [90, -214]], ink, 9, 3); pen.line([[34, -94], [64, -78]], 8); pen.line([[76, -184], [108, -166]], 8) }), clamp(-sketch.y * 1.6 - 0.2) * 1.5 + (still ? 0 : Math.sin(t * 9) * 0.04))
    }
  }
  const { flat, up } = sketch
  racers.forEach((p, i) => {
    const { x, y } = g.spot(i), tilt = readTilt(p.count), lr = flat.includes(p.id), ud = up.includes(p.id), glad = playing && sketch.resting, both = !playing
    s.friend(p, x, y, g.k * 1.3, done ? idle(t, p.face, 'happy') : { mood: glad ? 'happy' : 'calm', hop: glad && !still ? Math.abs(Math.sin(t * 7 + i)) * 26 : 0, lean: still || !(lr || both) ? 0 : tilt.x * 0.24, squash: still || !(ud || both) ? 0 : tilt.y * 0.06, look: lr || both ? tilt.x : 0, arms: [0.55, 0.55] })
    if (!playing || glad) return
    // Which way is theirs; the arrow they lean to is filled.
    const tall = view.h > view.w, size = tall ? 34 : 40, ax = tall ? x : x + Math.min(g.wide * 0.38, 150), ay = y - (tall ? 400 : 120) * g.k
    for (const [on, turn, v] of [[lr, 0, tilt.x], [lr, Math.PI, -tilt.x], [ud, Math.PI / 2, tilt.y], [ud, -Math.PI / 2, -tilt.y]] as const) if (on) { c.save(); c.translate(ax, ay); c.rotate(turn); c.beginPath(); c.moveTo(size * 1.5, 0); c.lineTo(size * 0.45, -size * 0.75); c.lineTo(size * 0.45, size * 0.75); c.closePath(); c.fillStyle = v > 0.15 ? '#FFC53D' : '#FFFFFF'; c.fill(); c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(); c.restore() }
  })
  party(s)
}

// ── Đá Bóng ───────────────────────────────────────────────────
const SHIRTS = ['#F2793C', '#3FA793'] as const
const football = (pen: Crayon, k: number) => pen.spot('football', k, [-62, -62, 62, 62], () => {
  pen.shape(oval(0, 0, 50, 50, 0, 20), '#FFFFFF', 10, 2)
  pen.shape(oval(0, 0, 17, 17, 0.3, 5), INK, 4, 0)
  for (let i = 0; i < 5; i++) { const a = 0.3 + (i / 5) * Math.PI * 2; pen.line([[Math.cos(a) * 17, Math.sin(a) * 17], [Math.cos(a) * 40, Math.sin(a) * 40]], 6, INK, 0) }
})
export function soccerScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, soccer } = show
  if (!soccer) return
  const g = pitch(view, FIELD, NET), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), X = FIELD.x * g.m, Y = FIELD.y * g.m, P = soccer.posts * g.m, D = NET * g.m
  pen.still(`pitch${show.size}`, () => {
    pen.sky(view.w, view.h)
    pen.shape([[-900, -900], [view.w + 900, -900], [view.w + 900, view.h + 900], [-900, view.h + 900]], '#E3F5D6', 10, 3, true)
    pen.shape(box(g.cx - X - 14, g.cy - Y - 14, X * 2 + 28, Y * 2 + 28, 0.34 * g.m), '#8FD07A', 10, 3)
    const line = (pts: Pt[]) => pen.line(pts, 9, '#FFFFFF', 1)
    line([[g.cx, g.cy - Y + 8], [g.cx, g.cy + Y - 8]])
    line(oval(g.cx, g.cy, 0.3 * g.m, 0.3 * g.m, 0, 30))
    for (const d of [-1, 1]) {
      const x = g.cx + d * X
      pen.shape(box(Math.min(x, x + d * D), g.cy - P, D, P * 2, 14), '#F4F1FA', 9, 1)
      for (let i = 1; i < 5; i++) pen.line([[x + d * 6, g.cy - P + (P * 2 * i) / 5], [x + d * (D - 8), g.cy - P + (P * 2 * i) / 5]], 4, '#9AA6C2', 0)
      pen.line([[x + d * D * 0.5, g.cy - P + 8], [x + d * D * 0.5, g.cy + P - 8]], 4, '#9AA6C2', 0)
      pen.line([[x, g.cy - P], [x, g.cy + P]], 14, d < 0 ? SHIRTS[0] : SHIRTS[1], 1)
      line([[x - d * 8, g.cy - P - 0.12 * g.m], [x - d * 0.34 * g.m, g.cy - P - 0.12 * g.m], [x - d * 0.34 * g.m, g.cy + P + 0.12 * g.m], [x - d * 8, g.cy + P + 0.12 * g.m]])
    }
  })
  const goal = playing ? soccer.goal : null, home = (side: number, i: number) => ({ x: (side ? 1 : -1) * (i % 2 ? 1.05 : 0.5), y: i % 2 ? 0.16 : -0.16 }), b = g.at(soccer.ball), roll = soccer.ball.x * 9 + soccer.ball.y * 4
  const draw: { y: number; go: () => void }[] = racers.map((p) => {
    const r = soccer.runners.find((q) => q.id === p.id), mates = racers.filter((q) => q.side === p.side), at = g.at(r && (playing || done || show.phase === 'reveal') ? r : mates.length > 1 ? home(p.side, mates.indexOf(p)) : { ...home(p.side, 0), y: 0 }), run = r ? Math.hypot(r.vx, r.vy) : 0, kick = r && playing ? clamp((ms - r.kickAt) / 240) : 1
    return { y: at.y, go: () => {
      // Whose side: a ring under the feet, seen from the sofa.
      c.beginPath(); c.ellipse(at.x, at.y + 6, 74 * g.k * 2, 30 * g.k * 2, 0, 0, 7); c.fillStyle = SHIRTS[p.side]; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1; c.lineWidth = 6; c.strokeStyle = SHIRTS[p.side]; c.stroke()
      s.friend(p, at.x, at.y + 12, g.k * 1.55, done ? idle(t, p.face, p.rank === 1 ? 'happy' : 'sad')
        : goal ? (goal.side === p.side ? { mood: 'happy', arms: [1, 1], hop: still ? 0 : Math.abs(Math.sin(t * 9)) * 60 } : { mood: 'sad', arms: [0.1, 0.1] })
          : { mood: run > 0.3 ? 'busy' : moodOf(p, show, now), look: clamp((b.x - at.x) / 200, -1, 1), lean: still ? 0 : clamp((r?.vx ?? 0) * 0.24, -0.3, 0.3) + (kick < 1 ? Math.sin(kick * Math.PI) * 0.2 * (b.x > at.x ? 1 : -1) : 0), hop: still || run < 0.15 ? 0 : Math.abs(Math.sin(t * 13 + p.face)) * 20 * Math.min(1, run), arms: run > 0.3 ? [0.4 + Math.sin(t * 13) * 0.3, 0.4 - Math.sin(t * 13) * 0.3] : [0.25, 0.25] })
    } }
  })
  // On top of everybody: the ball is never to be lost behind somebody.
  if (!done) draw.push({ y: Infinity, go: () => {
    c.fillStyle = 'rgba(31,26,32,0.2)'; c.beginPath(); c.ellipse(b.x, b.y + BALL * g.m * 0.7, BALL * g.m, BALL * g.m * 0.4, 0, 0, 7); c.fill()
    paste(pen, b.x, b.y, () => football(pen, (BALL * g.m * 1.16) / 50), still ? 0 : roll)
  } })
  draw.sort((a, q) => a.y - q.y).forEach((d) => d.go())
  if (goal && !still) { const f = (ms - goal.at) / 900; if (f < 1) for (let n = 0; n < 10; n++) twinkle(pen, b.x + Math.cos(n * 0.63) * (40 + f * 260), b.y + Math.sin(n * 0.63) * (40 + f * 220), 50 * (1 - f)) }
  party(s)
}

// ── Tâm Đầu Ý Hợp ─────────────────────────────────────────────
export function mindScene(s: Scene) {
  const { pen, view, show, now } = s, { racers, mind } = show
  if (!mind) return
  const g = parlour(racers.length + (racers.length === 1 ? 1 : 0), view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), ask = playing ? mind.now : null, shown = playing ? mind.shown : null
  pen.still('parlour', () => {
    pen.sky(view.w, view.h)
    pen.shape([[-900, view.h * 0.16], [view.w + 900, view.h * 0.15], [view.w + 900, view.h + 900], [-900, view.h + 900]], '#D9F2E3', 10, 3, true)
  })
  const flock = [...racers.map((p) => p.id), ...(racers.length === 1 ? [GUEST] : [])], go = shown ? ease(clamp((ms - shown.at) / 480)) : 0, peek = playing && mind.peeks(ms)
  flock.forEach((id, i) => {
    const p = racers[i], home = g.spot(i), way = ask ? mind.picks.get(id) : undefined, mates = flock.filter((q) => mind.picks.get(q) === way), to = shown && way !== undefined ? g.on(way, mates.indexOf(id), mates.length) : home
    const x = home.x + (to.x - home.x) * go, y = home.y + (to.y - home.y) * go - Math.sin(go * Math.PI) * 160 * g.k, glad = !!shown && shown.won > 0 && mates.length > racers.length / 2
    // Without a phone: looks at what it wants, for a moment.
    const look = peek && (!p || p.bot) ? mind.wants(id) : -1, side = look === 1 ? 1 : look === 3 ? -1 : 0
    const pose: Pose = done || glad ? idle(t, i, 'happy') : shown ? { mood: 'sad', arms: [0.15, 0.15] } : look >= 0 ? { mood: 'busy', look: side, lean: side * 0.3, hop: look === 0 && !still ? 46 : 0, squash: look === 2 ? 0.14 : 0, arms: [side < 0 || look === 0 ? 1 : 0.2, side > 0 || look === 0 ? 1 : 0.2] } : ask && way !== undefined ? { mood: 'happy', arms: [0.9, 0.9] } : idle(t, i, 'calm')
    if (p) s.friend(p, x, y, g.k * (1.3 - go * 0.3), pose)
    else friend(pen, bossOf(show), x, y, g.k * (1.3 - go * 0.3), t, pose, false)
  })
  if (shown && shown.won && ms - shown.at > 420 && ms - shown.at < 1500 && !still) for (let n = 0; n < 10; n++) { const f = (ms - shown.at - 420) / 1080; twinkle(pen, g.cx + Math.cos(n * 0.63) * (120 + f * 460), g.cy + Math.sin(n * 0.63) * (90 + f * 300), 50 * (1 - f)) }
  party(s)
}

// ── Ban Nhạc Mochi ────────────────────────────────────────────
const noteShape = (pen: Crayon, k: number, fill: string) => pen.spot(`note${fill}`, k, [-70, -130, 90, 60], () => { pen.line([[32, 0], [32, -104]], 13); pen.shape([[32, -104], [74, -78], [70, -40], [54, -62], [32, -70]], fill, 7, 1); pen.shape(oval(0, 8, 44, 34, -0.35, 20), fill, 10, 2) })
/** A white one would be lost on white paper. */
const tint = (face: number) => (/^#F[0-9A-F]F[0-9A-F]F[0-9A-F]$/i.test(FACES[face].main) ? '#5AA9E6' : FACES[face].main)
/** Four things to make music with, held in front. */
const PLAYS: readonly ((pen: Crayon) => void)[] = [
  // A trumpet,
  (pen) => { pen.line([[-70, 0], [50, 0]], 20, '#FFC53D', 1); pen.shape([[40, -14], [96, -46], [96, 46], [40, 14]], '#FFD84A', 8, 2); pen.shape(oval(-14, 14, 32, 22, 0, 16), '#FFE08E', 8, 1); for (const x of [-30, -12, 6]) pen.line([[x, -8], [x, -20]], 9) },
  // a drum,
  (pen) => { pen.shape([[-62, -26], [62, -26], [56, 48], [-56, 48]], '#F0575F', 9, 2); pen.shape(oval(0, -26, 64, 20, 0, 22), '#FFFFFF', 9, 1); pen.line([[-58, 10], [-20, 40], [0, 6], [20, 40], [58, 10]], 6, '#FFE08E') },
  // a guitar,
  (pen) => { pen.line([[10, -6], [104, -62]], 16, '#8B5E3C', 1); pen.shape(oval(-30, 16, 50, 40, -0.5, 20), '#E8924A', 9, 2); pen.shape(oval(-26, 14, 14, 12, 0, 12), '#5E4A6B', 5) },
  // and bells in a row.
  (pen) => { ['#F0575F', '#FFC53D', '#4DB868', '#5AA9E6'].forEach((f, i) => pen.shape(box(-78 + i * 40, -34 + i * 7, 34, 72 - i * 14, 8), f, 7, 1)) },
]
export function bandScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, band } = show
  if (!band) return
  const g = gig(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), small = Math.max(0.62, Math.min(1, g.k * 1.15))
  pen.still('band', () => {
    pen.sky(view.w, view.h, '#FFE0EC')
    pen.shape([[-400, g.ground - 40], [view.w + 400, g.ground - 40], [view.w + 400, view.h + 400], [-400, view.h + 400]], '#E8A566', 9, 3, true)
    // Little flags over the stage.
    const from = view.h * (view.h > view.w ? 0.18 : 0.178), flags = Math.round(view.w / 130)
    pen.line([[-20, from - 14], [view.w / 2, from + 16], [view.w + 20, from - 14]], 6)
    for (let i = 0; i < flags; i++) { const x = ((i + 0.5) / flags) * view.w, y = from + 14 - ((x / view.w - 0.5) ** 2) * 110; pen.shape([[x - 24, y], [x + 24, y], [x, y + 44]], ['#FFB4C8', '#FFD84A', '#A9D6F2', '#A6DB98'][i % 4], 6, 1) }
  })
  const beat = playing && !still ? ((ms - 3000) / band.beat) % 1 : 0, bob = Math.max(0, Math.sin(beat * Math.PI * 2)) * 8
  racers.forEach((p, i) => {
    const { x, y } = g.spot(i), colour = tint(p.face)
    if (!done) {
      c.globalAlpha = 0.35; c.strokeStyle = colour; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, g.top); c.lineTo(x, g.ring - 62 * small); c.stroke(); c.globalAlpha = 1
      const near = playing && band.notes.some((q) => q.who.includes(p.id) && !q.got[p.id] && Math.abs(q.due - ms) < 200)
      c.beginPath(); c.arc(x, g.ring, 60 * small, 0, 7); c.fillStyle = near ? '#FFF6C9' : '#FFFFFF'; c.fill(); c.lineWidth = near ? 15 : 9; c.strokeStyle = near ? '#4DB868' : INK; c.stroke()
    }
    const heard = playing ? band.heard.slice().reverse().find((q) => q.id === p.id) : undefined, hit = heard ? clamp((ms - heard.at) / 320) : 1, miss = playing ? band.missed.slice().reverse().find((q) => q.id === p.id) : undefined, sad = miss && ms - miss.at < 600, q = show.phase === 'try' ? 0 : hit < 1 ? Math.sin(hit * Math.PI) : 0
    s.friend(p, x, y, g.k * MOCHI, done ? idle(t, p.face, 'happy') : { mood: sad ? 'sad' : hit < 1 ? 'happy' : 'calm', hop: still ? 0 : q * 34 + bob, lean: still ? 0 : Math.sin(t * 2.2 + i) * 0.03, arms: [0.45, 0.45 + q * 0.4] })
    if (!done) paste(pen, x + 6 * g.k, y - (84 + (still ? 0 : q * 34 + bob)) * g.k, () => { c.scale(g.k * 1.12, g.k * 1.12); pen.spot(`plays${i % 4}`, 1, [-110, -90, 130, 80], () => PLAYS[i % 4](pen)) }, still ? 0 : q * -0.14)
    if (heard && hit < 1) for (let n = 0; n < (heard.fine ? 7 : 4); n++) twinkle(pen, x + Math.cos(n * 0.9) * (40 + hit * 100) * small, g.ring + Math.sin(n * 0.9) * (40 + hit * 100) * small, 34 * (1 - hit), heard.fine ? '#FFD84A' : '#FFFFFF')
  })
  if (playing) for (const q of band.notes) for (const id of q.who) {
    if (q.got[id]) continue
    const i = racers.findIndex((p) => p.id === id), f = (ms - (q.due - BAND_LEAD_MS)) / BAND_LEAD_MS
    if (i < 0 || f < 0 || f > 1.3) continue
    const all = q.who.length > 1, k = small * (all ? 0.92 : 0.7)
    c.globalAlpha = f > 1 ? clamp((1.3 - f) / 0.3) : clamp(f * 6)
    paste(pen, g.spot(i).x - 4, g.top + (g.ring - g.top) * f + 14 * k, () => noteShape(pen, k, all ? '#FFC53D' : tint(racers[i].face)))
    c.globalAlpha = 1
  }
  party(s)
}

// ── Bắt Ma ────────────────────────────────────────────────────
const NIGHT = '#2E2745'
const ghostShape = (pen: Crayon, big: boolean) => pen.spot(`ghost${big}`, 1, [-120, -130, 120, 130], () => {
  const fill = big ? '#D9C6F5' : '#FFFFFF'
  pen.shape([[-82, 96], [-90, -10], [-62, -84], [0, -110], [62, -84], [90, -10], [82, 96], [52, 70], [26, 100], [0, 72], [-26, 100], [-52, 70]], fill, 10, 3)
  for (const d of [-1, 1]) { pen.c.fillStyle = INK; pen.c.beginPath(); pen.c.ellipse(d * 32, -22, 12, 17, 0, 0, 7); pen.c.fill(); pen.shape(oval(d * 56, 8, 13, 8, 0, 10), '#FFB4C8', 0) }
  pen.shape(oval(0, 14, big ? 20 : 12, big ? 15 : 14, 0, 12), '#F0575F', 5)
})
const batShape = (pen: Crayon) => pen.spot('bat', 1, [-130, -90, 130, 110], () => {
  for (const d of [-1, 1]) pen.shape([[d * 26, -10], [d * 74, -54], [d * 112, -6], [d * 84, 4], [d * 68, 34], [d * 40, 20]], '#8A6BC9', 8, 2)
  pen.shape(oval(0, 12, 42, 46, 0, 18), '#A98BE0', 8, 2)
  for (const d of [-1, 1]) { pen.shape([[d * 12, -28], [d * 32, -60], [d * 38, -18]], '#A98BE0', 7, 2); pen.line([[d * 8, 10], [d * 18, 15], [d * 28, 10]], 7) }
})
/** What the torches show, everything in its place; drawn once, seen through each light. */
function inTheAttic(s: Scene, attic_: Ghosts, g: ReturnType<typeof attic>, ms: number) {
  const { pen } = s, still = calmly(), t = s.now / 1000
  for (const b of attic_.bats) if (ms > b.from) { const p = g.at(b); paste(pen, p.x + (b.stir > 0 && !still ? Math.sin(t * 50) * 5 : 0), p.y, () => { pen.c.scale(g.m / 560, g.m / 560); batShape(pen) }) }
  for (const q of attic_.ghosts) { const p = g.at(q), k = (g.m / (q.kind === 'to' ? 400 : 620)) * (1 - q.hold * 0.25); paste(pen, p.x + (q.lit && !still ? Math.sin(t * 40) * 4 : 0), p.y + (still ? 0 : Math.sin(t * 3 + q.n) * 6), () => { pen.c.scale(k, k); ghostShape(pen, q.kind === 'to') }) }
}
export function ghostScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, ghosts } = show
  if (!ghosts) return
  const g = attic(racers.length, view, ROOM), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), w = ROOM.x * g.m, h = ROOM.y * g.m, x0 = g.cx - w, y0 = g.cy - h
  pen.still('attic-page', () => { pen.sky(view.w, view.h, '#DAD3F5') })
  const room = () => paste(pen, g.cx, g.cy, () => pen.spot(`attic${Math.round(g.m)}`, 1, [-w, -h, w, h], () => {
    pen.shape([[-w - 900, -h - 900], [w + 900, -h - 900], [w + 900, h + 900], [-w - 900, h + 900]], '#F3D9A8', 0, 3, true)
    for (let i = 1; i < 5; i++) pen.line([[-w - 20, -h + (i * h * 2) / 5], [w + 20, -h + (i * h * 2) / 5 + 6]], 7, '#C98F55', 1)
    pen.shape(box(-w * 0.86, h * 0.3, w * 0.24, h * 0.6, 14), '#B8703F', 9, 2); pen.line([[-w * 0.86, h * 0.5], [-w * 0.62, h * 0.5]], 8, INK, 1)
    pen.shape(oval(w * 0.72, -h * 0.5, h * 0.24, h * 0.3, 0, 22), '#CDEBFA', 10, 2); pen.line([[w * 0.72, -h * 0.8], [w * 0.72, -h * 0.2]], 7, INK, 1); pen.line([[w * 0.72 - h * 0.24, -h * 0.5], [w * 0.72 + h * 0.24, -h * 0.5]], 7, INK, 1)
    pen.shape(box(w * 0.48, h * 0.42, w * 0.2, h * 0.46, 12), '#F0575F', 9, 2); pen.shape(box(w * 0.53, h * 0.18, w * 0.13, h * 0.24, 10), '#8EC9F0', 8, 2)
  }))
  const frame = () => { c.beginPath(); c.rect(x0, y0, w * 2, h * 2) }
  c.save(); frame(); c.clip()
  if (playing || show.phase === 'try') {
    c.fillStyle = NIGHT; c.fillRect(x0, y0, w * 2, h * 2)
    // To try: everybody has their light already.
    const on = show.phase === 'try' ? racers.map((p) => { const q = readTilt(p.count); return { id: p.id, x: q.x * ROOM.x, y: q.y * ROOM.y } }) : ghosts.dark(ms) ? [] : ghosts.lights
    for (const l of on) {
      const p = g.at(l), who = racers.find((q) => q.id === l.id), r = BEAM * g.m * (who?.kid ? 1.35 : 1)
      c.save(); c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.clip(); room(); if (playing) inTheAttic(s, ghosts, g, ms); c.restore()
      c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.lineWidth = 9; c.strokeStyle = who ? FACES[who.face].main : '#FFD84A'; c.stroke()
    }
    if (playing) {
      // Eyes in the dark, and the ring that fills while one is held.
      for (const q of ghosts.ghosts) {
        const p = g.at(q), big = q.kind === 'to' ? 1.5 : 1, e = g.m / 620
        if (!q.lit && (t * 0.7 + q.n * 0.37) % 1 < 0.72) for (const d of [-1, 1]) { c.fillStyle = '#FFF6C9'; c.beginPath(); c.ellipse(p.x + d * 30 * e * big, p.y - 22 * e * big, 13 * e * big, 18 * e * big, 0, 0, 7); c.fill() }
        if (q.hold > 0.03) { c.beginPath(); c.arc(p.x, p.y, BEAM * 0.72 * g.m * big * 0.9, -1.57, -1.57 + q.hold * 6.283); c.lineWidth = 13; c.lineCap = 'round'; c.strokeStyle = q.lit > 1 ? '#FFC53D' : '#4DB868'; c.stroke() }
      }
    }
  } else { room(); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(x0, y0, w * 2, h * 2) }
  const { caught } = ghosts
  if (playing && caught && ms - caught.at < 800) {
    const f = (ms - caught.at) / 800, p = g.at(caught), home = racers.findIndex((q) => q.id === caught.by[0]), to = g.spot(Math.max(0, home)), e = f * f
    for (let n = 0; n < 7; n++) twinkle(pen, p.x + Math.cos(n * 0.9) * (30 + f * 120), p.y + Math.sin(n * 0.9) * (30 + f * 120), 34 * (1 - f))
    paste(pen, p.x + (to.x - p.x) * e, p.y + (to.y - 120 * g.k - p.y) * e, () => { const k = (g.m / 560) * (1 - f * 0.8); c.scale(k, k); ghostShape(pen, caught.kind === 'to') }, still ? 0 : f * 5)
  }
  c.restore()
  c.strokeStyle = INK; c.lineWidth = 9; frame(); c.stroke()
  const scared = playing && ghosts.dark(ms)
  racers.forEach((p, i) => {
    const { x, y } = g.spot(i), tilt = readTilt(p.count), glad = playing && !!caught && ms - caught.at < 600 && caught.by.includes(p.id)
    s.friend(p, x, y, g.k * 1.3, done ? idle(t, p.face, 'happy') : { mood: scared ? 'sad' : glad ? 'happy' : 'calm', hop: glad && !still ? Math.sin(((ms - caught.at) / 600) * Math.PI) * 40 : 0, lean: still ? (0) : scared ? Math.sin(t * 40) * 0.03 : tilt.x * 0.2, look: clamp(tilt.x * 1.4, -1, 1), arms: scared ? [1, 1] : [0.2, 0.75] })
  })
  party(s)
}

// ── Mê Cung Tối ───────────────────────────────────────────────
const CELL = 200
/** The walls of a maze, each once. */
export function wallsOf({ w, h, open }: Plan): Pt[][] {
  const walls: Pt[][] = [[[0, 0], [w, 0]], [[0, 0], [0, h]]]
  open.forEach((bits, c) => { const x = c % w, y = Math.floor(c / w); if (!(bits & 1)) walls.push([[x + 1, y], [x + 1, y + 1]]); if (!(bits & 2)) walls.push([[x, y + 1], [x + 1, y + 1]]) })
  return walls
}
function mazePicture(pen: Crayon, plan: Plan) {
  const { w, h, pits, exit } = plan, mid = (c: number) => [((c % w) + 0.5) * CELL, (Math.floor(c / w) + 0.5) * CELL] as const
  // Far over the edge: a crayon rounds its corners.
  pen.shape([[-900, -900], [w * CELL + 900, -900], [w * CELL + 900, h * CELL + 900], [-900, h * CELL + 900]], '#FFF0C2', 0, 3, true)
  for (const c of pits) { const [x, y] = mid(c); pen.shape(oval(x, y, 54, 50, 0, 20), '#5E4A6B', 8, 2); pen.shape(oval(x, y + 7, 38, 30, 0, 16), '#3A2C45', 0) }
  const [x, y] = mid(exit)
  pen.shape([[x - 42, y + 62], [x - 42, y - 20], [x - 24, y - 54], [x + 24, y - 54], [x + 42, y - 20], [x + 42, y + 62]], '#7FDD8A', 9, 2)
  pen.shape(oval(x + 20, y + 10, 7, 7, 0, 10), '#FFD84A', 4)
  for (const line of wallsOf(plan)) pen.line(line.map(([a, b]) => [a * CELL, b * CELL] as Pt), 22, '#8A6BC9', 2)
}
export function mazeScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, maze } = show
  if (!maze) return
  const { plan } = maze, g = cave(racers.length, plan.w, plan.h, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), k = g.cell / CELL, across = plan.w * g.cell, down = plan.h * g.cell
  pen.still('cave', () => { pen.sky(view.w, view.h, '#DAD3F5'); for (const [x, y, r] of [[0.06, 0.16, 20], [0.94, 0.12, 24], [0.9, 0.3, 14]] as const) twinkle(pen, view.w * x, view.h * y, r * 1.6, '#FFD15C') })
  const px = g.x + maze.x * g.cell, py = g.y + maze.y * g.cell, lit = !playing || maze.lit(ms), lamp = maze.lamp * g.cell * (still ? 1 : 1 + Math.sin(t * 7) * 0.015)
  // Before it starts: some other maze, so as not to give this one away.
  const waits = show.phase === 'try' || show.phase === 'count'
  const picture = () => paste(pen, g.x, g.y, () => pen.spot(waits ? `maze${show.size}` : `maze${maze.key}`, k, [-14, -14, plan.w * CELL + 14, plan.h * CELL + 14], () => mazePicture(pen, waits ? planOf(7, show.size) : plan)))
  const frame = () => { c.beginPath(); c.rect(g.x - 12, g.y - 12, across + 24, down + 24) }
  if (lit) { c.save(); frame(); c.clip(); picture(); if (!playing) { frame(); c.fillStyle = 'rgba(255,255,255,0.62)'; c.fill() } c.restore() }
  else {
    c.fillStyle = '#2E2745'; frame(); c.fill()
    c.save()
    frame(); c.clip()
    c.beginPath(); c.arc(px, py, lamp, 0, 7); c.clip()
    picture()
    const edge = c.createRadialGradient(px, py, lamp * 0.6, px, py, lamp * 0.97)
    edge.addColorStop(0, 'rgba(46,39,69,0)'); edge.addColorStop(1, 'rgba(46,39,69,1)')
    c.fillStyle = edge; c.fillRect(px - lamp, py - lamp, lamp * 2, lamp * 2)
    c.restore()
    // The rim of the cut, or it shimmers.
    c.save(); frame(); c.clip(); c.beginPath(); c.arc(px, py, lamp, 0, 7); c.lineWidth = 6; c.strokeStyle = '#2E2745'; c.stroke(); c.restore()
  }
  c.strokeStyle = INK; c.lineWidth = 9; frame(); c.stroke()
  const driver = racers.find((p) => p.id === maze.driver), fell = maze.fellAt !== null ? clamp((ms - maze.fellAt) / 420) : 0
  if (playing && driver && fell < 1) s.friend(driver, px, py + g.cell * 0.27, k * 0.42 * (1 - fell), maze.foundAt !== null ? idle(t, driver.face, 'happy') : { mood: fell ? 'sad' : 'calm', arms: [0.5, 0.5], lean: still ? 0 : readTilt(driver.count).x * 0.16, look: readTilt(driver.count).x })
  if (playing && maze.foundAt !== null && ms > maze.foundAt) { const f = clamp((ms - maze.foundAt) / 700); for (let n = 0; n < 8; n++) twinkle(pen, px + Math.cos(n * 0.79) * (30 + f * 130), py + Math.sin(n * 0.79) * (30 + f * 130), 34 * (1 - f)) }
  racers.forEach((p, i) => {
    const { x, y } = g.spot(i), tilt = readTilt(p.count), leads = playing && p === driver
    s.friend(p, x, y, g.k * 1.3, done ? idle(t, p.face, 'happy') : { mood: maze.foundAt !== null ? 'happy' : fell ? 'sad' : 'calm', lean: still || (playing && !leads) ? 0 : tilt.x * 0.2, squash: still || (playing && !leads) ? 0 : tilt.y * 0.05, look: clamp((view.w / 2 - x) / 300, -1, 1), arms: leads ? [0.6, 0.6] : [0.3, 0.7] })
  })
  party(s)
}

// ── Bóng Chuyền ───────────────────────────────────────────────
const volleyball = (pen: Crayon, k: number) => pen.spot('volleyball', k, [-62, -62, 62, 62], () => { pen.shape(oval(0, 0, 50, 50, 0, 20), '#FFFFFF', 9, 2); pen.shape([[-44, -20], [-10, -46], [22, -44], [-6, -14], [-34, 24]], '#FFD15C', 5, 1); pen.shape([[6, 46], [40, 24], [48, -6], [20, 10], [-4, 40]], '#8EC9F0', 5, 1) })
/** Where the ball is: over the net in an arc, flat after a smash, high after a dig. */
export function volleyAt(show: Show, ms: number, view: View) {
  const { volley, racers } = show, b = volley?.ball, g = beach(view)
  if (!b) return null
  const place = (id: string | null) => { const p = racers.find((q) => q.id === id), crew = p ? racers.filter((q) => q.side === p.side) : []; return p ? { x: g.spot(p.side, crew.indexOf(p), crew.length), y: g.top - 60 * g.scale } : { x: g.x, y: -80 } }
  const from = place(b.from), to = place(b.to), q = (ms - b.start) / Math.max(1, b.due - b.start)
  // Too late: on into the sand.
  if (q > 1) { const f = clamp((ms - b.due) / 420); return { x: to.x - (b.side ? -1 : 1) * 30 * f, y: to.y + (g.ground - 30 * g.scale - to.y) * f * f, to, b } }
  const high = b.touch === 2 ? g.scale * 420 : b.from === null ? 0 : b.power === 'smash' ? g.scale * 90 : g.scale * 330
  return { x: from.x + (to.x - from.x) * clamp(q), y: from.y + (to.y - from.y) * clamp(q) - Math.sin(clamp(q) * Math.PI) * high, to, b }
}
export function volleyScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, volley } = show, g = beach(view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), w = view.w
  pen.still('beach', () => {
    pen.sky(view.w, view.h, '#CDEBFA'); sun(pen, w * 0.9, 150); cloud(pen, w * 0.18, view.h * 0.16, 1); cloud(pen, w * 0.68, view.h * 0.22, 0.9)
    pen.shape([[-400, g.sand - 70], [w + 400, g.sand - 76], [w + 400, g.sand + 60], [-400, g.sand + 60]], '#8ED0EE', 9, 2)
    pen.shape([[-400, g.sand], [w * 0.3, g.sand - 12], [w * 0.7, g.sand + 8], [w + 400, g.sand - 6], [w + 400, view.h + 400], [-400, view.h + 400]], '#FFE3A3', 9, 3, true)
    pen.line([[w * 0.04, g.ground + 34], [w * 0.96, g.ground + 34]], 12, '#FFFFFF', 1)
    for (const x of [0.04, 0.96]) pen.line([[w * x, g.ground + 34], [w * (x < 0.5 ? x + 0.05 : x - 0.05), g.sand + 24]], 12, '#FFFFFF', 1)
  })
  // The net, seen from its edge, a little from the side.
  paste(pen, g.x, g.ground + 16, () => pen.spot('net', g.scale * 1.22, [-60, -470, 60, 20], () => {
    pen.shape([[-26, -430], [30, -400], [30, -190], [-26, -214]], '#FFFFFF', 7, 1)
    for (let i = 1; i < 5; i++) pen.line([[-26, -430 + i * 43], [30, -400 + i * 42]], 5, '#9AA6C2', 1)
    for (const x of [-8, 12]) pen.line([[x, -424 + x], [x, -204 + x]], 5, '#9AA6C2', 1)
    for (const [x, y] of [[-28, 0], [32, 16]] as const) pen.line([[x, y], [x, y - 450]], 15, '#F0575F', 2)
  }))
  const at = playing ? volleyAt(show, ms, view) : null, { last = null, point = null } = volley ?? {}, sides = [0, 1].map((side) => racers.filter((p) => p.side === side)), won = point && playing && ms - point.at < 1300 ? point : null
  for (const p of racers) {
    const crew = sides[p.side], x = g.spot(p.side, crew.indexOf(p), crew.length), q = struck(p, s), mine = at?.b.to === p.id, smash = last?.id === p.id && last.touch === 2 && ms - last.at < 380 ? (ms - last.at) / 380 : 1
    s.friend(p, x, g.ground, g.scale * MOCHI, done ? idle(t, p.face, p.rank === 1 ? 'happy' : 'sad')
      : won ? (won.side === p.side ? { mood: 'happy', arms: [1, 1], hop: still ? 0 : Math.abs(Math.sin(t * 9)) * 50 } : { mood: 'sad', arms: [0.1, 0.1], lean: won.id === p.id && !still ? 0.2 : 0 })
        : smash < 1 ? { mood: 'busy', arms: [1, 1], hop: still ? 0 : Math.sin(smash * Math.PI) * 120, lean: (p.side ? -1 : 1) * 0.16 }
          : q < 1 ? { mood: 'busy', arms: [0.9, 0.9], hop: still ? 0 : Math.sin(q * Math.PI) * 40 }
            : { ...idle(t, p.face, 'calm'), look: at ? clamp((at.x - x) / 300, -1, 1) : p.side ? -0.6 : 0.6, arms: mine ? [0.6, 0.6] : [0.2, 0.2] })
  }
  if (at && playing) {
    const left = clamp((at.b.due - ms) / 900), now_ = left === 0, k = g.scale
    c.beginPath(); c.arc(at.to.x, at.to.y, (70 + left * 190) * k, 0, 7); c.lineWidth = now_ ? 14 : 10; c.strokeStyle = now_ ? '#4DB868' : at.b.side ? '#3FA793' : '#F2793C'; c.globalAlpha = now_ ? 1 : 0.3 + (1 - left) * 0.7; c.stroke(); c.globalAlpha = 1
    c.fillStyle = 'rgba(31,26,32,0.16)'; c.beginPath(); c.ellipse(at.x, g.ground + 14, 46 * k, 13 * k, 0, 0, 7); c.fill()
    if (at.b.power === 'smash' && at.b.touch === 1) { const old = volleyAt(show, ms - 70, view); if (old) { c.strokeStyle = '#FFC53D'; c.lineWidth = 34 * k; c.lineCap = 'round'; c.globalAlpha = 0.6; c.beginPath(); c.moveTo(old.x, old.y); c.lineTo(at.x, at.y); c.stroke(); c.globalAlpha = 1 } }
    paste(pen, at.x, at.y, () => volleyball(pen, k * 0.95), still ? 0 : t * (at.b.side ? 5 : -5))
  }
  if (won) { const f = (ms - won.at) / 1300, loser = racers.find((p) => p.id === won.id), crew = loser ? sides[loser.side] : [], x = loser ? g.spot(loser.side, crew.indexOf(loser), crew.length) : g.x; if (f < 0.4) puff(pen, x, g.ground - 10, 60 * (1 - f * 2.5)); paste(pen, x + (won.side ? -1 : 1) * 70 * g.scale * (1 + f), g.ground - 34 * g.scale, () => volleyball(pen, g.scale * 0.95), f * 3) }
  if (last && playing && ms - last.at < 420 && last.fine) { const p = racers.find((r) => r.id === last.id), crew = p ? sides[p.side] : [], x = p ? g.spot(p.side, crew.indexOf(p), crew.length) : 0, f = (ms - last.at) / 420; for (let n = 0; n < (last.power === 'smash' ? 10 : 6); n++) twinkle(pen, x + Math.cos(n * 0.9) * (50 + f * 130) * g.scale, g.top - 60 * g.scale + Math.sin(n * 0.9) * (50 + f * 130) * g.scale, 36 * (1 - f)) }
  party(s)
}

// ── Diễn Đi Đoán Nào ──────────────────────────────────────────
export function mimeScene(s: Scene) {
  const { pen, view, show, now } = s, { racers, mime } = show, g = theatre(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), top = g.floor - 560 * g.k
  pen.still('theatre', () => {
    pen.sky(view.w, view.h, '#FFE9D2')
    const a = g.half
    pen.shape(box(g.x - a, top, a * 2, g.floor - top + 30, 20), '#FFF2BF', 9, 2)
    for (const d of [-1, 1]) { pen.shape([[g.x + d * a, top + 30], [g.x + d * a * 0.62, top + 40], [g.x + d * a * 0.7, top + 250], [g.x + d * a * 0.84, g.floor - 120], [g.x + d * a * 0.8, g.floor + 10], [g.x + d * a * 1.02, g.floor + 10]], '#F0575F', 9, 2); pen.line([[g.x + d * a * 0.84, top + 60], [g.x + d * a * 0.85, top + 240], [g.x + d * a * 0.93, g.floor - 40]], 8, '#B8323F', 1) }
    const swag: Pt[] = [[g.x - a - 16, top - 30], [g.x + a + 16, top - 30], [g.x + a + 16, top + 44]]
    for (let i = 5; i >= 0; i--) swag.push([g.x - a + (a * 2 * (i + 0.5)) / 6, top + 84], [g.x - a + (a * 2 * i) / 6, top + 42])
    pen.shape(swag, '#F0575F', 9, 2)
    pen.shape(box(g.x - a - 40, g.floor, a * 2 + 80, 54, 14), '#C98F5E', 9, 3)
  })
  const r = playing ? mime?.now ?? null : null, shown = playing ? mime?.shown ?? null : null, actor = racers.find((p) => p.id === r?.actor), happy = !!shown && shown.share > 0
  // Plays about with whatever it has: what it really acts is to be seen in the room.
  const beat = Math.floor(t * 1.6) % 4, pose: Pose = shown ? idle(t, 3, happy ? 'happy' : 'sad') : still ? { mood: 'busy', arms: [0.8, 0.2] } : { mood: 'busy', arms: [[1, 0.1], [0.1, 1], [1, 1], [0.5, 0.5]][beat] as [number, number], lean: [0.16, -0.16, 0, 0][beat], hop: Math.abs(Math.sin(t * 5)) * 26 }
  if (actor) s.friend(actor, g.x, g.floor, g.k, pose)
  else if (playing || show.phase === 'try' || show.phase === 'count') friend(pen, bossOf(show), g.x, g.floor, g.k, t, r ? pose : idle(t, 2, 'calm'), false)
  const rest = racers.filter((p) => p !== actor)
  rest.forEach((p, i) => { const { x, y } = g.spot(i, rest.length), pick = r ? mime?.taken.get(p.id) : undefined, good = !!shown && pick === r?.answer; s.friend(p, x, y, g.scale, done || good ? idle(t, p.face, 'happy') : shown && !shown.skipped ? { mood: 'sad', arms: [0.1, 0.1] } : { ...idle(t, p.face, 'calm'), arms: pick !== undefined ? [0.1, 1] : [0, 0] }) })
  if (happy && shown && ms - shown.at < 900) for (let n = 0; n < 10; n++) { const f = (ms - shown.at) / 900; twinkle(pen, g.x + Math.cos(n * 0.63) * (150 + f * 260), g.floor - 220 * g.k + Math.sin(n * 0.63) * (130 + f * 200), 46 * (1 - f)) }
  party(s)
}

// ── Phi Thuyền Hô Hào ─────────────────────────────────────────
/** What they fly to: the Moon, Mars, Saturn. 100 in radius. */
export const planet = (pen: Crayon, size: number, k: number) => pen.spot(`planet${size}`, k, [-190, -120, 190, 120], () => {
  const fill = ['#FFE08E', '#F58A5E', '#F2C079'][size]
  if (size === 2) pen.line(oval(0, 0, 172, 44, -0.28, 30).slice(14, 32), 16, '#C98F5E', 1)
  pen.shape(oval(0, 0, 100, 98, 0, 26), fill, 9, 3)
  for (const [x, y, r] of size === 2 ? [] : [[-36, -30, 20], [34, 12, 26], [-22, 46, 14]] as const) pen.shape(oval(x, y, r, r * 0.86, 0, 12), size ? '#DB6C42' : '#F2C65A', 5, 1)
  if (size === 2) pen.line(oval(0, 0, 172, 44, -0.28, 30).slice(0, 16), 16, '#E0AC74', 1)
})
/** Nose to the right, around (0, 0). */
function hull(pen: Crayon, long: number, high: number) {
  const a = long / 2, b = high / 2
  pen.spot(`hull${Math.round(long)}`, 1, [-a - 130, -b - 120, a + 260, b + 120], () => {
    for (const s of [-1, 1]) pen.shape([[-a + 10, s * (b - 90)], [-a - 110, s * (b + 104)], [-a + 20, s * (b + 92)], [-a + 230, s * (b - 70)]], '#F0575F', 9, 2)
    pen.shape([[-a + 24, -56], [-a - 62, -76], [-a - 62, 76], [-a + 24, 56]], '#9AA6C2', 8, 2)
    pen.shape([[-a, -b * 0.72], [-a * 0.55, -b], [a * 0.6, -b], [a, -b * 0.84], [a + 90, -b * 0.5], [a + 90, b * 0.5], [a, b * 0.84], [a * 0.6, b], [-a * 0.55, b], [-a, b * 0.72]], '#DCE9F7', 10, 3, true)
    pen.shape([[a + 62, -b * 0.62], [a + 150, -b * 0.36], [a + 226, 0], [a + 150, b * 0.36], [a + 62, b * 0.62]], '#F0575F', 9, 2)
    pen.line([[-a + 40, b * 0.84], [0, b * 0.93], [a * 0.9, b * 0.76]], 12, '#8FB4DC', 1)
  })
}
export function shipScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, ship, size } = show, g = cabin(racers.length, view), t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), tall = view.h > view.w
  pen.still('space', () => { pen.sky(view.w, view.h, '#E4E0FA'); for (const [x, y, k, f] of [[0.07, 0.2, 0.5, '#FFB4C8'], [0.93, 0.86, 0.62, '#A9D6F2'], [0.86, 0.2, 0.3, '#A6DB98'], [0.1, 0.9, 0.36, '#FFC46B']] as const) paste(pen, view.w * x, view.h * y, () => pen.shape(oval(0, 0, 100 * k, 97 * k, 0, 22), f, 8, 2)) })
  // Stars go by, quicker the further they have come.
  const speed = playing && ship ? 220 + ship.far * 46 : 90, run = still ? 0 : t * speed
  for (let i = 0; i < 16; i++) { const u = ((i * 0.618) % 1) * (tall ? view.w : view.h), all = (tall ? view.h : view.w) + 80, v = ((i * 397 + run * (0.6 + (i % 3) * 0.3)) % all) - 40; twinkle(pen, tall ? u : view.w - v, tall ? v : u, 16 + (i % 3) * 9, '#FFD84A') }
  const last = playing ? ship?.news[ship.news.length - 1] : undefined, hit = last && last.what !== 'done' && ms - last.at < 480 ? 1 - (ms - last.at) / 480 : 0
  c.save()
  c.translate(g.x + (still ? 0 : Math.sin(t * 46) * 13 * hit), g.y + (still ? 0 : Math.sin(t * 1.7) * 9))
  if (tall) c.rotate(-Math.PI / 2)
  const flame = (playing ? 0.8 + Math.min(1, (ship?.far ?? 0) / 14) * 0.8 : 0.7) * (still ? 1 : 1 + Math.sin(t * 23) * 0.12)
  for (const [k, f] of [[1, '#FF9A4D'], [0.58, '#FFE08E']] as const) { c.save(); c.translate(-g.long / 2 - 56, 0); c.scale(flame * k, k); pen.spot(`flame${f}`, 1, [-190, -80, 20, 80], () => pen.shape([[0, -58], [-70, -50], [-172, 0], [-70, 50], [0, 58]], f, 8, 2)); c.restore() }
  hull(pen, g.long, g.high)
  c.restore()
  racers.forEach((p, i) => {
    const spot = g.spot(i), x = spot.x + (still ? 0 : Math.sin(t * 46) * 13 * hit), y = spot.y + (still ? 0 : Math.sin(t * 1.7) * 9), r = g.r, o = playing ? ship?.orderFor(p.id) : undefined, lean = show.phase === 'try' || playing ? readX(p.count) : 0, q = struck(p, s), jam = playing && !!ship?.jammed(p.id, ms)
    paste(pen, x, y, () => pen.spot('port', r / 100, [-116, -116, 116, 116], () => { pen.shape(oval(0, 0, 104, 104, 0, 28), '#8FB4DC', 9, 2); pen.shape(oval(0, 0, 86, 86, 0, 26), '#FFFFFF', 6, 2) }))
    const news = playing ? ship?.news.slice().reverse().find((n) => n.id === p.id) : undefined, glad = news?.what === 'done' && ms - news.at < 600
    s.friend(p, x, y + r * 0.76, r / 182, done ? idle(t, p.face, 'happy') : { mood: jam ? 'sad' : glad ? 'happy' : q < 1 ? 'busy' : 'calm', lean: lean * 0.34, look: lean, arms: q < 1 ? [1, 1] : o ? [0.6, 0.6] : [0.2, 0.2], hop: q < 1 && !still ? Math.sin(q * Math.PI) * 30 : 0 })
    if (o) {
      // How long there is left for it, around the window.
      const left = clamp((o.ends - ms) / (o.ends - o.at))
      c.beginPath(); c.arc(x, y, r * 1.03, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); c.lineWidth = 16; c.lineCap = 'round'; c.strokeStyle = left > 0.5 ? '#4DB868' : left > 0.25 ? '#FFC53D' : '#F2645A'; c.stroke()
    }
    if (jam && !still) for (let n = 0; n < 3; n++) puff(pen, x + Math.sin(t * 5 + n * 2) * 40, y - r * 0.5 - ((t * 90 + n * 34) % 100), 20)
    if (glad && news) for (let n = 0; n < 7; n++) { const f = (ms - news.at) / 600; twinkle(pen, x + Math.cos(n * 0.9) * r * (0.9 + f * 0.6), y + Math.sin(n * 0.9) * r * (0.9 + f * 0.6), 38 * (1 - f)) }
  })
  party(s)
}

// ── Đua Thuyền Rồng ───────────────────────────────────────────
const HULLS = ['#FF9C6B', '#6FC3B2'] as const
/** From the tail (0) to the neck (`long`), water line on 0. */
function dragonBoat(pen: Crayon, side: 0 | 1, long: number, front: boolean) {
  const L = Math.round(long), fill = HULLS[side]
  pen.spot(`dragon${side}${L}${front}`, 1, [-170, -300, L + 250, 70], () => {
    if (!front) {
      pen.shape([[-20, -40], [-90, -96], [-148, -176], [-104, -168], [-118, -218], [-70, -160], [-20, -96], [30, -60]], fill, 9, 3)
      pen.shape([[L - 40, -60], [L + 30, -110], [L + 54, -190], [L + 40, -250], [L + 110, -270], [L + 176, -236], [L + 196, -196], [L + 128, -176], [L + 126, -110], [L + 70, -30]], fill, 9, 3)
      for (const [x, y] of [[28, -232], [40, -184], [28, -136]] as const) pen.shape([[L + x + 12, y - 20], [L + x - 32, y - 6], [L + x + 12, y + 16]], '#FFE08E', 6, 2)
      pen.shape([[L + 84, -262], [L + 66, -296], [L + 100, -284], [L + 116, -264]], '#FFE08E', 6, 2)
      pen.shape(oval(L + 122, -232, 17, 19, 0, 12), '#FFFFFF', 6, 1); pen.shape(oval(L + 127, -230, 7, 9, 0, 8), INK, 0)
      pen.line([[L + 192, -198], [L + 158, -196], [L + 132, -206]], 7)
      pen.line([[L + 176, -236], [L + 214, -250], [L + 226, -230]], 7, '#F0575F')
      return
    }
    pen.shape([[-60, -64], [L * 0.3, -50], [L * 0.7, -50], [L + 90, -72], [L + 70, -8], [L - 10, 36], [L * 0.5, 42], [10, 36], [-40, 2]], fill, 10, 3)
    for (let x = 10; x < L + 30; x += 52) pen.line([[x, -18], [x + 24, 4], [x + 48, -18]], 7, '#FFF3D6', 1)
  })
}
export function dragonScene(s: Scene) {
  const { pen, view, show, now } = s, { c } = pen, { racers, dragon } = show, t = now / 1000, ms = now - show.startAt, playing = show.phase === 'play', still = calmly(), done = known(s), g = canal([0, 1].map((side) => racers.filter((p) => p.side === side).length), view)
  const boats = dragon?.boats, first = boats ? Math.max(boats[0].m, boats[1].m) : 0, goal = dragon?.goal ?? 1
  pen.still('dragon', () => { const { w, h } = view; pen.sky(w, h); pen.shape([[-500, g.bank], [w * 0.3, g.bank - 14], [w * 0.7, g.bank + 10], [w + 500, g.bank - 6], [w + 500, h + 400], [-500, h + 400]], '#A4DAF2', 10, 3, true); cloud(pen, w * 0.2, h * 0.1, 0.9); cloud(pen, w * 0.76, h * 0.13, 1) })
  // The bank, flags and water go by.
  const gone = first * g.metre, wrap = (x: number, w: number) => ((x % w) + w) % w
  for (let i = 0; i < 5; i++) bush(pen, wrap(i * 560 - gone * 0.55, view.w + 700) - 350, g.bank, 0.9 + (i % 3) * 0.2, ['#9FD692', '#FFC3D3', '#7CC47E'][i % 3])
  c.save(); c.strokeStyle = '#DFF4FF'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath()
  for (let i = 0; i < 22; i++) { const x = wrap(i * 397 - gone - (still ? 0 : t * 14), view.w + 160) - 80, y = g.bank + 50 + ((i * 0.618) % 1) * (view.h - g.bank - 40); c.moveTo(x - 34, y); c.quadraticCurveTo(x - 12, y - 13, x + 8, y); c.quadraticCurveTo(x + 24, y + 9, x + 42, y - 2) }
  c.stroke(); c.restore()
  const nose = (m: number) => g.front - (first - m) * g.metre
  const finish = nose(goal) - 40 * g.k
  if (finish < view.w + 120) {
    c.save(); c.globalAlpha = 0.9
    for (let y = g.bank + 20, n = 0; y < view.h; y += 46, n++) for (const d of [0, 1]) { c.fillStyle = (n + d) % 2 ? '#FFFFFF' : '#F0575F'; c.fillRect(finish + d * 34, y, 34, 46) }
    c.restore()
  }
  for (const side of [0, 1] as const) {
    const crew = racers.filter((p) => p.side === side), b = boats?.[side], long = g.seat * crew.length + 70 * g.k, y = g.lane(side) + (still ? 0 : Math.sin(t * 2.1 + side * 2) * 5), tip = Math.max(long + 400 * g.k, nose(b?.m ?? 0)), x = tip - long - 230 * g.k, lost = done && show.racers.some((p) => p.rank === 1 && p.side !== side) && !crew.some((p) => p.rank === 1)
    const good = playing && b ? clamp((ms - b.goodAt) / 420) : 1, poor = playing && b ? clamp((ms - b.poorAt) / 420) : 1
    c.save(); c.translate(x, y); if (!still && good < 1) c.translate(Math.sin(good * Math.PI) * 14, 0)
    const hullOf = (front: boolean) => { c.save(); c.scale(g.k, g.k); dragonBoat(pen, side, long / g.k, front); c.restore() }
    hullOf(false)
    crew.forEach((p, i) => {
      const at = g.seat * (i + 0.5) + 30 * g.k, q = playing && dragon?.stroked.has(p.id) ? clamp((ms - (dragon.stroked.get(p.id) ?? 0)) / 380) : 1, pull = Math.sin(q * Math.PI)
      s.friend(p, at, -34 * g.k, g.k * 0.98, done ? idle(t, p.face, lost ? 'sad' : 'happy') : { mood: pull > 0.1 ? 'busy' : moodOf(p, show, now), look: 0.7, lean: still ? 0 : 0.16 - pull * 0.34, arms: [0.2 + pull * 0.6, 0.2 + pull * 0.6] })
    })
    hullOf(true)
    // The oars, in front of the boat.
    crew.forEach((p, i) => {
      const at = g.seat * (i + 0.5) + 30 * g.k, q = playing && dragon?.stroked.has(p.id) ? clamp((ms - (dragon.stroked.get(p.id) ?? 0)) / 380) : 1, a = 0.5 - Math.sin(q * Math.PI) * 1.25
      paste(pen, at + 34 * g.k, -74 * g.k, () => pen.spot('oar', g.k, [-30, -50, 30, 170], () => { pen.line([[0, -40], [0, 100]], 13, '#9A6A45', 1); pen.shape([[-17, 92], [17, 92], [21, 144], [0, 158], [-21, 144]], '#FFE08E', 7, 2) }), -a)
      if (q < 1 && q > 0.25) for (let n = 0; n < 3; n++) puff(pen, at + (-30 - n * 26 - q * 50) * g.k, (26 - Math.sin(q * Math.PI) * 46 * (n % 2 ? 0.5 : 1)) * g.k, 15 * (1 - q) * g.k + 4)
    })
    if (good < 1) for (let n = 0; n < 5; n++) twinkle(pen, -40 * g.k - good * 120 - n * 26, (-10 + (n % 2) * 34) * g.k, 26 * (1 - good))
    if (poor < 1 && good === 1) puff(pen, -50 * g.k, 0, 26 * (1 - poor))
    c.restore()
  }
  if (done) confetti(pen, view.w, view.h, (now - show.since - RUN_KNOWN_MS) / 1000, 40)
}
