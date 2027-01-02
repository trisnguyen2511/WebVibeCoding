// Real Action, light picture — birds and what is not a bird. All around (0, 0), one unit from wing tip to wing tip.
import type { Flyer } from '@/lib/games/real-action/birds'

type Ctx = CanvasRenderingContext2D
const BIRD = [['#2A2D43', '#454A6B'], ['#8A5A3A', '#AF7B55'], ['#D8383F', '#F0666A']] as const

function bird(ctx: Ctx, tint: 0 | 1 | 2, flap: number) {
  const [dark, light] = BIRD[tint]
  ctx.fillStyle = dark
  // Tail, body and head in one line.
  ctx.beginPath()
  ctx.moveTo(-0.5, -0.02)
  ctx.lineTo(-0.47, 0.1)
  ctx.quadraticCurveTo(-0.28, 0.1, -0.18, 0.16)
  ctx.quadraticCurveTo(0.08, 0.27, 0.26, 0.06)
  ctx.quadraticCurveTo(0.42, -0.02, 0.36, -0.15)
  ctx.quadraticCurveTo(0.27, -0.27, 0.13, -0.16)
  ctx.quadraticCurveTo(-0.06, -0.05, -0.5, -0.02)
  ctx.fill()
  ctx.fillStyle = '#F5A623'
  ctx.beginPath(); ctx.moveTo(0.36, -0.15); ctx.lineTo(0.5, -0.09); ctx.lineTo(0.375, -0.055); ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath(); ctx.arc(0.27, -0.135, 0.034, 0, 7); ctx.fill()
  ctx.fillStyle = '#14141F'
  ctx.beginPath(); ctx.arc(0.278, -0.135, 0.018, 0, 7); ctx.fill()
  ctx.fillStyle = light
  const up = -0.1 - 0.27 * flap
  ctx.beginPath(); ctx.moveTo(0.12, 0.0); ctx.quadraticCurveTo(0.0, up * 1.25, -0.26, up); ctx.quadraticCurveTo(-0.24, 0.02, -0.06, 0.1); ctx.quadraticCurveTo(0.06, 0.1, 0.12, 0); ctx.fill()
}

function apple(ctx: Ctx) {
  ctx.fillStyle = '#E23B3B'
  ctx.beginPath()
  ctx.moveTo(0, -0.2)
  ctx.bezierCurveTo(0.2, -0.36, 0.44, -0.2, 0.38, 0.06)
  ctx.bezierCurveTo(0.33, 0.32, 0.13, 0.43, 0, 0.35)
  ctx.bezierCurveTo(-0.13, 0.43, -0.33, 0.32, -0.38, 0.06)
  ctx.bezierCurveTo(-0.44, -0.2, -0.2, -0.36, 0, -0.2)
  ctx.fill()
  ctx.strokeStyle = '#6B4226'; ctx.lineWidth = 0.055; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(0, -0.18); ctx.quadraticCurveTo(0.01, -0.34, 0.07, -0.42); ctx.stroke()
  ctx.fillStyle = '#4CAF50'
  ctx.beginPath(); ctx.moveTo(0.06, -0.3); ctx.quadraticCurveTo(0.17, -0.48, 0.34, -0.38); ctx.quadraticCurveTo(0.22, -0.24, 0.06, -0.3); ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.beginPath(); ctx.ellipse(-0.2, -0.07, 0.055, 0.11, 0.4, 0, 7); ctx.fill()
}

function butterfly(ctx: Ctx, flap: number) {
  const k = 0.55 + 0.45 * flap
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#8B5CF6'
    ctx.beginPath(); ctx.ellipse(s * 0.23 * k, -0.13, 0.25 * k, 0.21, s * 0.5, 0, 7); ctx.fill()
    ctx.fillStyle = '#F9A8D4'
    ctx.beginPath(); ctx.ellipse(s * 0.18 * k, 0.17, 0.17 * k, 0.16, -s * 0.5, 0, 7); ctx.fill()
  }
  ctx.strokeStyle = '#14141F'; ctx.lineWidth = 0.07; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(0, -0.2); ctx.lineTo(0, 0.26); ctx.stroke()
  ctx.lineWidth = 0.025
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -0.2); ctx.quadraticCurveTo(s * 0.04, -0.35, s * 0.13, -0.4); ctx.stroke() }
}

function plane(ctx: Ctx) {
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath(); ctx.moveTo(0.5, -0.12); ctx.lineTo(-0.48, -0.2); ctx.lineTo(-0.16, 0.05); ctx.fill()
  ctx.fillStyle = '#C9D3E3'
  ctx.beginPath(); ctx.moveTo(0.5, -0.12); ctx.lineTo(-0.16, 0.05); ctx.lineTo(-0.2, 0.3); ctx.fill()
  ctx.fillStyle = '#E9EEF6'
  ctx.beginPath(); ctx.moveTo(0.5, -0.12); ctx.lineTo(-0.02, 0.08); ctx.lineTo(0.08, 0.27); ctx.fill()
}

export function thing(ctx: Ctx, f: Pick<Flyer, 'kind' | 'tint' | 'side' | 'phase'>, x: number, y: number, size: number, seconds: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size * f.side, size)
  const flap = 0.5 + 0.5 * Math.sin(seconds * 9 + f.phase * 3)
  if (f.kind === 'bird') bird(ctx, f.tint, flap)
  else if (f.kind === 'apple') apple(ctx)
  else if (f.kind === 'butterfly') butterfly(ctx, flap)
  else plane(ctx)
  ctx.restore()
}
