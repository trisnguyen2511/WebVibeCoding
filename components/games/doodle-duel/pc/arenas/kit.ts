// Shared kit for the arena sets. An arena authors its props as code into a few
// MeshBuilders — one per material — and the kit merges each into ONE mesh, so
// a whole arena is ~10–14 draw calls whatever it holds:
//
//   floor      tiling PBR ground with baked AO (vertex alpha)
//   walls      tiling PBR (plaster / stone / wood…) tinted per building (vertex rgb)
//   props      palette material, tinted per vertex (stools, poles, pots, tanks, trims)
//   foliage    leafy PBR, tinted per clump
//   lamp glow  unlit vertex-colour emissive that brightens at night / in the night hazard
//   neon       unlit vertex-colour emissive at a constant level (signs, windows, bulbs)
//   print      lit canvas atlas (signs, scrolls, chalkboard) + its glowing twin
//   pools      additive light pools on the ground under lamps
//   far        unfogged backdrop (skyline, hills, ridges)
//
// Everything is freed by destroy(). Animated cloth (laundry, banners, awnings)
// deforms in place without allocating per frame.

import * as pc from 'playcanvas'
import type { ArenaTextures } from './arena-tex'
import type { CourtyardOpts } from './courtyard'
import { makeTexture } from '../assets'
import { GridInfo, MeshBuilder, Rgba, V3, lerp, rng, smooth } from '../geo'
import { PAL, canvas, cloudCanvas, ctx2d, glowMaterial, paletteMaterial, pbrMaterial, softSpotCanvas } from '../mats'
import type { PbrMaps } from '../assets'
import type { PcContext } from '../types'
import { MeshStreams, writeMoving } from '../mesh-streams'

export interface ArenaBuildOpts extends CourtyardOpts {
  tex: ArenaTextures
}

/** What every arena set returns (same shape as the courtyard). */
export interface ArenaSet {
  root: pc.Entity
  lanterns: V3[]
  setLanternGlow(k: number): void
  update(dt: number, wind: number, reduced: boolean): void
  destroy(): void
}

/** sRGB hex → linear rgba (a = 1). */
export function lin(hex: string, a = 1): Rgba {
  const n = parseInt(hex.replace('#', ''), 16)
  const c = (v: number) => Math.pow(v / 255, 2.2)
  return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255), a]
}

/** Linear colour × k (HDR glow), alpha kept. */
export function hdr(hex: string, k: number): Rgba {
  const c = lin(hex)
  return [c[0] * k, c[1] * k, c[2] * k, 1]
}

export interface AddOpts {
  shadows?: boolean
  receive?: boolean
  tangents?: boolean
  dynamic?: boolean
}

export interface AtlasRect {
  u0: number
  v0: number
  u1: number
  v1: number
}

export interface AtlasItem {
  w: number
  h: number
  draw: (x: CanvasRenderingContext2D, w: number, h: number) => void
}

/** Cloth strip pinned along its top row (v = 0), swaying in the wind. */
export interface ClothRun {
  info: GridInfo
  /** Sway direction (unit, xz) and amplitude (m). */
  ax: number
  az: number
  amp: number
  phase: number
  /** 'hang': hanging cloth (top pinned) · 'flag': pinned on one side (u = 0). */
  mode: 'hang' | 'flag'
}

export class Kit {
  readonly root: pc.Entity
  readonly ctx: PcContext
  readonly R: () => number
  /** Low render tier: arenas drop their far / repeated props. */
  readonly low: boolean
  private owned: { destroy(): void }[] = []
  private cloths: { mesh: pc.Mesh; base: Float32Array; out: Float32Array; nrm: Float32Array; runs: ClothRun[]; streams?: MeshStreams | null }[] = []
  private glowMats: pc.StandardMaterial[] = []
  private lampMats: { m: pc.StandardMaterial; base: number }[] = []
  private poolMats: { m: pc.StandardMaterial; base: number }[] = []
  private lights: { e: pc.Entity; base: number }[] = []
  private t = 0
  private glowK = NaN

  constructor(ctx: PcContext, name: string, seed = 7) {
    this.ctx = ctx
    this.root = new pc.Entity(name)
    ctx.world.addChild(this.root)
    this.R = rng(seed)
    this.low = ctx.quality === 'low'
  }

  own<T extends { destroy(): void }>(r: T): T {
    this.owned.push(r)
    return r
  }

