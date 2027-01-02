// Real Action — what stands, flies and hangs around the Mochi.
import type { Move } from '@/lib/games/real-action/orders'
import type { Flyer } from '@/lib/games/real-action/birds'
import { box, edgeOf, hash, INK, oval, patch, vivid, wax, type Crayon, type Ctx, type Pt } from './crayon'

const dot = (c: Ctx, x: number, y: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }
const moved = (pts: readonly Pt[], x: number, y: number, k: number): Pt[] => pts.map(([a, b]) => [x + a * k, y + b * k])
/** Draws around (0, 0), pasted at (x, y). */
function at(pen: Crayon, x: number, y: number, turn: number, paste: () => void) { const { c } = pen; c.save(); c.translate(x, y); if (turn) c.rotate(turn); paste(); c.restore() }

// ── Scenery ───────────────────────────────────────────────────
export const cloud = (pen: Crayon, x: number, y: number, k: number) => at(pen, x, y, 0, () => pen.spot('cloud', k, [-106, -86, 106, 36], () => pen.shape([[-90, 20], [-96, -18], [-54, -34], [-40, -66], [8, -74], [34, -44], [78, -44], [96, -6], [84, 22], [0, 26]], '#FFFFFF', 7, 3)))
export function bush(pen: Crayon, x: number, y: number, k: number, fill: string) {
  pen.shape(box(x - 9 * k, y - 46 * k, 18 * k, 50 * k, 5), '#D9A77C', 6, 2)
  pen.shape(moved([[-62, -44], [-74, -92], [-40, -134], [4, -146], [48, -128], [72, -88], [58, -42], [0, -34]], x, y, k), fill, 7, 4)
  pen.line([[x - 24 * k, y - 104 * k], [x - 8 * k, y - 112 * k]], 5)
}
/** Sky, and hills from `top` down. */
export function meadow(pen: Crayon, w: number, h: number, top: number, air: string, grass = '#A3DB9E') {
  pen.sky(w, h, air)
  pen.shape([[-60, top + 24], [w * 0.18, top - 46], [w * 0.4, top + 4], [w * 0.66, top - 58], [w * 0.88, top - 8], [w + 80, top - 30], [w + 90, h * 0.8], [w + 90, h + 300], [w / 2, h + 300], [-90, h + 300], [-90, h * 0.8]], grass, 7, 3, true)
}
export function sun(pen: Crayon, x: number, y: number) {
  pen.shape(oval(x, y, 52, 52), '#FFC46B', 7)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; pen.line([[x + Math.cos(a) * 72, y + Math.sin(a) * 72], [x + Math.cos(a) * 92, y + Math.sin(a) * 92]], 9, '#FFB52E') }
}
/** Flags from `from` to the right edge: the room's title stands before it. */
export function bunting(pen: Crayon, w: number, from: number) {
  const n = Math.round(w / 150)
  for (let i = Math.ceil((from / w) * n); i < n; i++) { const x = ((i + 0.5) * w) / n, y = 14 + Math.sin(((i + 0.5) / n) * Math.PI) * 30; pen.shape([[x - 24, y], [x, y + 2], [x + 24, y], [x, y + 46]], ['#FFB4C8', '#A9D6F2', '#FFDD73', '#C9B6F2'][i % 4], 5, 2) }
}
/** For whoever wins the cup. Stands on 0. */
export const trophy = (pen: Crayon) => pen.spot('trophy', 1, [-110, -190, 110, 12], () => {
  for (const s of [-1, 1]) pen.line([[s * 52, -160], [s * 96, -158], [s * 88, -104], [s * 40, -92]], 12, '#B9791F', 2)
  pen.shape(box(-44, -24, 88, 30, 10), '#E59A4A', 7, 2)
  pen.shape(box(-12, -74, 24, 56, 8), '#FFC94D', 6, 1)
  pen.shape([[-64, -180], [0, -184], [64, -180], [58, -112], [30, -76], [0, -68], [-30, -76], [-58, -112]], '#FFD35E', 8, 3)
  const { c } = pen
  for (const s of [-1, 1]) { c.fillStyle = INK; c.beginPath(); c.arc(s * 20, -134, 6, 0, 7); c.fill() }
  pen.line([[-12, -118], [0, -108], [12, -118]], 6)
})
/** One tier of cake for each, the best on the highest. */
export function cake(pen: Crayon, x: number, y: number, w: number, h: number, fill: string) {
  pen.shape(box(x - w / 2, y, w, h, 18), fill, 8, 3)
  const drip: Pt[] = [[x - w / 2, y + 30], [x - w / 2 - 4, y - 8], [x, y - 14], [x + w / 2 + 4, y - 8], [x + w / 2, y + 30]]
  for (let n = 5; n >= 0; n--) drip.push([x - w / 2 + ((n + 0.5) * w) / 6, y + (n % 2 ? 24 : Math.min(48, h * 0.7))])
  pen.shape(drip, '#FFFFFF', 7, 2)
  if (h > 60) for (const s of [-1, 1]) pen.shape(moved([[-17, -14], [0, -24], [17, -14], [12, 8], [0, 20], [-12, 8]], x + s * w * 0.42, y + h - 24, 1), '#F0575F', 5, 2)
}

// ── Small things ──────────────────────────────────────────────
export const twinkle = (pen: Crayon, x: number, y: number, r: number, fill = '#FFE88A') => {
  if (r >= 1) at(pen, x, y, 0, () => pen.spot(`*${fill}`, r / 20, [-28, -28, 28, 28], () => {
    const { c } = pen
    c.beginPath()
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, k = i % 2 ? 7.2 : i % 4 ? 14.4 : 22; c.lineTo(Math.sin(a) * k, -Math.cos(a) * k) }
    c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 4; c.strokeStyle = edgeOf(fill); c.stroke()
  }))
}
export const puff = (pen: Crayon, x: number, y: number, r: number) => at(pen, x, y, 0, () => pen.spot('puff', r / 24, [-30, -28, 30, 28], () => pen.shape(oval(0, 0, 24, 21, 0, 8), '#FFFFFF', 5, 1)))
const SWEETS = ['#FF9C94', '#A6DB98', '#C9B6F2', '#FFDD73'] as const
export function confetti(pen: Crayon, w: number, h: number, t: number, many: number) {
  for (let i = 0; i < many; i++) {
    const a = hash(i), q = (t * (0.13 + a * 0.12) + a * 3) % 1.15, x = hash(i + 90) * w + Math.sin(t * 2 + i) * 22, y = q * h - 40
    if (i % 3 === 0) twinkle(pen, x, y, 17, ['#FFE88A', '#FFB4C8', '#A9D6F2'][(i / 3) % 3])
    else at(pen, x, y, t * 2 + i, () => pen.spot(`bit${i % 4}`, 1.2, [-15, -11, 15, 11], () => pen.shape(box(-10, -6, 20, 12, 3), SWEETS[i % 4], 4, 1)))
  }
}

