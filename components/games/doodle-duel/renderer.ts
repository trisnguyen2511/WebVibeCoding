// Canvas renderer for a Doodle Duel battle. Pure drawing: it reads the game
// state and the transient visual-effects state, and never changes the game.

import type { Fighter, GameState, Projectile } from '@/lib/games/doodle-duel/engine'
import { activeShields } from '@/lib/games/doodle-duel/engine'
import { GLYPHS } from '@/lib/games/doodle-duel/glyphs'
import type { StrokePoint } from '@/lib/games/doodle-duel/recognizer'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
const ACCENT = '#7C3AED'
const ACCENT_SOFT = '#A78BFA'

export interface FloatText {
  text: string
  x: number
  y: number
  color: string
  born: number
  size: number
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  born: number
  life: number
  color: string
  size: number
  emoji?: string
}

export interface Mosquito {
  x: number
  y: number
  vx: number
  vy: number
  phase: number
}

export interface StrokeFlash {
  points: StrokePoint[]
  ok: boolean
  born: number
}

export interface FxState {
  floats: FloatText[]
  particles: Particle[]
  mosquitoes: Mosquito[]
  /** Real-time ms timestamps of the last flashes. */
  hurtAt: number
  oppHitAt: number
  shakeUntil: number
  strokeFlash: StrokeFlash | null
  rainDrops: { x: number; y: number; len: number; speed: number }[]
  fogBlobs: { x: number; y: number; r: number; vx: number }[]
}

export function createFx(): FxState {
  return {
    floats: [],
    particles: [],
    mosquitoes: [],
    hurtAt: -1e9,
    oppHitAt: -1e9,
    shakeUntil: 0,
    strokeFlash: null,
    rainDrops: [],
    fogBlobs: [],
  }
}

export interface Point {
  x: number
  y: number
}

export interface RenderView {
  w: number
  h: number
  /** Real time (performance.now) — drives ambient animation. */
  now: number
  state: GameState
  me: Fighter
  opp: Fighter
  oppPos: Point & { onScreen: boolean }
  hasVideo: boolean
  fx: FxState
  stroke: StrokePoint[]
  cursor: (Point & { down: boolean }) | null
  reducedMotion: boolean
}

// ── helpers ───────────────────────────────────────────────────

