// Ancient stone tablets: every fighter with a hand of cards has four slabs
// standing on the ground in front of them, carved face towards their owner —
// the glyph to draw (glowing violet, start dot + arrow) above the gold
// pictogram of the item it gives. Everyone else only sees the backs: plain
// weathered stone (the atlas' back cell), so nobody can read another hand.
//
// DISPLAY ONLY. They never take input: drawing works exactly as before and the
// DOM keeps the card list (labels, aria-labels, cooldown overlay). They are real
// world objects, so your glove and held item always draw in front of them.
//
// Your set: placed once per screen size (lib/.../tablet-layout.ts fitTablets)
// so that at the resting camera it fills the HUD's card strip (rt.tabletRect),
// then stays put in the world. Each frame the slabs' projected screen rects
// go to rt.tabletScreen so battle.tsx can keep the name labels under them.
//
// Cost: one skinned mesh per fighter (four rigid slabs = four bones), one
// material with that fighter's face atlas — one draw call per set. A cell is
// re-baked only when its card changes; per-slot glow lives in vertex colours,
// rewritten only when a slot's look changes (never per frame).
//
// State → look (lib/games/doodle-duel/tablet-state.ts): dim on cooldown /
// stun / dealing, blaze when your drawing matches, sink-and-rise on re-deal,
// red-orange pulse on a usable shield card while an attack is coming at you,
// and a knocked-out fighter's slabs crumble into the ground.
//
// Look: rune stones (./runes.ts, ./faces.ts) — arched crown, dark granite of
// their own (bakeStoneMaps, never the arena floor), a glowing rune ribbon on
// both faces, a faint violet pool of light at each foot and, on your set, a
// few motes drifting up (none with reduced motion).
//
// Ground: each set stands on its owner's rune mat (./mat.ts; size from
// lib/.../tablet-mat.ts) — the strip of ground they can side-step across, so
// the stones always stay on it — with a soft contact shadow at every foot.
// Your stones swing round as you look about; your mat lies square to the arena
// in a duel and swings with the stones in a party circle (where you turn to aim).

import * as pc from 'playcanvas'
import { Fighter, GameState, anchorOf, dodgeBound, facingOf } from '@/lib/games/doodle-duel/engine'
import { matSize, setHalfWidth } from '@/lib/games/doodle-duel/tablet-mat'
import { getWindUp } from '@/lib/games/doodle-duel/telegraph'
import { FOLLOW_DEAD, OTHER_DEPTH, OTHER_HEIGHT, TabletFit, YawFollow, fallbackFit, fitTablets, followYaw, seesFace, yawOf } from '@/lib/games/doodle-duel/tablet-layout'
import { TabletView, tabletGlow, tabletViews, wasRedealt } from '@/lib/games/doodle-duel/tablet-state'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { DEFAULT_PITCH } from '@/lib/games/doodle-duel/camera-model'
import { PLAYER_ID, Runtime } from '../../scene/runtime'
import { makeTexture } from '../assets'
import { MeshBuilder, clamp, lerp, rng } from '../geo'
import type { PcContext, SceneLayer } from '../types'
import { ATLAS_CELLS, BACK_CELL, CH, CW, FaceAtlas, bakeBack, bakeFace, bakeStoneMaps, createFaceAtlas } from './faces'
import { MatView, createMatKit } from './mat'
import { archTop } from './runes'

/** Slab size in mesh units (front face W × H, base at y = 0). */
const W = 0.3
const H = W * (CH / CW)
const T = 0.08
/** Mesh-space pivots of the four slabs (bones move them anywhere at runtime). */
const PIVOT_GAP = 0.36
/** Peak emissive; per-slot glow is a vertex-colour fraction of it. */
const GLOW_MAX = 3.6
const SWAP_S = 0.5
const MAX_SETS = 8
/** How deep the slabs are bedded in the ground (fraction of their height). */
const BED = 0.04
const DANGER_RGB: [number, number, number] = [1, 0.42, 0.16]
/** Everyone else's slabs: lateral offsets in mesh units (an even row). */
const OTHER_XS = [0, 1, 2, 3].map((i) => (i - 1.5) * PIVOT_GAP * 1.12)
const INSET = 0.012

interface SlabRange {
  from: number
  to: number
}