  /** Merge a builder into one mesh instance under the set root. */
  add(name: string, mb: MeshBuilder, mat: pc.Material, o: AddOpts = {}) {
    if (mb.vcount === 0) return null
    const { mesh, tris } = mb.build(this.ctx.device, { tangents: o.tangents ?? false, dynamic: o.dynamic })
    this.own(mesh)
    // Dynamic meshes skip the bounds pass: give them padded static bounds so they are never culled.
    if (o.dynamic) mesh.aabb = boundsOf(mb.p, 1)
    const mi = new pc.MeshInstance(mesh, mat)
    const e = new pc.Entity(name)
    e.addComponent('render', { meshInstances: [mi], castShadows: (o.shadows ?? true) && this.ctx.tier.shadows, receiveShadows: o.receive ?? true })
    this.root.addChild(e)
    this.ctx.stats.tris += tris
    return { e, mesh, mi }
  }

  // ── materials ───────────────────────────────────────────────
  /** Palette material tinted by vertex rgb (props). Pick the surface with mb.pal (white, item, steel, iron…). */
  props(name = 'props', emissive = 2.5): pc.StandardMaterial {
    return this.own(paletteMaterial(name, this.ctx.palette, { vertexTint: true, emissive }))
  }

  pbr(name: string, maps: PbrMaps | undefined, o: { tiling?: number; bumpiness?: number; fallback?: PbrMaps; far?: boolean; gloss?: number } = {}): pc.StandardMaterial {
    const src = maps ?? o.fallback ?? this.ctx.tex.wall
    const m = this.own(pbrMaterial(name, src, { tiling: o.tiling ?? 1, bumpiness: o.bumpiness ?? 0.8 }))
    if (o.far) m.useFog = false
    if (o.gloss !== undefined && !src.orm) m.gloss = o.gloss
    m.update()
    return m
  }

  /** Unlit glow coloured per vertex (HDR > 1 blooms). `lamp`: brightens with setLanternGlow (night). */
  glow(name: string, lamp: boolean, intensity = 1, o: { fog?: boolean; additive?: boolean } = {}): pc.StandardMaterial {
    const m = this.own(new pc.StandardMaterial())
    m.name = name
    m.useLighting = false
    m.useSkybox = false
    m.useFog = o.fog ?? false
    m.diffuse = new pc.Color(0, 0, 0)
    m.emissive = new pc.Color(1, 1, 1)
    m.emissiveVertexColor = true
    m.emissiveIntensity = intensity
    if (o.additive) {
      m.blendType = pc.BLEND_ADDITIVE
      m.depthWrite = false
    }
    m.update()
    if (lamp) this.lampMats.push({ m, base: intensity })
    else this.glowMats.push(m)
    return m
  }

  /** Lit material from a canvas atlas (signs, scrolls…). `glow` > 0 also emits the print (lit signs). */
  print(name: string, tex: pc.Texture, glow = 0, o: { cull?: number; alpha?: boolean } = {}): pc.StandardMaterial {
    const m = this.own(new pc.StandardMaterial())
    m.name = name
    m.useMetalness = true
    m.metalness = 0
    m.gloss = 0.35
    m.diffuseMap = tex
    m.diffuseVertexColor = true
    m.diffuseVertexColorChannel = 'rgb'
    if (glow > 0) {
      m.emissiveMap = tex
      m.emissive = new pc.Color(1, 1, 1)
      m.emissiveIntensity = glow
      this.lampMats.push({ m, base: glow })
    }
    if (o.alpha) {
      m.opacityMap = tex
      m.opacityMapChannel = 'a'
      m.alphaTest = 0.4
    }
    m.cull = o.cull ?? pc.CULLFACE_BACK
    m.update()
    return m
  }

  /** Canvas atlas: items packed in shelves; returns the texture and each item's uv rect (v = 0 at the top). */
  atlas(name: string, items: AtlasItem[], width = 1024): { tex: pc.Texture; rects: AtlasRect[] } {
    let x = 0
    let y = 0
    let rowH = 0
    const place: [number, number][] = []
    for (const it of items) {
      if (x + it.w > width) {
        x = 0
        y += rowH
        rowH = 0
      }
      place.push([x, y])
      x += it.w
      rowH = Math.max(rowH, it.h)
    }
    const H = Math.pow(2, Math.ceil(Math.log2(Math.max(16, y + rowH))))
    const c = canvas(width, H)
    const g = ctx2d(c)
    const rects: AtlasRect[] = []
    items.forEach((it, i) => {
      const [px, py] = place[i]
      g.save()
      g.translate(px, py)
      g.beginPath()
      g.rect(0, 0, it.w, it.h)
      g.clip()
      it.draw(g, it.w, it.h)
      g.restore()
      rects.push({ u0: (px + 1) / width, v0: (py + 1) / H, u1: (px + it.w - 1) / width, v1: (py + it.h - 1) / H })
    })
    const tex = this.own(makeTexture(this.ctx.device, c, { srgb: true, repeat: false, name }))
    return { tex, rects }
  }