// ── Đếm Chim ──────────────────────────────────────────────────
const BIRDS = [['#6F86D9', '#A3B4F0'], ['#C48A5E', '#E6BC95'], ['#EE6F78', '#FFB0AF']] as const
function bird(pen: Crayon, tint: 0 | 1 | 2, flap: number) {
  const [main, soft] = BIRDS[tint], { c } = pen
  pen.shape([[-22, 2], [-46, -14], [-52, -2], [-44, 4], [-50, 14], [-24, 14]], main, 5, 1.5)
  pen.shape([[34, -12], [50, -5], [34, 2]], '#FFB23E', 4, 1)
  pen.shape([[-28, 8], [-22, -10], [0, -22], [20, -28], [36, -18], [36, 2], [22, 20], [-2, 25], [-20, 20]], main, 5, 2)
  pen.shape(oval(10, 12, 16, 9), soft, 0)
  dot(c, 22, -10, 4.6, INK); dot(c, 23.5, -11.8, 1.8, '#FFFFFF'); dot(c, 15, 0, 4, 'rgba(255,126,110,0.6)')
  const up = -8 - 24 * flap
  pen.shape([[8, -2], [-4, up * 0.9], [-24, up], [-26, up * 0.45 + 4], [-10, 10], [4, 8]], soft, 4.5, 1.5)
}
function apple(pen: Crayon) {
  const { c } = pen
  pen.shape([[0, -20], [20, -30], [38, -14], [36, 10], [22, 34], [0, 32], [-22, 34], [-36, 10], [-38, -14], [-20, -30]], '#F0575F', 5.5, 2)
  pen.line([[0, -20], [2, -32], [8, -42]], 6, '#7A4A30')
  pen.shape([[8, -32], [20, -46], [36, -38], [22, -27]], '#8CCB74', 4.5, 1.5)
  dot(c, -11, 4, 4, INK); dot(c, 11, 4, 4, INK)
  pen.line([[-6, 12], [0, 16], [6, 12]], 4, INK, 1)
}
function butterfly(pen: Crayon, flap: number) {
  const k = 0.55 + 0.45 * flap
  for (const s of [-1, 1]) { pen.shape(oval(s * 23 * k, -13, 23 * k, 20, s * 0.5), '#C3A3F5', 5, 1.5); pen.shape(oval(s * 18 * k, 16, 16 * k, 15, -s * 0.5), '#FFB4D0', 5, 1.5) }
  pen.line([[0, -20], [0, 4], [0, 26]], 8)
  for (const s of [-1, 1]) pen.line([[0, -20], [s * 4, -34], [s * 13, -40]], 3.5, INK, 1)
}
function plane(pen: Crayon) {
  pen.shape([[50, -12], [0, -17], [-48, -20], [-32, -8], [-16, 5], [18, -4]], '#FFFFFF', 5, 1.5)
  pen.shape([[50, -12], [16, -3], [-16, 5], [-20, 30], [14, 8]], '#C9D9EC', 5, 1.5)
  pen.shape([[50, -12], [24, -2], [-2, 8], [8, 27], [30, 6]], '#EAF1FA', 4.5, 1.5)
}
export function thing(pen: Crayon, f: Pick<Flyer, 'kind' | 'tint' | 'side' | 'phase'>, x: number, y: number, size: number, seconds: number) {
  const { c } = pen, wings = Math.round((0.5 + 0.5 * Math.sin(seconds * 9 + f.phase * 3)) * 3) / 3
  c.save()
  c.translate(x, y); c.scale(f.side, 1)
  const moving = f.kind === 'bird' || f.kind === 'butterfly'
  pen.spot(`${f.kind}${f.kind === 'bird' ? f.tint : ''}${moving ? wings.toFixed(1) : ''}`, size / 100, [-60, -56, 60, 48], () => {
    if (f.kind === 'bird') bird(pen, f.tint, wings)
    else if (f.kind === 'apple') apple(pen)
    else if (f.kind === 'butterfly') butterfly(pen, wings)
    else plane(pen)
  })
  c.restore()
}

// ── Câu Cá ────────────────────────────────────────────────────
const FISH = [['#FFA66E', '#FFD9B8'], ['#8FB4EA', '#CFE2FA'], ['#FFD766', '#FFF3C9'], ['#FFFFFF', '#FF8F7C']] as const
/** Looks left, about 130 long. */
export function fish(pen: Crayon, kind: number, k: number, wag: number) {
  const [main, soft] = FISH[kind % 4], w = Math.round(wag * 2) / 2, round = kind === 2
  pen.spot(`fish${kind % 4}${w}`, k, [-84, -62, 92, 62], () => {
    const { c } = pen, tip = w * 12
    pen.shape([[40, 0], [62, -30 + tip], [84, -34 + tip], [74, tip], [84, 32 + tip], [62, 28 + tip]], kind === 3 ? soft : main, 6, 2)
    pen.shape(round ? [[-6, -46], [12, -60], [26, -42]] : [[-16, -28], [8, -50], [30, -24]], soft, 5, 1)
    pen.shape(oval(-8, 0, round ? 54 : 62, round ? 48 : 34), main, 7, 3)
    if (kind === 3) for (const [x, y, r] of [[-26, -18, 15], [14, 8, 17]]) pen.shape(oval(x, y, r, r * 0.8, 0, 8), soft, 0, 2)
    else pen.shape(oval(-10, round ? 20 : 14, 38, 14), soft, 0, 2)
    pen.shape([[2, 2], [26, -4 + tip], [22, 18 + tip]], soft, 4.5, 1)
    dot(c, -42, -6, 7, INK); dot(c, -44, -9, 2.6, '#FFFFFF'); dot(c, -30, 8, 6, 'rgba(255,90,80,0.45)')
    pen.line([[-60, 8], [-54, 12], [-48, 9]], 4.5, INK, 1)
  })
}
export const bobber = (pen: Crayon, k: number) => pen.spot('bobber', k, [-26, -52, 26, 28], () => {
  pen.line([[0, -46], [0, -22]], 5, INK, 1)
  pen.shape(oval(0, 0, 19, 21), '#FFFFFF', 6, 2)
  pen.shape([[-20, -2], [-16, -18], [0, -23], [16, -18], [20, -2], [0, 2]], '#F2645A', 5, 1)
})
export const ripple = (pen: Crayon, x: number, y: number, r: number, alpha: number) => {
  const { c } = pen, was = c.globalAlpha
  c.globalAlpha = was * alpha
  c.beginPath(); c.ellipse(x, y, r, r * 0.3, 0, 0, 7); c.lineWidth = 6; c.strokeStyle = '#FFFFFF'; c.stroke()
  c.globalAlpha = was
}
export const drop = (pen: Crayon, x: number, y: number, r: number) => at(pen, x, y, 0, () => pen.spot('drop', r / 12, [-18, -22, 18, 18], () => pen.shape([[0, -18], [10, 0], [8, 12], [0, 15], [-8, 12], [-10, 0]], '#DDF3FF', 4, 1)))
export const mud = (pen: Crayon, x: number, y: number, r: number) => at(pen, x, y, 0, () => pen.spot('mud', r / 12, [-18, -18, 18, 18], () => pen.shape(oval(0, 0, 12, 11, 0, 8), '#B98A62', 4, 1)))
/** The pier and the lake below it. */
export function lake(pen: Crayon, w: number, h: number, pier: number, water: number) {
  const { c } = pen
  meadow(pen, w, h, pier - 90, '#FFE3C2')
  c.fillStyle = patch('#A4DAF2', 31, 260, true); c.fillRect(0, water - 30, w, h)
  for (let i = 0; i < 16; i++) { const x = hash(i * 3 + 1) * w, y = water + 60 + hash(i * 5 + 2) * (h - water - 90); pen.line([[x - 34, y], [x - 12, y - 9], [x + 10, y], [x + 32, y - 8]], 6, '#DFF4FF', 2) }
  for (let x = 60; x < w; x += 300) pen.shape(box(x, pier + 20, 34, 120, 8), '#B98555', 7, 2)
  pen.shape(box(-40, pier - 6, w + 80, 42, 10), '#E3B384', 8, 3, true)
  for (let x = 90; x < w; x += 150) pen.line([[x, pier - 2], [x + 3, pier + 32]], 5, '#B98555', 2)
}

