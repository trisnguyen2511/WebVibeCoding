// Everything thrown, summoned or fired — the PlayCanvas port of
// scene/projectiles.tsx with the real flying models (./models, variant
// "flying" / "spark", ground waves sized to their lane): spin, near-camera
// shrink, glow, ground dot, two-layer ribbon trail with star sparks, portal
// mouths for shots dropped through a Vòng Cổng, web strands from the wrist,
// creatures (rigged, one draw call each) with an HP bar, laser beams with an
// emitter flare and hit sparks, the gift box, and the red rings where incoming
// shots will cross your shield plane. No per-frame allocation.

import * as pc from 'playcanvas'
import { flyingShadow, nearCameraScale, readabilityFor } from '@/lib/games/doodle-duel/arena-readability'
import { predictCrossing } from '@/lib/games/doodle-duel/bot'
import { worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { debugWeaponFromUrl } from '@/lib/games/doodle-duel/debug-weapon'
import { activeShield, enemyOf, getFighter, predictCrossingAt, shieldPlaneFor } from '@/lib/games/doodle-duel/engine'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { WEAPON_COLOR } from '@/lib/games/doodle-duel/weapon-colors'
import { WEB_STRAND, strandOpacity, strandPoints } from '@/lib/games/doodle-duel/web-shooter-fx'
import type { Vec3 } from '@/lib/games/doodle-duel/vec'
import { OPPONENT_ID, PLAYER_ID, Runtime } from '../../scene/runtime'
import { MeshBuilder, pinMesh } from '../geo'
import { Instanced } from '../instanced'
import { makeTexture } from '../assets'
import { softSpotCanvas } from '../mats'
import type { PcContext, SceneLayer } from '../types'
import { ItemView } from './item-view'
import { Kit } from './kit'
import { linearTint } from './stand-ins'

const TRAIL = 14
const SPINNING = new Set(['flip-flop', 'durian', 'chicken', 'dart', 'mam-tom'])
const SPIN_FLAT = new Set(['non-la'])
/** In-flight model scale (old values); ground waves are sized by their lane instead. */
const FLY_SCALE: Record<string, number> = { 'thunder-hammer': 1, claws: 1.4, 'water-gun': 1.2, 'paper-dragon': 1.4, bow: 2, hornets: 0.8, 'mam-tom': 2.6 }
/** Creature scale (yours, theirs) — the model specs add the fusion extra (cat-fortune ×1.25, ông già tuyết ×1.2). */
const CREATURE_SCALE: Record<string, [number, number]> = {
  hornets: [3, 4.5],
  'lucky-cat': [1.5, 3.4],
  'cat-fortune': [1.5, 3.4],
  'tho-ngoc': [1.6, 3.6],
  'ong-gia-noel': [1.6, 3.6],
  'ong-gia-tuyet': [1.6, 3.6],
  'paper-dragon': [3, 4],
}
const STRAND_SLOTS = 4
const MAX_RINGS = 6
const PORTAL_MS = 900

/** The projectile fields the view reads (engine Projectile, or the debug shot). */
interface ProjLike {
  id: number
  weaponId: string
  ownerId: string
  targetId: string
  kind: 'missile' | 'ground'
  pos: Vec3
  vel: Vec3
  laneWidth: number
  spark?: boolean
  portaled?: boolean
  axis?: Vec3
}

interface ProjView {
  entity: pc.Entity
  spin: pc.Entity
  item: ItemView
  weaponId: string
  rgb: [number, number, number]
  trail: Float32Array
  head: number
  count: number
  seen: boolean
  spinX: number
  spinZ: number
  born: number
  portal: Float32Array | null
}

interface CreatureView {
  entity: pc.Entity
  item: ItemView
  seen: boolean
}

interface StrandSlot {
  id: number
  ownerId: string
  born: number
  end: Vec3
  seen: boolean
}

/** Cheap deterministic hash in 0…1 (sparks without Math.random churn). */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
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
  const debug = debugWeaponFromUrl()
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
  // Gift box: lacquered red box, gold ribbon and bow (item palette).
  const R = DUEL_CONFIG.gifts.radius
  const gs = R * 0.9
  const gk = new Kit('held')
  gk.paint('#DC2626', 'gloss').box(gs, gs * 0.8, gs)
  gk.paint('#B91C1C', 'gloss').box(gs * 1.08, gs * 0.18, gs * 1.08, { p: [0, gs * 0.45, 0] })
  gk.glow('#FDE047', 1.4)
  gk.box(gs * 1.1, gs * 0.96, gs * 0.16)
  gk.box(gs * 0.16, gs * 0.96, gs * 1.1)
  for (const k of [-1, 1]) gk.glow('#FDE047', 1.6).torus(gs * 0.14, gs * 0.05, 6, 14, Math.PI * 2, { p: [k * gs * 0.16, gs * 0.64, 0], r: [0, Math.PI / 2, k * 0.7] })
  const giftMesh = pinMesh(gk.opaque.build(device).mesh)
  const gift = new pc.Entity('gift')
  root.addChild(gift)
  const giftBox = new pc.Entity('gift-box')
  giftBox.addComponent('render', { meshInstances: [new pc.MeshInstance(giftMesh, ctx.items.material)], castShadows: true, receiveShadows: false })
  const gmi = giftBox.render?.meshInstances[0]
  if (gmi) gmi.mask = mask
  gift.addChild(giftBox)
  const giftLight = new pc.Entity('gift-light')
  giftLight.addComponent('light', { type: 'omni', color: new pc.Color(1, 0.88, 0.28), intensity: 1.2, range: 2.2, castShadows: false })
  gift.addChild(giftLight)
  gift.enabled = false
  let t = 0
  const tmpA = new pc.Vec3()
  const dotScale = new pc.Vec3()
  /** Frames left of the ground-dot shader pre-warm. */
  let warmDots = 3
  // Debug shot / creature (?ddw=fly:<id> / summon:<id>).
  const dbg: ProjLike = { id: -77, weaponId: debug?.id ?? 'dart', ownerId: PLAYER_ID, targetId: OPPONENT_ID, kind: 'missile', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, laneWidth: 1.2 }
  const dbgCreature = { id: -78, weaponId: debug?.id ?? 'hornets', ownerId: PLAYER_ID, targetId: OPPONENT_ID, pos: { x: 0, y: 0, z: 0 }, hp: 3, maxHp: 4 }
  let dbgPhase = -1

  const projView = (p: ProjLike): ProjView => {
    const entity = new pc.Entity(`proj-${p.id}`)
    root.addChild(entity)
    const spin = new pc.Entity('spin')
    entity.addChild(spin)
    const ground = p.kind === 'ground'
    const s = ground ? 1 : FLY_SCALE[p.weaponId] ?? 2.2
    spin.setLocalScale(ground ? s * Math.max(0.2, p.laneWidth) : s, s, s)
    const item = new ItemView(ctx, spin, mask)
    item.set(p.weaponId, p.spark ? 'spark' : 'flying')
    const c = linearTint(WEAPON_COLOR[p.weaponId] ?? '#A78BFA')
    return {
      entity,
      spin,
      item,
      weaponId: p.weaponId,
      rgb: [c[0] * 2.2, c[1] * 2.2, c[2] * 2.2],
      trail: new Float32Array(TRAIL * 3),
      head: 0,
      count: 0,
      seen: true,
      spinX: 0,
      spinZ: 0,
      born: performance.now(),
      portal: p.portaled ? new Float32Array([p.pos.x, p.pos.y + 0.15, p.pos.z]) : null,
    }
  }

  const drawProjectile = (rt: Runtime, p: ProjLike, dt: number, now: number) => {
    const fx = ctx.fx
    const cp = rt.cam.pos
    let v = projs.get(p.id)
    if (!v) {
      v = projView(p)
      projs.set(p.id, v)
    }
    v.seen = true
    const incoming = p.targetId === PLAYER_ID
    const e = v.entity
    e.setPosition(p.pos.x, p.pos.y, p.pos.z)
    if (p.kind === 'ground') {
      // The wave spans its lane: square to the line of attack.
      const ax = p.axis ?? (Math.hypot(p.vel.x, p.vel.z) > 1e-6 ? p.vel : null)
      e.setEulerAngles(0, ax ? (Math.atan2(ax.x, ax.z) * 180) / Math.PI : 0, 0)
    } else {
      tmpA.set(p.pos.x - p.vel.x, p.pos.y - p.vel.y, p.pos.z - p.vel.z)
      // PlayCanvas lookAt points −z at the target: the model's front (−z) faces where it flies.
      if (tmpA.distance(e.getPosition()) > 1e-6) e.lookAt(2 * p.pos.x - tmpA.x, 2 * p.pos.y - tmpA.y, 2 * p.pos.z - tmpA.z)
    }
    if (SPINNING.has(p.weaponId)) v.spinX -= dt * 14 * (180 / Math.PI)
    if (SPIN_FLAT.has(p.weaponId)) v.spinZ += dt * 20 * (180 / Math.PI)
    if (v.spinX || v.spinZ) v.spin.setLocalEulerAngles(v.spinX, 0, v.spinZ)
    const approaching = p.vel.x * (cp.x - p.pos.x) + p.vel.y * (cp.y - p.pos.y) + p.vel.z * (cp.z - p.pos.z) > 0
    const fit = nearCameraScale(worldToScreen(rt.cam, p.pos).depth, approaching)
    const fs = Math.max(0.001, fit)
    e.setLocalScale(fs, fs, fs)
    e.enabled = fit > 0.01
    v.item.fxOn = fit > 0.05
    v.item.update(now)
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
      } else dots.add(tmpA.set(p.pos.x, 0.03, p.pos.z), pc.Quat.IDENTITY, dotScale.set(sz, 1, sz))
    }
    // Trail: a ring buffer of points → two-layer ribbon (wide soft glow + bright core) + star sparks.
    const T = v.trail
    v.head = (v.head + TRAIL - 1) % TRAIL
    T[v.head * 3] = p.pos.x
    T[v.head * 3 + 1] = p.pos.y
    T[v.head * 3 + 2] = p.pos.z
    v.count = Math.min(TRAIL, v.count + 1)
    if (air) {
      const ta = incoming ? 0.8 : 0.6
      const w0 = (incoming ? 0.05 : 0.04) * Math.min(1, fit * 1.2)
      for (let i = 0; i < v.count - 1; i++) {
        const a = ((v.head + i) % TRAIL) * 3
        const c = ((v.head + i + 1) % TRAIL) * 3
        const qx = T[a]
        const qy = T[a + 1]
        const qz = T[a + 2]
        const d = Math.hypot(qx - cp.x, qy - cp.y, qz - cp.z)
        const near = Math.max(0, Math.min(1, (d - 1.2) / 2))
        if (near <= 0) continue
        const k = (1 - i / TRAIL) * near
        const w = w0 * k
        if (w < 0.0015) continue
        fx.segment(qx, qy, qz, T[c], T[c + 1], T[c + 2], w * 2, r * ta * 0.35 * k, g * ta * 0.35 * k, b * ta * 0.35 * k)
        fx.segment(qx, qy, qz, T[c], T[c + 1], T[c + 2], w * 0.8, (r + 0.25) * ta * k, (g + 0.25) * ta * k, (b + 0.25) * ta * k)
        if (i % 3 === 1 && !rt.reducedMotion) {
          const hsh = hash(p.id * 13 + Math.floor(now / 30) + i)
          const jr = 0.03 * k
          fx.quad(qx + (hsh - 0.5) * jr, qy + (hash(hsh * 91) - 0.5) * jr, qz + (hash(hsh * 37) - 0.5) * jr, 0.03 * k, 0.03 * k, 'star', r * 0.8 * k + 0.4, g * 0.8 * k + 0.4, b * 0.8 * k + 0.4)
        }
      }
    }
    // Vòng Cổng: the mouth it fell out of, above its target, fading out.
    if (v.portal) {
      const age = now - v.born
      if (age < PORTAL_MS) {
        const P = v.portal
        const k = 1 - age / PORTAL_MS
        const open = Math.min(1, age / 140)
        const sz = 0.42 * open * (0.7 + 0.3 * k)
        fx.flatRing(P[0], P[1], P[2], sz, 0, 1, 0, 0.4 * k, 2.4 * k, 3 * k)
        fx.flatRing(P[0], P[1], P[2], sz * 0.72, 0, 1, 0, 2.2 * k, 0.6 * k, 2.6 * k)
        fx.quadAxes(P[0], P[1] - 0.01, P[2], sz * 0.8, 0, 0, 0, 0, sz * 0.8, 'dot', 0.6 * k, 0.2 * k, 1.4 * k)
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + (rt.reducedMotion ? 0 : age * 0.006)
          fx.quad(P[0] + Math.cos(a) * sz, P[1], P[2] + Math.sin(a) * sz, 0.03 * k, 0.03 * k, 'star', 2.4 * k, 2 * k, 2.8 * k)
        }
      } else v.portal = null
    }
  }

  const drawCreature = (rt: Runtime, c: { id: number; weaponId: string; ownerId: string; targetId: string; pos: Vec3; hp: number; maxHp: number }, now: number) => {
    const fx = ctx.fx
    const state = rt.state
    let v = creatures.get(c.id)
    const mine = c.ownerId === PLAYER_ID
    if (!v) {
      const entity = new pc.Entity(`creature-${c.id}`)
      root.addChild(entity)
      const item = new ItemView(ctx, entity, mask)
      item.set(c.weaponId, 'creature')
      const sc = CREATURE_SCALE[c.weaponId] ?? [3, 4]
      const s = mine ? sc[0] : sc[1]
      item.entity.setLocalScale(s, s, s)
      v = { entity, item, seen: true }
      creatures.set(c.id, v)
    }
    v.seen = true
    const e = v.entity
    e.setPosition(c.pos.x, c.pos.y, c.pos.z)
    const fit = nearCameraScale(worldToScreen(rt.cam, c.pos).depth, c.targetId === PLAYER_ID)
    const fs = Math.max(0.001, fit)
    e.setLocalScale(fs, fs, fs)
    e.enabled = fit > 0.01
    const target = getFighter(state, c.targetId)
    if (target) e.lookAt(target.body.x, target.body.y, target.body.z)
    v.item.update(now)
    // HP bar: a camera-facing strip above it (filled part bright, the rest dim).
    const k = Math.max(0, Math.min(1, c.hp / c.maxHp))
    const cr = mine ? 0.8 : 2.6
    const cg = 0.5
    const cb = mine ? 2.4 : 0.4
    const R2 = ctx.fx.right
    const y = c.pos.y + 0.3 * fit
    const half = 0.25 * fit
    const x0 = c.pos.x - R2.x * half
    const z0 = c.pos.z - R2.z * half
    fx.segment(x0, y, z0, x0 + R2.x * half * 2, y, z0 + R2.z * half * 2, 0.025 * fit, cr * 0.15, cg * 0.15, cb * 0.15)
    if (k > 0.01) fx.segment(x0, y, z0, x0 + R2.x * half * 2 * k, y, z0 + R2.z * half * 2 * k, 0.025 * fit, cr, cg, cb)
  }

  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const state = rt.state
      const fx = ctx.fx
      const still = rt.reducedMotion
      const now = performance.now()
      dots.begin()
      projs.forEach((v) => (v.seen = false))
      for (const p of state.projectiles) drawProjectile(rt, p, dt, now)
      // Debug: a looping shot of the forced weapon from your hand to the opponent.
      const me0 = getFighter(state, PLAYER_ID)
      const opp0 = getFighter(state, OPPONENT_ID) ?? (me0 ? enemyOf(state, me0) : undefined)
      if (debug?.mode === 'fly' && me0 && opp0) {
        const w = getWeapon(debug.id)
        const period = 1.4
        const ph = (t % period) / period
        const u1 = debug.u
        const u0 = Math.max(0, u1 - 0.35)
        const u = u0 + (u1 - u0) * ph
        const ground = !!w.ground
        const A = me0.hand
        const B = opp0.body
        dbg.kind = ground ? 'ground' : 'missile'
        dbg.pos.x = A.x + (B.x - A.x) * u
        dbg.pos.z = A.z + (B.z - A.z) * u
        dbg.pos.y = ground ? 0.02 : A.y + (B.y - A.y) * u + Math.sin(u * Math.PI) * 0.25
        dbg.vel.x = B.x - A.x
        dbg.vel.y = ground ? 0 : B.y - A.y + Math.cos(u * Math.PI) * 0.25 * Math.PI
        dbg.vel.z = B.z - A.z
        dbg.axis = undefined
        if (ph < dbgPhase) {
          // Loop restarts: burst where it "hit", fresh trail.
          const c = linearTint(WEAPON_COLOR[debug.id] ?? '#A78BFA')
          fx.burst(dbg.pos, { color: [c[0] * 2.4, c[1] * 2.4, c[2] * 2.4], count: 26, speed: 2.6, life: 0.5, size: 0.06 })
          fx.flash(dbg.pos, { color: [c[0] * 2, c[1] * 2, c[2] * 2], size: 0.6 })
          const v = projs.get(dbg.id)
          if (v) v.count = 0
        }
        dbgPhase = ph
        drawProjectile(rt, dbg, dt, now)
      }
      if (warmDots > 0) {
        // Shader pre-warm (behind the loading screen): one ground dot, too small to see.
        warmDots--
        const c = ctx.cam
        dots.add(tmpA.set(c.pos.x + c.forward.x * 0.5, c.pos.y + c.forward.y * 0.5, c.pos.z + c.forward.z * 0.5), pc.Quat.IDENTITY, dotScale.set(1e-4, 1e-4, 1e-4))
      }
      projs.forEach((v, id) => {
        if (!v.seen) {
          v.item.destroy()
          v.entity.destroy()
          projs.delete(id)
        }
      })
      dots.end()
      // Web strands (pool): from your wrist device (or the shooter's hand) to the blob.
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
          fx.segment(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z, rad * 3, a * 0.25, a * 0.25, a * 0.3)
          fx.segment(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z, rad * 1.2, a, a, a * 1.06)
        }
      }
      // Creatures: the rigged model + HP bar.
      creatures.forEach((c) => (c.seen = false))
      for (const c of state.creatures) drawCreature(rt, c, now)
      if (debug?.mode === 'summon' && me0 && opp0) {
        // Hover beside you, a little ahead (like a freshly summoned guard).
        const ax = opp0.body.x - me0.body.x
        const az = opp0.body.z - me0.body.z
        const l = Math.hypot(ax, az) || 1
        dbgCreature.pos.x = me0.body.x + (ax / l) * 1.3 - (az / l) * 0.45
        dbgCreature.pos.z = me0.body.z + (az / l) * 1.3 + (ax / l) * 0.45
        dbgCreature.pos.y = me0.body.y + 0.15 + (still ? 0 : Math.sin(t * 2) * 0.04)
        drawCreature(rt, dbgCreature, now)
      }
      creatures.forEach((v, id) => {
        if (!v.seen) {
          v.item.destroy()
          v.entity.destroy()
          creatures.delete(id)
        }
      })
      // Incoming rings where shots will cross your shield plane.
      const me = me0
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
      // Laser-glasses beams: hot core, wide glow, emitter flare, sparks where it lands.
      for (const f of state.fighters) {
        const h = f.held
        const on = !!h && h.beamOn && getWeapon(h.weaponId).use === 'beam' && f.hp > 0
        if (!on || !h) continue
        const o = h.beamOrigin
        const d = h.beamDir
        const enemy = enemyOf(state, f)
        let len = 14
        let blocked = false
        if (enemy) {
          const sh = activeShield(enemy)
          const toPlane = (z: number) => (z - o.z) / (d.z || 1e-6)
          if (sh && sh.weapon.shield) {
            const s = toPlane(enemy.hand.z)
            const px = o.x + d.x * s
            const py = o.y + d.y * s
            if (s > 0 && Math.hypot(px - enemy.hand.x, py - enemy.hand.y) < sh.weapon.shield.radius) {
              len = s
              blocked = true
            }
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
        fx.segment(o.x, o.y, o.z, ex, ey, ez, 0.05 * wob, 0.25, 0.02, 0.05)
        fx.quad(o.x, o.y, o.z, 0.06 * wob, 0.06 * wob, 'dot', 2.6, 0.5, 0.7)
        fx.quad(ex, ey, ez, 0.12 * wob, 0.12 * wob, 'dot', 2.4, 0.4, 0.5)
        if (!still)
          for (let i = 0; i < 5; i++) {
            const hs = hash(Math.floor(now / 40) * 7 + i + f.id.length)
            const a = hs * Math.PI * 2
            const rr = 0.05 + hash(hs * 17) * (blocked ? 0.14 : 0.09)
            fx.quad(ex + Math.cos(a) * rr, ey + Math.sin(a) * rr, ez, 0.02, 0.02, 'star', 3, 1.2, 0.8)
          }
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
      projs.forEach((v) => {
        v.item.destroy()
        v.entity.destroy()
      })
      projs.clear()
      creatures.forEach((v) => {
        v.item.destroy()
        v.entity.destroy()
      })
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