  /** Additive light pools on the ground (one draw call); brighten with setLanternGlow. */
  pools(spots: { x: number; z: number; r: number }[], color: [number, number, number], base = 0.45, y = 0.02) {
    if (!spots.length) return
    const tex = this.own(makeTexture(this.ctx.device, softSpotCanvas(128, [[0, 0.9], [0.35, 0.35], [1, 0]]), { repeat: false, name: 'pool' }))
    const m = this.own(glowMaterial('pools', tex, new pc.Color(color[0], color[1], color[2]), { intensity: 0 }))
    const b = new MeshBuilder()
    for (const s of spots) {
      b.setTransform([s.x, y, s.z])
      b.plane(s.r * 2, s.r * 2, 1, 1, 1)
    }
    for (let i = 0; i < b.vcount; i++) {
      b.uv[i * 2] = b.uv1[i * 2]
      b.uv[i * 2 + 1] = b.uv1[i * 2 + 1]
    }
    this.add('pools', b, m, { shadows: false, receive: false })
    this.poolMats.push({ m, base })
  }

  /** Soft cloud / mist cards (alpha from a cloud canvas, unlit); returns the entity to drift. */
  mist(name: string, cards: { x: number; y: number; z: number; w: number; h: number; yaw?: number }[], color: [number, number, number], intensity = 1) {
    const tex = this.own(makeTexture(this.ctx.device, cloudCanvas(), { repeat: false, name }))
    const m = this.own(glowMaterial(name, tex, new pc.Color(color[0], color[1], color[2]), { additive: false, intensity, opacityFromMap: true }))
    m.useFog = true
    m.opacityMapChannel = 'a'
    m.update()
    const b = new MeshBuilder()
    for (const c of cards) {
      b.setTransform([c.x, c.y, c.z], [90, c.yaw ?? 0, 0])
      b.plane(c.w, c.h, 1, 1, 1)
    }
    for (let i = 0; i < b.vcount; i++) {
      b.uv[i * 2] = b.uv1[i * 2]
      b.uv[i * 2 + 1] = b.uv1[i * 2 + 1]
    }
    return this.add(name, b, m, { shadows: false, receive: false })
  }

  /** A few real point lights (no shadows), brightening with the lantern glow. Respects the arena's budget. */
  pointLight(pos: V3, color: [number, number, number], range: number, intensity: number) {
    if (this.lights.length >= this.ctx.look.env.pointLights || this.ctx.quality === 'low') return
    const e = new pc.Entity('lamp-light')
    e.addComponent('light', { type: 'omni', color: new pc.Color(color[0], color[1], color[2]), intensity: 0, range, castShadows: false, falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED, mask: 3 })
    e.setLocalPosition(pos[0], pos[1], pos[2])
    this.root.addChild(e)
    this.lights.push({ e, base: intensity })
  }

  // ── cloth ───────────────────────────────────────────────────
  /** Register a cloth mesh built from `mb` (its grids listed in `runs`); it sways every update. */
  cloth(name: string, mb: MeshBuilder, mat: pc.Material, runs: ClothRun[]) {
    const r = this.add(name, mb, mat, { dynamic: true, shadows: true })
    if (!r) return
    const base = new Float32Array(mb.p)
    this.cloths.push({ mesh: r.mesh, base, out: new Float32Array(base.length), nrm: new Float32Array(mb.n), runs })
  }

  // ── per frame ───────────────────────────────────────────────
  setLanternGlow(k: number) {
    if (k === this.glowK) return
    this.glowK = k
    const lamp = Math.max(0.2, k)
    for (const { m, base } of this.lampMats) {
      m.emissiveIntensity = base * lamp
      m.update()
    }
    for (const { m, base } of this.poolMats) {
      m.emissiveIntensity = Math.max(0, k - 0.4) * base
      m.update()
    }
    for (const l of this.lights) {
      const lc = l.e.light
      if (lc) lc.intensity = l.base * Math.max(0, Math.min(1.6, k - 0.3))
    }
  }