// ── Rót Trà ───────────────────────────────────────────────────
/** The tip of the spout is at 0, 0, so that it can turn around it. */
export const teapot = (pen: Crayon, k: number, fill: string) => pen.spot(`teapot${fill}`, k, [-236, -92, 14, 84], () => {
  const { c } = pen
  pen.line([[-176, -22], [-222, -30], [-226, 26], [-172, 34]], 17, edgeOf(fill), 2)
  pen.line([[-176, -22], [-220, -28], [-223, 24], [-172, 33]], 8, fill, 2)
  pen.shape([[-70, -6], [-40, -10], [-16, -14], [0, -10], [2, 2], [-22, 18], [-58, 42], [-74, 30]], fill, 7, 2)
  pen.shape(oval(-118, 12, 66, 54), fill, 8, 3)
  pen.shape([[-160, -32], [-118, -44], [-76, -32], [-88, -24], [-118, -20], [-148, -24]], '#FFF3D6', 6, 2)
  pen.shape(oval(-118, -52, 12, 11, 0, 8), fill, 6, 1)
  for (const s of [-1, 1]) { dot(c, -112 + s * 22, 8, 7, INK); dot(c, -110 + s * 22, 5, 2.6, '#FFFFFF'); dot(c, -112 + s * 40, 20, 8, 'rgba(255,90,80,0.4)') }
  pen.line([[-120, 18], [-112, 24], [-104, 18]], 5, INK, 1)
})
/** The tea and then the glass around it; the foot is at 0. `top` and `w` as in `GLASS`. */
export function glass(pen: Crayon, w: number, h: number, high: number, tea: string, t: number, flowing: boolean) {
  const { c } = pen, r = w / 2, wave = flowing ? Math.sin(t * 14) * 4 : Math.sin(t * 2) * 1.2
  c.fillStyle = 'rgba(255,255,255,0.55)'
  c.beginPath(); c.moveTo(-r, -h); c.lineTo(r, -h); c.lineTo(r - 14, -6); c.lineTo(-r + 14, -6); c.closePath(); c.fill()
  if (high > 18) {
    c.save(); c.clip()
    c.fillStyle = patch(tea, 3, 160)
    c.beginPath(); c.moveTo(-r, 4); c.lineTo(-r, -high + wave); c.quadraticCurveTo(-r / 2, -high - wave * 2, 0, -high); c.quadraticCurveTo(r / 2, -high + wave * 2, r, -high - wave); c.lineTo(r, 4); c.closePath(); c.fill()
    c.lineWidth = 6; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.moveTo(-r, -high + wave + 4); c.quadraticCurveTo(-r / 2, -high - wave * 2 + 4, 0, -high + 4); c.quadraticCurveTo(r / 2, -high + wave * 2 + 4, r, -high - wave + 4); c.stroke()
    c.restore()
  }
  pen.spot('glass', 1, [-r - 12, -h - 12, r + 12, 12], () => {
    pen.line([[-r, -h], [-r + 7, -h / 2], [-r + 14, -4], [0, 0], [r - 14, -4], [r - 7, -h / 2], [r, -h]], 9, '#6E8CA6', 2)
    pen.line([[-r + 24, -h + 34], [-r + 29, -h / 2]], 9, '#FFFFFF', 1)
  })
}
/** Hides how full the glass is. */
export const cloth = (pen: Crayon, w: number, h: number) => pen.spot('cloth', 1, [-w / 2 - 26, -h - 26, w / 2 + 26, 16], () => {
  const r = w / 2 + 14
  pen.shape([[-r, -h - 10], [0, -h - 16], [r, -h - 10], [r + 4, -h / 2], [r, 0], [r / 2, -12], [0, 2], [-r / 2, -12], [-r, 0], [-r - 4, -h / 2]], '#FFB4C8', 8, 3)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2 === 0) dot(pen.c, (i - 1) * r * 0.55, -h + 20 + j * (h / 5.4), 9, 'rgba(255,255,255,0.8)')
})
export function teaHouse(pen: Crayon, w: number, h: number, top: number) {
  pen.sky(w, h, '#FFE2B8')
  const hang = h > w ? 330 : 190
  for (const [x, y] of [[w * 0.06, hang], [w * 0.94, hang]]) {
    pen.line([[x, -10], [x + 2, y - 60]], 6)
    pen.shape(oval(x, y, 58, 50), '#FF9C84', 8, 3)
    for (const s of [-1, 1]) pen.shape(box(x - 30, y + s * 50 - 8, 60, 16, 5), '#FFD35E', 6, 1)
    pen.line([[x, y + 60], [x - 3, y + 96]], 7, '#F2645A')
  }
  pen.shape(box(-40, top - 26, w + 80, h - top + 80, 10), '#F2C79B', 9, 3, true)
  pen.shape(box(-40, top + 92, w + 80, h - top, 10), '#FFF7E6', 8, 3, true)
  for (let x = 40, i = 0; x < w; x += 110, i++) pen.shape(oval(x, top + 142, 15, 15, 0, 8), ['#FFB4C8', '#A9D6F2', '#FFDD73'][i % 3], 5, 1)
}

// ── Kéo Co ────────────────────────────────────────────────────
export function tugField(pen: Crayon, w: number, h: number, ground: number, k: number) {
  meadow(pen, w, h, ground - 190 * k, '#CDEBFA')
  const mid = w / 2
  pen.shape(oval(mid, ground + 26 * k, 205 * k, 62 * k), '#B98A62', 8, 3)
  pen.shape(oval(mid - 30 * k, ground + 20 * k, 120 * k, 30 * k), '#CDA27C', 0, 2)
}
/** From end to end, twisted, with a ribbon in the middle. */
export function rope(pen: Crayon, from: number, to: number, y: number, mid: number, k: number, slack: number) {
  const { c } = pen, draw = (width: number, colour: string) => { c.beginPath(); c.moveTo(from, y + 12 * k); c.quadraticCurveTo((from + mid) / 2, y + slack, mid, y); c.quadraticCurveTo((to + mid) / 2, y + slack, to, y + 12 * k); c.lineWidth = width; c.strokeStyle = wax(vivid(colour)); c.stroke() }
  c.save()
  c.lineCap = 'round'
  draw(26 * k, '#8A6A42'); draw(16 * k, '#EBCB92')
  c.lineCap = 'butt'; c.setLineDash([5 * k, 17 * k]); draw(16 * k, '#B98F58')
  c.restore()
  at(pen, mid, y, 0, () => pen.spot('ribbon', k, [-40, -26, 40, 92], () => {
    pen.shape([[-10, 8], [-26, 78], [-8, 66], [0, 84], [10, 66], [26, 78], [10, 8]], '#F2645A', 6, 2)
    pen.shape(oval(0, 0, 21, 19), '#FF8F7C', 6, 2)
  }))
}

