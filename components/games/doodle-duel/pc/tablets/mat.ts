// The rune mat under each fighter (layout: lib/games/doodle-duel/tablet-mat.ts).
// A woven mat on the ground — indigo-violet field, gold-and-plum border with a
// faint violet line glowing along it — that marks how far its owner can step
// left and right; their stone tablets stand on it.
//
// One shared material (texture baked here, the arena's woven normal map tiled
// in metres). Each mat is its own small mesh, a 9-slice so the border keeps
// its width whatever the mat's size; it is rebuilt only when that size changes
// (mats come and go with their fighters' tablet sets, destroyed with the layer).

import * as pc from 'playcanvas'
import { MAT_BORDER, MatSize, matSlice } from '@/lib/games/doodle-duel/tablet-mat'
import { makeTexture } from '../assets'
import { MeshBuilder, rng } from '../geo'
import { canvas, ctx2d } from '../mats'
import type { PcContext } from '../types'

const TEX = 512
/** Border share of the texture at each end (matches matSlice's default edge). */
const EDGE = 64
/** Metres per tile of the woven normal map. */
const WEAVE_M = 0.32
/** Height above the floor (clear of the arena floor, under the opponents' rune circle). */
const LIFT = 0.018

type Ctx = CanvasRenderingContext2D

/** Stripes across the border (from the outer edge in, px), the same all the way along it. */
function borderStripes(c: Ctx, side: (from: number, to: number, style: string) => void) {
  side(0, 5, '#2a1830')
  side(5, 11, '#d9b062')
  side(11, 44, '#4e1f48')
  side(18, 20, '#8c4f7c')
  side(35, 37, '#8c4f7c')
  side(44, 50, '#d9b062')
  side(50, EDGE, '#241a47')
  void c
}

function bakeMat(): { diffuse: HTMLCanvasElement; glow: HTMLCanvasElement } {
  const diffuse = canvas(TEX, TEX)
  const glow = canvas(TEX, TEX)
  const d = ctx2d(diffuse)
  const g = ctx2d(glow)
  const R = rng(777)
  // Field: deep indigo, woven unevenly (soft blotches survive being stretched).
  d.fillStyle = '#2f2459'
  d.fillRect(0, 0, TEX, TEX)
  for (let i = 0; i < 220; i++) {
    const x = R() * TEX
    const y = R() * TEX
    const r = 10 + R() * 40
    const v = R() < 0.5 ? 'rgba(78,60,138,0.4)' : 'rgba(20,14,44,0.4)'
    const gr = d.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, v)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    d.fillStyle = gr
    d.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // Border on all four sides.
  borderStripes(d, (a, b, style) => {
    d.fillStyle = style
    d.fillRect(a, a, TEX - 2 * a, b - a)
    d.fillRect(a, TEX - b, TEX - 2 * a, b - a)
    d.fillRect(a, a, b - a, TEX - 2 * a)
    d.fillRect(TEX - b, a, b - a, TEX - 2 * a)
  })
  // A faint glow over the whole field, so the mat still reads in the night arenas.
  g.fillStyle = 'rgb(12,8,26)'
  g.fillRect(0, 0, TEX, TEX)
  // The glowing line in the middle of the border: the edge of the step zone.
  g.strokeStyle = 'rgba(150,120,255,0.9)'
  g.lineWidth = 4
  g.shadowColor = 'rgba(150,120,255,1)'
  g.shadowBlur = 6
  g.strokeRect(27.5, 27.5, TEX - 55, TEX - 55)
  g.shadowBlur = 0
  // Corner knots (the corners are never stretched).
  for (const [cx, cy] of [
    [EDGE / 2, EDGE / 2],
    [TEX - EDGE / 2, EDGE / 2],
    [EDGE / 2, TEX - EDGE / 2],
    [TEX - EDGE / 2, TEX - EDGE / 2],
  ]) {
    for (const c of [d, g]) {
      c.save()
      c.translate(cx, cy)
      c.rotate(Math.PI / 4)
      c.fillStyle = c === d ? '#4e1f48' : 'rgb(12,8,26)'
      c.fillRect(-15, -15, 30, 30)
      c.strokeStyle = c === d ? '#e2bc6c' : 'rgba(170,140,255,0.85)'
      c.lineWidth = c === d ? 4 : 2.5
      c.strokeRect(-15, -15, 30, 30)
      c.strokeRect(-6, -6, 12, 12)
      c.restore()
    }
  }
  return { diffuse, glow }
}