  update(dt: number, wind: number, reduced: boolean) {
    this.t += dt
    if (reduced) return
    const t = this.t
    for (const c of this.cloths) {
      c.out.set(c.base)
      for (const run of c.runs) {
        const { base: b0, cols, rows } = run.info
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) {
            const k = (b0 + j * cols + i) * 3
            const v = j / Math.max(1, rows - 1)
            const u = i / Math.max(1, cols - 1)
            const w = run.mode === 'hang' ? v : u
            const s = (Math.sin(t * 1.7 + run.phase + w * 2.6 + (run.mode === 'hang' ? u : v) * 1.3) * 0.7 + Math.sin(t * 0.8 + run.phase) * 0.3) * run.amp * w * wind
            c.out[k] += run.ax * s
            c.out[k + 2] += run.az * s
            if (run.mode === 'flag') c.out[k + 1] += Math.sin(t * 2.3 + run.phase + u * 3) * 0.02 * u * wind
          }
        gridNormals(c.out, c.nrm, run.info)
      }
      writeMoving(c, c.mesh, c.out, c.nrm)
    }
  }

  destroy() {
    for (const l of this.lights) l.e.destroy()
    this.lights.length = 0
    this.root.destroy()
    for (const r of this.owned) r.destroy()
    this.owned.length = 0
    this.cloths.length = 0
    this.lampMats.length = 0
    this.poolMats.length = 0
    this.glowMats.length = 0
  }
}

/** Axis-aligned bounds of a position array, padded by `pad` metres. */
export function boundsOf(p: ArrayLike<number>, pad = 0): pc.BoundingBox {
  let x0 = Infinity
  let y0 = Infinity
  let z0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  let z1 = -Infinity
  for (let i = 0; i < p.length; i += 3) {
    x0 = Math.min(x0, p[i])
    x1 = Math.max(x1, p[i])
    y0 = Math.min(y0, p[i + 1])
    y1 = Math.max(y1, p[i + 1])
    z0 = Math.min(z0, p[i + 2])
    z1 = Math.max(z1, p[i + 2])
  }
  const b = new pc.BoundingBox()
  b.setMinMax(new pc.Vec3(x0 - pad, y0 - pad, z0 - pad), new pc.Vec3(x1 + pad, y1 + pad, z1 + pad))
  return b
}

/** Recompute a grid's normals in place from its neighbours (no allocation). */
export function gridNormals(p: Float32Array, n: Float32Array, g: GridInfo) {
  const { base, cols, rows } = g
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = (base + j * cols + Math.max(0, i - 1)) * 3
      const b = (base + j * cols + Math.min(cols - 1, i + 1)) * 3
      const c = (base + Math.max(0, j - 1) * cols + i) * 3
      const d = (base + Math.min(rows - 1, j + 1) * cols + i) * 3
      const ux = p[b] - p[a]
      const uy = p[b + 1] - p[a + 1]
      const uz = p[b + 2] - p[a + 2]
      const vx = p[d] - p[c]
      const vy = p[d + 1] - p[c + 1]
      const vz = p[d + 2] - p[c + 2]
      let nx = uy * vz - uz * vy
      let ny = uz * vx - ux * vz
      let nz = ux * vy - uy * vx
      const k = (base + j * cols + i) * 3
      // keep the side the builder chose
      if (nx * n[k] + ny * n[k + 1] + nz * n[k + 2] < 0) {
        nx = -nx
        ny = -ny
        nz = -nz
      }
      const l = Math.hypot(nx, ny, nz) || 1
      n[k] = nx / l
      n[k + 1] = ny / l
      n[k + 2] = nz / l
    }
}

// ── geometry helpers (write into a builder) ────────────────────

/** Ground plane with baked soft AO near the given walls / props. */
export function ground(b: MeshBuilder, x0: number, x1: number, z0: number, z1: number, step: number, tile: number, ao: (x: number, z: number) => number, tint: Rgba = [1, 1, 1, 1], height?: (x: number, z: number) => number) {
  b.color = tint
  b.setTransform([(x0 + x1) / 2, 0, (z0 + z1) / 2])
  const w = x1 - x0
  const d = z1 - z0
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  b.plane(w, d, Math.max(1, Math.round(w / step)), Math.max(1, Math.round(d / step)), tile, height ? (x, z) => height(x + cx, z + cz) : null)
  const from = b.vcount - (Math.max(1, Math.round(w / step)) + 1) * (Math.max(1, Math.round(d / step)) + 1)
  b.shade(from, (p) => {
    const nz = 0.5 + 0.5 * Math.sin(p[0] * 0.9 + p[2] * 0.37) * Math.cos(p[2] * 0.21 - p[0] * 0.4)
    const k = 0.92 + 0.1 * nz
    return [k, k, k, ao(p[0], p[2])]
  })
  b.color = [1, 1, 1, 1]
  b.identity()
}