// ── Nhảy Dây ──────────────────────────────────────────────────
export function playground(pen: Crayon, w: number, h: number, ground: number) {
  meadow(pen, w, h, ground - 150, '#D3EEFB')
  sun(pen, w - 190, 170)
  cloud(pen, w * 0.2, 230, 1.1); cloud(pen, w * 0.66, 290, 0.8)
  bush(pen, w * 0.16, ground - 128, 1, '#9FD08B'); bush(pen, w * 0.8, ground - 136, 1.25, '#AEDB96')
  pen.shape(oval(w / 2, ground + 14, w * 0.43, 62, 0, 26), '#F6DDB0', 7, 3, true)
}
/** One long rope from hand to hand; its middle is at `mid`. */
export function longRope(pen: Crayon, from: number, to: number, hand: number, mid: number, k: number) {
  const { c } = pen, d = (to - from) * 0.16, low = hand + (mid - hand) * 1.34
  const draw = (width: number, colour: string) => { c.beginPath(); c.moveTo(from, hand); c.bezierCurveTo(from + d, low, to - d, low, to, hand); c.lineWidth = width * k; c.strokeStyle = wax(vivid(colour)); c.stroke() }
  c.save()
  c.lineCap = 'round'
  draw(21, '#9A4A3E'); draw(12, '#FF9C88')
  c.lineCap = 'butt'; c.setLineDash([9 * k, 30 * k]); draw(12, '#FFE08E')
  c.restore()
}

// ── Mochi Bảo ─────────────────────────────────────────────────
/** 90 wide, sits on 0. */
export const crown = (pen: Crayon, k: number) => pen.spot('crown', k, [-58, -76, 58, 12], () => {
  pen.shape([[-44, 0], [-50, -50], [-24, -28], [0, -64], [24, -28], [50, -50], [44, 0]], '#FFD35E', 7, 2)
  for (const [x, f] of [[-24, '#F2857A'], [0, '#7FB4E8'], [24, '#F2857A']] as const) pen.shape(oval(x, -12, 6, 6, 0, 8), f, 3, 1)
})
/** Which way, for those who cannot read yet. About 150 across. */
export const sign = (pen: Crayon, move: Move, k: number) => pen.spot(`sign${move}`, k, [-96, -84, 96, 84], () => {
  const fill = '#FF8F7C'
  if (move === 'phang') { pen.shape(box(-78, -14, 156, 30, 13), fill, 8, 2); for (const s of [-1, 1]) pen.line([[s * 40, -62], [s * 40, -34]], 9, INK, 1), pen.line([[s * 40 - 13, -46], [s * 40, -32], [s * 40 + 13, -46]], 9, INK, 1); return }
  if (move === 'dap') { pen.line([[-62, 52], [-58, -6], [-20, -50], [34, -44], [58, 6]], 26, INK, 1); pen.line([[-62, 52], [-58, -6], [-20, -50], [34, -44], [58, 6]], 13, fill, 1); pen.shape([[24, 4], [90, -4], [66, 62]], fill, 8, 2); return }
  const s = move === 'trai' ? -1 : 1
  pen.shape([[s * -78, -24], [s * 6, -24], [s * 6, -62], [s * 82, 0], [s * 6, 62], [s * 6, 24], [s * -78, 24]], fill, 8, 2)
})
/** Curtains, and a red carpet up to the box. */
export function hall(pen: Crayon, w: number, h: number, ground: number, boss: { x: number; y: number; k: number }) {
  pen.sky(w, h, '#E9DFFA')
  pen.shape([[-60, ground - 130], [w + 60, ground - 130], [w + 60, h + 60], [-60, h + 60]], '#FFE3B8', 7, 3, true)
  for (let i = 0, wide = 92; i * wide < w + 60; i++) pen.shape(oval(i * wide + 20, 0, 58, 62, 0, 12), i % 2 ? '#F2A099' : '#FFC1B5', 7, 2)
  const { x, y, k } = boss
  pen.shape(box(x - 150 * k, y - 8, 300 * k, 88 * k, 12), '#C9B6F2', 8, 3)
  pen.shape(box(x - 170 * k, y - 18, 340 * k, 34 * k, 12), '#FFE08E', 7, 2)
}

// ── Bưng Phở ──────────────────────────────────────────────────
/** A tray 200 wide, its underside at 0, with a bowl on it, or without one. */
export const tray = (pen: Crayon, k: number, full: boolean) => pen.spot(full ? 'pho' : 'tray', k, [-116, -136, 116, 14], () => {
  if (full) {
    pen.shape(oval(0, -78, 72, 20), '#F7D9A0', 6, 2)
    for (const [x, y] of [[-34, -82], [-6, -74], [24, -82]]) pen.line([[x - 16, y], [x - 4, y - 7], [x + 8, y], [x + 18, y - 6]], 5, '#FFF7E4', 1)
    for (const [x, y] of [[-44, -76], [6, -88], [44, -76]]) pen.shape(oval(x, y, 9, 6, 0, 8), '#8CCB74', 3, 1)
    pen.shape(oval(-16, -88, 15, 7, 0, 8), '#D98A6A', 3, 1)
    pen.shape([[-76, -76], [-58, -64], [0, -58], [58, -64], [76, -76], [64, -38], [38, -16], [-38, -16], [-64, -38]], '#FFFFFF', 7, 3)
    pen.line([[-62, -50], [-30, -40], [0, -37], [30, -40], [62, -50]], 6, '#7FB4E8', 2)
    pen.line([[36, -84], [92, -128]], 6, '#A9713C', 1); pen.line([[46, -80], [104, -116]], 6, '#A9713C', 1)
  }
  pen.shape(box(-104, -17, 208, 22, 11), '#E59A6A', 7, 2)
})
/** What is left of it on the floor. */
export const spilt = (pen: Crayon, k: number) => pen.spot('spilt', k, [-100, -40, 100, 24], () => {
  pen.shape(oval(0, 0, 84, 17), '#F7D9A0', 5, 2)
  pen.shape([[-52, -4], [-44, -32], [-20, -26], [-10, 0]], '#FFFFFF', 6, 2)
  pen.shape([[18, 2], [26, -22], [50, -18], [56, 4]], '#FFFFFF', 6, 2)
  pen.line([[-8, -2], [6, -9], [16, 0]], 5, '#FFF7E4', 1)
})
/** A row of eating places in the evening, above the lanes. */
export function street(pen: Crayon, w: number, h: number, top: number) {
  pen.sky(w, h, '#FFE0B8')
  pen.shape(box(-60, top - 40, w + 120, h, 10), '#E9DDCB', 7, 3, true)
  const wide = 320, high = Math.min(250, top - 60)
  for (let x = 30, i = 0; x < w; x += wide + 34, i++) {
    const roof = top - high, wall = ['#FFD0C2', '#CFE6F5', '#DCEFC9', '#FFE6A6'][i % 4], cloth = ['#F2857A', '#7FB4E8', '#7CC47B', '#F0A94E'][i % 4]
    pen.shape(box(x, roof, wide, high - 26, 12), wall, 8, 3)
    pen.shape(box(x + 34, roof + high * 0.42, wide - 68, high * 0.42, 8), '#8A6A55', 6, 2)
    for (const q of [0.3, 0.5, 0.7]) pen.shape(oval(x + wide * q, roof + high * 0.58, 15, 18, 0, 10), '#FFE08E', 4, 1)
    for (let n = 0; n < 6; n++) { const a = x - 12 + ((wide + 24) / 6) * n, b = a + (wide + 24) / 6; pen.shape([[a + 4, roof + high * 0.16], [b - 4, roof + high * 0.16], [b, roof + high * 0.36], [(a + b) / 2, roof + high * 0.44], [a, roof + high * 0.36]], n % 2 ? '#FFFFFF' : cloth, 5, 1) }
  }
}

