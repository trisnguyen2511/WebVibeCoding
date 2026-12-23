// Impact particles (rt.bursts) — a deterministic port of scene/effects.tsx
// Bursts: the same hash-seeded paths for sparks, chunks, shards, drops, smoke
// puffs and confetti, plus expanding shock rings. Glowing bits go in the
// additive FX batch, solid bits (chunks, smoke, confetti) in the solid batch.
// Finished bursts are removed from rt.bursts in place, like the old scene.
//
// TODO(phase 2, fx): real 3D chunk / shard / confetti meshes (lit, tumbling)
// instead of camera-facing sprites.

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

export function createBurstsLayer(ctx: PcContext): SceneLayer {
  const colors = new Map<string, [number, number, number]>()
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
      const c = rgbOf(pickColor(b.colors, burstHash(s + 2.9), b.color))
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
        if (shape === 'shard') stretchY = 1.6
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
        size = 0.055 * sc * (0.8 + h2 * 0.4) * fadeOut(k, 0.2) * (landed ? 1 : Math.abs(Math.sin(age * 10 + h1 * 6)) * 0.6 + 0.4)
        stretchY = 0.6
      }
      if (size > 1e-4) batch.quad(x, y, z, size, size * stretchY, cell, r, gg, bb)
    }
  }

  return {
    update(rt: Runtime) {
      const now = performance.now()
      const list = pruneBursts(rt.bursts, now)
      used.spark = used.chunk = used.drop = used.shard = used.puff = used.confetti = 0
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
    },
    destroy() {
      colors.clear()
    },
  }
}