/** Soft AO falloff: 1 far from (x, z), `min` right at it, over `r` metres. */
export function aoNear(px: number, pz: number, x: number, z: number, r: number, min = 0.55): number {
  return lerp(min, 1, smooth(0, r, Math.hypot(px - x, pz - z)))
}

/** A leafy clump (normals bent up for soft canopy shading, AO darker underneath). */
export function blob(b: MeshBuilder, R: () => number, [x, y, z]: V3, r: number, tint: Rgba, seg = 10, squash = 0.82) {
  const from = b.vcount
  const ph = R() * 10
  b.color = tint
  b.setTransform([x, y, z], [0, R() * 360, 0], [1, squash, 1])
  b.sphere(r, { seg, rings: Math.max(5, Math.floor(seg * 0.6)), tile: 0.8, wobble: (a, t) => 1 + 0.1 * Math.sin(a * 5 + ph) * Math.sin(t * 9 + ph) + 0.05 * Math.sin(a * 11 + t * 7) })
  for (let i = from; i < b.vcount; i++) {
    const ny = b.n[i * 3 + 1]
    b.n[i * 3] *= 0.7
    b.n[i * 3 + 2] *= 0.7
    b.n[i * 3 + 1] = ny * 0.7 + 0.35
    const l = Math.hypot(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2])
    b.n[i * 3] /= l
    b.n[i * 3 + 1] /= l
    b.n[i * 3 + 2] /= l
    const py = (b.p[i * 3 + 1] - y) / r
    b.c[i * 4 + 3] = lerp(0.45, 1, smooth(-1, 0.6, py))
    const lift = lerp(0.8, 1.3, smooth(-0.3, 0.9, ny))
    b.c[i * 4] *= lift
    b.c[i * 4 + 1] *= lift
    b.c[i * 4 + 2] *= lift * 0.92
  }
  b.color = [1, 1, 1, 1]
  b.identity()
}

/** Vietnamese silk lantern: glowing body into `glowB` (lamp), gold caps, cord and tassel into `propB`. */
export function silkLantern(propB: MeshBuilder, glowB: MeshBuilder, x: number, y: number, z: number, s: number, body: Rgba, cord = 0.3) {
  propB.pal = PAL.iron
  propB.color = [0.1, 0.08, 0.07, 1]
  propB.setTransform([x, y - cord / 2, z])
  propB.cylinder(0.006, 0.006, cord, { seg: 4 })
  const cy = y - cord - 0.24 * s
  glowB.color = body
  glowB.setTransform([x, cy, z], [0, 0, 0], [1, 1.12, 1])
  glowB.sphere(0.2 * s, { seg: 10, rings: 7, wobble: (a) => 1 + 0.06 * Math.cos(a * 8) })
  propB.pal = PAL.gold
  propB.color = lin('#e8b04a')
  for (const d of [-1, 1]) {
    propB.setTransform([x, cy + d * 0.235 * s - (d > 0 ? 0.02 * s : 0), z])
    propB.cylinder(0.085 * s, 0.085 * s, 0.04 * s, { seg: 10, capTop: true, capBottom: true })
  }
  propB.setTransform([x, cy - 0.45 * s, z])
  propB.cylinder(0.006 * s, 0.03 * s, 0.2 * s, { seg: 6 })
  propB.color = [1, 1, 1, 1]
  propB.identity()
  glowB.color = [1, 1, 1, 1]
  glowB.identity()
}

/** Sagging festoon string between two points: wire (props, dark) + bulbs (neon glow). */
export function festoon(propB: MeshBuilder, glowB: MeshBuilder, a: V3, b: V3, sag: number, colors: Rgba[], every = 0.45, bulb = 0.04) {
  const path: V3[] = []
  const n = 24
  for (let i = 0; i <= n; i++) {
    const t = i / n
    path.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)])
  }
  propB.pal = PAL.black
  propB.color = [0.15, 0.15, 0.15, 1]
  propB.identity()
  propB.tube(path, 0.007, { seg: 3 })
  propB.color = [1, 1, 1, 1]
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const count = Math.max(2, Math.floor(len / every))
  for (let i = 1; i < count; i++) {
    const t = i / count
    const x = lerp(a[0], b[0], t)
    const y = lerp(a[1], b[1], t) - sag * 4 * t * (1 - t) - bulb * 1.3
    const z = lerp(a[2], b[2], t)
    glowB.color = colors[i % colors.length]
    glowB.setTransform([x, y, z], [0, 0, 0], [1, 1.25, 1])
    glowB.sphere(bulb, { seg: 6, rings: 4 })
  }
  glowB.color = [1, 1, 1, 1]
  glowB.identity()
}