// ── Đi Dây ────────────────────────────────────────────────────
/** A valley between two cliffs, and a wire for everybody at each of `ys`. */
export function valley(pen: Crayon, w: number, h: number, cliff: number, top: number, ys: readonly number[]) {
  pen.sky(w, h)
  sun(pen, w - 120, 110)
  cloud(pen, w * 0.3, h * 0.42, 1); cloud(pen, w * 0.62, h * 0.66, 1.2); cloud(pen, w * 0.46, h * 0.88, 0.9)
  pen.shape([[-80, h * 0.97], [w * 0.2, h * 0.93], [w * 0.45, h * 0.975], [w * 0.72, h * 0.93], [w + 80, h * 0.965], [w + 90, h + 200], [-90, h + 200]], '#A3DB9E', 7, 3, true)
  for (const s of [0, 1]) {
    const x = (v: number) => (s ? w - v : v)
    pen.shape([[x(-60), top + 30], [x(cliff - 14), top + 26], [x(cliff + 6), top + 90], [x(cliff - 18), h * 0.6], [x(cliff + 10), h * 0.8], [x(cliff - 6), h + 90], [x(-60), h + 90]], '#D9B48A', 8, 4, true)
    pen.shape([[x(-60), top + 2], [x(cliff * 0.5), top - 10], [x(cliff + 8), top + 8], [x(cliff - 4), top + 48], [x(cliff * 0.55), top + 40], [x(-60), top + 52]], '#A3DB9E', 7, 3, true)
  }
  for (const y of ys) {
    for (const x of [cliff - 18, w - cliff + 18]) pen.shape(box(x - 9, y - 16, 18, 34, 5), '#8A6A55', 5, 2)
    pen.line([[cliff - 18, y], [w * 0.3, y + 2], [w * 0.7, y + 1], [w - cliff + 18, y]], 10, '#8A5A3C', 1)
  }
}
/** The long pole for balance, held in the middle. */
export const pole = (pen: Crayon, k: number) => pen.spot('pole', k, [-216, -26, 216, 26], () => {
  pen.line([[-196, 6], [0, -3], [196, 6]], 13, '#B9814E', 1)
  for (const s of [-1, 1]) pen.shape(oval(s * 196, 6, 15, 15, 0, 9), s < 0 ? '#F2857A' : '#7FB4E8', 5, 1)
})

// ── Bơm Bóng ──────────────────────────────────────────────────
export const BALLOONS = ['#F2675C', '#4FA9E8', '#FFC53D', '#62C46C'] as const
/** 100 from the middle to the edge, the knot below. */
export const balloon = (pen: Crayon, colour: string, k: number, tied: boolean) => pen.spot(`balloon${colour}${tied}`, k, [-116, -120, 116, 150], () => {
  pen.shape([[0, 102], [-17, 126], [17, 126]], colour, 6, 1)
  pen.shape(oval(0, 0, 97, 106, 0, 22), colour, 8, 2)
  pen.line([[-52, -44], [-34, -70], [-8, -82]], 12, '#FFFFFF', 1)
  if (tied) pen.line([[-22, 112], [0, 106], [22, 113]], 9, '#8A5A3C', 1)
})
/** A village drum on its stand, seen a little from above. Stands on 0. */
export const drumOf = (pen: Crayon, k: number) => pen.spot('drum', k, [-130, -170, 130, 16], () => {
  for (const s of [-1, 1]) pen.line([[s * 70, -50], [s * 96, 2]], 16, '#8A6A55', 2)
  pen.shape([[-104, -122], [-116, -74], [-84, -22], [0, -8], [84, -22], [116, -74], [104, -122], [0, -104]], '#D9544A', 8, 3)
  pen.line([[-112, -84], [-60, -62], [0, -56], [60, -62], [112, -84]], 9, '#FFD15C', 1)
  pen.shape(oval(0, -126, 106, 34, 0, 20), '#FFF3D6', 8, 2)
})
/** A steamed bun with a face, for one blow; the long loaf is for shaking. */
export const bunOf = (pen: Crayon, k: number) => pen.spot('bun', k, [-64, -64, 64, 60], () => {
  pen.shape([[-50, 30], [-54, -6], [-32, -40], [0, -54], [32, -40], [54, -6], [50, 30], [0, 42]], '#FF9AA8', 7, 2)
  pen.line([[-12, -42], [0, -30], [12, -42]], 6, '#B3264F', 1)
  for (const s of [-1, 1]) pen.shape(oval(s * 18, 0, 5, 7, 0, 8), '#1F1A20', 2, 1)
  pen.line([[-9, 15], [0, 21], [9, 15]], 6, '#1F1A20', 1)
})
export const loafOf = (pen: Crayon, w: number) => pen.spot(`loaf${Math.round(w)}`, 1, [-60, -60, w + 60, 60], () => {
  pen.shape([[-40, 0], [-26, -36], [10, -46], [w / 2, -48], [w - 10, -46], [w + 26, -36], [w + 40, 0], [w + 26, 34], [w - 10, 42], [w / 2, 44], [10, 42], [-26, 34]], '#F2B45C', 8, 3)
  for (let x = 60; x < w - 20; x += 92) pen.line([[x - 16, -24], [x + 16, 14]], 10, '#B9791F', 1)
})
/** Round, cross, and its fuse up to the right; `hot` the same in red, to be laid over it. */
export const bombOf = (pen: Crayon, k: number, hot: boolean) => pen.spot(`bomb${hot}`, k, [-78, -118, 92, 78], () => {
  pen.line([[30, -62], [44, -88], [66, -92]], 10, '#B98A5A', 1)
  pen.shape(oval(0, 0, 64, 62, 0, 22), hot ? '#F0685C' : '#5A5F7E', 8, 2)
  pen.shape(box(8, -74, 38, 20, 6), '#8A8FA8', 6, 1)
  pen.line([[-40, -18], [-30, -36], [-12, -44]], 10, '#FFFFFF', 1)
  for (const s of [-1, 1]) { pen.line([[s * 32, -14], [s * 12, -5]], 7, '#FFFFFF', 1); pen.shape(oval(s * 20, 7, 7, 8, 0, 8), '#FFFFFF', 2, 1) }
  pen.line([[-14, 32], [0, 25], [14, 32]], 7, '#FFFFFF', 1)
})
/** The pump's body stands still, `down` 0…1 is how deep the handle is. */
export function pumpOf(pen: Crayon, k: number, down: number) {
  at(pen, 0, -(1 - down) * 44 * k, 0, () => pen.spot('handle', k, [-52, -190, 52, -40], () => { pen.line([[0, -168], [0, -60]], 12, '#8A94A8', 1); pen.shape(box(-40, -182, 80, 22, 9), '#F2857A', 6, 1) }))
  pen.spot('pump', k, [-130, -290, 90, 14], () => {
    // The hose goes up between the two, to the balloon overhead.
    pen.line([[20, -14], [62, -6], [72, -60], [66, -190], [20, -236], [-88, -232], [-98, -262]], 11, '#6B7280', 2)
    pen.shape(box(-24, -108, 48, 100, 9), '#7FB4E8', 7, 2)
    pen.shape(box(-44, -16, 88, 20, 7), '#8A6A55', 6, 2)
  })
}

