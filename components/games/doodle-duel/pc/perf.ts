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
      triangles: Math.max(s.frame.primitives, peakTris),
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
      peakTris = Math.max(peakTris, s.frame.primitives)
      if (acc >= 1000) {
        fps = (frames * 1000) / acc
        ms = acc / frames
        acc = 0
        frames = 0
        peakCalls = s.drawCalls.total
        peakTris = s.frame.primitives
      }
    },
    destroy() {
      if (window.__ddPerf) delete window.__ddPerf
    },
  }
}
