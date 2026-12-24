'use client'
// "How to draw" hint: a faint glyph with a glowing finger tracing it, laid
// over the middle of the screen where you draw. With reduced motion it is a
// still picture (start dot, numbered direction arrow) instead.

import { useEffect, useState } from 'react'
import { GLYPHS, GlyphId, GlyphPoint } from '@/lib/games/doodle-duel/glyphs'
import { GHOST_TRACE_MS, glyphPathD, pointAlong } from '@/lib/games/doodle-duel/onboarding'

export type GhostShape = GlyphId | 'flick'

/** Swipe-up gesture for "throw": bottom to top, a little to the right. */
const FLICK: GlyphPoint[] = [
  { x: 0.5, y: 1 },
  { x: 0.52, y: 0.55 },
  { x: 0.55, y: 0 },
]

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/** `hideLabel`: the caption is shown elsewhere (the 💬 smoke hint); it stays as the picture's accessible name. */
export function GhostGlyph({ shape, label, className, hideLabel = false }: { shape: GhostShape; label: string; className?: string; hideLabel?: boolean }) {
  const reduced = usePrefersReducedMotion()
  const pts = shape === 'flick' ? FLICK : GLYPHS[shape].points
  const d = glyphPathD(pts)
  const start = pts[0]
  const end = pts[pts.length - 1]
  const prev = pointAlong(pts, 0.9)
  const ang = Math.atan2(end.y - prev.y, end.x - prev.x)
  const head = 0.1
  const a1 = { x: end.x - head * Math.cos(ang - 0.5), y: end.y - head * Math.sin(ang - 0.5) }
  const a2 = { x: end.x - head * Math.cos(ang + 0.5), y: end.y - head * Math.sin(ang + 0.5) }
  const dur = `${GHOST_TRACE_MS}ms`
  const mid = pointAlong(pts, 0.35)
  return (
    <div className={`pointer-events-none flex flex-col items-center ${className ?? ''}`} role="img" aria-label={`Gợi ý: ${label}`}>
      <svg viewBox="-0.15 -0.15 1.3 1.3" className="h-[min(52vw,220px,38vh)] w-[min(52vw,220px,38vh)] overflow-visible" aria-hidden>
        {/* The whole shape, faint and dashed: trace over it. */}
        <path d={d} fill="none" stroke="#FAFAFA" strokeOpacity={0.35} strokeWidth={0.05} strokeDasharray="0.04 0.05" strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M${a1.x} ${a1.y} L${end.x} ${end.y} L${a2.x} ${a2.y}`} fill="none" stroke="#FAFAFA" strokeOpacity={0.45} strokeWidth={0.045} strokeLinecap="round" strokeLinejoin="round" />
        {reduced ? (
          <g>
            {/* Glow without an SVG filter (iPhone Safari drops elements whose filter it can't resolve). */}
            <path d={d} fill="none" stroke="#A78BFA" strokeOpacity={0.22} strokeWidth={0.15} strokeLinecap="round" strokeLinejoin="round" />
            <path d={d} fill="none" stroke="#A78BFA" strokeOpacity={0.75} strokeWidth={0.06} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={mid.x} cy={mid.y} r={0.06} fill="#0F0F1A" stroke="#A78BFA" strokeWidth={0.02} />
            <text x={mid.x} y={mid.y + 0.022} textAnchor="middle" fontSize={0.065} fontWeight={700} fill="#FAFAFA">
              →
            </text>
          </g>
        ) : (
          <g>
            {/* The bright part grows along the stroke, in time with the finger (glow = a wide faint copy under it). */}
            <path d={d} pathLength={1} fill="none" stroke="#A78BFA" strokeOpacity={0.25} strokeWidth={0.17} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1">
              <animate attributeName="stroke-dashoffset" values="1;0;0" keyTimes="0;0.8;1" dur={dur} repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.85;1" dur={dur} repeatCount="indefinite" />
            </path>
            <path d={d} pathLength={1} fill="none" stroke="#A78BFA" strokeWidth={0.07} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1">
              <animate attributeName="stroke-dashoffset" values="1;0;0" keyTimes="0;0.8;1" dur={dur} repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.85;1" dur={dur} repeatCount="indefinite" />
            </path>
            <circle r={0.07} fill="#FAFAFA" stroke="#7C3AED" strokeWidth={0.025}>
              <animateMotion path={d} keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear" dur={dur} repeatCount="indefinite" />
            </circle>
          </g>
        )}
        {/* Where to start. */}
        <circle cx={start.x} cy={start.y} r={0.055} fill="none" stroke="#FAFAFA" strokeWidth={0.02}>
          {!reduced && <animate attributeName="r" values="0.055;0.11;0.055" dur="1.4s" repeatCount="indefinite" />}
        </circle>
        <circle cx={start.x} cy={start.y} r={0.035} fill="#FAFAFA" />
      </svg>
      {!hideLabel && <span className="mt-1 max-w-[90vw] rounded-full border border-accent-soft/40 bg-black/65 px-3 py-1 text-center text-xs font-semibold text-white/90 backdrop-blur-md">{label}</span>}
    </div>
  )
}