// ── Hứng Quả ──────────────────────────────────────────────────
const LEAF = '#7CC47B'
const leaf = (pen: Crayon, x: number, y: number) => { pen.line([[x, y], [x + 2, y - 16]], 6, '#7A5A3C', 1); pen.shape([[x + 2, y - 12], [x + 20, y - 26], [x + 30, y - 14], [x + 16, y - 6]], LEAF, 4, 1) }
/** About 70 across. */
export const fruit = (pen: Crayon, kind: number, k: number) => pen.spot(`fruit${kind % 4}`, k, [-46, -60, 46, 46], () => {
  const shine = (x: number, y: number) => pen.line([[x, y], [x + 8, y - 8]], 6, '#FFFFFF', 1)
  if (kind % 4 === 0) { pen.shape([[0, -24], [22, -30], [36, -6], [26, 26], [0, 32], [-26, 26], [-36, -6], [-22, -30]], '#F2645A', 7, 2); leaf(pen, 0, -24); shine(-20, -8) }
  else if (kind % 4 === 1) { pen.shape(oval(0, 0, 33, 32), '#FFA64D', 7, 2); leaf(pen, 0, -30); shine(-18, -8) }
  else if (kind % 4 === 2) { pen.shape([[-8, -32], [18, -26], [32, 4], [16, 30], [-12, 32], [-32, 10], [-28, -16]], '#FFD24D', 7, 2); leaf(pen, -4, -30); shine(-18, 0) }
  else { pen.shape([[0, -34], [14, -22], [18, -4], [34, 12], [24, 32], [0, 34], [-24, 32], [-34, 12], [-18, -4], [-14, -22]], '#A9D66B', 7, 2); leaf(pen, 0, -32); shine(-18, 10) }
})
export const worm = (pen: Crayon, k: number) => pen.spot('worm', k, [-56, -50, 56, 40], () => {
  const { c } = pen
  for (const [x, y] of [[40, 8], [20, -6], [0, 4]]) pen.shape(oval(x, y, 18, 18, 0, 10), '#9AD36A', 5, 1)
  for (const s of [-1, 1]) pen.line([[-26 + s * 8, -24], [-28 + s * 14, -42]], 5, INK, 1)
  pen.shape(oval(-26, -4, 24, 23, 0, 12), '#B7E37C', 6, 2)
  dot(c, -35, -7, 5, INK); dot(c, -19, -7, 5, INK); pen.line([[-33, 6], [-27, 3], [-21, 6]], 4, INK, 1)
})
/** 200 wide, the rim at 0. The fruit in it peeps over the rim. */
export const basket = (pen: Crayon, k: number, full: number) => pen.spot(`basket${full}`, k, [-118, -50, 118, 96], () => {
  for (let i = 0; i < full; i++) pen.shape(oval([-44, 38, -4][i], [-8, -10, -18][i], 30, 28, 0, 10), ['#F2645A', '#FFA64D', '#FFD24D'][i], 5, 2)
  pen.shape([[-98, 0], [98, 0], [84, 56], [62, 84], [-62, 84], [-84, 56]], '#D9A066', 8, 3)
  for (const y of [28, 54]) pen.line([[-88 + y * 0.2, y], [0, y + 5], [88 - y * 0.2, y]], 5, '#B27C44', 2)
  for (const x of [-50, -16, 18, 52]) pen.line([[x, 10], [x * 0.86, 78]], 5, '#B27C44', 2)
  pen.shape(box(-106, -13, 212, 27, 12), '#EBBF8A', 7, 2)
})
export function garden(pen: Crayon, w: number, h: number, ground: number, n: number) {
  meadow(pen, w, h, ground - 120, '#D5F0FA')
  for (let x = w / n; x < w - 10; x += w / n) for (let y = 190; y < ground + 40; y += 56) pen.line([[x, y], [x + 1, y + 24]], 7, '#FFFFFF', 1)
  for (let i = 0, x = -40; x < w + 120; x += 150, i++) {
    pen.shape(oval(x, 20 + hash(i + 4) * 26, 125, 96 + hash(i) * 26), i % 2 ? '#8FD08A' : LEAF, 8, 3)
    pen.shape(oval(x + 30 - hash(i * 3) * 70, 74, 15, 15, 0, 8), ['#F2645A', '#FFA64D', '#FFD24D'][i % 3], 5, 1)
  }
}

// ── Đập Niêu ──────────────────────────────────────────────────
/** `broken`: ms since it was hit, or less than 0. */
export function pot(pen: Crayon, broken: number) {
  if (broken < 0) return pen.spot('pot', 1, [-100, -84, 100, 104], () => {
    const { c } = pen
    pen.shape(oval(0, 20, 82, 70), '#E58C5E', 8, 3)
    pen.shape(oval(0, -50, 54, 16), '#F2A87C', 7, 2)
    pen.line(Array.from({ length: 11 }, (_, i): Pt => [-62 + i * 12.4, 50 + (i % 2 ? 9 : -6)]), 6, '#FFE9C4', 1)
    for (const s of [-1, 1]) { dot(c, s * 24, 10, 7, INK); dot(c, s * 24 + 2, 7, 2.6, '#FFFFFF'); dot(c, s * 42, 24, 8, 'rgba(255,90,80,0.45)') }
    pen.line([[-8, 20], [0, 26], [8, 20]], 5, INK, 1)
  })
  // Shards, and the sweets that were inside.
  const t = broken / 1000
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4, fast = 190 + ((i * 53) % 210), x = Math.cos(a) * fast * t * 1.5, y = Math.sin(a) * fast * t - 120 * t + 900 * t * t
    if (y > 420) continue
    const sweet = (i / 2) % 4
    at(pen, x, y, t * 7 + i, () => (i % 2
      ? pen.spot('shard', 1, [-32, -28, 30, 30], () => pen.shape([[-22, -14], [0, -18], [20, -18], [14, 4], [8, 22], [-8, 4]], '#E58C5E', 6, 1))
      : pen.spot(`sweet${sweet}`, 1, [-20, -20, 20, 20], () => pen.shape(oval(0, 0, 13, 13, 0, 8), SWEETS[sweet], 5, 1))))
  }
}
export function bee(pen: Crayon, x: number, y: number, t: number) {
  const { c } = pen, wing = Math.sin(t * 30) > 0
  c.save()
  c.translate(x, y); c.scale(Math.cos(t * 2) < 0 ? -1 : 1, 1)
  pen.spot(`bee${wing}`, 1.25, [-26, -32, 26, 20], () => {
    pen.shape(oval(-3, wing ? -17 : -12, 8, wing ? 11 : 6, -0.3, 8), '#FFFFFF', 3, 1)
    pen.shape(oval(0, 0, 17, 12, 0, 10), '#FFD24A', 4, 1)
    for (const s of [-6, 2]) pen.line([[s, -9], [s, 9]], 4.5, INK, 1)
    dot(pen.c, 11, -2, 2.6, INK)
  })
  c.restore()
}
export function hive(pen: Crayon, t: number, broken: number) {
  const { c } = pen
  c.save()
  if (broken >= 0) c.rotate(Math.sin(broken / 60) * 0.25 * Math.exp(-broken / 500))
  pen.spot('hive', 1, [-96, -84, 96, 84], () => {
    for (const [y, rx] of [[-46, 42], [44, 48], [-18, 70], [14, 76]]) pen.shape(oval(0, y, rx, 26), '#F5C451', 8, 3)
    pen.shape(oval(0, 16, 18, 16, 0, 10), '#8A5A2E', 6, 1)
    for (const s of [-1, 1]) pen.line([[s * 44, -14], [s * 26, -6]], 6, INK, 1)
    for (const s of [-1, 1]) dot(pen.c, s * 33, 6, 6, INK)
  })
  c.restore()
  if (broken < 0) for (let i = 0; i < 4; i++) bee(pen, Math.cos(t * 4 + i * 1.6) * 112, Math.sin(t * 5 + i * 2) * 66, t + i)
}

