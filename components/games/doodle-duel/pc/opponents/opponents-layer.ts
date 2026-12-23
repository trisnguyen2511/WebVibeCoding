// Every opponent on screen (usually one), driven exactly like the old
// scene/opponent.tsx + opponents.tsx: lateral position, bob, facing, dodge
// lean, attack lean-back, KO topple, the held weapon at the engine's hand
// point (pulled back during the wind-up, swelling + trembling near release,
// charge glow), the glyph being drawn in the air, the wind-up ring with the
// weapon inside and its whoosh, status effects, hit reactions, boss aura,
// party ally / foe rings and the target marker when there are several.
//
// Every figure is the Orin rig (one draw call each) recoloured per look.

import * as pc from 'playcanvas'
import { GLYPHS } from '@/lib/games/doodle-duel/glyphs'
import { Fighter, GameState, dodgeLean, enemyOf, facingOf, getFighter, opponentsOf } from '@/lib/games/doodle-duel/engine'
import { opponentLeanZ } from '@/lib/games/doodle-duel/dodge-ui'
import { TELEGRAPH_COLORS, WIND_UP_POSE, WIND_UP_SOUND, WindUp, getWindUp, threatTone, windUpProgress } from '@/lib/games/doodle-duel/telegraph'
import { playSound } from '@/lib/games/doodle-duel/sfx'
import { STATUS_FX, STATUS_FX_ORDER, statusFxStrength } from '@/lib/games/doodle-duel/status-visuals'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { OPPONENT_ID, OpponentLook, PLAYER_ID, Runtime } from '../../scene/runtime'
import { cameraQuat } from '../camera'
import { makeTexture } from '../assets'
import { pinMesh } from '../geo'
import { buildPalette, destroyPalette, Palette, paletteMaterial, softSpotCanvas } from '../mats'
import type { Rgb } from '../fx/fx-batch'
import type { PcContext, SceneLayer } from '../types'
import { ORIN_LOOKS } from './looks'
import { OrinInstance, OrinMesh, buildOrinMesh } from './orin'

/** Party: one mage look per seat so friends are told apart at a glance. */
const PARTY_LOOKS: OpponentLook[] = ['rival', 'skull', 'robot', 'alchemist', 'snowqueen', 'sloth']
const MARKER_LIFT = 1.75
const MARKER: Rgb = [1.7, 0.32, 0.18]
const ALLY_RING: Rgb = [0.35, 1.6, 3]
const FOE_RING: Rgb = [3, 0.55, 0.3]
const GLYPH_TONE: Record<'attack' | 'defense' | 'support', Rgb> = { attack: [3, 1.1, 0.25], defense: [0.35, 1.7, 3], support: [0.5, 2.6, 0.8] }
const RING_R = 0.335
const RING_W = 0.035
const POP_S = 0.28
const GLOW = 2.4

const hexLin = (h: string): Rgb => {
  const n = parseInt(h.slice(1), 16)
  const c = (v: number) => Math.pow(v / 255, 2.2)
  return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)]
}
const ATTACK_START = hexLin(TELEGRAPH_COLORS.attackStart)
const ATTACK_END = hexLin(TELEGRAPH_COLORS.attackEnd)
const CALM = hexLin(TELEGRAPH_COLORS.calm)
const SUPPORT = hexLin(TELEGRAPH_COLORS.support)

/** Telegraph colour at progress p (attacks heat from orange to red) — same rule as the old WindUpTell. */
export function windUpRgb(w: Pick<WindUp, 'tone' | 'weaponId'>, p: number): Rgb {
  if (w.tone === 'attack') {
    const k = Math.max(0, Math.min(1, p))
    return [ATTACK_START[0] + (ATTACK_END[0] - ATTACK_START[0]) * k, ATTACK_START[1] + (ATTACK_END[1] - ATTACK_START[1]) * k, ATTACK_START[2] + (ATTACK_END[2] - ATTACK_START[2]) * k]
  }
  return getWeapon(w.weaponId).category === 'support' ? SUPPORT : CALM
}

function glyphTone(weaponId: string): Rgb {
  const w = getWeapon(weaponId)
  if (threatTone(w) === 'attack') return GLYPH_TONE.attack
  return w.category === 'support' ? GLYPH_TONE.support : GLYPH_TONE.defense
}