/** Red plastic stool (the street-food classic). */
export function stool(b: MeshBuilder, x: number, z: number, rot: number, col = '#d42a22') {
  b.pal = PAL.item
  b.color = lin(col)
  b.setTransform([x, 0.42, z], [0, rot, 0])
  b.box(0.36, 0.05, 0.36)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.setTransform([x + Math.cos((rot * Math.PI) / 180) * sx * 0.14 + Math.sin((rot * Math.PI) / 180) * sz * 0.14, 0.2, z - Math.sin((rot * Math.PI) / 180) * sx * 0.14 + Math.cos((rot * Math.PI) / 180) * sz * 0.14], [sz * 5, rot, -sx * 5])
      b.box(0.045, 0.42, 0.045)
    }
  b.color = [1, 1, 1, 1]
  b.identity()
}

/** Glazed / terracotta pot (props) + a leafy plant (foliage). */
export function pottedPlant(propB: MeshBuilder, leafB: MeshBuilder, R: () => number, x: number, z: number, s: number, pot = '#9a3412', leaf: Rgba = [0.85, 1, 0.8, 1]) {
  propB.pal = PAL.white
  propB.color = lin(pot)
  propB.setTransform([x, 0, z], [0, 0, 0], [s, s, s])
  propB.lathe(
    [
      [0.17, 0],
      [0.22, 0.05],
      [0.25, 0.36],
      [0.28, 0.4],
      [0.24, 0.42],
    ],
    { seg: 12, capBottom: false }
  )
  propB.color = [1, 1, 1, 1]
  propB.identity()
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + R()
    blob(leafB, R, [x + Math.cos(a) * 0.12 * s, (0.6 + (k % 2) * 0.18) * s, z + Math.sin(a) * 0.12 * s], (0.2 + R() * 0.06) * s, leaf, 8)
  }
}

/** Pine tree: tapering trunk (props) + stacked needle cones (foliage), optional snow caps (snowB). */
export function pine(propB: MeshBuilder, leafB: MeshBuilder, R: () => number, x: number, z: number, h: number, tint: Rgba, snowB?: MeshBuilder) {
  propB.pal = PAL.white
  propB.color = lin('#4a3526')
  propB.setTransform([x, 0, z])
  propB.cylinder(0.14 * (h / 6), 0.05, h * 0.75, { seg: 6 })
  propB.identity()
  const tiers = 5
  for (let k = 0; k < tiers; k++) {
    const t = k / tiers
    const y0 = h * (0.22 + t * 0.62)
    const r = h * 0.24 * (1 - t * 0.72)
    const ht = h * 0.26
    const from = leafB.vcount
    leafB.color = [tint[0] * (0.85 + t * 0.25), tint[1] * (0.85 + t * 0.25), tint[2] * (0.85 + t * 0.2), 1]
    leafB.setTransform([x, y0, z], [0, R() * 360, 0])
    const ph = R() * 6
    leafB.lathe(
      [
        [r * 0.2, -0.05 * ht],
        [r, 0.06 * ht],
        [r * 0.55, 0.45 * ht],
        [0.02, ht],
      ],
      { seg: 9, tile: 0.7, wobble: (a, tt) => 1 + 0.16 * Math.sin(a * 7 + ph) * (1 - tt) }
    )
    leafB.shade(from, (p, n) => [1, 1, 1, lerp(0.5, 1, smooth(-0.3, 0.6, n[1]))])
    if (snowB) {
      snowB.color = [1, 1, 1, 1]
      snowB.setTransform([x, y0 + 0.28 * ht, z], [0, R() * 360, 0])
      snowB.lathe(
        [
          [r * 0.72, 0],
          [r * 0.45, 0.2 * ht],
          [0.02, 0.62 * ht],
        ],
        { seg: 9, tile: 1, wobble: (a) => 1 + 0.12 * Math.sin(a * 5 + ph) }
      )
    }
  }
  leafB.color = [1, 1, 1, 1]
  leafB.identity()
  snowB?.identity()
}

