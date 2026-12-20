import { useId } from 'react'
import { GLYPHS, GlyphId } from '@/lib/games/doodle-duel/glyphs'

interface GlyphPreviewProps {
  glyph: GlyphId
  className?: string
  /** Dim the shape (card still spinning / unusable). */
  dim?: boolean
}

/** The shape to draw, as a glowing line with a dot marking where to start. */
export function GlyphPreview({ glyph, className, dim = false }: GlyphPreviewProps) {
  // Unique per instance: the same glyph is often drawn several times on one page.
  const filterId = `glow-${glyph}-${useId().replace(/:/g, '')}`
  const pts = GLYPHS[glyph].points
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' ')
  const start = pts[0]
  const end = pts[pts.length - 1]
  const prev = pts[Math.max(0, pts.length - 4)]
  const angle = Math.atan2(end.y - prev.y, end.x - prev.x)
  const head = 0.13
  const a1 = { x: end.x - head * Math.cos(angle - 0.5), y: end.y - head * Math.sin(angle - 0.5) }
  const a2 = { x: end.x - head * Math.cos(angle + 0.5), y: end.y - head * Math.sin(angle + 0.5) }
  return (
    <svg viewBox="-0.2 -0.2 1.4 1.4" className={className} aria-label={GLYPHS[glyph].label} role="img">
      <defs>
        <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="0.04" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g opacity={dim ? 0.3 : 1} filter={`url(#${filterId})`}>
        <path d={d} fill="none" stroke="#A78BFA" strokeWidth={0.085} strokeLinecap="round" strokeLinejoin="round" />
        <path
          d={`M${a1.x} ${a1.y} L${end.x} ${end.y} L${a2.x} ${a2.y}`}
          fill="none"
          stroke="#A78BFA"
          strokeWidth={0.07}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={start.x} cy={start.y} r={0.085} fill="#FAFAFA" stroke="#7C3AED" strokeWidth={0.04} />
      </g>
    </svg>
  )
}