// ── Ném Vòng ──────────────────────────────────────────────────
/** A pond right across, between `top` and `bottom`, with reeds at its far bank. */
export function duckery(pen: Crayon, w: number, h: number, top: number, bottom: number) {
  meadow(pen, w, h, top - 70, '#FFE3C2')
  bunting(pen, w, 0)
  for (let i = 0; i < 9; i++) {
    const x = ((i + 0.3 + hash(i) * 0.5) * w) / 9, high = 60 + hash(i * 7) * 46
    pen.line([[x, top + 14], [x + 5, top - high]], 7, '#5FAE62', 1)
    pen.shape(oval(x + 6, top - high - 16, 9, 24, 0, 10), '#B98555', 5, 1)
  }
  pen.shape([[-60, top + 20], [w * 0.22, top - 4], [w * 0.5, top + 14], [w * 0.78, top - 6], [w + 60, top + 16], [w + 60, bottom - 6], [w * 0.72, bottom + 14], [w * 0.4, bottom - 6], [-60, bottom + 12]], '#A4DAF2', 9, 3, true)
  for (let i = 0; i < 18; i++) { const x = hash(i * 3 + 1) * w, y = top + 50 + hash(i * 5 + 2) * (bottom - top - 80); pen.line([[x - 34, y], [x - 12, y - 9], [x + 10, y], [x + 32, y - 8]], 6, '#DFF4FF', 2) }
}
/** Swims to the right, the water at 0. */
export const duckling = (pen: Crayon, k: number, glad: boolean) => pen.spot(`duck${glad}`, k, [-122, -156, 126, 34], () => {
  const { c } = pen
  pen.shape([[-88, -26], [-106, -66], [-70, -54], [-20, -56], [30, -62], [74, -48], [84, -22], [62, 4], [0, 14], [-62, 4]], '#FFD35E', 8, 3)
  pen.shape([[-48, -40], [-8, -44], [14, -28], [-6, -8], [-40, -8], [-62, -22]], '#FFE7A3', 6, 2)
  pen.shape(oval(38, -98, 44, 40), '#FFD35E', 8, 3)
  pen.shape([[72, -108], [110, -98], [106, -86], [74, -82]], '#FF9A4D', 6, 2)
  if (glad) pen.line([[40, -104], [50, -114], [60, -104]], 7, INK, 1)
  else { dot(c, 50, -106, 7, INK); dot(c, 52, -109, 2.6, '#FFFFFF') }
  dot(c, 36, -88, 9, 'rgba(255,90,80,0.45)')
  pen.line([[-96, 14], [-60, 20], [-24, 12], [14, 20], [52, 12], [90, 18]], 8, '#DFF4FF', 2)
})
/** A ring to throw, seen from a little above. `front`: only the half that one sees of it around a neck. */
export const hoop = (pen: Crayon, k: number, fill: string, front = false) => pen.spot(`hoop${fill}${front}`, k, [-76, -34, 76, 38], () => {
  const all = oval(0, 0, 60, 21, 0, 24), pts: readonly Pt[] = front ? Array.from({ length: 13 }, (_, i): Pt => [Math.cos((i / 12) * Math.PI) * 60, Math.sin((i / 12) * Math.PI) * 21]) : [...all, all[0], all[1]]
  pen.line(pts, 19, edgeOf(fill), 1)
  pen.line(pts, 10, vivid(fill), 1)
})

// ── Húc Văng ──────────────────────────────────────────────────
/** The sky around the floor. */
export function heights(pen: Crayon, w: number, h: number) {
  pen.sky(w, h, '#CDEBFA')
  for (const [x, y, k] of [[0.08, 0.3, 1.1], [0.92, 0.24, 1.2], [0.05, 0.72, 1.5], [0.95, 0.78, 1.6], [0.22, 0.97, 1.9], [0.5, 1.03, 2.1], [0.78, 0.98, 1.9]] as const) cloud(pen, w * x, h * y, k)
}
/** The floor itself around (0, 0), with radius `r`; `k` is what is left of it. */
export const disc = (pen: Crayon, r: number, flat: number, k: number) => pen.spot(`disc${Math.round(r)}`, k, [-r * 1.05 - 30, -r * flat * 1.05 - 30, r * 1.05 + 30, r * flat * 1.05 + 130], () => {
  const arc = (x: number, y: number, from: number, to: number): Pt[] => Array.from({ length: 21 }, (_, i): Pt => { const a = from + ((to - from) * i) / 20; return [Math.cos(a) * x, Math.sin(a) * y] })
  pen.shape([...arc(r, r * flat, 0, Math.PI).map(([x, y]): Pt => [x, y]), ...arc(r * 0.9, r * flat * 0.9, Math.PI, 0).map(([x, y]): Pt => [x, y + 92])], '#F2A099', 9, 3)
  pen.shape(oval(0, 0, r, r * flat, 0, 40), '#FFE9B8', 10, 3, true)
  for (const [k, w, fill] of [[0.84, 11, '#F2A099'], [0.3, 9, '#FFC46B']] as const) { const all = oval(0, 0, r * k, r * flat * k, 0, 30); pen.line([...all, all[0], all[1]], w, fill, 1) }
})
/** A ball to stand on, around (0, 0), 100 in radius. */
export const rollBall = (pen: Crayon, k: number, fill: string) => pen.spot(`roll${fill}`, k, [-112, -112, 112, 112], () => {
  pen.shape(oval(0, 0, 100, 100, 0, 28), fill, 9, 3)
  pen.shape([[-96, -18], [-40, -2], [40, -2], [96, -18], [98, 18], [40, 34], [-40, 34], [-98, 18]], '#FFFFFF', 7, 2)
  pen.shape(oval(0, 16, 15, 15, 0, 10), '#FFD15C', 5, 1)
})

