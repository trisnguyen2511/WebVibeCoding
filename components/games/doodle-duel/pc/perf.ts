// ?perf=1: frame stats of the PlayCanvas renderer for testing — a tiny
// overlay-free probe on window.__ddPerf() (draw calls, triangles, fps, DPR,
// tier). Nothing is collected unless the flag is on.

import type * as pc from 'playcanvas'
import type { TierName } from '@/lib/games/doodle-duel/render-tiers'

export interface PerfSnapshot {
  drawCalls: number
  triangles: number
  fps: number
  frameMs: number
  dpr: number
  tier: TierName
  width: number
  height: number
}

declare global {
  interface Window {
    __ddPerf?: () => PerfSnapshot
  }
}

/**
 * Triangles in the enabled meshes (instances counted). The production engine build keeps no
 * per-frame primitive count (only its debug / profiler builds do), so the probe falls back to
 * this — computed only when __ddPerf() is read, never per frame. Frustum culling is ignored.
 */
export function sceneTriangles(app: pc.AppBase): number {
  let tris = 0
  for (const c of app.root.findComponents('render') as pc.RenderComponent[]) {
    if (!c.enabled || !c.entity.enabled) continue
    for (const mi of c.meshInstances) {
      if (!mi.visible) continue
      const prim = mi.mesh?.primitive[0]
      if (!prim || prim.type !== 4 /* PRIMITIVE_TRIANGLES */) continue
      const copies = mi.instancingData ? mi.instancingCount : 1
      tris += Math.floor(prim.count / 3) * copies
    }
  }
  return tris
}

/** The engine's own per-frame count where the build keeps one, else null. */
function framePrims(s: pc.AppBase['stats']): number | null {
  const n = (s.frame as { primitives?: number }).primitives
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

export interface PerfProbe {
  frame(dtMs: number): void
  destroy(): void
}

export function perfEnabled(): boolean {
  return typeof window !== 'undefined' && /[?&]perf=1\b/.test(window.location.search)
}

/** Install window.__ddPerf for this app (no-op unless ?perf=1). */
export function installPerf(app: pc.AppBase, info: () => { dpr: number; tier: TierName }): PerfProbe {
  if (!perfEnabled()) return { frame() {}, destroy() {} }
  let acc = 0
  let frames = 0
  let fps = 0
  let ms = 0
  let peakCalls = 0
  let peakTris = 0
  window.__ddPerf = () => {
    const s = app.stats
    const { dpr, tier } = info()
    return {
      drawCalls: Math.max(s.drawCalls.total, peakCalls),
      triangles: framePrims(s) === null ? sceneTriangles(app) : Math.max(framePrims(s) ?? 0, peakTris),
      fps: Math.round(fps * 10) / 10,
      frameMs: Math.round(ms * 10) / 10,
      dpr,
      tier,
      width: app.graphicsDevice.width,
      height: app.graphicsDevice.height,
    }
  }
  return {
    frame(dtMs: number) {
      acc += dtMs
      frames++
      const s = app.stats
      // Stats are reset each frame: keep the last second's peak so a probe always sees real numbers.
      peakCalls = Math.max(peakCalls, s.drawCalls.total)
      peakTris = Math.max(peakTris, framePrims(s) ?? 0)
      if (acc >= 1000) {
        fps = (frames * 1000) / acc
        ms = acc / frames
        acc = 0
        frames = 0
        peakCalls = s.drawCalls.total
        peakTris = framePrims(s) ?? 0
      }
    },
    destroy() {
      if (window.__ddPerf) delete window.__ddPerf
    },
  }
}
