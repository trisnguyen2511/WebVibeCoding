// Impact particles (rt.bursts) — a deterministic port of scene/effects.tsx
// Bursts: the same hash-seeded paths for sparks, chunks, shards, drops, smoke
// puffs and confetti, plus expanding shock rings. Glowing bits go in the
// additive FX batch, solid bits (chunks, smoke, confetti) in the solid batch.
// Finished bursts are removed from rt.bursts in place, like the old scene.
// Chunks, shards and confetti are real lit 3D meshes, hardware-instanced and
// tumbling (one draw call per shape × colour in use: colours are binned into a
// few slots per shape each frame, each slot one instanced mesh with its own
// material colour). Sparks, drops and smoke stay glowing / soft sprites.

import * as pc from 'playcanvas'
import { MeshBuilder } from '../geo'
import { Instanced } from '../instanced'
import { BURST_GRAVITY, BURST_LIFE, Burst, Runtime, pickColor, puffScale } from '../../scene/runtime'
import type { ParticleShape } from '@/lib/games/doodle-duel/weapon-fx'
import type { PcContext, SceneLayer } from '../types'
import type { FxBatch, FxCell } from './fx-batch'

const CAP: Record<ParticleShape, number> = { spark: 420, chunk: 160, drop: 160, shard: 160, puff: 80, confetti: 160 }
const BOOST: Record<ParticleShape, number> = { spark: 2.4, chunk: 1, drop: 1.3, shard: 1.15, puff: 1, confetti: 1.2 }
const RINGS = 8
const FLOOR_Y = 0.012

/** Same hash as the old scene, so a burst looks the same in both renderers. */
export function burstHash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

/** Shrinks to nothing over the last `tail` fraction of a life. */
export function fadeOut(k: number, tail: number): number {
  return k < 1 - tail ? 1 : Math.max(0, (1 - k) / tail)
}

/** Remove finished bursts from the list in place; returns the list. */
export function pruneBursts(list: Burst[], now: number): Burst[] {
  let w = 0
  for (let i = 0; i < list.length; i++) {
    const b = list[i]
    if ((now - b.born) / 1000 < (b.life ?? BURST_LIFE)) list[w++] = b
  }
  list.length = w
  return list
}

type Solid3D = 'chunk' | 'shard' | 'confetti'
const SLOTS = 6

interface Slot {
  inst: Instanced
  mat: pc.StandardMaterial
  hex: string
}

function solidMesh(device: pc.GraphicsDevice, shape: Solid3D): pc.Mesh {
  const b = new MeshBuilder()
  if (shape === 'chunk') {
    // chunky rock / crumb: a squashed low-poly blob
    b.setTransform([0, 0, 0], [0, 0, 0], [1, 0.8, 0.9])
    b.sphere(0.5, { seg: 6, rings: 4, wobble: (a, t) => 1 + 0.18 * Math.sin(a * 3 + t * 5) })
  } else if (shape === 'shard') {
    b.setTransform([0, 0, 0], [0, 0, 0], [0.55, 1.4, 0.35])
    b.sphere(0.5, { seg: 4, rings: 2 })
  } else {
    b.box(1, 0.04, 0.62)
  }
  return b.build(device, { tangents: false }).mesh
}

