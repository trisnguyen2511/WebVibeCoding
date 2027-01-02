// Real Action, light picture — the animals, drawn with plain canvas paths. Also used as small portraits.
import { FACES, type Mood } from '../look'

type Ctx = CanvasRenderingContext2D
interface Point { x: number; y: number }

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, turn = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2) }
const inked = (ctx: Ctx, fill: string, edge: string, width: number) => { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = width; ctx.strokeStyle = edge; ctx.stroke() }

export interface FaceLook { mood?: Mood; /** −1…1 each way: where it is looking. */ look?: Point; blink?: boolean }

/** Head only, `r` its radius. */
export function face(ctx: Ctx, who: number, x: number, y: number, r: number, { mood = 'calm', look = { x: 0, y: 0 }, blink = false }: FaceLook = {}) {
  const c = FACES[who]
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r / 100, r / 100)
  ctx.lineJoin = ctx.lineCap = 'round'
  const E = 7
  const both = (draw: (side: 1 | -1) => void) => { draw(-1); draw(1) }

  // Ears, behind the head.
  both((s) => {
    if (who === 0 || who === 1) {
      const tall = who === 1 ? 150 : 128
      for (const [k, fill] of [[1, c.main], [0.55, who === 1 ? '#4A2A1A' : '#FFB3C6']] as const) {
        ctx.beginPath()
        ctx.moveTo(s * (62 - 34 * k), -72 - (1 - k) * 12)
        ctx.quadraticCurveTo(s * (70 + 10 * k), -tall + (1 - k) * 40, s * (74 + 2 * k), -tall + (1 - k) * 44)
        ctx.quadraticCurveTo(s * (88 + 8 * k), -90, s * (62 + 32 * k), -38 - (1 - k) * 22)
        ctx.closePath()
        if (k === 1) inked(ctx, fill, c.dark, E)
        else { ctx.fillStyle = fill; ctx.fill() }
      }
    } else if (who === 2) {
      oval(ctx, s * 48, -84, 36, 36)
      inked(ctx, c.main, c.dark, E)
    } else if (who === 4) {
      oval(ctx, s * 46, -112, 27, 66, s * 0.2)
      inked(ctx, c.main, c.dark, E)
      ctx.fillStyle = '#FFB3C6'
      oval(ctx, s * 46, -110, 12, 44, s * 0.2); ctx.fill()
    } else if (who === 5) {
      oval(ctx, s * 74, -78, 34, 32)
      inked(ctx, c.dark, c.dark, E)
    } else if (who === 7) {
      oval(ctx, s * 104, -12, 32, 34)
      inked(ctx, c.main, c.dark, E)
      ctx.fillStyle = c.light
      oval(ctx, s * 104, -12, 17, 19); ctx.fill()
    } else if (who === 3) {
      ctx.beginPath()
      ctx.moveTo(s * 34, -88)
      ctx.quadraticCurveTo(s * 78, -128, s * 98, -106)
      ctx.quadraticCurveTo(s * 110, -70, s * 84, -44)
      ctx.closePath()
      inked(ctx, c.dark, c.dark, E)
    }
  })

  if (who === 6) for (const [a, h] of [[-0.5, 36], [0, 48], [0.5, 36]]) {
    oval(ctx, Math.sin(a) * 36, -92 - h * 0.4, 11, h * 0.75, a)
    inked(ctx, c.main, c.dark, E)
  }
  oval(ctx, 0, 0, 106, 96)
  inked(ctx, c.main, c.dark, E)
  ctx.save()
  oval(ctx, 0, 0, 102, 92)
  ctx.clip()
  // Soft shade below, so that it looks round.
  ctx.globalAlpha = 0.16
  ctx.fillStyle = c.dark
  ctx.beginPath(); ctx.rect(-130, -130, 260, 260); ctx.ellipse(-8, -22, 112, 100, 0, 0, Math.PI * 2, true); ctx.fill()
  ctx.globalAlpha = 1
  if (who === 1) {
    ctx.fillStyle = c.light
    both((s) => { oval(ctx, s * 66 + look.x * 8, 52, 62, 54); ctx.fill() })
  }
  if (who === 7) {
    ctx.fillStyle = c.light
    both((s) => { oval(ctx, s * 38 + look.x * 14, -14 + look.y * 8, 44, 46); ctx.fill() })
    oval(ctx, look.x * 14, 46 + look.y * 8, 74, 46); ctx.fill()
  }
  if (who === 0) {
    ctx.strokeStyle = c.dark
    ctx.lineWidth = 9
    for (const s of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(s * 24 + look.x * 6, -96); ctx.lineTo(s * 19 + look.x * 6, -62 + Math.abs(s) * 6); ctx.stroke() }
  }
  ctx.restore()

  // Everything on the face slides the way it looks.
  ctx.translate(look.x * 20, look.y * 12)
  const eyeY = who === 2 ? -84 : -14, eyeX = who === 2 ? 48 : 42
  both((s) => {
    const ex = s * eyeX - (who === 2 ? look.x * 14 : 0), ey = eyeY - (who === 2 ? look.y * 6 : 0)
    if (who === 2) { ctx.fillStyle = '#FFFFFF'; oval(ctx, ex, ey, 26, 26); ctx.fill() }
    if (who === 5) { ctx.fillStyle = c.dark; oval(ctx, ex + s * 3, ey + 4, 29, 35, s * 0.5); ctx.fill() }
    ctx.strokeStyle = ctx.fillStyle = who === 5 ? '#FFFFFF' : '#1B1B28'
    ctx.lineWidth = 9
    ctx.beginPath()
    if (mood === 'happy') { ctx.arc(ex, ey + 8, 17, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke() }
    else if (mood === 'busy') { ctx.moveTo(ex + s * 14, ey - 13); ctx.lineTo(ex - s * 12, ey); ctx.lineTo(ex + s * 14, ey + 13); ctx.stroke() }
    else if (blink) { ctx.moveTo(ex - 14, ey + 2); ctx.lineTo(ex + 14, ey + 2); ctx.stroke() }
    else {
      const px = ex + look.x * 6, py = ey + look.y * 6
      ctx.ellipse(px, py, 13, 17, 0, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = who === 5 ? '#1B1B28' : '#FFFFFF'
      if (who === 5) { oval(ctx, px + 1, py + 1, 8, 11); ctx.fill() }
      else { oval(ctx, px + 4, py - 6, 5, 5); ctx.fill() }
      if (mood === 'sad') { ctx.strokeStyle = '#1B1B28'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(ex - s * 16, ey - 30); ctx.lineTo(ex + s * 14, ey - 22); ctx.stroke() }
    }
  })
  // Cheeks.
  ctx.globalAlpha = 0.5
  ctx.fillStyle = '#FF8FA8'
  both((s) => { oval(ctx, s * 68, 24, 15, 10); ctx.fill() })
  ctx.globalAlpha = 1

  ctx.strokeStyle = '#1B1B28'
  ctx.lineWidth = 7
  const mouthY = who === 3 ? 62 : who === 2 ? 30 : who === 7 ? 46 : 40
  if (who === 6) {
    // A beak instead of a mouth.
    const open = mood === 'happy' ? 26 : mood === 'busy' ? 16 : 0
    if (open) { ctx.beginPath(); ctx.moveTo(-26, 22); ctx.quadraticCurveTo(0, 34 + open * 1.5, 26, 22); ctx.closePath(); inked(ctx, '#E8761E', '#8A3D00', 6) }
    ctx.beginPath(); ctx.moveTo(-32, 20); ctx.quadraticCurveTo(0, -12, 32, 20); ctx.quadraticCurveTo(0, mood === 'sad' ? 26 : 42, -32, 20); ctx.closePath()
    inked(ctx, '#FF9A3D', '#8A3D00', 6)
    ctx.restore()
    return
  }
  if (who === 7) { ctx.fillStyle = c.dark; both((s) => { oval(ctx, s * 9, 20, 5, 6); ctx.fill() }) }
  if (who === 0 || who === 4) { ctx.fillStyle = '#FF7E9D'; ctx.beginPath(); ctx.moveTo(-11, 16); ctx.lineTo(11, 16); ctx.lineTo(0, 29); ctx.closePath(); ctx.fill() }
  if (who === 1 || who === 5) { ctx.fillStyle = '#1B1B28'; oval(ctx, 0, 20, 14, 10); ctx.fill() }
  if (who === 3) {
    oval(ctx, 0, 24, 34, 25)
    inked(ctx, '#FFB6D1', c.dark, 6)
    ctx.fillStyle = c.dark
    both((s) => { oval(ctx, s * 12, 24, 5, 9); ctx.fill() })
  }
  ctx.beginPath()
  if (who === 4) { ctx.rect(-11, mouthY + 4, 22, mood === 'sad' ? 12 : 20); inked(ctx, '#FFFFFF', '#1B1B28', 4); ctx.lineWidth = 7; ctx.beginPath() }
  const wide = who === 2 ? 48 : who === 7 ? 34 : 22
  if (mood === 'happy' || mood === 'busy') {
    ctx.moveTo(-wide, mouthY)
    ctx.quadraticCurveTo(0, mouthY + (mood === 'happy' ? 50 : 34), wide, mouthY)
    ctx.closePath()
    inked(ctx, '#8E2440', '#1B1B28', 7)
  } else {
    ctx.moveTo(-wide, mouthY + (mood === 'sad' ? 14 : 0))
    ctx.quadraticCurveTo(0, mouthY + (mood === 'sad' ? -8 : 16), wide, mouthY + (mood === 'sad' ? 14 : 0))
    ctx.stroke()
  }
  if (who === 0) {
    ctx.lineWidth = 4
    both((s) => { for (const d of [-7, 7]) { ctx.beginPath(); ctx.moveTo(s * 82, 30 + d); ctx.lineTo(s * 124, 26 + d * 2.4); ctx.stroke() } })
  }
  ctx.restore()
}

export const SHOULDER = -225

export interface Body extends FaceLook {
  /** Lifts it off the floor. */
  hop?: number
  /** Radians. */
  lean?: number
  /** Where the hands are, from the middle of the feet. The far one is drawn behind the body. */
  far: Point
  near: Point
}

function arm(ctx: Ctx, who: number, from: Point, to: Point, bend: number) {
  const c = FACES[who]
  const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2 + bend
  for (const [w, colour] of [[46, c.dark], [33, c.limb ?? c.main]] as const) {
    ctx.lineWidth = w
    ctx.strokeStyle = colour
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.quadraticCurveTo(mx, my, to.x, to.y); ctx.stroke()
  }
}
export function hand(ctx: Ctx, who: number, at: Point) {
  oval(ctx, at.x, at.y, 27, 27)
  inked(ctx, FACES[who].light, FACES[who].dark, 7)
}

/** The whole animal. Its feet stand on 0, its head ends near −440. */
export function animal(ctx: Ctx, who: number, b: Body) {
  const c = FACES[who]
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.globalAlpha = 0.16
  ctx.fillStyle = '#14141F'
  oval(ctx, 0, 2, 105 - Math.min(40, (b.hop ?? 0) * 0.4), 17); ctx.fill()
  ctx.globalAlpha = 1
  ctx.translate(0, -(b.hop ?? 0))
  ctx.rotate(b.lean ?? 0)
  // Tail.
  ctx.beginPath()
  if (who === 1) {
    ctx.moveTo(-50, -70); ctx.quadraticCurveTo(-170, -50, -165, -170); ctx.quadraticCurveTo(-110, -130, -50, -110); ctx.closePath()
    inked(ctx, c.main, c.dark, 7)
    ctx.fillStyle = c.light
    ctx.beginPath(); ctx.moveTo(-161, -164); ctx.quadraticCurveTo(-162, -118, -146, -98); ctx.quadraticCurveTo(-128, -128, -120, -138); ctx.closePath(); ctx.fill()
  } else if (who === 0 || who === 7) {
    for (const [w, colour] of [[30, c.dark], [17, c.main]] as const) { ctx.lineWidth = w; ctx.strokeStyle = colour; ctx.beginPath(); ctx.moveTo(-55, -60); ctx.bezierCurveTo(-150, -40, -95, -160, -152, -170); ctx.stroke() }
  } else if (who === 4 || who === 5) {
    oval(ctx, -92, -66, 30, 28)
    inked(ctx, who === 4 ? c.light : c.dark, c.dark, 7)
  } else if (who === 6) {
    ctx.moveTo(-80, -60); ctx.quadraticCurveTo(-150, -80, -140, -130); ctx.quadraticCurveTo(-110, -120, -84, -110); ctx.closePath()
    inked(ctx, c.main, c.dark, 7)
  } else if (who === 3) {
    ctx.lineWidth = 11; ctx.strokeStyle = c.dark
    ctx.moveTo(-76, -90); ctx.bezierCurveTo(-130, -90, -110, -140, -92, -118); ctx.bezierCurveTo(-84, -100, -120, -96, -128, -126); ctx.stroke()
  }
  arm(ctx, who, { x: 52, y: SHOULDER }, b.far, 30)
  hand(ctx, who, b.far)
  for (const s of [-1, 1]) { oval(ctx, s * 44 + 8, -14, 42, 22); inked(ctx, c.dark, c.dark, 7) }
  ctx.beginPath()
  ctx.moveTo(-58, -252)
  ctx.bezierCurveTo(-100, -170, -112, -60, -72, -24)
  ctx.quadraticCurveTo(0, 2, 72, -24)
  ctx.bezierCurveTo(112, -60, 100, -170, 58, -252)
  ctx.closePath()
  inked(ctx, c.main, c.dark, 8)
  ctx.fillStyle = c.light
  oval(ctx, 16, -102, 58, 72); ctx.fill()
  face(ctx, who, 6, -322, 104, b)
  arm(ctx, who, { x: -50, y: SHOULDER + 8 }, b.near, 36)
  hand(ctx, who, b.near)
  ctx.restore()
}

/** Standing around: looks about, waves now and then, jumps when it has won. */
export function idle(ctx: Ctx, who: number, seconds: number, mood: Mood) {
  const t = seconds + who * 1.7
  const wave = mood === 'calm' && t % 7 < 1.6
  const blink = (t * 0.9) % 3.1 < 0.12
  if (mood === 'happy') {
    const hop = Math.abs(Math.sin(t * 5)) * 70, sway = Math.sin(t * 5) * 22
    animal(ctx, who, { mood, hop, lean: Math.sin(t * 2.5) * 0.06, far: { x: 120 + sway, y: -400 }, near: { x: -120 + sway, y: -400 }, look: { x: 0, y: -0.3 } })
  } else if (mood === 'sad') {
    animal(ctx, who, { mood, blink, lean: 0.03 * Math.sin(t * 1.2), far: { x: 96, y: -96 }, near: { x: -96, y: -92 }, look: { x: Math.sin(t * 0.7) * 0.4, y: 0.9 } })
  } else {
    const up = wave ? Math.sin(t * 14) * 20 : 0
    animal(ctx, who, { mood, blink, hop: 0, lean: Math.sin(t * 1.6) * 0.02, far: { x: 108, y: -112 + Math.sin(t * 1.6) * 5 }, near: wave ? { x: -140 + up, y: -370 } : { x: -108, y: -110 + Math.sin(t * 1.6) * 5 }, look: { x: Math.sin(t * 0.5) * 0.7, y: 0 } })
  }
}
