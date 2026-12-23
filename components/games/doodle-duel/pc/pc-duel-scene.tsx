'use client'
// The duel's 3D view on PlayCanvas. Same props as the old DuelScene so the
// battle can swap renderers freely. Owns the canvas, the engine and the frame
// loop (see ./scene.ts); a failed start (no WebGL, assets) is thrown during
// render so the battle's error boundary falls back to the three.js scene.

import { memo, useEffect, useRef, useState } from 'react'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import type { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import type { Runtime } from '../scene/runtime'
import { PcScene, createPcScene, webglAvailable } from './scene'

export interface PcDuelSceneProps {
  rt: React.MutableRefObject<Runtime>
  onTick: React.MutableRefObject<(dtMs: number, now: number) => void>
  quality: 'high' | 'low'
  glove: GloveSpec
  arena: ArenaId
}

/** Thrown during render when the PlayCanvas scene can't start; the battle catches it and switches renderer. */
export class PcStartError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PcStartError'
  }
}

/** Memoised: the battle re-renders ~10×/s for its HUD; all props are refs or stable values. */
export const PcDuelScene = memo(function PcDuelScene({ rt, onTick, quality, glove, arena }: PcDuelSceneProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    // A fresh canvas per mount: a WebGL context is tied to its canvas, and React may mount twice in dev.
    const canvas = document.createElement('canvas')
    canvas.className = 'absolute left-0 top-0 block h-full w-full touch-none'
    canvas.setAttribute('aria-hidden', 'true')
    el.appendChild(canvas)
    if (!webglAvailable()) {
      canvas.remove()
      setFailed('WebGL2 không khả dụng')
      return
    }
    const ac = new AbortController()
    let scene: PcScene | null = null
    let ro: ResizeObserver | null = null
    const fit = () => {
      const r = el.getBoundingClientRect()
      scene?.resize(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)))
    }
    createPcScene(canvas, { arena, glove, quality, rt, onTick, signal: ac.signal })
      .then((s) => {
        if (ac.signal.aborted) {
          s.destroy()
          return
        }
        scene = s
        fit()
        ro = new ResizeObserver(fit)
        ro.observe(el)
        window.addEventListener('orientationchange', fit)
      })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.warn('[pc] scene failed to start', err)
        setFailed(err instanceof Error ? err.message : String(err))
      })
    const onLost = (e: Event) => {
      e.preventDefault()
      setFailed('Mất ngữ cảnh WebGL')
    }
    canvas.addEventListener('webglcontextlost', onLost)
    return () => {
      ac.abort()
      canvas.removeEventListener('webglcontextlost', onLost)
      ro?.disconnect()
      window.removeEventListener('orientationchange', fit)
      scene?.destroy()
      scene = null
      canvas.remove()
    }
    // The scene is built once per match: quality / glove / arena don't change mid-match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (failed) throw new PcStartError(failed)

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden" />
  )
})