export interface MatKit {
  material: pc.StandardMaterial
  destroy(): void
}

export function createMatKit(ctx: PcContext): MatKit {
  const { diffuse, glow } = bakeMat()
  const dt = makeTexture(ctx.device, diffuse, { srgb: true, repeat: false, name: 'mat-d' })
  const gt = makeTexture(ctx.device, glow, { srgb: true, repeat: false, name: 'mat-g' })
  const m = new pc.StandardMaterial()
  m.name = 'rune-mat'
  m.useMetalness = true
  m.metalness = 0
  m.gloss = 0.12
  m.diffuseMap = dt
  // Woven cloth soaks up light: keep it a shade darker than the stone so the slabs stand out.
  m.diffuse = new pc.Color(0.62, 0.6, 0.68)
  m.diffuseMapUv = 1
  m.emissiveMap = gt
  m.emissiveMapUv = 1
  m.emissive = new pc.Color(1, 1, 1)
  m.emissiveIntensity = 1.6
  m.normalMap = ctx.tex.weave.normal
  m.bumpiness = 0.7
  m.update()
  return {
    material: m,
    destroy() {
      m.destroy()
      dt.destroy()
      gt.destroy()
    },
  }
}

/** One fighter's mat: rebuilt when its size changes, placed every frame. */
export class MatView {
  readonly entity: pc.Entity
  private key = ''
  private readonly q = new pc.Quat()

  constructor(
    private readonly ctx: PcContext,
    parent: pc.Entity,
    private readonly kit: MatKit
  ) {
    this.entity = new pc.Entity('rune-mat')
    parent.addChild(this.entity)
  }

  /** Size it (m) and lay it centred on (x, z), turned `yawDeg` like the stones (local −z = in front). */
  place(size: MatSize, x: number, z: number, yawDeg: number) {
    const key = `${size.halfW.toFixed(2)}|${size.front.toFixed(2)}|${size.back.toFixed(2)}`
    if (key !== this.key) {
      this.key = key
      this.rebuild(size)
    }
    this.entity.setPosition(x, LIFT, z)
    this.q.setFromAxisAngle(pc.Vec3.UP, yawDeg)
    this.entity.setRotation(this.q)
  }

  private rebuild(s: MatSize) {
    const mb = new MeshBuilder()
    const W = s.halfW * 2
    const D = s.front + s.back
    const b = Math.min(MAT_BORDER, W / 2, D / 2)
    const xs = [-s.halfW, -s.halfW + b, s.halfW - b, s.halfW]
    // back (+z) to front (−z)
    const zs = [s.back, s.back - b, -s.front + b, -s.front]
    const idx = (t: number) => Math.round(t * 3)
    mb.grid(3, 3, (u, v) => [xs[idx(u)], 0, zs[idx(v)]], {
      palFn: (u, v) => [matSlice(xs[idx(u)] + s.halfW, W), 1 - matSlice(s.back - zs[idx(v)], D)],
    })
    // Flat and facing up (grid's numeric normals vanish on this stepped 9-slice); weave tiled in metres.
    for (let k = 0; k < mb.vcount; k++) {
      mb.n[k * 3] = 0
      mb.n[k * 3 + 1] = 1
      mb.n[k * 3 + 2] = 0
      mb.uv[k * 2] = mb.p[k * 3] / WEAVE_M
      mb.uv[k * 2 + 1] = mb.p[k * 3 + 2] / WEAVE_M
    }
    const built = mb.build(this.ctx.device, { tangents: true })
    // Removing the old render component frees the old mesh (PlayCanvas drops a mesh with its last instance).
    if (this.entity.render) this.entity.removeComponent('render')
    this.entity.addComponent('render', { meshInstances: [new pc.MeshInstance(built.mesh, this.kit.material)], castShadows: false, receiveShadows: true })
    for (const x of this.entity.render?.meshInstances ?? []) x.mask = this.ctx.masks.world
  }

  /** Frees the entity and, with it, its mesh. */
  destroy() {
    this.entity.destroy()
  }
}