export function createBurstsLayer(ctx: PcContext): SceneLayer {
  const colors = new Map<string, [number, number, number]>()
  const solidShapes: Solid3D[] = ['chunk', 'shard', 'confetti']
  const meshes = {} as Record<Solid3D, pc.Mesh>
  const slots = {} as Record<Solid3D, Slot[]>
  const slotOf = {} as Record<Solid3D, Map<string, number>>
  for (const sh of solidShapes) {
    const mesh = solidMesh(ctx.device, sh)
    mesh.incRefCount()
    meshes[sh] = mesh
    slotOf[sh] = new Map()
    slots[sh] = []
    const max = Math.max(8, Math.ceil(CAP[sh] * ctx.tier.particles))
    for (let i = 0; i < SLOTS; i++) {
      const mat = new pc.StandardMaterial()
      mat.name = `burst-${sh}-${i}`
      mat.useMetalness = true
      mat.metalness = sh === 'shard' ? 0.3 : 0
      mat.gloss = sh === 'shard' ? 0.85 : 0.4
      mat.emissive = new pc.Color(0, 0, 0)
      mat.cull = sh === 'confetti' ? pc.CULLFACE_NONE : pc.CULLFACE_BACK
      mat.update()
      slots[sh].push({ inst: new Instanced(ctx.device, ctx.world, mesh, mat, max, { name: `burst-${sh}` }), mat, hex: '' })
    }
  }
  const P = new pc.Vec3()
  const Q = new pc.Quat()
  const S = new pc.Vec3()
  /** Slot for a colour this frame (null when all slots are taken by other colours). */
  const slotFor = (sh: Solid3D, hex: string): Slot | null => {
    const m = slotOf[sh]
    let i = m.get(hex)
    if (i === undefined) {
      if (m.size >= SLOTS) return null
      i = m.size
      m.set(hex, i)
      const sl = slots[sh][i]
      if (sl.hex !== hex) {
        sl.hex = hex
        const c = rgbOf(hex)
        sl.mat.diffuse.set(Math.pow(c[0], 1 / 2.2), Math.pow(c[1], 1 / 2.2), Math.pow(c[2], 1 / 2.2))
        // a little self-glow so bits still read in the night arenas
        sl.mat.emissive.set(c[0] * 0.35, c[1] * 0.35, c[2] * 0.35)
        sl.mat.update()
      }
    }
    return slots[sh][i]
  }
  const rgbOf = (hex: string): [number, number, number] => {
    let c = colors.get(hex)
    if (!c) {
      const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
      const ch = (v: number) => Math.pow(v / 255, 2.2)
      c = [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255)]
      colors.set(hex, c)
    }
    return c
  }
  const used: Record<ParticleShape, number> = { spark: 0, chunk: 0, drop: 0, shard: 0, puff: 0, confetti: 0 }
  /** Shader pre-warm: the first frames (behind the loading screen) draw one invisible chunk of each shape. */
  let warm = 3
  const TINY = new pc.Vec3(1e-4, 1e-4, 1e-4)

  const draw = (b: Burst, now: number) => {
    const shape = b.shape ?? 'spark'
    if (b.count <= 0) return
    const cap = CAP[shape] * ctx.tier.particles
    const age = (now - b.born) / 1000
    const k = age / (b.life ?? BURST_LIFE)
    const g = b.gravity ?? BURST_GRAVITY
    const sc = b.size * (b.scale ?? 1)
    const boost = BOOST[shape]
    const px = b.pos.x
    const py = b.pos.y
    const pz = b.pos.z
    const glow: FxBatch = ctx.fx
    const solid: FxBatch = ctx.solid
    for (let i = 0; i < b.count; i++) {
      if (used[shape] >= cap) break
      used[shape]++
      const s = b.id * 97 + i
      const th = burstHash(s) * Math.PI * 2
      const ph = Math.acos(2 * burstHash(s + 0.5) - 1)
      const sp = b.speed * (0.4 + burstHash(s + 0.9) * 0.8)
      const dx = Math.sin(ph) * Math.cos(th)
      const dy = Math.cos(ph)
      const dz = Math.sin(ph) * Math.sin(th)
      const h1 = burstHash(s + 1.3)
      const h2 = burstHash(s + 1.7)
      const hex = pickColor(b.colors, burstHash(s + 2.9), b.color)
      const c = rgbOf(hex)
      const r = c[0] * boost
      const gg = c[1] * boost
      const bb = c[2] * boost
      let x = px
      let y = py
      let z = pz
      let size = 0
      let cell: FxCell = 'dot'
      let batch = solid
      let stretchY = 1
      if (shape === 'spark') {
        x = px + dx * sp * age
        y = py + dy * sp * age - g * age * age
        z = pz + dz * sp * age
        size = (0.035 * (1 - k) + 0.004) * sc * 1.4
        cell = 'star'
        batch = glow
      } else if (shape === 'chunk' || shape === 'shard') {
        const vy = dy * 0.6 + 0.5
        const yy = py + vy * sp * age - g * age * age
        x = px + dx * sp * age
        y = Math.max(FLOOR_Y, yy)
        z = pz + dz * sp * age
        size = (shape === 'chunk' ? 0.045 : 0.04) * sc * (0.7 + h1 * 0.6) * fadeOut(k, 0.3)
        if (size > 1e-4) {
          const sl = slotFor(shape, hex)
          if (sl) {
            // tumble while flying, settle flat once landed
            const landed = yy <= FLOOR_Y
            const spin = landed ? Math.min(age, 0.4) : age
            Q.setFromEulerAngles(h1 * 360 + spin * (300 + h2 * 500), h2 * 360 + spin * 420, (h1 + h2) * 180)
            S.set(size * 2.2, size * 2.2, size * 2.2)
            sl.inst.add(P.set(x, y + size * 0.8, z), Q, S)
          }
        }
        continue
      } else if (shape === 'drop') {
        const vy0 = dy * 0.6 + 0.55
        const yy = py + vy0 * sp * age - g * age * age
        x = px + dx * sp * age
        y = Math.max(FLOOR_Y, yy)
        z = pz + dz * sp * age
        size = 0.022 * sc * (0.75 + h1 * 0.5) * fadeOut(k, 0.25)
        stretchY = yy <= FLOOR_Y ? 0.4 : 1.6
        batch = glow
      } else if (shape === 'puff') {
        const drift = (sp * (1 - Math.exp(-3 * age))) / 3
        x = px + dx * drift
        y = Math.max(FLOOR_Y, py + dy * 0.6 * drift - g * age * age)
        z = pz + dz * drift
        size = 0.11 * sc * (0.7 + h1 * 0.6) * puffScale(k)
      } else {
        const pop = (sp * (1 - Math.exp(-2.5 * age))) / 2.5
        const sway = Math.sin(age * 9 + h1 * 6) * 0.06 * sc
        const yy = py + (dy * 0.5 + 0.55) * pop - g * 0.35 * age
        const landed = yy <= FLOOR_Y
        x = px + dx * pop + (landed ? 0 : sway)
        y = landed ? FLOOR_Y : yy
        z = pz + dz * pop + (landed ? 0 : sway * 0.5)
        size = 0.055 * sc * (0.8 + h2 * 0.4) * fadeOut(k, 0.2)
        if (size > 1e-4) {
          const sl = slotFor('confetti', hex)
          if (sl) {
            const flutter = landed ? 0 : age * (6 + h1 * 6)
            Q.setFromEulerAngles(landed ? 0 : h1 * 360 + flutter * 57, h2 * 360 + age * 90, landed ? 0 : flutter * 40)
            S.set(size * 1.8, size * 1.8, size * 1.8)
            sl.inst.add(P.set(x, y + 0.004, z), Q, S)
          }
        }
        continue
      }
      if (size > 1e-4) batch.quad(x, y, z, size, size * stretchY, cell, r, gg, bb)
    }
  }

  return {
    update(rt: Runtime) {
      const now = performance.now()
      const list = pruneBursts(rt.bursts, now)
      used.spark = used.chunk = used.drop = used.shard = used.puff = used.confetti = 0
      for (const sh of solidShapes) {
        slotOf[sh].clear()
        for (const sl of slots[sh]) sl.inst.begin()
      }
      let rings = 0
      for (let i = 0; i < list.length; i++) {
        const b = list[i]
        if (b.ring && rings < RINGS) {
          rings++
          const k = (now - b.born) / 1000 / (b.life ?? BURST_LIFE)
          const s = (0.1 + k * 1.4) * b.size * (b.scale ?? 1)
          const c = rgbOf(b.color)
          const a = (1 - k) * 2.5
          ctx.fx.quad(b.pos.x, b.pos.y, b.pos.z, s, s, 'ring', c[0] * a, c[1] * a, c[2] * a)
        }
        draw(b, now)
      }
      if (warm > 0) {
        warm--
        const c = ctx.cam
        P.set(c.pos.x + c.forward.x * 0.5, c.pos.y + c.forward.y * 0.5, c.pos.z + c.forward.z * 0.5)
        for (const sh of solidShapes) slots[sh][0].inst.add(P, Q, TINY)
      }
      for (const sh of solidShapes) for (const sl of slots[sh]) sl.inst.end()
    },
    destroy() {
      colors.clear()
      for (const sh of solidShapes) {
        for (const sl of slots[sh]) {
          sl.inst.destroy()
          sl.mat.destroy()
        }
        meshes[sh].decRefCount()
        meshes[sh].destroy()
      }
    },
  }
}