// ── Chèo Thuyền ───────────────────────────────────────────────
/** A river between two green banks, from the top to the bottom. */
export function riverside(pen: Crayon, w: number, h: number, half: number) {
  const mid = w / 2
  pen.sky(w, h, '#A3DB9E')
  const bank = (s: number): Pt[] => Array.from({ length: 9 }, (_, i): Pt => [mid + s * (half + 46 + Math.sin(i * 1.7 + s) * 22), -60 + ((h + 120) * i) / 8])
  pen.shape([...bank(-1), ...bank(1).reverse()], '#A4DAF2', 10, 3, true)
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1, room = mid - half - 90
    if (room < 90) break
    const x = mid + s * (half + 110 + hash(i * 3) * (room - 70)), y = (h * (i + 0.5)) / 12
    if (i % 3) bush(pen, x, y, 0.55 + hash(i) * 0.3, i % 4 ? '#7CC47E' : '#FFC3D3')
    else for (const d of [-26, 0, 26]) { pen.line([[x + d, y], [x + d * 1.3, y - 62]], 7, '#5FAE62', 1); pen.shape(oval(x + d * 1.3, y - 76, 8, 20, 0, 10), '#B98555', 5, 1) }
  }
}
/** A lotus on its leaf. */
export const lotus = (pen: Crayon, k: number) => pen.spot('lotus', k, [-92, -84, 92, 52], () => {
  pen.shape(oval(0, 18, 78, 26, 0, 24), '#7CC47E', 7, 3)
  for (const [x, a] of [[-40, -0.75], [40, 0.75], [-22, -0.35], [22, 0.35], [0, 0]] as const) {
    const tip = [x + Math.sin(a) * 34, -24 - Math.cos(a) * 42] as const, side = [Math.cos(a) * 19, Math.sin(a) * 19] as const
    pen.shape([[x * 0.35, 14], [x * 0.8 - side[0], -18 - side[1]], [tip[0], tip[1]], [x * 0.8 + side[0], -18 + side[1]]], a ? '#FF9FC0' : '#FFC6DA', 6, 2)
  }
  dot(pen.c, 0, 2, 8, '#FFD15C')
})
/** A rock in the water. */
export const boulder = (pen: Crayon, k: number) => pen.spot('boulder', k, [-96, -96, 96, 44], () => {
  pen.shape([[-78, 16], [-66, -34], [-30, -76], [18, -80], [58, -46], [80, 14], [40, 28], [-40, 28]], '#8B8FA6', 9, 3)
  pen.line([[-34, -42], [-14, -58], [8, -56]], 8, '#C3C7D8', 1)
  pen.line([[-88, 26], [-52, 34], [-16, 26], [20, 34], [56, 26], [88, 32]], 8, '#DFF4FF', 2)
})
/** The boat around (0, 0) at the water, 200 long to either side. Behind those who sit in it, and in front of them. */
export const hull = (pen: Crayon, k: number, front: boolean) => pen.spot(`hull${front}`, k, [-262, -96, 262, 74], () => {
  const half = 200
  if (!front) return pen.shape([[-half * 1.04, -52], [-half * 0.5, -66], [half * 0.5, -66], [half * 1.04, -52], [half * 0.9, -24], [-half * 0.9, -24]], '#B98555', 8, 3)
  pen.shape([[-half * 1.14, -78], [-half * 0.96, -42], [-half * 0.5, -28], [half * 0.5, -28], [half * 0.96, -42], [half * 1.14, -78], [half * 1.04, 0], [half * 0.72, 44], [-half * 0.72, 44], [-half * 1.04, 0]], '#E58B4E', 9, 3)
  pen.line([[-half * 0.96, -10], [-half * 0.5, 4], [half * 0.5, 4], [half * 0.96, -10]], 8, '#FFD15C', 1)
  pen.line([[-half * 1.1, 46], [-half * 0.6, 56], [-half * 0.2, 46], [half * 0.2, 56], [half * 0.6, 46], [half * 1.1, 54]], 8, '#DFF4FF', 2)
})

// ── Ru Ngủ ────────────────────────────────────────────────────
/** A wall at night: moon, stars, a window, and the floor from `ground` on. */
export function bedroom(pen: Crayon, w: number, h: number, ground: number) {
  const { c } = pen, tall = h > w
  pen.sky(w, h, '#E6E0F6')
  pen.shape(oval(w * (tall ? 0.84 : 0.9), 130, 62, 62, 0, 24), '#FFD97A', 8, 3)
  for (const [x, y, r] of [[0.08, 90, 26], [0.2, 200, 18], [0.34, 70, 16], [0.66, 84, 18], [0.76, 210, 24], [0.96, 300, 16], [0.04, 320, 18]] as const) twinkle(pen, w * x, y, r)
  c.fillStyle = patch('#D9C3A5', 31, 260, true); c.fillRect(0, ground - 46, w, h - ground + 46)
  pen.line([[-20, ground - 46], [w * 0.5, ground - 42], [w + 20, ground - 46]], 9, '#8A5A2E', 2)
}
export type Baby = 'awake' | 'drowsy' | 'asleep' | 'cry'
/** A baby tucked up in its cradle, which turns around (0, 0), where it stands on the floor. */
export const cradleOf = (pen: Crayon, k: number, fill: string, baby: Baby) => pen.spot(`cradle${fill}${baby}`, k, [-196, -262, 196, 26], () => {
  const { c } = pen
  // The far side, the pillow, the head, and the blanket up to the chin.
  pen.shape([[-160, -150], [-120, -196], [120, -196], [160, -150], [140, -90], [-140, -90]], '#C98F52', 8, 3)
  pen.shape(oval(0, -164, 104, 42, 0, 24), '#FFFFFF', 7, 2)
  pen.shape(oval(0, -178, 62, 54, 0, 26), '#FFE0C4', 8, 3)
  pen.shape([[-58, -200], [-34, -238], [14, -246], [60, -226], [86, -196], [62, -206], [30, -216], [-20, -214]], fill, 7, 2)
  pen.shape(oval(90, -190, 11, 11, 0, 10), '#FFFFFF', 5, 1)
  for (const s of [-1, 1]) {
    dot(c, s * 40, -166, 10, 'rgba(255,90,80,0.42)')
    if (baby === 'awake') { dot(c, s * 23, -182, 8, INK); dot(c, s * 23 + 2, -185, 3, '#FFFFFF') }
    else if (baby === 'drowsy') { pen.line([[s * 23 - 10, -184], [s * 23 + 10, -184]], 6, INK, 1); dot(c, s * 23, -178, 5, INK) }
    else if (baby === 'asleep') pen.line([[s * 23 - 10, -182], [s * 23, -176], [s * 23 + 10, -182]], 6, INK, 1)
    else { pen.line([[s * 32, -192], [s * 16, -183], [s * 32, -176]], 6, INK, 1); pen.shape([[s * 46, -172], [s * 52, -154], [s * 40, -154]], '#8FD3F5', 4, 1) }
  }
  if (baby === 'cry') pen.shape(oval(0, -155, 17, 14, 0, 14), '#E5483F', 5, 2)
  else if (baby === 'asleep') pen.line([[-7, -160], [0, -156], [7, -160]], 5, INK, 1)
  else pen.shape(oval(0, -158, 9, 8, 0, 10), '#FFC53D', 5, 1)
  // The runner it rocks on, and the near side.
  for (const s of [-1, 1]) pen.line([[s * 104, -44], [s * 112, -10]], 17, '#8A5A2E', 1)
  pen.line([[-172, -24], [-90, -6], [0, 0], [90, -6], [172, -24]], 15, '#8A5A2E', 1)
  pen.shape([[-176, -148], [-60, -138], [60, -138], [176, -148], [142, -34], [-142, -34]], '#E3A766', 9, 3)
  for (const x of [-84, 0, 84]) pen.shape(oval(x, -88, 20, 20, 0, 14), fill, 6, 2)
})