/** Everyone drawn as an opponent: not on my team (dead ones too) — in the party circle every other seat. */
export function foeIds(state: GameState): string[] {
  const me = getFighter(state, PLAYER_ID)
  const circle = !!state.circle
  const ids = state.fighters.filter((f) => f.id !== PLAYER_ID && (circle || !me || f.team !== me.team)).map((f) => f.id)
  return ids.length ? ids : [OPPONENT_ID]
}

function partyLook(id: string): OpponentLook {
  const n = Number(id.replace(/^p/, ''))
  return PARTY_LOOKS[(Number.isFinite(n) ? n : 0) % PARTY_LOOKS.length]
}

interface LookMats {
  palette: Palette
  base: pc.StandardMaterial
  flash: pc.StandardMaterial
}

interface View {
  id: string
  look: OpponentLook
  ring: 'ally' | 'foe' | null
  orin: OrinInstance
  contact: pc.Entity
  held: pc.Entity
  heldId: string | null
  icon: pc.Entity
  iconId: string | null
  rotX: number
  ko: number
  lastHp: number
  hitAt: number
  hand: pc.Vec3
  intentId: string | null
  cued: number
  lastWind: { tone: WindUp['tone']; releaseAt: number } | null
  popAt: number
  popTone: Rgb
}

export function createOpponentsLayer(ctx: PcContext): SceneLayer {
  const rig: OrinMesh = buildOrinMesh(ctx.device)
  pinMesh(rig.mesh)
  ctx.stats.tris += rig.tris
  const lookMats = new Map<OpponentLook, LookMats>()
  const matsFor = (look: OpponentLook): LookMats => {
    let m = lookMats.get(look)
    if (m) return m
    const palette = buildPalette(ctx.device, ORIN_LOOKS[look].recolor)
    const base = paletteMaterial(`orin-${look}`, palette, { detailNormal: ctx.tex.weave.normal, detailTiling: 3, emissive: 4, sheen: true, bumpiness: 0.35 })
    const flash = base.clone()
    flash.emissiveMap = null
    flash.emissive = new pc.Color(1, 0.3, 0.3)
    flash.emissiveIntensity = 0.5
    flash.update()
    m = { palette, base, flash }
    lookMats.set(look, m)
    return m
  }
  const contactTex = makeTexture(ctx.device, softSpotCanvas(), { repeat: false, name: 'contact' })
  const contactMat = new pc.StandardMaterial()
  contactMat.diffuse = new pc.Color(0, 0, 0)
  contactMat.opacityMap = contactTex
  contactMat.opacityMapChannel = 'r'
  contactMat.opacity = 0.55
  contactMat.blendType = pc.BLEND_NORMAL
  contactMat.depthWrite = false
  contactMat.useLighting = false
  contactMat.useSkybox = false
  contactMat.update()

  const root = new pc.Entity('opponents')
  ctx.world.addChild(root)
  let views: View[] = []
  let key = ''
  const q = new pc.Quat()
  const goal = new pc.Vec3()
  const marker = { pos: new pc.Vec3(), shown: false }
  let t = 0

  const makeView = (rt: Runtime, id: string): View => {
    const state = rt.state
    const me = getFighter(state, PLAYER_ID)
    const f = getFighter(state, id)
    const look: OpponentLook = state.circle ? partyLook(id) : rt.look
    const ring: View['ring'] = state.circle ? (me && f && f.team === me.team ? 'ally' : 'foe') : null
    const orin = new OrinInstance(root, rig, matsFor(look).base, ctx.masks.character)
    const contact = new pc.Entity('contact')
    contact.addComponent('render', { type: 'plane', material: contactMat, castShadows: false, receiveShadows: false })
    root.addChild(contact)
    const held = new pc.Entity('held')
    held.addComponent('render', { meshInstances: [], castShadows: true, receiveShadows: false })
    root.addChild(held)
    const icon = new pc.Entity('windup-icon')
    icon.addComponent('render', { meshInstances: [], castShadows: false, receiveShadows: false })
    root.addChild(icon)
    return {
      id,
      look,
      ring,
      orin,
      contact,
      held,
      heldId: null,
      icon,
      iconId: null,
      rotX: 0,
      ko: 0,
      lastHp: f?.hp ?? 0,
      hitAt: -1e9,
      hand: new pc.Vec3(f?.hand.x ?? 0, f?.hand.y ?? 1, f?.hand.z ?? -9),
      intentId: null,
      cued: -1,
      lastWind: null,
      popAt: -1e9,
      popTone: CALM,
    }
  }

  const setItem = (e: pc.Entity, weaponId: string | null) => {
    const r = e.render
    if (!r) return
    if (!weaponId) {
      r.meshInstances = []
      return
    }
    const mi = new pc.MeshInstance(ctx.items.mesh(weaponId), ctx.items.material)
    mi.mask = ctx.masks.character
    r.meshInstances = [mi]
    const placed = r.meshInstances[0]
    if (placed) placed.mask = ctx.masks.character
  }

  const destroyView = (v: View) => {
    v.orin.destroy()
    v.contact.destroy()
    v.held.destroy()
    v.icon.destroy()
  }

  const drawStatus = (f: Fighter, now: number, scale: number) => {
    const fx = ctx.fx
    const hx = f.body.x
    const hz = f.body.z
    const top = 2.0 * scale
    for (let i = 0; i < STATUS_FX_ORDER.length; i++) {
      const id = STATUS_FX_ORDER[i]
      const s = statusFxStrength(f.status[id], now)
      if (s <= 0) continue
      const kind = STATUS_FX[id]
      for (let k = 0; k < 5; k++) {
        const ph = k / 5
        const a = t * 2.4 + ph * Math.PI * 2
        const loop = (t * 0.7 + ph) % 1
        switch (kind) {
          case 'stars':
            fx.quad(hx + Math.cos(a) * 0.34, top + 0.18 + Math.sin(t * 5 + k) * 0.03, hz + Math.sin(a) * 0.34, 0.07 * s, 0.07 * s, 'star', 3, 2.6, 0.6)
            break
          case 'frost':
            fx.quad(hx + Math.cos(a * 0.6) * 0.45, 0.4 + ph * 1.6 * scale, hz + Math.sin(a * 0.6) * 0.45, 0.06 * s, 0.06 * s, 'star', 0.9, 1.8, 3)
            break
          case 'drips':
            fx.quad(hx + Math.cos(ph * 6.28) * 0.3, top - loop * 1.4, hz + Math.sin(ph * 6.28) * 0.3, 0.03 * s, 0.05 * s, 'dot', 0.6, 1.4, 3)
            break
          case 'fumes':
            fx.quad(hx + Math.cos(ph * 6.28 + t) * 0.35, 0.6 + loop * 1.8, hz + Math.sin(ph * 6.28 + t) * 0.35, (0.1 + loop * 0.12) * s, (0.1 + loop * 0.12) * s, 'dot', 0.5 * (1 - loop), 1.3 * (1 - loop), 0.2 * (1 - loop))
            break
          case 'flames':
            fx.quad(hx + Math.cos(ph * 6.28) * 0.4, 0.3 + loop * 1.2, hz + Math.sin(ph * 6.28) * 0.4, 0.08 * s * (1 - loop), 0.12 * s * (1 - loop), 'dot', 3, 1.1, 0.2)
            break
          case 'speed-lines':
            fx.segment(hx + (ph - 0.5) * 0.9, 0.4 + ph * 1.4, hz - 0.2 - loop * 0.8, hx + (ph - 0.5) * 0.9, 0.4 + ph * 1.4, hz - 0.5 - loop * 0.8, 0.012 * s, 2, 2, 2.4)
            break
          case 'plus':
            fx.quad(hx + Math.cos(ph * 6.28) * 0.35, 0.8 + loop * 1.3, hz + Math.sin(ph * 6.28) * 0.35, 0.06 * s, 0.06 * s, 'star', 0.6, 2.8, 0.8)
            break
          case 'web':
            fx.quad(hx, 1.2 * scale, hz + 0.3, 0.55 * s, 0.75 * s, 'ring', 1.2, 1.2, 1.3)
            break
        }
        if (kind === 'web') break
      }
    }
  }

  const drawGlyph = (f: Fighter, v: View, bob: number, sy: number, cy: number, state: GameState) => {
    const intent = f.intent
    if (!intent) return
    const p = Math.max(0, Math.min(1, (state.time - intent.startedAt) / Math.max(1, intent.castAt - intent.startedAt)))
    const pts = GLYPHS[getWeapon(intent.weaponId).glyph].points
    const col = glyphTone(intent.weaponId)
    const cx = f.body.x + 0.4 * sy
    const cyw = 2.85 + bob
    const cz = f.body.z + 0.4 * cy
    const R = ctx.fx.right
    const U = ctx.fx.up
    const n = pts.length - 1
    const upto = p * n
    const S = 0.95
    const at = (i: number, out: pc.Vec3) => {
      const px = (pts[i].x - 0.5) * S
      const py = (0.5 - pts[i].y) * S
      return out.set(cx + R.x * px + U.x * py, cyw + R.y * px + U.y * py, cz + R.z * px + U.z * py)
    }
    const a = new pc.Vec3()
    const b = new pc.Vec3()
    for (let i = 0; i < Math.min(n, Math.ceil(upto)); i++) {
      at(i, a)
      at(i + 1, b)
      if (i + 1 > upto) b.lerp(a, b, upto - i)
      ctx.fx.segment(a.x, a.y, a.z, b.x, b.y, b.z, 0.028, col[0], col[1], col[2])
      ctx.fx.segment(a.x, a.y, a.z, b.x, b.y, b.z, 0.07, col[0] * 0.18, col[1] * 0.18, col[2] * 0.18)
    }
    const j = Math.min(n, Math.floor(upto))
    at(j, a)
    ctx.fx.quad(a.x, a.y, a.z, 0.09, 0.09, 'star', 3, 3, 3)
    v.hand.lerp(v.hand, goal.set(a.x, a.y, a.z + 0.12), 0.5)
  }

  const drawWindUp = (f: Fighter, v: View, state: GameState, height: number, still: boolean) => {
    const w = getWindUp(state, f.id)
    const p = w ? windUpProgress(w, state.time) : 0
    if (!w && v.lastWind && state.time >= v.lastWind.releaseAt - 50) {
      v.popAt = t
      v.popTone = v.lastWind.tone === 'attack' ? ATTACK_END : CALM
    }
    if (w) {
      v.lastWind = { tone: w.tone, releaseAt: w.releaseAt }
      if (w.tone === 'attack' && v.cued !== w.heldSince) {
        v.cued = w.heldSince
        playSound(WIND_UP_SOUND, { vol: 0.8, pan: Math.max(-0.8, Math.min(0.8, f.body.x / 3)), jitter: false })
      }
    } else v.lastWind = null
    const popK = (t - v.popAt) / POP_S
    const popping = popK >= 0 && popK < 1
    const iconId = w && f.hp > 0 ? w.weaponId : null
    if (iconId !== v.iconId) {
      v.iconId = iconId
      setItem(v.icon, iconId)
    }
    if (f.hp <= 0 || (!w && !popping)) return
    const cx = f.body.x
    const cyy = height + (still ? 0 : Math.sin(t * 2.2) * 0.06)
    const cz = f.body.z + 0.4
    const R = ctx.fx.right
    const U = ctx.fx.up
    const fx = ctx.fx
    if (popping) {
      const k = 1 - popK
      const c = v.popTone
      fx.quad(cx, cyy, cz, RING_R * (1 + popK * 0.8), RING_R * (1 + popK * 0.8), 'ring', c[0] * GLOW * 2 * k, c[1] * GLOW * 2 * k, c[2] * GLOW * 2 * k)
    }
    if (!w) return
    const col = windUpRgb(w, p)
    const urgent = w.tone === 'attack' && p > 0.75
    const pulse = still ? 1 : 1 + Math.sin(t * (urgent ? 26 : 9)) * (urgent ? 0.07 : 0.03)
    const r = RING_R * pulse
    const N = 48
    const fillN = Math.floor(p * N)
    for (let i = 0; i < N; i++) {
      const a0 = Math.PI / 2 + (i / N) * Math.PI * 2
      const a1 = Math.PI / 2 + ((i + 1) / N) * Math.PI * 2
      const x0 = Math.cos(a0) * r
      const y0 = Math.sin(a0) * r
      const x1 = Math.cos(a1) * r
      const y1 = Math.sin(a1) * r
      const k = i < fillN ? GLOW : 0.45
      fx.segment(cx + R.x * x0 + U.x * y0, cyy + R.y * x0 + U.y * y0, cz + R.z * x0 + U.z * y0, cx + R.x * x1 + U.x * y1, cyy + R.y * x1 + U.y * y1, cz + R.z * x1 + U.z * y1, (RING_W / 2) * pulse, col[0] * k, col[1] * k, col[2] * k)
    }
    // Tinted backing so dark weapons read inside the ring.
    fx.quad(cx, cyy, cz, r * 0.95, r * 0.95, 'dot', col[0] * 0.35, col[1] * 0.35, col[2] * 0.35)
    v.icon.setPosition(cx, cyy, cz + 0.02)
    v.icon.setRotation(ctx.cam.rot)
    v.icon.setLocalScale(1.25 * pulse, 1.25 * pulse, 1.25 * pulse)
  }

  return {
    update(rt: Runtime, dt: number, now: number) {
      t += dt
      const state = rt.state
      const ids = foeIds(state)
      const k = ids.join('|')
      if (k !== key) {
        key = k
        for (const v of views) destroyView(v)
        views = ids.map((id) => makeView(rt, id))
      }
      const still = rt.reducedMotion
      for (const v of views) {
        const f = getFighter(state, v.id)
        const show = !!f
        v.orin.holder.enabled = show
        v.contact.enabled = show
        v.held.enabled = show
        v.icon.enabled = show
        if (!f) continue
        const lookSpec = ORIN_LOOKS[v.look]
        const sc = lookSpec.scale
        const alive = f.hp > 0
        const bob = alive ? Math.sin(t * 2.2) * 0.06 : 0
        const wind = alive && f.held ? getWindUp(state, v.id) : null
        const wp = wind ? windUpProgress(wind, state.time) : 0
        const pull = wind ? 1 - (1 - wp) * (1 - wp) : 0
        const F = facingOf(f)
        const yaw = Math.atan2(F.x, F.z)
        const cy = Math.cos(yaw)
        const sy = Math.sin(yaw)
        // Hit reaction: any HP loss.
        if (f.hp < v.lastHp - 0.01) {
          v.hitAt = now
          v.orin.hit(Math.random() < 0.5 ? -1 : 1)
        }
        v.lastHp = f.hp
        // Intent (drawing a glyph): the cast animation.
        const intentId = f.intent?.weaponId ?? null
        if (intentId && intentId !== v.intentId) v.orin.cast()
        v.intentId = intentId
        v.orin.setWindUp(wind && wind.tone === 'attack' ? pull : 0)
        v.ko += ((alive ? 0 : 1) - v.ko) * Math.min(1, dt * 3)
        v.orin.setKo(v.ko)
        const lean = wind && wind.tone === 'attack' ? -0.14 * pull : 0
        const targetRot = alive ? Math.sin(t * 1.3) * 0.04 + lean : -1.35
        v.rotX += (targetRot - v.rotX) * Math.min(1, 0.08 * dt * 60)
        const roll = alive ? Math.sin(t * 0.9) * 0.05 + opponentLeanZ(dodgeLean(f.dodge, state.time)) : 0
        const h = v.orin.holder
        h.setLocalPosition(f.body.x, bob, f.body.z)
        h.setLocalRotation(cameraQuat(yaw, v.rotX, roll, q))
        h.setLocalScale(sc, sc, sc)
        v.orin.setMaterial(now - v.hitAt < 160 ? matsFor(v.look).flash : matsFor(v.look).base)
        v.orin.update(dt, still)
        // Contact shadow: smaller as it bobs up, half once it topples.
        v.contact.setLocalPosition(f.body.x, 0.015, f.body.z)
        const cs = (lookSpec.boss ? 1.4 : 1.15) * (1 - bob * 0.6)
        v.contact.setLocalScale(cs, 1, cs * 0.9)
        // Held weapon at the engine's hand point, pulled back and up while winding up.
        const heldId = alive && f.held ? f.held.weaponId : null
        if (heldId !== v.heldId) {
          v.heldId = heldId
          setItem(v.held, heldId)
        }
        if (f.intent) drawGlyph(f, v, bob, sy, cy, state)
        else {
          goal.set(f.hand.x, f.hand.y + bob, f.hand.z)
          if (wind) {
            const pose = WIND_UP_POSE[wind.use]
            const side = Math.sign(f.hand.x - f.body.x) || 1
            goal.x += side * pose.x * pull - F.x * pose.back * pull
            goal.y += pose.y * pull
            goal.z -= F.z * pose.back * pull
          }
          v.hand.lerp(v.hand, goal, Math.min(1, 0.6 * dt * 60))
        }
        if (heldId) {
          const w = getWeapon(heldId)
          const base = w.use === 'shield' && w.shield ? w.shield.radius : 1.6
          const tremble = wind && wp > 0.75 && !still ? Math.sin(t * 40) * 0.04 : 0
          const s = base * (1 + 0.35 * pull + tremble)
          v.held.setLocalPosition(v.hand.x, v.hand.y + 0.02, v.hand.z + 0.06 * F.z)
          v.held.setLocalRotation(cameraQuat(yaw, 0, 0, q))
          v.held.setLocalScale(s, s, s)
        }
        if (wind) {
          // Charge glow around the glove + weapon.
          const c = windUpRgb(wind, wp)
          const pulse = still ? 1 : 1 + Math.sin(t * (wp > 0.75 ? 24 : 8)) * 0.08
          const size = (0.12 + 0.13 * wp) * pulse * 1.6
          const a = (0.18 + 0.5 * wp) * 1.8
          ctx.fx.quad(v.hand.x, v.hand.y + 0.03, v.hand.z + 0.06, size, size, 'dot', c[0] * a, c[1] * a, c[2] * a)
        }
        drawWindUp(f, v, state, lookSpec.boss ? 3.05 : 2.65, still)
        if (alive) drawStatus(f, state.time, sc)
        // Party ring at the feet: teammate blue, everyone else orange.
        if (v.ring && alive) {
          const c = v.ring === 'ally' ? ALLY_RING : FOE_RING
          ctx.fx.flatRing(f.body.x, 0.04, f.body.z, 0.78, 0, 1, 0, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8)
        }
        // Boss fight: a fiery ring that grows with every phase.
        const phase = state.boss?.phase ?? 0
        if (alive && phase > 0) {
          const pulse = 1 + Math.sin(t * (3 + phase * 2)) * 0.08
          ctx.fx.flatRing(f.body.x, 0.08, f.body.z, (0.9 + phase * 0.25) * pulse, 0, 1, 0, 3 * 0.7, (phase > 1 ? 0.35 : 1.3) * 0.7, 0.2 * 0.7)
        }
      }
      // Target marker over the chosen opponent when there are several.
      const me = getFighter(state, PLAYER_ID)
      const target = me && state.phase !== 'over' && opponentsOf(state, me).length > 1 ? enemyOf(state, me) : undefined
      if (!target) marker.shown = false
      else {
        const mb = still ? 0 : Math.sin(t * 4) * 0.08
        goal.set(target.body.x, target.body.y + MARKER_LIFT + mb, target.body.z)
        if (!marker.shown) marker.pos.copy(goal)
        else marker.pos.lerp(marker.pos, goal, Math.min(1, dt * 12))
        marker.shown = true
        const m = marker.pos
        const R = ctx.fx.right
        const fx = ctx.fx
        const w = 0.24
        // Down-pointing arrow (two strokes) + a ring that pulses.
        fx.segment(m.x - R.x * w, m.y + 0.42, m.z - R.z * w, m.x, m.y, m.z, 0.04, MARKER[0], MARKER[1], MARKER[2])
        fx.segment(m.x + R.x * w, m.y + 0.42, m.z + R.z * w, m.x, m.y, m.z, 0.04, MARKER[0], MARKER[1], MARKER[2])
        const pulse = still ? 1 : 1 + Math.sin(t * 6) * 0.12
        fx.flatRing(m.x, m.y + 0.46, m.z, 0.4 * pulse, 0, 1, 0, MARKER[0], MARKER[1], MARKER[2])
      }
    },
    destroy() {
      for (const v of views) destroyView(v)
      views = []
      root.destroy()
      lookMats.forEach((m) => {
        m.base.destroy()
        m.flash.destroy()
        destroyPalette(m.palette)
      })
      lookMats.clear()
      contactMat.destroy()
      contactTex.destroy()
      rig.mesh.destroy()
    },
  }
}