/** Rounded canopy tree (trunk + branches into props as bark, clumps into foliage). Clump tints from `palette`. */
export function canopyTree(propB: MeshBuilder, leafB: MeshBuilder, R: () => number, x: number, z: number, s: number, palette: Rgba[], o: { clumps?: number; spread?: number; top?: number; clumpR?: number; trunk?: string } = {}) {
  propB.pal = PAL.white
  propB.color = lin(o.trunk ?? '#5a4636')
  const top = (o.top ?? 3.4) * s
  const path: V3[] = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    path.push([x + Math.sin(t * 2.4) * 0.15 * s, t * top, z + Math.sin(t * 3) * 0.08 * s])
  }
  propB.identity()
  propB.tube(path, (t) => lerp(0.24, 0.1, t) * s, { seg: 7 })
  const spread = (o.spread ?? 2.2) * s
  for (let k = 0; k < 4; k++) {
    const a = k * 1.65 + 0.3
    const bp: V3[] = []
    for (let i = 0; i <= 3; i++) {
      const t = i / 3
      bp.push([x + Math.cos(a) * t * spread * 0.7, top * 0.7 + t * 0.9 * s, z + Math.sin(a) * t * spread * 0.55])
    }
    propB.tube(bp, (t) => lerp(0.09, 0.03, t) * s, { seg: 5 })
  }
  propB.color = [1, 1, 1, 1]
  const n = o.clumps ?? 14
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2
    const rr = Math.sqrt(R()) * spread
    const cr = (o.clumpR ?? 0.62) * (0.7 + R() * 0.5) * s
    blob(leafB, R, [x + Math.cos(a) * rr, top + 0.5 * s + R() * 0.9 * s - rr * 0.15, z + Math.sin(a) * rr * 0.8], cr, palette[Math.floor(R() * palette.length)], 8)
  }
}

/** Coconut palm: curved segmented trunk (props) + drooping frond cards (foliage, double sided via two faces). */
export function palm(propB: MeshBuilder, leafB: MeshBuilder, R: () => number, x: number, z: number, h: number, lean: number, yawDeg: number) {
  const ya = (yawDeg * Math.PI) / 180
  const dx = Math.cos(ya)
  const dz = Math.sin(ya)
  const path: V3[] = []
  const N = 10
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const off = Math.sin(t * 1.3) * lean * h * 0.5
    path.push([x + dx * off, t * h, z + dz * off])
  }
  propB.pal = PAL.white
  propB.color = lin('#8b6a43')
  propB.identity()
  propB.tube(path, (t) => lerp(0.17, 0.11, t) * (1 + 0.12 * Math.max(0, Math.sin(t * N * Math.PI * 2))), { seg: 8 })
  const top = path[N]
  propB.color = lin('#5b3b1a')
  for (let k = 0; k < 3; k++) {
    propB.setTransform([top[0] + Math.cos(k * 2.1) * 0.15, top[1] - 0.15, top[2] + Math.sin(k * 2.1) * 0.15])
    propB.sphere(0.12, { seg: 8, rings: 6 })
  }
  propB.color = [1, 1, 1, 1]
  propB.identity()
  const fronds = 9
  leafB.pal = PAL.white
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + R() * 0.3
    const len = 2.1 + R() * 0.6
    const droop = 0.9 + R() * 0.5
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    leafB.color = f % 2 ? lin('#4f9a3e') : lin('#67b04a')
    const g = (u: number, v: number): V3 => {
      const along = u * len
      const yy = top[1] + 0.25 + Math.sin(u * 1.6) * 0.5 - u * u * droop
      const w = (v - 0.5) * 0.55 * Math.sin(Math.min(1, u * 1.15) * Math.PI) * (1 - u * 0.3)
      const fold = -Math.abs(v - 0.5) * 0.25 * Math.sin(u * Math.PI)
      return [top[0] + ca * along - sa * w, yy + fold, top[2] + sa * along + ca * w]
    }
    leafB.grid(8, 2, g, { us: 2, vs: 0.6, doubleSided: true })
  }
  leafB.color = [1, 1, 1, 1]
}

/** Gable roof prism along x (ridge up), for houses and the school block. */
export function gableRoof(b: MeshBuilder, cx: number, y: number, cz: number, w: number, d: number, rise: number, overhang = 0.3, tile = 1) {
  const hw = w / 2 + overhang
  const hd = d / 2 + overhang
  for (const s of [-1, 1]) {
    b.identity()
    b.grid(
      2,
      2,
      (u, v) => [cx + lerp(-hw, hw, u), y + lerp(0, rise, v), cz + s * lerp(hd, 0, v)],
      { flip: s < 0, us: (2 * hw) / tile, vs: Math.hypot(hd, rise) / tile }
    )
  }
  // gable ends
  for (const sx of [-1, 1]) {
    const x = cx + sx * (w / 2)
    const i0 = b.v(x, y, cz - d / 2, sx, 0, 0, 0, 0)
    const i1 = b.v(x, y, cz + d / 2, sx, 0, 0, d / tile, 0)
    const i2 = b.v(x, y + rise * (d / 2 / hd), cz, sx, 0, 0, d / 2 / tile, rise / tile)
    if (sx > 0) b.tri(i0, i2, i1)
    else b.tri(i0, i1, i2)
  }
}

