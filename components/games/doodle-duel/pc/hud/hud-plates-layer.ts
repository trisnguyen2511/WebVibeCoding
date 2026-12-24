// The magic-smoke hint (top right) and your HP bar (on the floor in front of
// the four stones), drawn INSIDE the scene on flat plates hung in front of the
// camera just beyond your hand (lib/.../hud-plates.ts HUD_PLATES.dist) — so
// your glove and whatever it holds pass in front of them, like the stones.
// The old renderer keeps the DOM versions (hint-wisp.tsx, floor-hp-bar.tsx).
//
// Data (written by battle.tsx): rt.hintWisp / rt.hintTop for the hint,
// rt.hpPlate / rt.hpRect for the bar (hpRect = where the DOM keeps an
// invisible, still-readable placeholder for it).
//
// Cost: three textured quads, three unlit materials (no lighting, no fog,
// depth-tested, no depth write). The smoke texture (small, it's soft anyway)
// is redrawn ~20×/s only while a hint shows; the text texture once per hint;
// the HP texture only when the HP, the trail or the low-HP pulse changes.

import * as pc from 'playcanvas'
import { HUD_PLATES, HpTrail, ScreenRect, createHpTrail, hintBox, rectToView, trailStep, wrapText } from '@/lib/games/doodle-duel/hud-plates'
import type { Runtime } from '../../scene/runtime'
import type { PcContext, SceneLayer } from '../types'

interface Plate {
  entity: pc.Entity
  mi: pc.MeshInstance
  mat: pc.StandardMaterial
  canvas: HTMLCanvasElement
  g: CanvasRenderingContext2D
  tex: pc.Texture | null
}

/** A unit quad in the XY plane facing the camera (+z), uv (0,0) at the top-left like a canvas. */
function quadMesh(device: pc.GraphicsDevice): pc.Mesh {
  const m = new pc.Mesh(device)
  m.setPositions([-0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, 0, -0.5, -0.5, 0])
  m.setNormals([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])
  m.setUvs(0, [0, 0, 1, 0, 1, 1, 0, 1])
  m.setIndices([0, 3, 2, 0, 2, 1])
  m.update()
  return m
}

const smooth = (t: number) => t * t * (3 - 2 * t)

