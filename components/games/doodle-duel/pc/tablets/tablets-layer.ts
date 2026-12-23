// Four ancient stone tablets in the lower view: your card hand as 3D stone.
// Each slab shows the glyph to draw (carved, glowing violet, start dot +
// arrow) above the carved gold pictogram of the item it gives.
//
// DISPLAY ONLY. They never take input: drawing works exactly as before and
// the DOM keeps the card list (labels, aria-labels, cooldown overlay) right
// over them. battle.tsx writes the DOM strip's rect to rt.tabletRect; the
// slabs are children of the camera, sized and placed so each one fills its
// column of that strip — so they stay put whatever the camera does (AR, shake).
//
// State → look (lib/games/doodle-duel/tablet-state.ts): dim on cooldown /
// stun / dealing, blaze when your drawing matches, sink-and-rise on re-deal,
// red-orange pulse on a usable shield card while an attack is coming at you.

import * as pc from 'playcanvas'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { StandInKind, standInKind } from '@/lib/games/doodle-duel/stand-in'
import { getWindUp } from '@/lib/games/doodle-duel/telegraph'
import { TabletView, tabletGlow, tabletViews, wasRedealt } from '@/lib/games/doodle-duel/tablet-state'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { PLAYER_ID, Runtime } from '../../scene/runtime'
import { makeTexture } from '../assets'
import { MeshBuilder, clamp, lerp, rng } from '../geo'
import type { PcContext, SceneLayer } from '../types'
import { CH, CW, bakeFace } from './faces'

/** Slab size (m, before fitting to the strip). Front face is W × H. */
const W = 0.3
const H = W * (CH / CW)
const T = 0.08
/** Distance in front of the eye (m): nearer than the glove, so like the old DOM cards the slabs sit over it. */
const DEPTH = 0.2
const VIOLET: [number, number, number] = [0.655, 0.545, 0.98]
const DANGER: [number, number, number] = [1.0, 0.36, 0.14]
const SWAP_S = 0.5

function slabMesh(device: pc.GraphicsDevice, seed: number): pc.Mesh {
  const R = rng(seed)
  const ph = R() * 6
  const chip = R() * 6
  const widthAt = (v: number) => W * (1 - 0.06 * v)
  const topY = (u: number) => H * (1 - 0.06 * (2 * u - 1) ** 2) - 0.02 * Math.max(0, Math.sin(u * 9 + chip)) ** 6 - 0.01 * Math.max(0, Math.sin(u * 17 + ph)) ** 8
  const bump = (x: number, y: number) => 0.003 * Math.sin(x * 41 + ph) * Math.sin(y * 23 + chip) + 0.0018 * Math.sin(y * 71 + x * 13)
  const mb = new MeshBuilder()
  mb.grid(
    4,
    6,
    (u, v) => {
      const y = v * topY(1 - u)
      const x = (0.5 - u) * widthAt(y / H)
      return [x, y - H / 2, -T / 2]
    },
    { us: W, vs: H, palFn: () => [0.06, 0.94] }
  )
  const sil = (s: number): [number, number] => {
    if (s < 0.3) {
      const y = (s / 0.3) * topY(0)
      return [-widthAt(y / H) / 2, y]
    }
    if (s < 0.7) {
      const u = (s - 0.3) / 0.4
      return [(u - 0.5) * widthAt(1), topY(u)]
    }
    const y = (1 - (s - 0.7) / 0.3) * topY(1)
    return [widthAt(y / H) / 2, y]
  }
  mb.grid(
    30,
    2,
    (s, w) => {
      const [x, y] = sil(s)
      return [x, y - H / 2, lerp(T / 2, -T / 2, w)]
    },
    { us: 1.4, vs: T, palFn: (s) => [0.03, 0.9 - s * 0.4] }
  )
  mb.grid(
    10,
    16,
    (u, v) => {
      const y = v * topY(u)
      const x = (u - 0.5) * widthAt(y / H)
      return [x, y - H / 2, T / 2 + bump(x, y)]
    },
    { us: W, vs: H, palFn: (u, v) => [u, 1 - (v * topY(u)) / H] }
  )
  mb.shade(0, (p) => [1, 1, 1, lerp(0.6, 1, clamp((p[1] + H / 2) / 0.12))])
  return mb.build(device, { tangents: true }).mesh
}

interface Tab {
  pivot: pc.Entity
  slab: pc.Entity
  mat: pc.StandardMaterial
  tilt: [number, number, number]
  view: TabletView | null
  faceId: string | null
  lift: number
  glow: number
  danger: number
  sink: number
  swap: number
  swapTo: string | null
}

