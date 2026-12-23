// Face textures of the stone tablets, baked per fighter into one atlas (four
// card cells + the plain back):
//   - detail (overlay on the stone): weathering, cracks, moss and the carved
//     grooves of the glyph, a divider and the item's pictogram,
//   - glow (emissive): the glyph in violet with a start dot and a direction
//     arrow (same reading as the old card's GlyphPreview), the pictogram in gold.
// The tablets are display only: the a11y list and input stay in the DOM.

import { GLYPHS, GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { rng } from '../geo'
import { canvas, ctx2d } from '../mats'
import { pictoFor } from './pictos'

/** Face canvas size; the slab's front is FACE_W : FACE_H. */
export const CW = 256
export const CH = 360
/** Glyph box on the face (px). */
export const GLYPH_BOX = { x: 50, y: 26, s: 156 }
const DIVIDER_Y = 206
const PICTO_C = { x: 128, y: 284, s: 0.95 }

type Ctx = CanvasRenderingContext2D

function weathered(c: Ctx, seed: number) {
  const R = rng(seed)
  c.fillStyle = 'rgb(128,128,128)'
  c.fillRect(0, 0, CW, CH)
  for (let i = 0; i < 160; i++) {
    const x = R() * CW
    const y = R() * CH
    const r = 6 + R() * 24
    const v = Math.round(128 + (R() - 0.5) * 34)
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(${v},${v},${v},0.5)`)
    g.addColorStop(1, `rgba(${v},${v},${v},0)`)
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const e = c.createLinearGradient(0, 0, CW, 0)
  e.addColorStop(0, 'rgba(70,70,70,0.55)')
  e.addColorStop(0.12, 'rgba(70,70,70,0)')
  e.addColorStop(0.88, 'rgba(70,70,70,0)')
  e.addColorStop(1, 'rgba(70,70,70,0.55)')
  c.fillStyle = e
  c.fillRect(0, 0, CW, CH)
  c.lineCap = 'round'
  for (let k = 0; k < 3; k++) {
    let x = R() < 0.5 ? R() * 26 : CW - R() * 26
    let y = 30 + R() * (CH - 60)
    const n = 4 + Math.floor(R() * 5)
    c.beginPath()
    c.moveTo(x, y)
    for (let i = 0; i < n; i++) {
      x += (x < CW / 2 ? 1 : -1) * (6 + R() * 12)
      y += (R() - 0.5) * 22
      c.lineTo(x, y)
    }
    c.strokeStyle = 'rgba(175,175,175,0.6)'
    c.lineWidth = 3
    c.stroke()
    c.strokeStyle = 'rgba(40,40,40,0.8)'
    c.lineWidth = 1.6
    c.stroke()
  }
  for (let i = 0; i < 50; i++) {
    const side = R()
    const x = side < 0.35 ? R() * 30 : side < 0.7 ? CW - R() * 30 : R() * CW
    const y = side < 0.7 ? CH * (0.4 + R() * 0.6) : CH - R() * 50
    const r = 5 + R() * 14
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(92,150,70,0.7)')
    g.addColorStop(1, 'rgba(92,150,70,0)')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

/** Carve a stroked path: a lit lower-right lip, a dark groove, an inner shadow, optional ink bed. */
function carve(c: Ctx, path: (c: Ctx) => void, w: number, ink?: string) {
  const pass = (dx: number, dy: number, style: string, lw: number) => {
    c.save()
    c.translate(dx, dy)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = style
    c.lineWidth = lw
    c.beginPath()
    path(c)
    c.stroke()
    c.restore()
  }
  pass(2.5, 2.5, 'rgba(205,205,205,0.9)', w)
  pass(0, 0, 'rgb(46,46,46)', w)
  pass(-1.2, -1.2, 'rgb(22,22,22)', w * 0.55)
  if (ink) pass(0.6, 0.6, ink, w * 0.45)
}

function glyphPath(glyph: GlyphId) {
  const pts = GLYPHS[glyph].points
  const B = GLYPH_BOX
  return (c: Ctx) => {
    pts.forEach((p, i) => {
      const x = B.x + p.x * B.s
      const y = B.y + p.y * B.s
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    })
  }
}

/** Arrow head at the glyph's end (direction to draw), like the card preview. */
function arrowPath(glyph: GlyphId) {
  const pts = GLYPHS[glyph].points
  const B = GLYPH_BOX
  const end = pts[pts.length - 1]
  const prev = pts[Math.max(0, pts.length - 4)]
  const a = Math.atan2(end.y - prev.y, end.x - prev.x)
  const h = 0.13 * B.s
  const ex = B.x + end.x * B.s
  const ey = B.y + end.y * B.s
  return (c: Ctx) => {
    c.moveTo(ex - h * Math.cos(a - 0.5), ey - h * Math.sin(a - 0.5))
    c.lineTo(ex, ey)
    c.lineTo(ex - h * Math.cos(a + 0.5), ey - h * Math.sin(a + 0.5))
  }
}

/** One fighter's faces: cells 0–3 = the four cards, cell 4 = the plain back (no content). */
export const ATLAS_CELLS = 5
export const BACK_CELL = 4

export interface FaceAtlas {
  detail: HTMLCanvasElement
  glow: HTMLCanvasElement
  /** Canvas px per face px (opponents' sets are baked at half size: nobody reads them up close). */
  scale: number
}

export function createFaceAtlas(scale = 1): FaceAtlas {
  const w = Math.round(CW * scale) * ATLAS_CELLS
  const h = Math.round(CH * scale)
  return { detail: canvas(w, h), glow: canvas(w, h), scale }
}

/** Draw into one cell of the atlas in face px (0..CW × 0..CH), clipped to it. */
function inCell(a: FaceAtlas, cell: number, fn: (dc: Ctx, ec: Ctx) => void) {
  const cw = Math.round(CW * a.scale)
  const dc = ctx2d(a.detail)
  const ec = ctx2d(a.glow)
  for (const c of [dc, ec]) {
    c.save()
    c.translate(cell * cw, 0)
    c.beginPath()
    c.rect(0, 0, cw, Math.round(CH * a.scale))
    c.clip()
    c.scale(a.scale, a.scale)
  }
  fn(dc, ec)
  dc.restore()
  ec.restore()
}

/** The back of every slab: weathered stone and a few chips — never any content. */
export function bakeBack(a: FaceAtlas, seed: number) {
  inCell(a, BACK_CELL, (dc, ec) => {
    weathered(dc, seed)
    ec.fillStyle = '#000'
    ec.fillRect(0, 0, CW, CH)
  })
}

/** Bake the face of one card (weapon) into cell `cell`. Seeded, so a slot keeps its stone. */
export function bakeFace(a: FaceAtlas, cell: number, weaponId: string, glyph: GlyphId, seed: number) {
  inCell(a, cell, (dc, ec) => drawFace(dc, ec, weaponId, glyph, seed))
}

function drawFace(dc: Ctx, ec: Ctx, weaponId: string, glyph: GlyphId, seed: number) {
  weathered(dc, seed)
  ec.fillStyle = '#000'
  ec.fillRect(0, 0, CW, CH)
  const gp = glyphPath(glyph)
  const ap = arrowPath(glyph)
  carve(dc, gp, 18, 'rgb(150,130,200)')
  carve(dc, ap, 12, 'rgb(150,130,200)')
  const stroke = (c: Ctx, path: (c: Ctx) => void, style: string, lw: number, blur = 0) => {
    c.save()
    c.lineCap = 'round'
    c.lineJoin = 'round'
    if (blur) {
      c.shadowColor = 'rgba(167,139,250,1)'
      c.shadowBlur = blur
    }
    c.strokeStyle = style
    c.lineWidth = lw
    c.beginPath()
    path(c)
    c.stroke()
    c.restore()
  }
  stroke(ec, gp, 'rgb(167,139,250)', 11, 14)
  stroke(ec, ap, 'rgb(167,139,250)', 9, 10)
  stroke(ec, gp, 'rgb(236,228,255)', 4)
  stroke(ec, ap, 'rgb(236,228,255)', 3.5)
  // Start dot: where to put the pen.
  const s = GLYPHS[glyph].points[0]
  const sx = GLYPH_BOX.x + s.x * GLYPH_BOX.s
  const sy = GLYPH_BOX.y + s.y * GLYPH_BOX.s
  ec.fillStyle = 'rgb(250,250,250)'
  ec.beginPath()
  ec.arc(sx, sy, 9, 0, Math.PI * 2)
  ec.fill()
  // Divider with rune ticks.
  carve(
    dc,
    (c) => {
      c.moveTo(44, DIVIDER_Y)
      c.lineTo(212, DIVIDER_Y)
      for (let i = 0; i < 5; i++) {
        const x = 64 + i * 32
        c.moveTo(x, DIVIDER_Y - 7)
        c.lineTo(x, DIVIDER_Y + 7)
      }
    },
    4
  )
  const picto = (c: Ctx) => {
    c.translate(PICTO_C.x, PICTO_C.y)
    c.scale(PICTO_C.s, PICTO_C.s)
    pictoFor(weaponId)(c)
  }
  const carvePicto = (dx: number, dy: number, style: string, lw: number, c: Ctx) => {
    c.save()
    c.translate(dx, dy)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = style
    c.lineWidth = lw
    c.beginPath()
    picto(c)
    c.restore()
    c.save()
    c.translate(dx, dy)
    c.strokeStyle = style
    c.lineWidth = lw
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke()
    c.restore()
  }
  carvePicto(2.2, 2.2, 'rgba(205,205,205,0.9)', 9, dc)
  carvePicto(0, 0, 'rgb(46,46,46)', 9, dc)
  carvePicto(0.5, 0.5, 'rgb(205,165,85)', 4, dc)
  carvePicto(0, 0, 'rgb(190,140,60)', 4.5, ec)
}