export function createHudPlatesLayer(ctx: PcContext): SceneLayer {
  const { device } = ctx
  const holder = new pc.Entity('hud-plates')
  ctx.camera.addChild(holder)
  const mesh = quadMesh(device)
  mesh.incRefCount()

  const makePlate = (name: string, glow: number): Plate => {
    const mat = new pc.StandardMaterial()
    mat.name = name
    mat.useLighting = false
    mat.useSkybox = false
    mat.useFog = false
    mat.diffuse = new pc.Color(0, 0, 0)
    mat.emissive = new pc.Color(1, 1, 1)
    mat.emissiveIntensity = glow
    mat.opacityMapChannel = 'a'
    mat.blendType = pc.BLEND_NORMAL
    mat.depthWrite = false
    mat.cull = pc.CULLFACE_NONE
    mat.update()
    const entity = new pc.Entity(name)
    const mi = new pc.MeshInstance(mesh, mat, entity)
    mi.cull = false
    entity.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false })
    entity.enabled = false
    holder.addChild(entity)
    const canvas = document.createElement('canvas')
    canvas.width = 4
    canvas.height = 4
    const g = canvas.getContext('2d') as CanvasRenderingContext2D
    return { entity, mi, mat, canvas, g, tex: null }
  }
  /** (Re)size the plate's canvas; a new texture only when the size changes. */
  const sizePlate = (p: Plate, w: number, h: number) => {
    w = Math.max(4, Math.round(w))
    h = Math.max(4, Math.round(h))
    if (p.tex && p.canvas.width === w && p.canvas.height === h) return
    p.canvas.width = w
    p.canvas.height = h
    p.tex?.destroy()
    p.tex = new pc.Texture(device, {
      name: `${p.mat.name}-tex`,
      width: w,
      height: h,
      format: pc.PIXELFORMAT_SRGBA8,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    })
    p.tex.setSource(p.canvas)
    p.mat.emissiveMap = p.tex
    p.mat.opacityMap = p.tex
    p.mat.update()
  }
  const upload = (p: Plate) => {
    p.tex?.upload()
  }
  /** Put a plate over a CSS-px screen rect at `dist` m (extra scale / lift for the hint's in & out). */
  const lifted: ScreenRect = { x: 0, y: 0, w: 0, h: 0 }
  const view: ScreenRect = { x: 0, y: 0, w: 0, h: 0 }
  const placeOn = (p: Plate, r: ScreenRect, dist: number, scale = 1, liftPx = 0) => {
    const fc = ctx.cam
    lifted.x = r.x
    lifted.y = r.y - liftPx
    lifted.w = r.w
    lifted.h = r.h
    const v = rectToView(lifted, fc.width, fc.height, fc.fovV, dist, view)
    p.entity.setLocalPosition(v.x, v.y, -dist)
    p.entity.setLocalScale(v.w * scale, v.h * scale, 1)
  }
  const setAlpha = (p: Plate, a: number) => p.mi.setParameter('material_opacity', a)

  const smoke = makePlate('hint-smoke', 1.7)
  const text = makePlate('hint-text', 1.35)
  const hp = makePlate('hp-plate', 1.2)
  const dpr = () => Math.min(2.5, window.devicePixelRatio || 1)
  const bodyFont = () => (typeof document !== 'undefined' ? getComputedStyle(document.body).fontFamily : '') || 'system-ui, sans-serif'
  const monoFont = 'ui-monospace, "JetBrains Mono", Menlo, monospace'

  // ── Hint ───────────────────────────────────────────────────────────────
  let hintId = -1
  let hintPhase: 'none' | 'in' | 'out' = 'none'
  let hintT = 0
  const hintRect: ScreenRect = { x: 0, y: 0, w: 0, h: 0 }
  const smokeRect: ScreenRect = { x: 0, y: 0, w: 0, h: 0 }
  let box = { w: 0, h: 0 }
  let lines: string[] = []
  let smokeAcc = 1
  let time = 0

  const bakeText = (msg: string) => {
    const g = text.g
    const font = `600 ${HUD_PLATES.font}px ${bodyFont()}`
    g.font = font
    const measure = (s: string) => g.measureText(s).width
    lines = wrapText(msg, HUD_PLATES.hintMaxTextW, measure)
    box = hintBox(lines, measure)
    const s = dpr()
    sizePlate(text, box.w * s, box.h * s)
    g.setTransform(s, 0, 0, s, 0, 0)
    g.clearRect(0, 0, box.w, box.h)
    g.font = font
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const top = HUD_PLATES.hintPadY + HUD_PLATES.lineH / 2
    // a dark edge for bright floors, then the violet glow, then the letters
    for (let i = 0; i < lines.length; i++) {
      const y = top + i * HUD_PLATES.lineH
      g.shadowColor = 'rgba(0,0,0,0.95)'
      g.shadowBlur = 3
      g.shadowOffsetY = 1
      g.fillStyle = 'rgba(245,243,255,1)'
      g.fillText(lines[i], box.w / 2, y)
      g.shadowColor = 'rgba(167,139,250,0.9)'
      g.shadowBlur = 9
      g.shadowOffsetY = 0
      g.fillText(lines[i], box.w / 2, y)
    }
    g.shadowBlur = 0
    upload(text)
    smokeAcc = 1
  }

  /** The cloud: a dark core for contrast, violet lobes drifting, wisps curling off the top, a few sparks. */
  const drawSmoke = (still: boolean) => {
    const W = 256
    const H = Math.max(96, Math.round((W * (box.h * (1 + HUD_PLATES.smokeOverY * 2))) / (box.w * (1 + HUD_PLATES.smokeOverX * 2))))
    sizePlate(smoke, W, H)
    const g = smoke.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, W, H)
    const blob = (cx: number, cy: number, rx: number, ry: number, stops: [number, string][]) => {
      g.save()
      g.translate(cx, cy)
      g.scale(1, ry / rx)
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx)
      for (const [o, c] of stops) gr.addColorStop(o, c)
      g.fillStyle = gr
      g.beginPath()
      g.arc(0, 0, rx, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    const t = still ? 0 : time
    blob(W * 0.5, H * 0.54, W * 0.44, H * 0.4, [
      [0, 'rgba(14,9,32,0.86)'],
      [0.55, 'rgba(14,9,32,0.62)'],
      [1, 'rgba(14,9,32,0)'],
    ])
    g.globalCompositeOperation = 'screen'
    const lobes: [number, number, number, number, number, number][] = [
      [0.22, 0.56, 0.24, 0.36, 0.7, 5.2],
      [0.42, 0.36, 0.26, 0.32, 0.6, 6.1],
      [0.66, 0.5, 0.27, 0.38, 0.68, 5.6],
      [0.36, 0.7, 0.3, 0.3, 0.55, 6.8],
      [0.7, 0.68, 0.28, 0.32, 0.58, 5.9],
    ]
    for (let i = 0; i < lobes.length; i++) {
      const [x, y, rx, ry, a, dur] = lobes[i]
      const ph = (t / dur) * Math.PI * 2 + i
      const dx = Math.sin(ph) * W * 0.012
      const dy = Math.cos(ph * 1.3) * H * 0.02
      const sc = 1 + Math.sin(ph * 0.7) * 0.05
      blob(W * x + dx, H * y + dy, W * rx * sc, H * ry * sc, [
        [0, `rgba(167,139,250,${a})`],
        [0.45, `rgba(124,58,237,${a * 0.5})`],
        [1, 'rgba(76,29,149,0)'],
      ])
    }
    if (!still) {
      // wisps rising off the top and thinning out
      for (let k = 0; k < 3; k++) {
        const ph = (t / 2.6 + k * 0.33) % 1
        const a = Math.sin(ph * Math.PI) * 0.5
        const r = W * (0.05 + ph * 0.05)
        blob(W * (0.28 + k * 0.22) + ph * W * 0.03, H * (0.28 - ph * 0.26), r, r, [
          [0, `rgba(196,181,253,${a})`],
          [0.5, `rgba(124,58,237,${a * 0.45})`],
          [1, 'rgba(124,58,237,0)'],
        ])
      }
      // sparks
      const sparks: [number, number, number][] = [
        [0.14, 0.32, 0.2],
        [0.88, 0.4, 1.1],
        [0.8, 0.84, 0.6],
      ]
      for (const [x, y, d] of sparks) {
        const a = Math.max(0, Math.sin(((t + d) / 2.2) * Math.PI * 2))
        blob(W * x, H * y, W * 0.018, W * 0.018, [
          [0, `rgba(237,233,254,${a})`],
          [1, 'rgba(167,139,250,0)'],
        ])
      }
    }
    g.globalCompositeOperation = 'source-over'
    upload(smoke)
  }

  // ── HP ─────────────────────────────────────────────────────────────────
  let trail: HpTrail | null = null
  // what the HP texture shows now (redrawn only when one of these changes)
  const drawn = { hp: -1, max: -1, statuses: '', trail: -1, pulse: -1, w: -1, h: -1 }

  const drawHp = (r: ScreenRect, v: { hp: number; maxHp: number; statuses: string }, tr: number, pulse: number) => {
    const s = dpr()
    sizePlate(hp, r.w * s, r.h * s)
    const g = hp.g
    const w = r.w
    const h = r.h
    g.setTransform(s, 0, 0, s, 0, 0)
    g.clearRect(0, 0, w, h)
    const low = v.hp / Math.max(1, v.maxHp) <= 0.25
    const glow = low ? '248,113,113' : '167,139,250'
    const pct = Math.max(0, Math.min(1, v.hp / Math.max(1, v.maxHp)))
    const tpct = Math.max(pct, Math.min(1, tr / Math.max(1, v.maxHp)))
    // the slab, seen lying on the ground: a trapezoid, narrower at the far edge
    const top = h * 0.4
    const bot = h - 7
    const farIn = w * 0.06
    const nearIn = w * 0.015
    const slab = (inset: number, y0: number, y1: number) => {
      const k0 = (y0 - top) / (bot - top)
      const k1 = (y1 - top) / (bot - top)
      const i0 = farIn + (nearIn - farIn) * k0 + inset
      const i1 = farIn + (nearIn - farIn) * k1 + inset
      g.beginPath()
      g.moveTo(i0, y0)
      g.lineTo(w - i0, y0)
      g.lineTo(w - i1, y1)
      g.lineTo(i1, y1)
      g.closePath()
      return [i0, i1] as const
    }
    // light spilling onto the floor
    g.save()
    g.translate(w / 2, bot)
    g.scale(1, 0.16)
    const pool = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.48)
    pool.addColorStop(0, `rgba(${glow},0.4)`)
    pool.addColorStop(0.5, `rgba(${glow},0.12)`)
    pool.addColorStop(1, `rgba(${glow},0)`)
    g.fillStyle = pool
    g.beginPath()
    g.arc(0, 0, w * 0.48, 0, Math.PI * 2)
    g.fill()
    g.restore()
    // slab body
    slab(0, top, bot)
    const body = g.createLinearGradient(0, top, 0, bot)
    body.addColorStop(0, '#2a2049')
    body.addColorStop(0.55, '#140e28')
    body.addColorStop(1, '#0a0716')
    g.fillStyle = body
    g.shadowColor = `rgba(${glow},0.45)`
    g.shadowBlur = 10
    g.fill()
    g.shadowBlur = 0
    g.strokeStyle = `rgba(${glow},0.55)`
    g.lineWidth = 1
    g.stroke()
    // rune notches along the far rim
    g.fillStyle = 'rgba(255,255,255,0.2)'
    for (let i = 0; i < 9; i++) {
      const x = farIn + ((w - farIn * 2) * (i + 0.5)) / 9
      g.save()
      g.translate(x, top + 2.5)
      g.rotate(Math.PI / 4)
      g.fillRect(-1.3, -1.3, 2.6, 2.6)
      g.restore()
    }
    // the groove, then the lingering lost chunk, then the HP glowing in it
    const gy0 = top + 6
    const gy1 = bot - 4
    const [gi0, gi1] = slab(8, gy0, gy1)
    g.fillStyle = 'rgba(0,0,0,0.72)'
    g.fill()
    g.save()
    g.clip()
    const gx0 = Math.min(gi0, gi1)
    const gw = w - gx0 * 2
    g.fillStyle = 'rgba(255,255,255,0.45)'
    g.fillRect(gx0, gy0, gw * tpct, gy1 - gy0)
    const fill = g.createLinearGradient(gx0, 0, gx0 + gw, 0)
    if (low) {
      fill.addColorStop(0, '#DC2626')
      fill.addColorStop(1, '#F87171')
    } else {
      fill.addColorStop(0, '#5B21B6')
      fill.addColorStop(0.45, '#7C3AED')
      fill.addColorStop(1, '#C4B5FD')
    }
    g.globalAlpha = pulse
    g.fillStyle = fill
    g.shadowColor = `rgba(${glow},0.95)`
    g.shadowBlur = 8
    g.fillRect(gx0, gy0, gw * pct, gy1 - gy0)
    g.shadowBlur = 0
    g.globalAlpha = 1
    g.fillStyle = 'rgba(0,0,0,0.55)'
    for (const m of [0.25, 0.5, 0.75]) g.fillRect(gx0 + gw * m - 1, gy0, 2, gy1 - gy0)
    g.restore()
    // the upright tag: ♥ HP / max, status icons
    const label = `${Math.ceil(v.hp)}`
    const max = `/${v.maxHp}`
    g.font = `600 11px ${monoFont}`
    const lw = g.measureText(label).width
    const mw = g.measureText(max).width
    g.font = `11px ${bodyFont()}`
    const heart = '♥ '
    const hw = g.measureText(heart).width
    const sw = v.statuses ? g.measureText(v.statuses).width + 8 : 0
    const tagW = hw + lw + mw + 16
    const tagH = 16
    const tx = (w - tagW - sw) / 2
    const ty = 1
    g.fillStyle = 'rgba(0,0,0,0.68)'
    g.strokeStyle = 'rgba(255,255,255,0.12)'
    g.beginPath()
    g.roundRect(tx, ty, tagW, tagH, tagH / 2)
    g.fill()
    g.stroke()
    g.textBaseline = 'middle'
    let x = tx + 8
    g.fillStyle = low ? '#FCA5A5' : '#A78BFA'
    g.fillText(heart, x, ty + tagH / 2 + 0.5)
    x += hw
    g.font = `600 11px ${monoFont}`
    g.fillStyle = low ? '#FCA5A5' : '#FAFAFA'
    g.fillText(label, x, ty + tagH / 2 + 0.5)
    x += lw
    g.font = `11px ${monoFont}`
    g.fillStyle = 'rgba(250,250,250,0.55)'
    g.fillText(max, x, ty + tagH / 2 + 0.5)
    if (v.statuses) {
      const sx = tx + tagW + 4
      g.fillStyle = 'rgba(0,0,0,0.55)'
      g.beginPath()
      g.roundRect(sx, ty, sw, tagH, tagH / 2)
      g.fill()
      g.font = `11px ${bodyFont()}`
      g.fillStyle = '#FAFAFA'
      g.fillText(v.statuses, sx + 4, ty + tagH / 2 + 0.5)
    }
    upload(hp)
  }

  return {
    update(rt: Runtime, dt: number, now: number) {
      time += dt
      const reduced = rt.reducedMotion
      const fc = ctx.cam

      // Hint: a new one waits for the old to drift off, then billows in.
      const want = rt.hintWisp ?? null
      if ((want?.id ?? -1) !== hintId) {
        if (hintPhase === 'in') {
          hintPhase = 'out'
          hintT = 0
        } else if (hintPhase === 'none' && want) {
          hintId = want.id
          bakeText(want.text)
          hintPhase = 'in'
          hintT = 0
        }
      }
      hintT += dt * 1000
      if (hintPhase === 'out' && hintT >= (reduced ? 300 : HUD_PLATES.outMs)) {
        hintPhase = 'none'
        hintId = -1
      }
      const showHint = hintPhase !== 'none' && box.w > 0
      smoke.entity.enabled = showHint
      text.entity.enabled = showHint
      if (showHint) {
        const r = hintRect
        r.x = fc.width - HUD_PLATES.hintRight - box.w
        r.y = rt.hintTop ?? 120
        r.w = box.w
        r.h = box.h
        let a = 1
        let sc = 1
        let lift = 0
        if (hintPhase === 'in') {
          const k = Math.min(1, hintT / (reduced ? 300 : HUD_PLATES.inMs))
          const e = smooth(k)
          a = Math.min(1, k / 0.6)
          if (!reduced) {
            sc = 0.55 + 0.45 * e
            lift = -22 * (1 - e)
          }
        } else {
          const k = Math.min(1, hintT / (reduced ? 300 : HUD_PLATES.outMs))
          a = 1 - k
          if (!reduced) {
            sc = 1 + 0.18 * k
            lift = 20 * k
          }
        }
        const sr = smokeRect
        sr.x = r.x - r.w * HUD_PLATES.smokeOverX
        sr.y = r.y - r.h * HUD_PLATES.smokeOverY
        sr.w = r.w * (1 + HUD_PLATES.smokeOverX * 2)
        sr.h = r.h * (1 + HUD_PLATES.smokeOverY * 2)
        placeOn(smoke, sr, HUD_PLATES.dist, sc, lift)
        placeOn(text, r, HUD_PLATES.dist - HUD_PLATES.textLead, sc, lift)
        setAlpha(smoke, a)
        // the words fade in a beat after the smoke
        setAlpha(text, hintPhase === 'in' ? Math.max(0, Math.min(1, (hintT - 180) / 450)) * a : a)
        smokeAcc += dt
        if (smokeAcc >= 1 / HUD_PLATES.smokeHz) {
          smokeAcc = 0
          drawSmoke(reduced)
        }
      }

      // HP plate over the DOM's placeholder.
      const v = rt.hpPlate ?? null
      const r = rt.hpRect ?? null
      const showHp = !!v && !!r && r.w > 40 && r.h > 10
      hp.entity.enabled = showHp
      if (showHp && v && r) {
        trail ??= createHpTrail(v.hp)
        const tr = trailStep(trail, v.hp, now)
        const low = v.hp / Math.max(1, v.maxHp) <= 0.25
        const pulse = low && !reduced ? 0.7 + 0.3 * Math.sin(now / 160) : 1
        const hpNow = Math.ceil(v.hp)
        const trNow = Math.round(tr * 10) / 10
        const puNow = Math.round(pulse * 50) / 50
        const wNow = Math.round(r.w)
        const hNow = Math.round(r.h)
        if (hpNow !== drawn.hp || v.maxHp !== drawn.max || v.statuses !== drawn.statuses || trNow !== drawn.trail || puNow !== drawn.pulse || wNow !== drawn.w || hNow !== drawn.h) {
          drawn.hp = hpNow
          drawn.max = v.maxHp
          drawn.statuses = v.statuses
          drawn.trail = trNow
          drawn.pulse = puNow
          drawn.w = wNow
          drawn.h = hNow
          drawHp(r, v, tr, pulse)
        }
        placeOn(hp, r, HUD_PLATES.dist)
      }
    },
    destroy() {
      holder.destroy()
      for (const p of [smoke, text, hp]) {
        p.tex?.destroy()
        p.mat.destroy()
      }
      mesh.decRefCount()
      if (mesh.refCount === 0) mesh.destroy()
    },
  }
}