export function createTabletsLayer(ctx: PcContext): SceneLayer {
  const { device } = ctx
  const root = new pc.Entity('tablets')
  ctx.camera.addChild(root)

  const faces = new Map<string, { detail: pc.Texture; glow: pc.Texture }>()
  const faceFor = (weaponId: string, seed: number) => {
    let f = faces.get(weaponId)
    if (f) return f
    const w = getWeapon(weaponId)
    const kind: StandInKind = standInKind(w)
    const c = bakeFace(w.glyph, kind, seed)
    f = {
      detail: makeTexture(device, c.detail, { srgb: false, repeat: false, name: `tab-det-${weaponId}` }),
      glow: makeTexture(device, c.glow, { srgb: true, repeat: false, name: `tab-glow-${weaponId}` }),
    }
    faces.set(weaponId, f)
    return f
  }
  const R = rng(91)
  const meshes: pc.Mesh[] = []
  const S = ctx.tex.floor
  const tabs: Tab[] = [0, 1, 2, 3].map((i) => {
    const mesh = slabMesh(device, 13 + i * 7)
    meshes.push(mesh)
    const m = new pc.StandardMaterial()
    m.name = `tablet${i}`
    m.useMetalness = true
    m.metalness = 0
    const k = 0.42
    const off = new pc.Vec2(0.13 + i * 0.21, 0.3)
    m.diffuseMap = S.albedo
    m.diffuseMapTiling = new pc.Vec2(k, k)
    m.diffuseMapOffset = off
    m.diffuse = new pc.Color(0.78, 0.78, 0.8)
    if (S.normal) {
      m.normalMap = S.normal
      m.normalMapTiling = new pc.Vec2(k, k)
      m.normalMapOffset = off
      m.bumpiness = 0.8
    }
    m.gloss = 0.25
    m.diffuseDetailMapUv = 1
    m.diffuseDetailMode = pc.DETAILMODE_OVERLAY
    m.emissiveMapUv = 1
    m.emissive = new pc.Color(1, 1, 1)
    m.aoVertexColor = true
    m.aoVertexColorChannel = 'a'
    m.useFog = false
    m.update()
    const pivot = new pc.Entity(`tablet-pivot${i}`)
    root.addChild(pivot)
    const slab = new pc.Entity(`tablet${i}`)
    const mi = new pc.MeshInstance(mesh, m)
    mi.cull = false
    slab.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false })
    const placed = slab.render?.meshInstances[0]
    if (placed) placed.mask = ctx.masks.character
    pivot.addChild(slab)
    const tilt: [number, number, number] = [(R() - 0.5) * 4 - 6, (i - 1.5) * -5, (R() - 0.5) * 6]
    return { pivot, slab, mat: m, tilt, view: null, faceId: null, lift: 0, glow: 1, danger: 0, sink: 1, swap: 0, swapTo: null }
  })
  // A soft key light just for the slabs (character mask): the faces never sit in the arena's backlight.
  const key = new pc.Entity('tablet-key')
  key.addComponent('light', { type: 'omni', color: new pc.Color(1, 0.95, 0.88), intensity: 1.1, range: 2.5, castShadows: false, mask: 2 })
  root.addChild(key)
  key.setLocalPosition(0.2, 0.25, -0.1)
  let time = 0
  const local = new pc.Vec3()

  const applyFace = (t: Tab, id: string, seed: number) => {
    const f = faceFor(id, seed)
    t.faceId = id
    t.mat.diffuseDetailMap = f.detail
    t.mat.emissiveMap = f.glow
    t.mat.update()
  }

  return {
    update(rt: Runtime, dt: number) {
      time += dt
      const fc = ctx.cam
      const rect = rt.tabletRect
      root.enabled = !!rect && rect.w > 40 && rect.h > 30
      if (!rect || !root.enabled) return
      const state = rt.state
      const views = tabletViews(state, PLAYER_ID, rt.matchSlot ?? null)
      const me = getFighter(state, PLAYER_ID)
      // An attack is coming at you: any shot aimed at you, or a foe winding one up.
      let threat = false
      if (me && me.hp > 0 && state.phase === 'fight') {
        threat = state.projectiles.some((p) => p.targetId === PLAYER_ID)
        if (!threat) for (const f of state.fighters) if (f.id !== PLAYER_ID && getWindUp(state, f.id)?.tone === 'attack') threat = true
      }
      // Fit: each slab fills its column of the strip (CSS px → camera-local metres at DEPTH).
      const worldPerPx = (2 * DEPTH * Math.tan((fc.fovV * Math.PI) / 360)) / Math.max(1, fc.height)
      const colW = rect.w / 4
      // The DOM label (name, ≥ 13px) sits under each slab: keep its line free.
      const labelPx = Math.min(24, rect.h * 0.2)
      const pxH = Math.min((rect.h - labelPx) * 0.98, (colW * 0.86 * H) / W)
      const scale = (pxH * worldPerPx) / H
      const reduced = rt.reducedMotion
      for (let i = 0; i < 4; i++) {
        const t = tabs[i]
        const v = views[i]
        t.pivot.enabled = !!v
        if (!v) continue
        const seed = 13 + i * 7
        if (!t.faceId) applyFace(t, v.weaponId, seed)
        else if (wasRedealt(t.view ?? undefined, v) && t.swap === 0) {
          if (reduced) applyFace(t, v.weaponId, seed)
          else {
            t.swapTo = v.weaponId
            t.swap = 1e-4
          }
        } else if (t.swap === 0 && t.faceId !== v.weaponId) applyFace(t, v.weaponId, seed)
        t.view = v
        const cx = rect.x + colW * (i + 0.5)
        const cy = rect.y + rect.h - labelPx - pxH / 2
        screenToLocal(fc.width, fc.height, fc.fovV, cx, cy, DEPTH, local)
        t.pivot.setLocalPosition(local.x, local.y, local.z)
        t.pivot.setLocalScale(scale, scale, scale)
        const shieldReady = getWeapon(v.weaponId).use === 'shield' && v.block === null && v.ready
        const danger = threat && shieldReady ? 1 : 0
        const kk = Math.min(1, dt * 10)
        t.glow += (tabletGlow(v) - t.glow) * kk
        t.danger += (danger - t.danger) * kk
        t.lift += ((v.matched ? 1 : 0) - t.lift) * kk
        t.sink += ((v.ready ? 0 : 0.35) - t.sink) * Math.min(1, dt * 6)
        let swapSink = 0
        if (t.swap > 0) {
          t.swap += dt
          const s = t.swap / SWAP_S
          if (s >= 0.5 && t.swapTo) {
            applyFace(t, t.swapTo, seed)
            t.swapTo = null
          }
          swapSink = Math.sin(Math.min(1, s) * Math.PI)
          if (s >= 1) t.swap = 0
        }
        const bob = reduced ? 0 : Math.sin(time * 1.3 + i) * 0.003
        t.slab.setLocalPosition(0, t.lift * 0.05 - (t.sink + swapSink * 0.9) * H + bob, 0)
        t.slab.setLocalEulerAngles(t.tilt[0] - t.lift * 4, t.tilt[1], t.tilt[2])
        const pulse = t.danger > 0.01 ? (reduced ? 1 : 0.65 + 0.35 * Math.sin(time * 14)) : 1
        const e = t.mat.emissive
        e.set(lerp(1, DANGER[0] / VIOLET[0], t.danger), lerp(1, (DANGER[1] / VIOLET[1]) * 0.9, t.danger), lerp(1, DANGER[2] / VIOLET[2], t.danger), 1)
        t.mat.emissive = e
        t.mat.emissiveIntensity = 1.5 * t.glow * pulse * (1 + t.danger * 0.8)
        const d = v.dim ? 0.55 : 1
        t.mat.diffuse = new pc.Color(0.78 * d, 0.78 * d, 0.8 * d)
        t.mat.update()
      }
    },
    destroy() {
      root.destroy()
      faces.forEach((f) => {
        f.detail.destroy()
        f.glow.destroy()
      })
      faces.clear()
      for (const t of tabs) t.mat.destroy()
      for (const m of meshes) m.destroy()
    },
  }
}

/** CSS px on the canvas → camera-local point at `depth` metres in front of the eye. */
export function screenToLocal(width: number, height: number, fovV: number, sx: number, sy: number, depth: number, out: pc.Vec3): pc.Vec3 {
  const th = Math.tan((fovV * Math.PI) / 360)
  const aspect = width / Math.max(1, height)
  out.x = (sx / Math.max(1, width) - 0.5) * 2 * depth * th * aspect
  out.y = (0.5 - sy / Math.max(1, height)) * 2 * depth * th
  out.z = -depth
  return out
}