/** Four slabs, each rigidly bound to its own bone; uv1 = the fighter's face atlas. */
function rackMesh(device: pc.GraphicsDevice, seed: number): { mesh: pc.Mesh; colors: Float32Array; ranges: SlabRange[]; tris: number } {
  const mb = new MeshBuilder()
  const ranges: SlabRange[] = []
  const cellU = (cell: number, u: number) => (cell + INSET + u * (1 - 2 * INSET)) / ATLAS_CELLS
  const back = (u: number, v: number): [number, number] => [cellU(BACK_CELL, u), v]
  for (let i = 0; i < 4; i++) {
    const R = rng(seed * 31 + i * 7 + 13)
    const ph = R() * 6
    const chip = R() * 6
    // Rune stone: hewn sides tapering towards a blunt crown, a few chips off the top.
    const widthAt = (v: number) => W * (1 - 0.14 * v + 0.025 * Math.sin(v * 5.5 + ph))
    const topY = (u: number) => H * archTop(u) - 0.012 * Math.max(0, Math.sin(u * 9 + chip)) ** 6 - 0.006 * Math.max(0, Math.sin(u * 17 + ph)) ** 8
    const bump = (x: number, y: number) => 0.003 * Math.sin(x * 41 + ph) * Math.sin(y * 23 + chip) + 0.0018 * Math.sin(y * 71 + x * 13)
    const from = mb.vcount
    mb.bone = { i: [i, 0, 0, 0], w: [1, 0, 0, 0] }
    mb.setTransform([(i - 1.5) * PIVOT_GAP, 0, 0])
    // Back (−z): plain stone.
    mb.grid(
      4,
      6,
      (u, v) => {
        const y = v * topY(1 - u)
        const x = (0.5 - u) * widthAt(y / H)
        return [x, y, -T / 2 - bump(-x, y) * 0.6]
      },
      { us: W, vs: H, palFn: (u, v) => back(1 - u, 1 - v) }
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
    // Rim (sides + broken top): stone, from a plain strip of the back cell (clear of its runes).
    mb.grid(
      30,
      2,
      (s, w) => {
        const [x, y] = sil(s)
        return [x, y, lerp(T / 2, -T / 2, w)]
      },
      { us: 1.4, vs: T, palFn: (s, w) => back(0.12 + w * 0.05, 0.1 + s * 0.8) }
    )
    // Face (+z): the card's cell.
    mb.grid(
      10,
      16,
      (u, v) => {
        const y = v * topY(u)
        const x = (u - 0.5) * widthAt(y / H)
        return [x, y, T / 2 + bump(x, y)]
      },
      { us: W, vs: H, palFn: (u, v) => [cellU(i, u), 1 - (v * topY(u)) / H] }
    )
    // Each slab samples its own patch of the stone texture.
    for (let k = from; k < mb.vcount; k++) {
      mb.uv[k * 2] = mb.uv[k * 2] * 1.4 + 0.13 + i * 0.29
      mb.uv[k * 2 + 1] = mb.uv[k * 2 + 1] * 1.4 + 0.3
    }
    // AO: darker where it meets the ground.
    mb.shade(from, (p) => [1, 1, 1, lerp(0.55, 1, clamp(p[1] / 0.12))])
    ranges.push({ from, to: mb.vcount })
  }
  const built = mb.build(device, { tangents: true })
  const ibp = [0, 1, 2, 3].map((i) => new pc.Mat4().setTranslate(-(i - 1.5) * PIVOT_GAP, 0, 0))
  built.mesh.skin = new pc.Skin(device, ibp, ['tb0', 'tb1', 'tb2', 'tb3'])
  return { mesh: built.mesh, colors: new Float32Array(mb.c), ranges, tris: built.tris }
}

interface Slot {
  bone: pc.Entity
  tilt: [number, number, number]
  view: TabletView | null
  /** Weapon baked into this slot's cell (null = not yet). */
  baked: string | null
  lift: number
  sink: number
  swap: number
  swapTo: string | null
  /** Last vertex-colour look written: glow + 10 when danger-tinted (−1 = none). */
  look: number
}

interface Rack {
  fighterId: string | null
  root: pc.Entity
  body: pc.Entity
  mesh: pc.Mesh
  colors: Float32Array
  ranges: SlabRange[]
  mat: pc.StandardMaterial
  atlas: FaceAtlas
  detail: pc.Texture
  glow: pc.Texture
  slots: Slot[]
  /** Knocked out: 0 → 1 as the slabs crumble away. */
  out: number
  seed: number
  /** The owner's rune mat under the set. */
  rug: MatView
}

export function createTabletsLayer(ctx: PcContext): SceneLayer {
  const { device } = ctx
  const root = new pc.Entity('tablets')
  ctx.world.addChild(root)
  // The stones' own granite (one pair of maps for every set).
  const stoneMaps = bakeStoneMaps()
  const stoneAlbedo = makeTexture(device, stoneMaps.albedo, { srgb: true, name: 'tab-stone' })
  const stoneNormal = makeTexture(device, stoneMaps.normal, { srgb: false, name: 'tab-stone-n' })
  const matKit = createMatKit(ctx)
  const racks: Rack[] = []
  const byFighter = new Map<string, Rack>()

  const makeRack = (seed: number, mine: boolean): Rack => {
    const { mesh, colors, ranges, tris } = rackMesh(device, seed)
    ctx.stats.tris += tris
    const atlas = createFaceAtlas(mine ? 1 : 0.5)
    bakeBack(atlas, 7 + seed * 11)
    const detail = makeTexture(device, atlas.detail, { srgb: false, repeat: false, name: `tab-det-${seed}` })
    const glow = makeTexture(device, atlas.glow, { srgb: true, repeat: false, name: `tab-glow-${seed}` })
    const m = new pc.StandardMaterial()
    m.name = `tablets${seed}`
    m.useMetalness = true
    m.metalness = 0
    m.diffuseMap = stoneAlbedo
    m.diffuse = new pc.Color(0.82, 0.83, 0.86)
    m.normalMap = stoneNormal
    m.bumpiness = 1
    m.gloss = 0.3
    m.diffuseDetailMap = detail
    m.diffuseDetailMapUv = 1
    m.diffuseDetailMode = pc.DETAILMODE_OVERLAY
    m.emissiveMap = glow
    m.emissiveMapUv = 1
    m.emissive = new pc.Color(1, 1, 1)
    m.emissiveIntensity = GLOW_MAX
    m.emissiveVertexColor = true
    m.aoVertexColor = true
    m.aoVertexColorChannel = 'a'
    m.update()
    const rackRoot = new pc.Entity(`tablet-set${seed}`)
    root.addChild(rackRoot)
    const body = new pc.Entity('tablet-slabs')
    rackRoot.addChild(body)
    const R = rng(91 + seed)
    const slots: Slot[] = [0, 1, 2, 3].map((i) => {
      const bone = new pc.Entity(`tb${i}`)
      body.addChild(bone)
      bone.setLocalPosition((i - 1.5) * PIVOT_GAP, 0, 0)
      const tilt: [number, number, number] = [-9 + (R() - 0.5) * 4, (i - 1.5) * -6, (R() - 0.5) * 5]
      return { bone, tilt, view: null, baked: null, lift: 0, sink: 1, swap: 0, swapTo: null, look: -1 }
    })
    const mi = new pc.MeshInstance(mesh, m, body)
    mi.cull = false
    const si = new pc.SkinInstance(mesh.skin as pc.Skin)
    si.resolve(body, body)
    mi.skinInstance = si
    body.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false })
    const placed = body.render?.meshInstances ?? []
    for (const x of placed) x.mask = ctx.masks.character
    const rug = new MatView(ctx, root, matKit)
    rug.entity.enabled = false
    return { fighterId: null, root: rackRoot, body, mesh, colors, ranges, mat: m, atlas, detail, glow, slots, out: 0, seed, rug }
  }

  /** Vertex colours of one slot: rgb = glow fraction (+ danger tint), alpha (AO) untouched. */
  const writeLook = (r: Rack, i: number, g: number, danger: boolean) => {
    const { from, to } = r.ranges[i]
    const c = r.colors
    const k = clamp(g / 2.4)
    const cr = danger ? Math.min(1, k * 1.6) * DANGER_RGB[0] : k
    const cg = danger ? Math.min(1, k * 1.6) * DANGER_RGB[1] : k
    const cb = danger ? Math.min(1, k * 1.6) * DANGER_RGB[2] : k
    for (let v = from; v < to; v++) {
      c[v * 4] = cr
      c[v * 4 + 1] = cg
      c[v * 4 + 2] = cb
    }
  }

  const bake = (r: Rack, i: number, weaponId: string) => {
    bakeFace(r.atlas, i, weaponId, getWeapon(weaponId).glyph, 13 + i * 7 + r.seed * 3)
    r.slots[i].baked = weaponId
    r.glow.upload()
    r.detail.upload()
  }

  let fitKey = ''
  let fit: TabletFit | null = null
  const yawQ = new pc.Quat()
  const UP = new pc.Vec3(0, 1, 0)
  const tmp = new pc.Vec3()
  const tmp2 = new pc.Vec3()
  const dust: { color: [number, number, number]; count: number; speed: number; life: number; size: number; cell: 'dot' } = { color: [0.5, 0.46, 0.4], count: 18, speed: 1.2, life: 0.9, size: 0.06, cell: 'dot' }
  let time = 0
  const rects: ScreenRect[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, w: 0, h: 0 }))

  const myYaw: YawFollow = { yaw: 0, moving: false }
  let myYawSet = false
  const placeRack = (r: Rack, f: Fighter, mine: boolean, rt: Runtime, dt: number) => {
    // Everyone else's set: along their facing (how their body is drawn). Yours:
    // along your facing too, swinging round you once you turn well away (aiming in a party).
    const seatYaw = yawOf(facingOf(f))
    let yawR = seatYaw
    if (mine) {
      if (!myYawSet) {
        myYaw.yaw = yawR
        myYawSet = true
      }
      followYaw(myYaw, rt.cam.yaw, FOLLOW_DEAD, rt.reducedMotion ? 1 : dt * 4)
      yawR = myYaw.yaw
    }
    const fx = -Math.sin(yawR)
    const fz = -Math.cos(yawR)
    const depth = mine && fit ? fit.depth : OTHER_DEPTH
    const h = mine && fit ? fit.height : OTHER_HEIGHT
    const s = h / H
    r.root.setPosition(f.body.x + fx * depth, -h * BED, f.body.z + fz * depth)
    // Slabs face their owner: local +z = −facing.
    yawQ.setFromAxisAngle(UP, (yawR * 180) / Math.PI)
    r.root.setRotation(yawQ)
    r.root.setLocalScale(s, s, s)
    // The mat: the owner's side-step strip, centred on their step line. In a duel it lies square
    // to the arena (your stones still swing a little as you look round); in a party circle you
    // turn right round to aim, so there it swings with your stones.
    const setHalf = mine && fit ? setHalfWidth(fit.xs, W * s) : setHalfWidth(OTHER_XS.map((k) => k * s), W * s)
    const a = anchorOf(f)
    const matYaw = rt.state.circle ? yawR : seatYaw
    r.rug.place(matSize(dodgeBound(f), setHalf, depth), a.x, a.z, (matYaw * 180) / Math.PI)
    const reduced = rt.reducedMotion
    for (let i = 0; i < 4; i++) {
      const sl = r.slots[i]
      // Your slabs line up with the strip's columns; everyone else's in an even row.
      const x = mine && fit ? fit.xs[i] / s : OTHER_XS[i]
      const arc = (i - 1.5) ** 2 * 0.035
      const sinkY = (sl.sink + Math.sin(Math.min(1, sl.swap / SWAP_S) * Math.PI) * (sl.swap > 0 ? 0.9 : 0) + r.out * 1.1) * H
      sl.bone.setLocalPosition(x, sl.lift * 0.06 - sinkY, arc)
      sl.bone.setLocalEulerAngles(sl.tilt[0] - sl.lift * 5 + r.out * 18 * (i % 2 ? 1 : -1), sl.tilt[1], sl.tilt[2] + r.out * 10 * (i - 1.5))
    }
  }

  return {
    update(rt: Runtime, dt: number) {
      time += dt
      const state: GameState = rt.state
      const fc = ctx.cam
      // Fit your set to the HUD strip (only when the screen or the strip changes; 8px steps ignore the strip's shake).
      const rect = rt.tabletRect
      const key = `${fc.width}x${fc.height}|${fc.fovV.toFixed(2)}|${rt.cam.pos.y}|${rect ? [rect.x, rect.y, rect.w, rect.h].map((v) => Math.round(v / 8)).join(',') : '-'}`
      if (key !== fitKey) {
        fitKey = key
        // A little room under the slabs for the match / fusion badges (no name labels any more).
        const labelPx = rect ? Math.min(12, rect.h * 0.1) : 10
        fit = rect && rect.w > 40 && rect.h > 30 ? fitTablets(rect, fc.width, fc.height, fc.fovV, DEFAULT_PITCH, rt.cam.pos.y, W / H, labelPx) : fallbackFit(fc.width, fc.height, fc.fovV, DEFAULT_PITCH, rt.cam.pos.y, W / H)
      }
      // An attack is coming at you: any shot aimed at you, or a foe winding one up.
      const me = state.fighters.find((f) => f.id === PLAYER_ID)
      let threat = false
      if (me && me.hp > 0 && state.phase === 'fight') {
        threat = state.projectiles.some((p) => p.targetId === PLAYER_ID)
        if (!threat) for (const f of state.fighters) if (f.id !== PLAYER_ID && getWindUp(state, f.id)?.tone === 'attack') threat = true
      }
      // Assign a set to every fighter holding cards (reuse by id).
      for (const r of racks) if (r.fighterId && !state.fighters.some((f) => f.id === r.fighterId && holdsTablets(f, rt))) {
        byFighter.delete(r.fighterId)
        r.fighterId = null
        r.root.enabled = false
        r.rug.entity.enabled = false
      }
      for (const f of state.fighters) {
        if (!holdsTablets(f, rt) || byFighter.has(f.id)) continue
        const mine = f.id === PLAYER_ID
        let r = racks.find((x) => !x.fighterId && (x.atlas.scale === 1) === mine)
        if (!r && racks.length < MAX_SETS) {
          r = makeRack(racks.length, mine)
          racks.push(r)
        }
        if (!r) continue
        r.fighterId = f.id
        r.out = 0
        for (const sl of r.slots) {
          sl.view = null
          sl.baked = null
          sl.look = -1
          sl.sink = 1
          sl.swap = 0
          sl.swapTo = null
        }
        byFighter.set(f.id, r)
      }
      const reduced = rt.reducedMotion
      const kk = Math.min(1, dt * 10)
      const screen = (rt.tabletScreen ??= [null, null, null, null])
      for (let i = 0; i < 4; i++) screen[i] = null
      for (const f of state.fighters) {
        const r = byFighter.get(f.id)
        if (!r) continue
        const mine = f.id === PLAYER_ID
        const ko = f.hp <= 0 || (f.outAt ?? null) !== null
        if (ko && r.out === 0) {
          ctx.solid.burst({ x: r.root.getPosition().x, y: 0.15, z: r.root.getPosition().z }, dust)
        }
        r.out = ko ? (reduced ? 1 : Math.min(1, r.out + dt * 0.8)) : 0
        // Never show another hand's faces: hide a set whose face side we're on (can't happen from a seat, but be sure).
        const face = facingOf(f)
        const rp = r.root.getPosition()
        const hidden = r.out >= 1 || (!mine && seesFace(fc.pos, rp, { x: -face.x, z: -face.z }))
        r.root.enabled = !hidden
        r.rug.entity.enabled = !hidden
        if (hidden) continue
        const views = tabletViews(state, f.id, mine ? (rt.matchSlot ?? null) : null)
        let dirty = false
        for (let i = 0; i < 4; i++) {
          const sl = r.slots[i]
          const v = views[i]
          if (!v) continue
          if (!sl.baked) bake(r, i, v.weaponId)
          else if (wasRedealt(sl.view ?? undefined, v) && sl.swap === 0) {
            if (reduced) bake(r, i, v.weaponId)
            else {
              sl.swapTo = v.weaponId
              sl.swap = 1e-4
            }
          } else if (sl.swap === 0 && sl.baked !== v.weaponId) bake(r, i, v.weaponId)
          sl.view = v
          if (sl.swap > 0) {
            sl.swap += dt
            if (sl.swap >= SWAP_S * 0.5 && sl.swapTo) {
              bake(r, i, sl.swapTo)
              sl.swapTo = null
            }
            if (sl.swap >= SWAP_S) sl.swap = 0
          }
          sl.lift += ((v.matched ? 1 : 0) - sl.lift) * kk
          sl.sink += ((v.ready ? 0 : 0.35) - sl.sink) * Math.min(1, dt * 6)
          const shieldReady = mine && threat && getWeapon(v.weaponId).use === 'shield' && v.block === null && v.ready
          const g = ko ? 0.1 : tabletGlow(v)
          const look = g + (shieldReady ? 10 : 0)
          if (look !== sl.look) {
            sl.look = look
            writeLook(r, i, g, shieldReady)
            dirty = true
          }
        }
        if (dirty) {
          r.mesh.setColors(r.colors)
          r.mesh.update(pc.PRIMITIVE_TRIANGLES, false)
        }
        placeRack(r, f, mine, rt, dt)
        // A faint violet pool of light at each stone's foot; motes drifting up from yours.
        const sc = r.root.getLocalScale().x
        const wM = W * sc
        const pool = (1 - r.out) * (mine ? 0.26 : 0.18)
        // the set's own axes on the ground (right, ahead of the stones)
        const yawNow = (r.root.getEulerAngles().y * Math.PI) / 180
        const rx = Math.cos(yawNow)
        const rz = -Math.sin(yawNow)
        for (let i = 0; i < 4; i++) {
          const fp = r.slots[i].bone.getPosition()
          // Soft contact shadow where the stone meets the mat, then a faint violet pool.
          if (r.out < 1) ctx.solid.quadAxes(fp.x, 0.026, fp.z, rx * wM * 0.62, 0, rz * wM * 0.62, -rz * wM * 0.3, 0, rx * wM * 0.3, 'dot', 0.02, 0.015, 0.04)
          ctx.fx.quadAxes(fp.x, 0.03, fp.z, wM * 0.95, 0, 0, 0, 0, wM * 0.55, 'dot', 0.55 * pool, 0.4 * pool, 1.1 * pool)
          if (!mine || reduced || r.out > 0) continue
          for (let k = 0; k < 2; k++) {
            const ph = (time * 0.22 + k * 0.5 + i * 0.37) % 1
            const a = Math.sin(ph * Math.PI) * 0.9
            const mx = fp.x + Math.sin(time * 0.9 + i * 2 + k * 3) * wM * 0.45
            const mz = fp.z + Math.cos(time * 0.7 + i + k) * wM * 0.15
            ctx.fx.quad(mx, ph * H * sc * 1.15, mz, wM * 0.05, wM * 0.05, 'dot', 0.9 * a, 0.7 * a, 2 * a)
          }
        }
        if (!mine) continue
        // Danger pulse (FX, no material work) and the labels' screen rects.
        const s = r.root.getLocalScale().x
        for (let i = 0; i < 4; i++) {
          const sl = r.slots[i]
          const v = sl.view
          if (!v) continue
          const base = sl.bone.getPosition()
          tmp.copy(base)
          const hM = H * s
          if (threat && sl.look >= 10) {
            const pulse = reduced ? 1 : 0.65 + 0.35 * Math.sin(time * 14)
            ctx.fx.quad(base.x, base.y + hM * 0.55, base.z, hM * 1.1, hM * 1.3, 'dot', DANGER_RGB[0] * pulse, DANGER_RGB[1] * pulse, DANGER_RGB[2] * pulse)
          }
          // Label line: under the slab's foot on the ground, up to its (sunk / lifted) top.
          tmp.y = 0
          tmp2.set(base.x, Math.max(0.02, base.y + hM), base.z)
          screen[i] = project(fc, tmp, tmp2, W * s, rects[i])
        }
      }
    },
    destroy() {
      root.destroy()
      stoneAlbedo.destroy()
      stoneNormal.destroy()
      matKit.destroy()
      for (const r of racks) {
        r.mat.destroy()
        r.mesh.destroy()
        r.detail.destroy()
        r.glow.destroy()
      }
      racks.length = 0
      byFighter.clear()
    },
  }
}

