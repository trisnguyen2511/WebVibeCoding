// Everything thrown, summoned or fired — the PlayCanvas port of
// scene/projectiles.tsx, with generic stand-in models: projectiles (spin,
// near-camera shrink, glow + dark halo, ground dot, trail), web strands from
// the wrist, creatures with an HP bar, laser beams, the gift box, and the red
// rings where incoming shots will cross your shield plane.
//
// TODO(phase 2, weapons): real flying models per weapon (FLY_SCALE /
// variant="flying" / laneWidth for ground waves / spark split shots), the
// creature models (hornets, lucky cat, moon rabbit, Santa, paper dragon),
// portal rings and the boomerang arc.

import * as pc from 'playcanvas'
import { flyingShadow, nearCameraScale, readabilityFor } from '@/lib/games/doodle-duel/arena-readability'
import { predictCrossing } from '@/lib/games/doodle-duel/bot'
import { worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { activeShield, enemyOf, getFighter, predictCrossingAt, shieldPlaneFor } from '@/lib/games/doodle-duel/engine'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { WEAPON_COLOR } from '@/lib/games/doodle-duel/weapon-colors'
import { WEB_STRAND, strandOpacity, strandPoints } from '@/lib/games/doodle-duel/web-shooter-fx'
import type { Vec3 } from '@/lib/games/doodle-duel/vec'
import { PLAYER_ID, Runtime } from '../../scene/runtime'
import { MeshBuilder, pinMesh } from '../geo'
import { Instanced } from '../instanced'
import { makeTexture } from '../assets'
import { PAL, softSpotCanvas } from '../mats'
import type { PcContext, SceneLayer } from '../types'
import { linearTint } from './stand-ins'

const TRAIL = 12
const SPINNING = new Set(['flip-flop', 'durian', 'chicken', 'dart', 'mam-tom'])
const SPIN_FLAT = new Set(['non-la'])
const FLY_SCALE: Record<string, number> = { 'thunder-hammer': 1, claws: 1.4, 'water-gun': 1.2, 'paper-dragon': 1.4, bow: 2, hornets: 0.8, 'mam-tom': 2.6 }
const STRAND_SLOTS = 4
const MAX_RINGS = 6

interface ProjView {
  entity: pc.Entity
  spin: pc.Entity
  weaponId: string
  rgb: [number, number, number]
  history: pc.Vec3[]
  seen: boolean
  spinX: number
  spinZ: number
}

interface CreatureView {
  entity: pc.Entity
  seen: boolean
}

interface StrandSlot {
  id: number
  ownerId: string
  born: number
  end: Vec3
  seen: boolean
}

function renderChild(parent: pc.Entity, name: string, mesh: pc.Mesh, material: pc.Material, mask: number, shadows = true): pc.Entity {
  const e = new pc.Entity(name)
  const mi = new pc.MeshInstance(mesh, material)
  e.addComponent('render', { meshInstances: [mi], castShadows: shadows, receiveShadows: false })
  const placed = e.render?.meshInstances[0]
  if (placed) placed.mask = mask
  parent.addChild(e)
  return e
}

export function createProjectilesLayer(ctx: PcContext): SceneLayer {
  const { device } = ctx
  const mask = ctx.masks.character
  const root = new pc.Entity('projectiles')
  ctx.world.addChild(root)
  const look = readabilityFor(ctx.arena)
  const projs = new Map<number, ProjView>()
  const creatures = new Map<number, CreatureView>()
  const strands: StrandSlot[] = Array.from({ length: STRAND_SLOTS }, () => ({ id: -1, ownerId: '', born: 0, end: { x: 0, y: 0, z: 0 }, seen: false }))
  const strandPts: Vec3[] = []
  // Dark ground dots (light floors): one instanced plane, uniform opacity.
  const dotTex = makeTexture(device, softSpotCanvas(), { repeat: false, name: 'shadow-dot' })
  const dotMat = new pc.StandardMaterial()
  dotMat.diffuse = new pc.Color(0, 0, 0)
  dotMat.useLighting = false
  dotMat.opacityMap = dotTex
  dotMat.opacityMapChannel = 'r'
  dotMat.opacity = 0.5
  dotMat.blendType = pc.BLEND_NORMAL
  dotMat.depthWrite = false
  dotMat.update()
  const planeB = new MeshBuilder()
  planeB.plane(1, 1, 1, 1)
  const planeMesh = pinMesh(planeB.build(device).mesh)
  const dots = new Instanced(device, root, planeMesh, dotMat, 24, { name: 'ground-dots' })
  // Gift box.
  const R = DUEL_CONFIG.gifts.radius
  const gs = R * 0.9
  const gb = new MeshBuilder()
  gb.pal = PAL.item
  gb.color = linearTint('#DC2626')
  gb.box(gs, gs * 0.8, gs)
  gb.color = linearTint('#B91C1C')
  gb.setTransform([0, gs * 0.45, 0])
  gb.box(gs * 1.08, gs * 0.18, gs * 1.08)
  gb.pal = PAL.itemGlow
  gb.color = linearTint('#FDE047')
  for (const ry of [0, 90]) {
    gb.setTransform([0, 0, 0], [0, ry, 0])
    gb.box(gs * 1.1, gs * 0.96, gs * 0.16)
  }
  for (const k of [-1, 1]) {
    gb.setTransform([k * gs * 0.18, gs * 0.66, 0], [0, 0, k * 40], [1, 1, 0.35])
    gb.sphere(gs * 0.16, { seg: 10, rings: 6 })
  }
  const giftMesh = pinMesh(gb.build(device).mesh)
  const gift = new pc.Entity('gift')
  root.addChild(gift)
  const giftBox = renderChild(gift, 'gift-box', giftMesh, ctx.items.material, mask)
  const giftLight = new pc.Entity('gift-light')
  giftLight.addComponent('light', { type: 'omni', color: new pc.Color(1, 0.88, 0.28), intensity: 1.2, range: 2.2, castShadows: false })
  gift.addChild(giftLight)
  gift.enabled = false
  let t = 0
  const tmpA = new pc.Vec3()

  const projView = (id: number, weaponId: string): ProjView => {
    const entity = new pc.Entity(`proj-${id}`)
    root.addChild(entity)
    const spin = new pc.Entity('spin')
    entity.addChild(spin)
    const s = FLY_SCALE[weaponId] ?? 2.2
    spin.setLocalScale(s, s, s)
    renderChild(spin, 'model', ctx.items.mesh(weaponId), ctx.items.material, mask)
    const c = linearTint(WEAPON_COLOR[weaponId] ?? '#A78BFA')
    return { entity, spin, weaponId, rgb: [c[0] * 2.2, c[1] * 2.2, c[2] * 2.2], history: [], seen: true, spinX: 0, spinZ: 0 }
  }

  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const state = rt.state
      const fx = ctx.fx
      const cp = rt.cam.pos
      const still = rt.reducedMotion
      dots.begin()
      projs.forEach((v) => (v.seen = false))
      for (const p of state.projectiles) {
        let v = projs.get(p.id)
        if (!v) {
          v = projView(p.id, p.weaponId)
          projs.set(p.id, v)
        }
        v.seen = true
        const incoming = p.targetId === PLAYER_ID
        const e = v.entity
        e.setPosition(p.pos.x, p.pos.y, p.pos.z)
        if (p.kind === 'ground') e.setEulerAngles(0, 0, 0)
        else {
          tmpA.set(p.pos.x - p.vel.x, p.pos.y - p.vel.y, p.pos.z - p.vel.z)
          // PlayCanvas lookAt points −z at the target: the model's front (−z) faces where it flies.
          if (tmpA.distance(e.getPosition()) > 1e-6) e.lookAt(2 * p.pos.x - tmpA.x, 2 * p.pos.y - tmpA.y, 2 * p.pos.z - tmpA.z)
        }
        if (SPINNING.has(p.weaponId)) v.spinX -= dt * 14 * (180 / Math.PI)
        if (SPIN_FLAT.has(p.weaponId)) v.spinZ += dt * 20 * (180 / Math.PI)
        v.spin.setLocalEulerAngles(v.spinX, 0, v.spinZ)
        const approaching = p.vel.x * (cp.x - p.pos.x) + p.vel.y * (cp.y - p.pos.y) + p.vel.z * (cp.z - p.pos.z) > 0
        const fit = nearCameraScale(worldToScreen(rt.cam, p.pos).depth, approaching)
        e.setLocalScale(Math.max(0.001, fit), Math.max(0.001, fit), Math.max(0.001, fit))
        e.enabled = fit > 0.01
        const camD = Math.hypot(p.pos.x - cp.x, p.pos.y - cp.y, p.pos.z - cp.z)
        const nearK = Math.max(0, Math.min(1, (camD - 0.9) / 1.6))
        const air = p.kind !== 'ground'
        const big = incoming ? 1 : 0.75
        const [r, g, b] = v.rgb
        if (air && nearK > 0) {
          const ga = look.projectileGlow * (incoming ? 0.6 : 0.4) * 0.7 * nearK
          fx.quad(p.pos.x, p.pos.y, p.pos.z, 0.21 * big, 0.21 * big, 'dot', r * ga, g * ga, b * ga)
        }
        if (air) {
          const sh = flyingShadow(p.pos.y)
          const sz = sh.scale * big
          if (look.groundDot === 'glow') {
            const k = sh.opacity * 0.8 * 0.38
            fx.quadAxes(p.pos.x, 0.03, p.pos.z, sz / 2, 0, 0, 0, 0, sz / 2, 'dot', r * k, g * k, b * k)
          } else dots.add(tmpA.set(p.pos.x, 0.03, p.pos.z), pc.Quat.IDENTITY, new pc.Vec3(sz, 1, sz))
        }
        // Trail: recycled points, thinner close up, none right in front of your eyes.
        const h = v.history
        const head = h.length >= TRAIL ? (h.pop() as pc.Vec3) : new pc.Vec3()
        h.unshift(head.set(p.pos.x, p.pos.y, p.pos.z))
        if (air) {
          const ta = incoming ? 0.75 : 0.55
          for (let i = 0; i < h.length; i++) {
            const q = h[i]
            const d = Math.hypot(q.x - cp.x, q.y - cp.y, q.z - cp.z)
            const near = Math.max(0, Math.min(1, (d - 1.2) / 2))
            const sz = (1 - i / TRAIL) * (incoming ? 0.1 : 0.08) * near
            if (sz > 0.002) fx.quad(q.x, q.y, q.z, sz, sz, 'dot', r * ta, g * ta, b * ta)
          }
        }
      }
      projs.forEach((v, id) => {
        if (!v.seen) {
          v.entity.destroy()
          projs.delete(id)
        }
      })
      dots.end()
      // Web strands (pool): from your wrist device (or the shooter's hand) to the blob.
      const now = performance.now()
      for (const sl of strands) sl.seen = false
      for (const p of state.projectiles) {
        if (p.weaponId !== 'web-shooter') continue
        let sl = strands.find((x) => x.id === p.id)
        if (!sl) {
          sl = strands.find((x) => x.id < 0) ?? strands.reduce((o, x) => (x.born < o.born ? x : o))
          sl.id = p.id
          sl.ownerId = p.ownerId
          sl.born = now
        }
        sl.seen = true
        sl.end.x = p.pos.x
        sl.end.y = p.pos.y
        sl.end.z = p.pos.z
      }
      for (const sl of strands) {
        if (sl.id < 0) continue
        const age = now - sl.born
        const alpha = sl.seen ? Math.max(0.6, strandOpacity(age)) : strandOpacity(age)
        const owner = getFighter(state, sl.ownerId)
        const from = sl.ownerId === PLAYER_ID && rt.wristOk ? rt.wrist : owner?.hand
        if (!from || alpha <= 0) {
          if (!sl.seen) sl.id = -1
          continue
        }
        const pts = strandPoints(from, sl.end, age, strandPts)
        const seg = WEB_STRAND.points - 1
        const a = 0.9 * alpha * 1.6
        for (let i = 0; i < seg; i++) {
          const rad = WEB_STRAND.radiusNear + (WEB_STRAND.radiusFar - WEB_STRAND.radiusNear) * (i / (seg - 1))
          fx.segment(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z, rad * 1.6, a, a, a * 1.06)
        }
      }
      // Creatures: generic winged stand-in + HP bar.
      creatures.forEach((c) => (c.seen = false))
      for (const c of state.creatures) {
        let v = creatures.get(c.id)
        const mine = c.ownerId === PLAYER_ID
        if (!v) {
          const entity = new pc.Entity(`creature-${c.id}`)
          root.addChild(entity)
          const m = renderChild(entity, 'model', ctx.items.mesh(c.weaponId), ctx.items.material, mask)
          const s = mine ? 1.6 : 3.2
          m.setLocalScale(s, s, s)
          v = { entity, seen: true }
          creatures.set(c.id, v)
        }
        v.seen = true
        const e = v.entity
        e.setPosition(c.pos.x, c.pos.y, c.pos.z)
        const fit = nearCameraScale(worldToScreen(rt.cam, c.pos).depth, c.targetId === PLAYER_ID)
        e.setLocalScale(Math.max(0.001, fit), Math.max(0.001, fit), Math.max(0.001, fit))
        e.enabled = fit > 0.01
        const target = getFighter(state, c.targetId)
        if (target) e.lookAt(target.body.x, target.body.y, target.body.z)
        // HP bar: a camera-facing strip above it (filled part bright, the rest dim).
        const k = Math.max(0, Math.min(1, c.hp / c.maxHp))
        const col: [number, number, number] = mine ? [0.8, 0.5, 2.4] : [2.6, 0.5, 0.4]
        const R2 = ctx.fx.right
        const y = c.pos.y + 0.3 * fit
        const half = 0.25 * fit
        const x0 = c.pos.x - R2.x * half
        const z0 = c.pos.z - R2.z * half
        fx.segment(x0, y, z0, x0 + R2.x * half * 2, y, z0 + R2.z * half * 2, 0.025 * fit, col[0] * 0.15, col[1] * 0.15, col[2] * 0.15)
        if (k > 0.01) fx.segment(x0, y, z0, x0 + R2.x * half * 2 * k, y, z0 + R2.z * half * 2 * k, 0.025 * fit, col[0], col[1], col[2])
      }
      creatures.forEach((v, id) => {
        if (!v.seen) {
          v.entity.destroy()
          creatures.delete(id)
        }
      })
      // Incoming rings where shots will cross your shield plane.
      const me = getFighter(state, PLAYER_ID)
      let n = 0
      if (me) {
        const planeZ = me.body.z - DUEL_CONFIG.shield.holdDistance
        const pulse = still ? 1 : 1 + Math.sin(t * 20) * 0.08
        for (const p of state.projectiles) {
          if (p.targetId !== PLAYER_ID || n >= MAX_RINGS) continue
          if (state.circle) {
            const plane = shieldPlaneFor(state, p)
            const hit = plane ? predictCrossingAt(p, plane.point, plane.normal) : null
            if (!plane || !hit || hit.t > 1.8) continue
            n++
            const s = (0.1 + hit.t * 0.25) * pulse * 0.9
            fx.flatRing(hit.pos.x, p.kind === 'ground' ? me.body.y - 0.42 : hit.pos.y, hit.pos.z, s, plane.normal.x, plane.normal.y, plane.normal.z, 3, 0.4, 0.3)
            continue
          }
          const cross = predictCrossing(p, planeZ)
          if (!cross || cross.t > 1.8) continue
          n++
          const s = (0.1 + cross.t * 0.25) * pulse * 0.9
          fx.flatRing(cross.x, p.kind === 'ground' ? me.body.y - 0.42 : cross.y, planeZ, s, 0, 0, 1, 3, 0.4, 0.3)
        }
      }
      // Laser-glasses beams.
      for (const f of state.fighters) {
        const h = f.held
        const on = !!h && h.beamOn && getWeapon(h.weaponId).use === 'beam' && f.hp > 0
        if (!on || !h) continue
        const o = h.beamOrigin
        const d = h.beamDir
        const enemy = enemyOf(state, f)
        let len = 14
        if (enemy) {
          const sh = activeShield(enemy)
          const toPlane = (z: number) => (z - o.z) / (d.z || 1e-6)
          if (sh && sh.weapon.shield) {
            const s = toPlane(enemy.hand.z)
            const pt = { x: o.x + d.x * s, y: o.y + d.y * s }
            if (s > 0 && Math.hypot(pt.x - enemy.hand.x, pt.y - enemy.hand.y) < sh.weapon.shield.radius) len = s
          }
          if (len === 14) {
            const s = toPlane(enemy.body.z)
            if (s > 0) len = Math.min(14, s)
          }
        }
        const wob = still ? 1 : 1 + Math.sin(t * 40) * 0.15
        const ex = o.x + d.x * len
        const ey = o.y + d.y * len
        const ez = o.z + d.z * len
        fx.segment(o.x, o.y, o.z, ex, ey, ez, 0.007 * wob, 4, 0.8, 1)
        fx.segment(o.x, o.y, o.z, ex, ey, ez, 0.022 * wob, 2.5 * 0.35, 0.2 * 0.35, 0.4 * 0.35)
      }
      // Gift box: bobbing, spinning, blinking halo before it vanishes.
      const gf = state.gift
      gift.enabled = !!gf
      if (gf) {
        const left = gf.expiresAt - state.time
        const born = Math.min(1, (state.time - gf.spawnedAt) / 350)
        const y = gf.pos.y + (still ? 0 : Math.sin(t * 2.4) * 0.06)
        gift.setPosition(gf.pos.x, y, gf.pos.z)
        const s = born * (1 + (still ? 0 : Math.sin(t * 6) * 0.04))
        gift.setLocalScale(s, s, s)
        giftBox.setLocalEulerAngles(Math.sin(t * 1.3) * 14, t * 92, 0)
        const blink = left < 2500 ? (Math.sin(t * 22) > 0 ? 1 : 0.25) : 1
        const k = 0.55 * blink
        fx.quad(gf.pos.x, y, gf.pos.z, R * 1.12 * s, R * 1.12 * s, 'ring', 2.6 * k, 2.1 * k, 0.4 * k)
      }
    },
    destroy() {
      projs.forEach((v) => v.entity.destroy())
      projs.clear()
      creatures.forEach((v) => v.entity.destroy())
      creatures.clear()
      dots.destroy()
      root.destroy()
      giftMesh.destroy()
      planeMesh.destroy()
      dotMat.destroy()
      dotTex.destroy()
    },
  }
}