function emoji(ctx: CanvasRenderingContext2D, e: string, x: number, y: number, size: number, alpha = 1, rot = 0) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y)
  if (rot) ctx.rotate(rot)
  ctx.font = `${Math.round(size)}px ${EMOJI_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(e, 0, 0)
  ctx.restore()
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

export function playerHandPos(w: number, h: number): Point {
  return { x: w / 2, y: h * 0.8 }
}

/** Where incoming attacks land on the player's screen. */
export function playerImpactPos(w: number, h: number): Point {
  return { x: w / 2, y: h * 0.56 }
}

export function projectilePos(p: Projectile, v: RenderView): Point & { size: number; t: number; incoming: boolean } {
  const t = clamp01((v.state.time - p.launchedAt) / Math.max(1, p.arriveAt - p.launchedAt))
  const incoming = p.targetId === v.me.id
  if (incoming) {
    const from = v.oppPos
    const to = playerImpactPos(v.w, v.h)
    const e = Math.pow(t, 1.7)
    return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), size: lerp(34, Math.min(v.w, v.h) * 0.42, e), t, incoming }
  }
  const from = playerHandPos(v.w, v.h)
  const to = v.oppPos
  const e = 1 - Math.pow(1 - t, 1.4)
  const arc = Math.sin(Math.PI * t) * v.h * 0.1
  return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - arc, size: lerp(78, 38, e), t, incoming }
}

// ── layers ────────────────────────────────────────────────────

function drawArena(ctx: CanvasRenderingContext2D, v: RenderView) {
  const { w, h, now } = v
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#120a2a')
  g.addColorStop(0.45, '#0F0F1A')
  g.addColorStop(1, '#08080E')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  // Stars
  for (let i = 0; i < 40; i++) {
    const x = (i * 97.3) % w
    const y = ((i * 53.7) % (h * 0.4))
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(now / 900 + i))
    ctx.fillStyle = `rgba(250,250,250,${0.15 + 0.35 * tw})`
    ctx.fillRect(x, y, 1.5, 1.5)
  }
  // Synthwave perspective floor
  const horizon = h * 0.42
  ctx.save()
  ctx.strokeStyle = 'rgba(124,58,237,0.35)'
  ctx.lineWidth = 1
  for (let i = -10; i <= 10; i++) {
    ctx.beginPath()
    ctx.moveTo(w / 2 + i * 12, horizon)
    ctx.lineTo(w / 2 + i * w * 0.22, h)
    ctx.stroke()
  }
  const scroll = (now / 1600) % 1
  for (let i = 0; i < 14; i++) {
    const t = Math.pow((i + scroll) / 14, 2)
    const y = horizon + t * (h - horizon)
    ctx.globalAlpha = 0.15 + 0.5 * t
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
  ctx.restore()
  const glow = ctx.createRadialGradient(w / 2, horizon, 0, w / 2, horizon, w * 0.7)
  glow.addColorStop(0, 'rgba(167,139,250,0.25)')
  glow.addColorStop(1, 'rgba(167,139,250,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
}

function drawVignette(ctx: CanvasRenderingContext2D, v: RenderView) {
  const g = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.35, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.75)
  g.addColorStop(0, 'rgba(8,8,14,0)')
  g.addColorStop(1, 'rgba(8,8,14,0.55)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, v.w, v.h)
}

function drawOpponent(ctx: CanvasRenderingContext2D, v: RenderView) {
  const { opp, oppPos, now, state } = v
  const size = Math.min(v.w, v.h) * 0.26
  const alive = opp.hp > 0
  const hitAge = now - v.fx.oppHitAt
  const shakeX = hitAge < 250 ? Math.sin(hitAge / 18) * 10 : 0
  const x = oppPos.x + shakeX
  const y = oppPos.y

  // Floor shadow
  ctx.save()
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(x, y + size * 0.62, size * 0.38, size * 0.09, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Aura
  const aura = ctx.createRadialGradient(x, y, size * 0.1, x, y, size * 0.85)
  aura.addColorStop(0, hitAge < 200 ? 'rgba(255,255,255,0.55)' : 'rgba(124,58,237,0.4)')
  aura.addColorStop(1, 'rgba(124,58,237,0)')
  ctx.fillStyle = aura
  ctx.beginPath()
  ctx.arc(x, y, size * 0.85, 0, Math.PI * 2)
  ctx.fill()

  const ko = !alive
  emoji(ctx, ko ? '😵' : opp.avatar, x, y, size, ko ? 0.7 : 1, ko ? 0.4 : Math.sin(now / 500) * 0.06)

  // Status markers
  if (opp.status.stun > state.time) {
    for (let i = 0; i < 3; i++) {
      const a = now / 300 + (i * Math.PI * 2) / 3
      emoji(ctx, '⭐', x + Math.cos(a) * size * 0.45, y - size * 0.55 + Math.sin(a) * size * 0.1, size * 0.16)
    }
  }
  if (opp.status.stink > state.time) emoji(ctx, '🤢', x + size * 0.45, y - size * 0.35, size * 0.22)
  if (opp.status.web > state.time) emoji(ctx, '🕸️', x - size * 0.45, y - size * 0.3, size * 0.26, 0.85)

  // Shields: rotating ring + icon
  const shields = activeShields(state, opp)
  shields.forEach((s, i) => {
    const w = getWeapon(s.weaponId)
    const left = clamp01((s.until - state.time) / (w.defense?.durationMs ?? 3000))
    ctx.save()
    ctx.strokeStyle = 'rgba(167,139,250,0.85)'
    ctx.lineWidth = 4
    ctx.shadowColor = ACCENT_SOFT
    ctx.shadowBlur = 16
    ctx.beginPath()
    ctx.arc(x, y, size * (0.62 + i * 0.1), now / 600, now / 600 + Math.PI * 2 * left)
    ctx.stroke()
    ctx.restore()
    emoji(ctx, w.emoji, x - size * 0.5 + i * size * 0.32, y + size * 0.45, size * 0.3)
  })

  // Intent telegraph: what it is drawing right now
  if (opp.intent && alive) {
    const w = getWeapon(opp.intent.weaponId)
    const prog = clamp01((state.time - opp.intent.startedAt) / Math.max(1, opp.intent.castAt - opp.intent.startedAt))
    const bw = 132
    const bh = 54
    const bx = x - bw / 2
    const by = y - size * 0.75 - bh - 12
    ctx.save()
    ctx.fillStyle = 'rgba(15,15,26,0.82)'
    ctx.strokeStyle = 'rgba(167,139,250,0.6)'
    ctx.lineWidth = 1.5
    roundRect(ctx, bx, by, bw, bh, 14)
    ctx.fill()
    ctx.stroke()
    // ghost glyph being drawn
    const pts = GLYPHS[w.glyph].points
    const n = Math.max(2, Math.floor(pts.length * prog))
    ctx.strokeStyle = ACCENT_SOFT
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = ACCENT_SOFT
    ctx.shadowBlur = 8
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const px = bx + 10 + pts[i].x * 34
      const py = by + 10 + pts[i].y * 34
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.restore()
    emoji(ctx, w.emoji, bx + 72, by + 22, 24)
    ctx.save()
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    roundRect(ctx, bx + 56, by + 40, 66, 5, 2.5)
    ctx.fill()
    ctx.fillStyle = prog > 0.75 ? '#F87171' : ACCENT_SOFT
    roundRect(ctx, bx + 56, by + 40, 66 * prog, 5, 2.5)
    ctx.fill()
    ctx.fillStyle = '#FAFAFA'
    ctx.font = '600 10px Inter, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('đang vẽ', bx + 88, by + 26)
    ctx.restore()
  }
}

function drawOffscreenArrow(ctx: CanvasRenderingContext2D, v: RenderView) {
  if (v.oppPos.onScreen) return
  const cx = v.w / 2
  const cy = v.h / 2
  const a = Math.atan2(v.oppPos.y - cy, v.oppPos.x - cx)
  const r = Math.min(v.w, v.h) * 0.42
  const x = cx + Math.cos(a) * r
  const y = cy + Math.sin(a) * r
  const pulse = 0.6 + 0.4 * Math.sin(v.now / 150)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  ctx.fillStyle = `rgba(167,139,250,${pulse})`
  ctx.shadowColor = ACCENT_SOFT
  ctx.shadowBlur = 20
  ctx.beginPath()
  ctx.moveTo(26, 0)
  ctx.lineTo(-10, -18)
  ctx.lineTo(-10, 18)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  emoji(ctx, v.opp.avatar, x - Math.cos(a) * 34, y - Math.sin(a) * 34, 28, 0.9)
}

function drawProjectiles(ctx: CanvasRenderingContext2D, v: RenderView, fogged: boolean) {
  const list = v.state.projectiles.slice().sort((a, b) => projectilePos(a, v).size - projectilePos(b, v).size)
  for (const p of list) {
    const w = getWeapon(p.weaponId)
    const pos = projectilePos(p, v)
    const spin = p.weaponId === 'dart' || p.weaponId === 'flip-flop' || p.weaponId === 'durian' ? v.now / 90 : 0
    let alpha = 1
    if (pos.incoming && fogged) alpha = pos.t < 0.65 ? 0.12 : 0.12 + (pos.t - 0.65) * 2.5
    // trail
    ctx.save()
    ctx.globalAlpha = 0.35 * alpha
    ctx.fillStyle = pos.incoming ? '#F87171' : ACCENT_SOFT
    ctx.shadowColor = ctx.fillStyle
    ctx.shadowBlur = 18
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, pos.size * 0.38, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    if (pos.incoming) {
      // danger ring with countdown arc
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.strokeStyle = '#F87171'
      ctx.lineWidth = 3
      ctx.setLineDash([6, 6])
      ctx.lineDashOffset = -v.now / 30
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, pos.size * 0.62, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, pos.size * 0.62 + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - pos.t))
      ctx.stroke()
      ctx.restore()
    }
    const label = p.reflected ? '🔁' : ''
    emoji(ctx, w.id === 'chicken' && p.damage >= 25 ? '🐓' : w.emoji, pos.x, pos.y, pos.size, alpha, spin)
    if (label) emoji(ctx, label, pos.x + pos.size * 0.4, pos.y - pos.size * 0.4, pos.size * 0.35, alpha)
  }
}

function drawIncomingWarning(ctx: CanvasRenderingContext2D, v: RenderView) {
  const soon = v.state.projectiles.some(
    (p) => p.targetId === v.me.id && !p.missed && p.arriveAt - v.state.time < 700
  )
  if (!soon) return
  const pulse = 0.25 + 0.2 * Math.sin(v.now / 70)
  const g = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.4, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.7)
  g.addColorStop(0, 'rgba(248,113,113,0)')
  g.addColorStop(1, `rgba(248,113,113,${pulse})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, v.w, v.h)
}