/** Quad facing +z (rotated by yaw) with uvs from an atlas rect (v0 = top). */
export function panel(b: MeshBuilder, [x, y, z]: V3, w: number, h: number, yawDeg: number, r: AtlasRect, tint: Rgba = [1, 1, 1, 1], pitchDeg = 0) {
  b.color = tint
  b.setTransform([x, y, z], [pitchDeg, yawDeg, 0])
  const i0 = b.v(-w / 2, -h / 2, 0, 0, 0, 1, r.u0, r.v1)
  const i1 = b.v(w / 2, -h / 2, 0, 0, 0, 1, r.u1, r.v1)
  const i2 = b.v(w / 2, h / 2, 0, 0, 0, 1, r.u1, r.v0)
  const i3 = b.v(-w / 2, h / 2, 0, 0, 0, 1, r.u0, r.v0)
  b.quad(i0, i1, i2, i3)
  b.color = [1, 1, 1, 1]
  b.identity()
}

/** Far hazy silhouette ridges (vertex colours, unfogged). */
export function ridges(b: MeshBuilder, layers: [number, number, Rgba, number][], baseY = -24) {
  for (const [dist, hgt, col, ph] of layers) {
    b.color = col
    b.identity()
    b.grid(
      48,
      1,
      (u, v) => {
        const a = (u - 0.5) * 2.4
        const hh = v * hgt * (0.55 + 0.3 * Math.sin(u * 17 + ph) + 0.15 * Math.sin(u * 41 + ph * 3))
        return [Math.sin(a) * dist, baseY + hh, -Math.cos(a) * dist]
      },
      { flip: true }
    )
  }
  b.color = [1, 1, 1, 1]
}

/** Night-city window texture (lit windows on black; used as an emissive map, uv in metres / 24). */
export function windowsCanvas(seed: number, palette: string[] = ['#ffd38a', '#ffd38a', '#ffe7b8', '#7dd3fc', '#f0abfc'], lit = 0.42): HTMLCanvasElement {
  const S = 256
  const c = canvas(S, S)
  const x = ctx2d(c)
  x.fillStyle = '#000'
  x.fillRect(0, 0, S, S)
  const R = rng(seed)
  const cell = S / 8
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const r = R()
      if (r < lit) {
        x.fillStyle = palette[Math.floor(R() * palette.length)]
        x.globalAlpha = 0.55 + R() * 0.45
        x.fillRect(col * cell + cell * 0.22, row * cell + cell * 0.2, cell * 0.56, cell * 0.5)
      } else if (r < lit + 0.1) {
        x.fillStyle = '#28324a'
        x.globalAlpha = 0.6
        x.fillRect(col * cell + cell * 0.22, row * cell + cell * 0.2, cell * 0.56, cell * 0.5)
      }
    }
  x.globalAlpha = 1
  return c
}

/**
 * City skyline (boxes in rings behind and beside the lane): dark facades with lit windows
 * (emissive map × vertex colour, roofs unlit), rooftop details as small boxes. One material, unfogged.
 */
export function skyline(b: MeshBuilder, R: () => number, rings: { count: number; dist: number; spread: number; hMin: number; hMax: number; base: number }[], winK = 1) {
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = -Math.PI / 2 + (i / Math.max(1, ring.count - 1) - 0.5) * ring.spread + (R() - 0.5) * 0.06
      const d = ring.dist + R() * ring.dist * 0.25
      const w = 4 + R() * 7
      const dp = 4 + R() * 6
      const h = ring.hMin + R() * (ring.hMax - ring.hMin)
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      const yaw = (-a * 180) / Math.PI + 90
      const from = b.vcount
      const lit = (0.45 + R() * 0.75) * winK
      b.setTransform([x, ring.base + h / 2, z], [0, yaw, 0])
      b.box(w, h, dp, 14)
      b.shade(from, (_p, n) => (Math.abs(n[1]) > 0.5 ? [0, 0, 0, 1] : [lit, lit, lit, 1]))
      if (R() < 0.5) {
        const f2 = b.vcount
        b.setTransform([x + (R() - 0.5) * w * 0.4, ring.base + h + 1.2, z], [0, yaw, 0])
        b.box(w * 0.3, 2.4, dp * 0.3, 14)
        b.shade(f2, () => [0, 0, 0, 1])
      }
    }
  }
  b.identity()
}