const rel = new pc.Vec3()

/** Who gets a set: anyone holding cards — except practice scarecrows, which never draw. */
function holdsTablets(f: Fighter, rt: Runtime): boolean {
  return f.cards.length > 0 && !(f.isBot && f.id !== PLAYER_ID && rt.look === 'dummy')
}

interface ScreenRect {
  x: number
  y: number
  w: number
  h: number
}

/** Screen rect (CSS px) of a slab standing from `bottom` to `top`, `width` m wide; null when off-screen / behind. */
function project(fc: PcContext['cam'], bottom: pc.Vec3, top: pc.Vec3, width: number, out: ScreenRect): ScreenRect | null {
  const tanV = Math.tan((fc.fovV * Math.PI) / 360)
  const toScreen = (p: pc.Vec3): [number, number, number] | null => {
    rel.sub2(p, fc.pos)
    const z = rel.dot(fc.forward)
    if (z < 0.05) return null
    const x = rel.dot(fc.right) / (z * tanV * fc.aspect)
    const y = rel.dot(fc.up) / (z * tanV)
    return [((x + 1) / 2) * fc.width, ((1 - y) / 2) * fc.height, z]
  }
  const b = toScreen(bottom)
  const t = toScreen(top)
  if (!b || !t) return null
  const wPx = (width / (b[2] * tanV * fc.aspect)) * (fc.width / 2)
  const r = out
  r.x = b[0] - wPx / 2
  r.y = Math.min(t[1], b[1])
  r.w = wPx
  r.h = Math.abs(b[1] - t[1])
  return r
}