function drawMyShields(ctx: CanvasRenderingContext2D, v: RenderView) {
  const shields = activeShields(v.state, v.me)
  if (!shields.length) return
  const cx = v.w / 2
  const cy = v.h * 0.98
  const r = v.w * 0.62
  ctx.save()
  const g = ctx.createRadialGradient(cx, cy, r * 0.7, cx, cy, r)
  g.addColorStop(0, 'rgba(124,58,237,0)')
  g.addColorStop(0.85, 'rgba(124,58,237,0.18)')
  g.addColorStop(1, 'rgba(167,139,250,0.55)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, r, Math.PI, 0)
  ctx.fill()
  ctx.strokeStyle = 'rgba(167,139,250,0.9)'
  ctx.lineWidth = 3
  ctx.shadowColor = ACCENT_SOFT
  ctx.shadowBlur = 18
  ctx.beginPath()
  ctx.arc(cx, cy, r, Math.PI + 0.15, -0.15)
  ctx.stroke()
  ctx.restore()
  shields.forEach((s, i) => {
    const w = getWeapon(s.weaponId)
    const left = clamp01((s.until - v.state.time) / (w.defense?.durationMs ?? 3000))
    const x = cx + (i - (shields.length - 1) / 2) * 70
    const y = cy - r + 26
    ctx.save()
    ctx.strokeStyle = ACCENT_SOFT
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(x, y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left)
    ctx.stroke()
    ctx.restore()
    emoji(ctx, w.emoji, x, y, 30)
    if (s.charges > 1) {
      ctx.fillStyle = '#FAFAFA'
      ctx.font = '700 11px "JetBrains Mono", monospace'
      ctx.textAlign = 'center'
      ctx.fillText(`×${s.charges}`, x + 22, y + 22)
    }
  })
}

function drawStroke(ctx: CanvasRenderingContext2D, pts: StrokePoint[], color: string, alpha: number, width: number) {
  if (pts.length < 2) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = color
  ctx.shadowBlur = 22
  ctx.beginPath()
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (i === 0 || pts[i - 1].stroke !== p.stroke) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  }
  ctx.stroke()
  ctx.lineWidth = width * 0.35
  ctx.strokeStyle = '#FAFAFA'
  ctx.shadowBlur = 0
  ctx.stroke()
  ctx.restore()
}

