// Real Action — the light picture: one plain canvas, for the slow browsers built into TVs.
import { place } from '@/lib/games/real-action/birds'
import type { Player, Show } from '@/lib/games/real-action/show'
import { drawHud, fullness } from '../hud'
import { AIR, amountOf, blowOf, fair, onRope, calmly, armAngle, clamp, ease, FACES, groundOf, isTall, layer, moodOf, oops, panels, PAPER, road, row, sheet, shotOf, skyBox, unitOf, WHISTLE, type Box, type Shot, type Stage, type View } from '../look'
import { animal, hand, idle } from './animals'
import { thing } from './things'

type Ctx = CanvasRenderingContext2D
interface Camera { x: number; y: number; zoom: number; shot: Shot }

/** Places in a player's own picture, 900 × 1000. */
const FLOOR = 880
const BODY = { x: 250, y: FLOOR, scale: 1.35 }
const ROLL = { x: 468, y: 596 }
const HOLDER = { x: 765, y: 300 }
const CORE = 42
const outer = (amount: number) => CORE + 16 + amount * 128
const SHOTS: Record<Shot, Omit<Camera, 'shot'>> = {
  wide: { x: 450, y: 520, zoom: 1 },
  roll: { x: 560, y: 500, zoom: 1.35 },
  box: { x: 742, y: 320, zoom: 2.1 },
  measure: { x: 468, y: 540, zoom: 1.75 },
  result: { x: 400, y: 530, zoom: 1.05 },
}
/** `broken`: ms since it was hit, or less than 0. */
function pot(ctx: Ctx, broken: number) {
  ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#7A3517'
  if (broken < 0) {
    ctx.fillStyle = '#CE6F3E'
    ctx.beginPath(); ctx.ellipse(0, 18, 84, 72, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.fillStyle = '#E58C57'
    ctx.beginPath(); ctx.ellipse(-26, 2, 22, 30, 0.5, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#CE6F3E'
    ctx.beginPath(); ctx.ellipse(0, -52, 56, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.strokeStyle = '#FFE2B0'; ctx.lineWidth = 6
    ctx.beginPath(); for (let i = 0; i <= 12; i++) ctx.lineTo(-76 + i * 12.7, 34 + (i % 2 ? 11 : -7)); ctx.stroke()
    return
  }
  // Shards, and the sweets that were inside.
  const t = broken / 1000
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4, fast = 190 + ((i * 53) % 210), x = Math.cos(a) * fast * t * 1.5, y = Math.sin(a) * fast * t - 120 * t + 900 * t * t
    if (y > 460) continue
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 7 + i)
    if (i % 2) { ctx.fillStyle = '#CE6F3E'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-22, -14); ctx.lineTo(20, -18); ctx.lineTo(8, 22); ctx.closePath(); ctx.fill(); ctx.stroke() }
    else { ctx.fillStyle = ['#FF5A7A', '#FFD34D', '#4FB6FF', '#5BD08A'][(i / 2) % 4]; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill() }
    ctx.restore()
  }
}
function bee(ctx: Ctx, x: number, y: number, t: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(Math.cos(t * 2) < 0 ? -1 : 1, 1)
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath(); ctx.ellipse(-3, -14, 8, 12 * Math.abs(Math.sin(t * 30)) + 3, -0.3, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#FFC928'; ctx.beginPath(); ctx.ellipse(0, 0, 17, 12, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#1B1B28'; for (const s of [-7, 1]) ctx.fillRect(s, -11, 4, 22)
  ctx.beginPath(); ctx.arc(12, -2, 2.6, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}
function hive(ctx: Ctx, t: number, broken: number) {
  ctx.save()
  if (broken >= 0) ctx.rotate(Math.sin(broken / 60) * 0.25 * Math.exp(-broken / 500))
  ctx.lineWidth = 8; ctx.strokeStyle = '#8A5A10'; ctx.fillStyle = '#EDB23C'
  for (const [y, rx] of [[-46, 42], [44, 48], [-18, 70], [14, 76]]) { ctx.beginPath(); ctx.ellipse(0, y, rx, 27, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
  ctx.fillStyle = '#4A2D08'; ctx.beginPath(); ctx.ellipse(0, 14, 19, 17, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  if (broken < 0) for (let i = 0; i < 4; i++) bee(ctx, Math.cos(t * 4 + i * 1.6) * 112, Math.sin(t * 5 + i * 2) * 66, t + i)
}
const fit = (b: Box) => Math.min(b.w / 900, b.h / 1000)

export class FlatStage implements Stage {
  private ctx: Ctx
  private view: View = { w: 1920, h: 1080 }
  private cams = new Map<string, Camera>()
  private last = 0
  /** Drawing pixels per screen pixel; goes down when the TV cannot keep up. */
  private sharp = 1
  private slow = 0

  private canvas: HTMLCanvasElement

  constructor(host: HTMLElement) {
    const canvas = this.canvas = sheet(host)
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('no canvas')
    this.ctx = ctx
    this.resize()
  }

  resize() {
    const { innerWidth: w, innerHeight: h } = window
    // More than full HD is never worth it here.
    const ratio = Math.min(window.devicePixelRatio || 1, 1920 / w) * this.sharp
    this.canvas.width = Math.round(w * ratio)
    this.canvas.height = Math.round(h * ratio)
  }

  close() { this.canvas.remove() }

  draw(show: Show, now: number) {
    const frame = this.last ? now - this.last : 16
    this.last = now
    // Two seconds of slow frames: fewer pixels instead of a jerky picture.
    this.slow = clamp(this.slow + (frame > 30 && frame < 400 ? 1 : -0.5), 0, 60)
    if (this.slow >= 55 && this.sharp > 0.5) {
      this.sharp *= 0.75
      this.slow = 0
      this.resize()
    }
    const { width, height } = this.canvas
    const k = unitOf(width, height)
    this.view = { w: width / k, h: height / k }
    const { ctx } = this
    ctx.setTransform(k, 0, 0, k, 0, 0)
    ctx.globalAlpha = 1
    if (show.phase === 'lobby' || show.phase === 'board') this.people(show, now)
    else if (show.game === 'quan-giay') this.paper(show, now, frame / 1000)
    else if (show.game === 'den-do') this.road(show, now)
    else if (show.game === 'dap-nieu') this.fair(show, now)
    else this.sky(show, now)
    drawHud(ctx, show, now, this.view)
  }

  // ── Everybody in a row ──────────────────────────────────────
  private people(show: Show, now: number) {
    const { ctx, view: { w, h } } = this
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#5B2BC4')
    bg.addColorStop(1, '#8F5BF2')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(8,8,14,0.22)'
    const far = groundOf(show, this.view) - 86
    ctx.fillRect(0, far, w, h - far)
    if (show.phase === 'board') this.confetti(now - show.since)
    for (const { p, x, y, scale } of row(show, this.view)) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.globalAlpha = show.here(p) ? 1 : 0.4
      idle(ctx, p.face, now / 1000, moodOf(p, show, now))
      ctx.restore()
    }
  }

  private confetti(ms: number) {
    const { ctx, view: { w, h } } = this
    for (let i = 0; i < 46; i++) {
      const seed = Math.sin(i * 127.1) * 43758.5, r = seed - Math.floor(seed)
      const t = ms / 1000 * (0.14 + r * 0.14) + r
      ctx.save()
      ctx.translate(((i * 0.618) % 1) * w + Math.sin(t * 9 + i) * 24, (t % 1.1) * h * 1.1 - 40)
      ctx.rotate(t * 12 + i)
      ctx.fillStyle = [FACES[0].main, FACES[1].main, FACES[2].main, FACES[3].main, '#FFD34D'][i % 5]
      ctx.fillRect(-11, -6, 22, 12 * Math.abs(Math.cos(t * 14)) + 2)
      ctx.restore()
    }
  }

  // ── Quấn Giấy ───────────────────────────────────────────────
  private paper(show: Show, now: number, dt: number) {
    const racers = show.racers
    panels(racers.length, this.view).forEach((b, i) => {
      const { ctx } = this
      const p = racers[i]
      ctx.save()
      ctx.beginPath()
      ctx.rect(b.x, b.y, b.w, b.h)
      ctx.clip()
      this.player(p, show, now, dt, b)
      ctx.restore()
    })
  }

  private camera(p: Player, show: Show, now: number, dt: number): Camera {
    const shot = shotOf(p, show, now)
    const to = SHOTS[shot]
    let cam = this.cams.get(p.id)
    // To the ruler it cuts, everywhere else it glides.
    if (!cam || (shot === 'measure' && cam.shot !== 'measure') || (shot === 'wide' && show.phase === 'try')) this.cams.set(p.id, cam = { ...to, shot })
    const s = 1 - Math.exp(-Math.min(dt, 0.1) * 4)
    cam.x += (to.x - cam.x) * s
    cam.y += (to.y - cam.y) * s
    cam.zoom += (to.zoom - cam.zoom) * s
    cam.shot = shot
    return cam
  }

  private player(p: Player, show: Show, now: number, dt: number, b: Box) {
    const { ctx } = this
    const c = FACES[p.face]
    const cam = this.camera(p, show, now, dt)
    const k = fit(b) * cam.zoom
    ctx.fillStyle = c.back
    ctx.fillRect(b.x, b.y, b.w, b.h)
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.scale(k, k)
    ctx.translate(-cam.x, -cam.y)
    ctx.fillStyle = c.floor
    ctx.fillRect(-1500, FLOOR - 46, 4000, 1200)
    ctx.fillStyle = 'rgba(255,255,255,0.28)'
    ctx.beginPath(); ctx.arc(450, 430, 400, 0, 7); ctx.fill()

    const t = now / 1000
    const trying = show.phase === 'try'
    const amount = trying ? 0.06 : fullness(p, show)
    const after = show.phase === 'reveal' ? (now - show.since) / 1000 : -1
    const mood = moodOf(p, show, now)
    // While learning the move the animal shows it, slowly.
    const angle = trying ? (p.shown > 0.2 && !p.ready ? armAngle(p) : t * 5) : armAngle(p)
    const r = outer(amount)
    const empty = amount >= 1

    this.holder(c.main, c.dark, amount, amountOf(p, show) * show.goal * 9)
    if (!empty) this.strip(r, amount, t, p.speed)

    const won = after > WHISTLE.result && p.rank === 1
    const hop = won ? Math.abs(Math.sin(t * 5)) * 36 : mood === 'busy' ? Math.abs(Math.sin(angle)) * 9 : 0
    // Hands circle around each other inside the roll; (x, y) as the animal sees them.
    const at = (a: number) => ({ x: (ROLL.x + Math.cos(a) * 17 - BODY.x) / BODY.scale, y: (ROLL.y + Math.sin(a) * 17 - FLOOR) / BODY.scale + hop / BODY.scale })
    const near = at(angle), far = at(angle + Math.PI)
    ctx.save()
    ctx.translate(BODY.x, BODY.y)
    ctx.scale(BODY.scale, BODY.scale)
    animal(ctx, p.face, { mood, far, near: far, hop: hop / BODY.scale, lean: mood === 'busy' ? 0.05 : 0.02, blink: (t * 0.9 + p.face) % 3.3 < 0.12, look: after > WHISTLE.result ? { x: 0, y: 0 } : { x: 0.85, y: 0.35 } })
    ctx.restore()
    this.wound(r, amount, angle)
    ctx.save()
    ctx.translate(BODY.x, BODY.y)
    ctx.scale(BODY.scale, BODY.scale)
    ctx.translate(0, -hop / BODY.scale)
    hand(ctx, p.face, near)
    ctx.restore()

    if (mood === 'busy' && p.speed > 2.4) this.sweat(t)
    if (after > WHISTLE.ruler) this.ruler(r, after, c.dark)
  }

  private holder(main: string, dark: string, amount: number, turned: number) {
    const { ctx } = this
    const { x, y } = HOLDER
    // What is left on it.
    const left = 24 + (1 - amount) * 44
    ctx.fillStyle = '#B98A5E'
    ctx.beginPath(); ctx.arc(x, y + 42, 24, 0, 7); ctx.fill()
    if (amount < 1) {
      const colour = layer(amount)
      ctx.fillStyle = colour.colour
      ctx.beginPath(); ctx.arc(x, y + 42, left, 0, 7); ctx.fill()
      ctx.strokeStyle = colour.shade
      ctx.lineWidth = 4
      ctx.stroke()
      ctx.beginPath(); ctx.moveTo(x + Math.cos(turned) * 20, y + 42 + Math.sin(turned) * 20); ctx.lineTo(x + Math.cos(turned) * left, y + 42 + Math.sin(turned) * left); ctx.stroke()
      ctx.fillStyle = '#B98A5E'
      ctx.beginPath(); ctx.arc(x, y + 42, 18, 0, 7); ctx.fill()
    }
    ctx.fillStyle = '#5E4128'
    ctx.beginPath(); ctx.arc(x, y + 42, 9, 0, 7); ctx.fill()
    // The lid.
    ctx.fillStyle = main
    ctx.strokeStyle = dark
    ctx.lineWidth = 8
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(x - 92, y + 30)
    ctx.quadraticCurveTo(x - 78, y - 62, x + 30, y - 62)
    ctx.lineTo(x + 92, y - 62)
    ctx.lineTo(x + 92, y + 112)
    ctx.lineTo(x + 66, y + 112)
    ctx.lineTo(x + 66, y + 10)
    ctx.quadraticCurveTo(x - 30, y - 30, x - 62, y + 34)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }

  private strip(r: number, amount: number, t: number, speed: number) {
    const { ctx } = this
    const from = { x: ROLL.x + r * 0.25, y: ROLL.y - r * 0.97 }
    // Off the bottom of what is left on the holder.
    const left = 24 + (1 - amount) * 44
    const to = { x: HOLDER.x - left * 0.2, y: HOLDER.y + 42 + left - 11 }
    const wave = Math.sin(t * 22) * Math.min(16, speed * 4)
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + 34 + wave }
    const { colour, shade } = layer(amount)
    for (const [w, paint] of [[30, shade], [22, colour]] as const) {
      ctx.lineWidth = w
      ctx.strokeStyle = paint
      ctx.lineCap = 'butt'
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.quadraticCurveTo(mid.x, mid.y, to.x, to.y); ctx.stroke()
    }
  }

  /** The roll around the arms, seen from its end: the layers in the order in which they were wound. */
  private wound(r: number, amount: number, angle: number) {
    const { ctx } = this
    const { x, y } = ROLL
    ctx.save()
    ctx.translate(x, y)
    const ring = (radius: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, radius, 0, 7); ctx.fill() }
    ring(r + 5, layer(Math.min(amount, 1)).shade)
    for (let i = PAPER.length - 1; i >= 0; i--) {
      const inside = i ? PAPER[i - 1].upTo : 0
      if (amount > inside || i === 0) ring(outer(Math.min(amount, PAPER[i].upTo)), PAPER[i].colour)
    }
    // Edges of the sheets, so that one sees it turn.
    ctx.rotate(angle)
    ctx.strokeStyle = 'rgba(70,90,130,0.28)'
    ctx.lineWidth = 3
    for (let radius = CORE + 16; radius < r - 2; radius += 15) { ctx.beginPath(); ctx.arc(0, 0, radius, radius, radius + 4.6); ctx.stroke() }
    for (let i = 0; i < 3; i++) { ctx.rotate((Math.PI * 2) / 3); ctx.beginPath(); ctx.moveTo(CORE, 0); ctx.lineTo(r, 0); ctx.stroke() }
    ring(CORE, '#3B4256')
    ctx.restore()
  }

  private sweat(t: number) {
    const { ctx } = this
    ctx.fillStyle = '#4FB7F5'
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.8 + i / 3) % 1
      ctx.globalAlpha = 1 - k
      ctx.beginPath(); ctx.ellipse(130 - k * 60 - i * 12, 350 - Math.sin(k * 3) * 60 + i * 30, 8, 13, 0.5, 0, 7); ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  private ruler(r: number, after: number, dark: string) {
    const { ctx } = this
    const down = ease((after - WHISTLE.ruler) / (WHISTLE.touch - WHISTLE.ruler))
    const x = ROLL.x + 4, zero = ROLL.y - CORE - 16
    const y = zero - (1 - down) * 700
    ctx.fillStyle = '#FFF6D6'
    ctx.strokeStyle = dark
    ctx.lineWidth = 5
    ctx.fillRect(x, y - 420, 52, 420)
    ctx.strokeRect(x, y - 420, 52, 420)
    ctx.lineWidth = 2.5
    ctx.beginPath()
    for (let mm = 1; mm * (128 / 30) < 410; mm++) { const u = y - mm * (128 / 30); ctx.moveTo(x, u); ctx.lineTo(x + (mm % 10 ? (mm % 5 ? 12 : 20) : 32), u) }
    ctx.stroke()
    if (after < WHISTLE.touch) return
    // The arrow climbs to the edge of the roll while the number runs.
    const top = zero - (r - CORE - 16) * ease((after - WHISTLE.number) / (WHISTLE.known - WHISTLE.number))
    ctx.fillStyle = '#E02F2F'
    ctx.beginPath(); ctx.moveTo(x + 58, top); ctx.lineTo(x + 100, top - 24); ctx.lineTo(x + 100, top - 10); ctx.lineTo(x + 150, top - 10); ctx.lineTo(x + 150, top + 10); ctx.lineTo(x + 100, top + 10); ctx.lineTo(x + 100, top + 24); ctx.fill()
    ctx.fillRect(x - 10, top - 2.5, 66, 5)
  }

  // ── Đèn Xanh Đèn Đỏ ─────────────────────────────────────────
  private road(show: Show, now: number) {
    const { ctx, view } = this
    const racers = show.racers
    const way = road(racers.length, view)
    const air = AIR[show.phase === 'play' ? show.light.light : 'xanh']
    const bg = ctx.createLinearGradient(0, 0, 0, way.top)
    bg.addColorStop(0, air[0])
    bg.addColorStop(1, air[1])
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, view.w, view.h)
    // Hills far away.
    ctx.fillStyle = '#A9DDB0'
    for (const [x, rx, ry] of [[0.12, 0.3, 90], [0.5, 0.36, 120], [0.9, 0.32, 80]]) { ctx.beginPath(); ctx.ellipse(x * view.w, way.top, rx * view.w, ry, 0, Math.PI, 0); ctx.fill() }
    ctx.fillStyle = '#7CC486'
    ctx.fillRect(0, way.top - 10, view.w, view.h)
    racers.forEach((p, i) => {
      ctx.fillStyle = FACES[p.face].floor
      ctx.fillRect(0, way.top + way.each * i + 4, view.w, way.each - 8)
    })
    // The finish.
    const size = 22
    for (let y = way.top; y < way.bottom; y += size) for (const k of [0, 1]) {
      ctx.fillStyle = (Math.round((y - way.top) / size) + k) % 2 ? '#FFFFFF' : '#1B1B28'
      ctx.fillRect(way.finish + k * size, y, size, Math.min(size, way.bottom - y))
    }
    racers.forEach((p, i) => {
      const trying = show.phase === 'try'
      const { x, y, scale } = way.spot(i, trying ? 0 : p.shown / show.goal)
      const sorry = oops(p, show, now), mood = sorry ? 'sad' : moodOf(p, show, now)
      const t = now / 1000
      ctx.save()
      ctx.translate(x + (sorry && !calmly() ? Math.sin(t * 50) * 5 : 0), y)
      ctx.scale(scale, scale)
      ctx.globalAlpha = show.here(p) ? 1 : 0.4
      if (mood === 'happy' || (mood === 'sad' && !sorry)) idle(ctx, p.face, t, mood)
      else {
        const going = !sorry && p.speed > 0.4, beat = p.shown * Math.PI, swing = going ? Math.sin(beat) : 0
        animal(ctx, p.face, {
          mood, blink: (t * 0.9 + p.face) % 3.3 < 0.12, hop: going ? Math.abs(Math.cos(beat)) * 46 : 0, lean: going ? 0.13 : 0, look: { x: 0.85, y: sorry ? 0.8 : 0 },
          far: { x: 70 - swing * 75, y: -165 - Math.max(0, -swing) * 50 }, near: { x: -40 + swing * 85, y: -155 - Math.max(0, swing) * 50 },
        })
      }
      ctx.restore()
    })
  }

  // ── Đập Niêu ────────────────────────────────────────────────
  private fair(show: Show, now: number) {
    const { ctx, view: { w, h } } = this
    const racers = show.racers, { ground, scale: k, spot } = fair(racers.length, this.view), t = now / 1000
    const bg = ctx.createLinearGradient(0, 0, 0, ground)
    bg.addColorStop(0, '#FFD98A'); bg.addColorStop(1, '#FFF4D6')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#F4C77A'
    for (const [x, rx, ry] of [[0.15, 0.32, 150], [0.6, 0.4, 210], [0.98, 0.25, 130]]) { ctx.beginPath(); ctx.ellipse(x * w, ground - 40, rx * w, ry, 0, Math.PI, 0); ctx.fill() }
    ctx.fillStyle = '#8CC46A'
    ctx.fillRect(0, ground - 50, w, h)
    // A bamboo pole across.
    const bar = Math.max(150, ground - 800 * k)
    const pole = (x: number, y: number, x2: number, y2: number, thick: number) => { for (const [d, c] of [[thick, '#6E8B2E'], [thick * 0.66, '#B4CC5A']] as const) { ctx.lineWidth = d; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke() } }
    ctx.lineCap = 'round'
    pole(34, bar - 30, 34, ground, 26); pole(w - 34, bar - 30, w - 34, ground, 26); pole(0, bar, w, bar, 24)
    racers.forEach((p, i) => {
      const { x, y, item } = spot(i), it = onRope(p, show)
      const sway = it && it.broken < 0 ? Math.sin(t * 3 + i) * 7 * k : 0
      const drop = it ? item.y - (1 - ease(it.age / 90)) * 200 * k : bar + 60 * k
      ctx.lineWidth = 6 * k; ctx.strokeStyle = '#7A5A35'
      ctx.beginPath(); ctx.moveTo(item.x, bar); ctx.lineTo(item.x + sway, drop - 60 * k); ctx.stroke()
      const hurt = p.blow === 'bee' && (show.phase === 'play' || show.phase === 'reveal')
      const swing = blowOf(p, show, now), a = -2.5 + swing * 2.35
      const hand = { x: -70 + swing * 175, y: -400 + Math.sin(swing * Math.PI) * -50 + swing * 40 }
      const mood = hurt || p.blow === 'early' ? 'sad' : p.blow === 'hit' ? 'happy' : 'calm'
      ctx.save()
      ctx.translate(x, y); ctx.scale(k, k)
      ctx.globalAlpha = show.here(p) ? 1 : 0.4
      animal(ctx, p.face, { mood, blink: (t * 0.9 + p.face) % 3.3 < 0.12, lean: swing * 0.08, look: { x: 0.8, y: -0.4 }, far: { x: 110, y: -130 }, near: hand })
      for (const [d, c] of [[22, '#5E4022'], [12, '#B98A4E']] as const) { ctx.lineWidth = d; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(hand.x - Math.cos(a) * 20, hand.y - Math.sin(a) * 20); ctx.lineTo(hand.x + Math.cos(a) * 165, hand.y + Math.sin(a) * 165); ctx.stroke() }
      ctx.restore()
      if (it) { ctx.save(); ctx.translate(item.x + sway, drop); ctx.scale(k, k); if (it.kind === 'pot') pot(ctx, it.broken); else hive(ctx, t, it.broken); ctx.restore() }
      if (hurt) { ctx.save(); ctx.translate(x, y - 330 * k); ctx.scale(k, k); for (let b = 0; b < 6; b++) bee(ctx, Math.cos(t * 7 + b) * (130 + b * 9), Math.sin(t * 9 + b * 2) * 70, t + b); ctx.restore() }
    })
  }

  // ── Đếm Chim ────────────────────────────────────────────────
  private sky(show: Show, now: number) {
    const { ctx, view } = this
    const bg = ctx.createLinearGradient(0, 0, 0, view.h)
    bg.addColorStop(0, '#8FD3FA')
    bg.addColorStop(1, '#E6F7FF')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, view.w, view.h)
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    for (let i = 0; i < 4; i++) {
      const x = ((i * 0.29 + now / 400000) % 1.2 - 0.1) * view.w, y = 230 + ((i * 173) % 430)
      for (const [dx, dy, r] of [[0, 0, 60], [66, -22, 76], [140, 2, 58]]) { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, r * 1.25, r * 0.72, 0, 0, 7); ctx.fill() }
    }
    if (show.phase === 'try') {
      const size = isTall(view) ? 220 : Math.min(260, view.w / 7)
      const show3 = [['bird', 0], ['bird', 1], ['bird', 2]] as const
      show3.forEach(([kind, tint], i) => thing(ctx, { kind, tint, side: 1, phase: i }, view.w / 2 + (i - 1) * size * 1.35, view.h / 2 - 40 + Math.sin(now / 500 + i) * 12, size, now / 1000))
      return
    }
    if (show.phase === 'count') return
    const box = skyBox(view)
    const t = (show.phase === 'reveal' ? show.since - show.startAt : now - show.startAt) / 1000
    for (const f of show.flyers) {
      const at = place(f, t)
      const { x, y } = box.at(at.x, at.y)
      ctx.globalAlpha = show.phase === 'reveal' ? 0.55 : clamp(t * 6)
      thing(ctx, f, x, y, f.size * box.unit, now / 1000)
    }
    ctx.globalAlpha = 1
  }
}