function drawCursor(ctx: CanvasRenderingContext2D, v: RenderView) {
  const c = v.cursor
  if (!c) return
  ctx.save()
  ctx.strokeStyle = c.down ? '#FAFAFA' : ACCENT_SOFT
  ctx.fillStyle = c.down ? ACCENT_SOFT : 'rgba(167,139,250,0.15)'
  ctx.lineWidth = 2.5
  ctx.shadowColor = ACCENT_SOFT
  ctx.shadowBlur = 16
  ctx.beginPath()
  ctx.arc(c.x, c.y, c.down ? 10 : 16, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function drawRain(ctx: CanvasRenderingContext2D, v: RenderView) {
  const fx = v.fx
  if (fx.rainDrops.length === 0) {
    for (let i = 0; i < 140; i++) {
      fx.rainDrops.push({ x: Math.random() * v.w, y: Math.random() * v.h, len: 10 + Math.random() * 18, speed: 0.6 + Math.random() * 0.6 })
    }
  }
  ctx.save()
  ctx.fillStyle = 'rgba(30,40,70,0.25)'
  ctx.fillRect(0, 0, v.w, v.h)
  ctx.strokeStyle = 'rgba(200,215,255,0.55)'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  for (const d of fx.rainDrops) {
    d.y += d.speed * 16
    d.x -= d.speed * 4
    if (d.y > v.h) { d.y = -d.len; d.x = Math.random() * (v.w + 60) }
    ctx.moveTo(d.x, d.y)
    ctx.lineTo(d.x - d.len * 0.25, d.y + d.len)
  }
  ctx.stroke()
  ctx.restore()
}

function drawWind(ctx: CanvasRenderingContext2D, v: RenderView) {
  ctx.save()
  ctx.strokeStyle = 'rgba(250,250,250,0.35)'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  for (let i = 0; i < 14; i++) {
    const y = ((i * 71) % v.h) + Math.sin(v.now / 400 + i) * 12
    const x = ((v.now * (0.5 + (i % 5) * 0.12) + i * 140) % (v.w + 200)) - 100
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + 40, y - 8, x + 90, y)
    ctx.stroke()
  }
  ctx.restore()
  for (let i = 0; i < 6; i++) {
    const x = ((v.now * 0.35 + i * 190) % (v.w + 100)) - 50
    const y = ((i * 131) % v.h) + Math.sin(v.now / 300 + i) * 30
    emoji(ctx, '🍃', x, y, 22, 0.9, v.now / 200 + i)
  }
}

function drawFog(ctx: CanvasRenderingContext2D, v: RenderView) {
  const fx = v.fx
  if (fx.fogBlobs.length === 0) {
    for (let i = 0; i < 7; i++) fx.fogBlobs.push({ x: Math.random() * v.w, y: v.h * (0.1 + Math.random() * 0.6), r: v.w * (0.35 + Math.random() * 0.3), vx: (Math.random() - 0.5) * 0.4 })
  }
  ctx.save()
  ctx.fillStyle = 'rgba(210,210,225,0.28)'
  ctx.fillRect(0, 0, v.w, v.h)
  for (const b of fx.fogBlobs) {
    b.x += b.vx
    if (b.x < -b.r) b.x = v.w + b.r
    if (b.x > v.w + b.r) b.x = -b.r
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r)
    g.addColorStop(0, 'rgba(230,230,240,0.55)')
    g.addColorStop(1, 'rgba(230,230,240,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawNight(ctx: CanvasRenderingContext2D, v: RenderView) {
  const c = v.cursor ?? { x: v.w / 2, y: v.h * 0.6 }
  const g = ctx.createRadialGradient(c.x, c.y, 30, c.x, c.y, 170)
  g.addColorStop(0, 'rgba(4,4,10,0)')
  g.addColorStop(1, 'rgba(4,4,10,0.94)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, v.w, v.h)
}

function drawMosquitoes(ctx: CanvasRenderingContext2D, v: RenderView) {
  for (const m of v.fx.mosquitoes) {
    m.phase += 0.2
    m.x += m.vx + Math.sin(m.phase) * 2.2
    m.y += m.vy + Math.cos(m.phase * 1.3) * 2.2
    if (m.x < 10 || m.x > v.w - 10) m.vx *= -1
    if (m.y < 60 || m.y > v.h * 0.75) m.vy *= -1
    emoji(ctx, '🦟', m.x, m.y, 34, 1, Math.sin(m.phase) * 0.4)
  }
}

function drawStink(ctx: CanvasRenderingContext2D, v: RenderView) {
  ctx.save()
  ctx.fillStyle = 'rgba(110,160,40,0.22)'
  ctx.fillRect(0, 0, v.w, v.h)
  ctx.restore()
  for (let i = 0; i < 5; i++) {
    const y = v.h - ((v.now / 12 + i * 160) % (v.h + 100))
    emoji(ctx, '💨', (i * 83 + 40) % v.w, y, 30, 0.6)
  }
  emoji(ctx, '🤢', v.w - 40, v.h * 0.3, 34, 0.9)
}

function drawParticles(ctx: CanvasRenderingContext2D, v: RenderView) {
  const fx = v.fx
  fx.particles = fx.particles.filter((p) => v.now - p.born < p.life)
  for (const p of fx.particles) {
    const age = (v.now - p.born) / p.life
    const x = p.x + p.vx * (v.now - p.born) / 16
    const y = p.y + p.vy * (v.now - p.born) / 16 + 0.002 * Math.pow(v.now - p.born, 2) / 16
    if (p.emoji) {
      emoji(ctx, p.emoji, x, y, p.size, 1 - age)
    } else {
      ctx.save()
      ctx.globalAlpha = 1 - age
      ctx.fillStyle = p.color
      ctx.shadowColor = p.color
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(x, y, p.size * (1 - age * 0.5), 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
  fx.floats = fx.floats.filter((f) => v.now - f.born < 1100)
  for (const f of fx.floats) {
    const age = (v.now - f.born) / 1100
    const scale = age < 0.15 ? 0.6 + age * 4 : 1.2 - age * 0.2
    ctx.save()
    ctx.globalAlpha = 1 - Math.pow(age, 2)
    ctx.translate(f.x, f.y - age * 60)
    ctx.scale(scale, scale)
    ctx.font = `800 ${f.size}px "Space Grotesk", Inter, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 5
    ctx.strokeStyle = 'rgba(8,8,14,0.85)'
    ctx.strokeText(f.text, 0, 0)
    ctx.fillStyle = f.color
    ctx.fillText(f.text, 0, 0)
    ctx.restore()
  }
}

function drawHurt(ctx: CanvasRenderingContext2D, v: RenderView) {
  const age = v.now - v.fx.hurtAt
  if (age > 450) return
  const a = 0.55 * (1 - age / 450)
  const g = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.2, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.7)
  g.addColorStop(0, 'rgba(239,68,68,0)')
  g.addColorStop(1, `rgba(239,68,68,${a})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, v.w, v.h)
}

// ── frame ─────────────────────────────────────────────────────

export function renderFrame(ctx: CanvasRenderingContext2D, v: RenderView) {
  const { w, h, state, fx, now } = v
  ctx.clearRect(0, 0, w, h)
  const hazard = state.hazard?.id
  ctx.save()
  if (!v.reducedMotion && (now < fx.shakeUntil || hazard === 'quake')) {
    const amp = hazard === 'quake' ? 9 : 6
    ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp)
  }
  if (!v.hasVideo) drawArena(ctx, v)
  else drawVignette(ctx, v)

  drawOpponent(ctx, v)
  drawProjectiles(ctx, v, hazard === 'fog')
  if (hazard === 'fog') drawFog(ctx, v)
  drawParticles(ctx, v)
  if (hazard === 'rain') drawRain(ctx, v)
  if (hazard === 'wind') drawWind(ctx, v)
  if (hazard === 'mosquito') drawMosquitoes(ctx, v)
  if (hazard === 'night') drawNight(ctx, v)
  drawOffscreenArrow(ctx, v)
  drawIncomingWarning(ctx, v)
  drawMyShields(ctx, v)
  if (v.me.status.stink > state.time) drawStink(ctx, v)
  drawHurt(ctx, v)
  ctx.restore()

  if (fx.strokeFlash) {
    const age = now - fx.strokeFlash.born
    if (age > 600) fx.strokeFlash = null
    else drawStroke(ctx, fx.strokeFlash.points, fx.strokeFlash.ok ? '#4ADE80' : '#F87171', 1 - age / 600, 9)
  }
  drawStroke(ctx, v.stroke, ACCENT_SOFT, 1, 9)
  drawCursor(ctx, v)
}

export function burst(fx: FxState, x: number, y: number, color: string, now: number, count = 16) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2
    const s = 2 + Math.random() * 5
    fx.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, born: now, life: 500 + Math.random() * 400, color, size: 3 + Math.random() * 4 })
  }
}

export function floatText(fx: FxState, text: string, x: number, y: number, color: string, now: number, size = 30) {
  fx.floats.push({ text, x: x + (Math.random() - 0.5) * 30, y, color, born: now, size })
}

export { ACCENT, ACCENT_SOFT }
