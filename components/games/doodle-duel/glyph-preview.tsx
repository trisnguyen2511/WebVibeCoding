import { GLYPHS, GlyphId } from '@/lib/games/doodle-duel/glyphs'

interface GlyphPreviewProps {
  glyph: GlyphId
  className?: string
  /** Dim the shape (card still spinning / unusable). */
  dim?: boolean
  /** Codex: loop a "pen drawing it" trace over a faint ghost (static under prefers-reduced-motion). */
  trace?: boolean
}

// The trace loops: draw (0–60%), hold the finished shape, start again. Reduced
// motion shows the finished shape only.
const TRACE_CSS = `
@keyframes dd-glyph-trace { 0% { stroke-dashoffset: 1 } 60%, 100% { stroke-dashoffset: 0 } }
@keyframes dd-glyph-head { 0%, 55% { opacity: 0 } 65%, 100% { opacity: 1 } }
.dd-glyph-trace { stroke-dasharray: 1 1; animation: dd-glyph-trace 2.2s cubic-bezier(.45,.05,.55,.95) infinite; }
.dd-glyph-head { animation: dd-glyph-head 2.2s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .dd-glyph-trace { animation: none; stroke-dasharray: none; }
  .dd-glyph-head { animation: none; opacity: 1; }
}`

/**
 * The shape to draw, as a glowing line with a dot marking where to start.
 *
 * The glow is a wide, faint copy of the line underneath — deliberately no SVG
 * <filter>: iPhone Safari hides an element whose filter="url(#…)" it can't
 * resolve, and a card that is re-dealt a new glyph in place (same slot) used to
 * change the filter's id, so on iPhone those cards showed no shape at all.
 */
export function GlyphPreview({ glyph, className, dim = false, trace = false }: GlyphPreviewProps) {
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
      {trace && <style>{TRACE_CSS}</style>}
      {trace && <path d={d} fill="none" stroke="#A78BFA" strokeOpacity={0.22} strokeWidth={0.085} strokeLinecap="round" strokeLinejoin="round" />}
      <g opacity={dim ? 0.3 : 1}>
        {/* Glow: wide and faint under the line. */}
        <path
          d={d}
          fill="none"
          stroke="#A78BFA"
          strokeOpacity={0.28}
          strokeWidth={0.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={trace ? 1 : undefined}
          className={trace ? 'dd-glyph-trace' : undefined}
          data-glow
        />
        <path
          d={d}
          fill="none"
          stroke="#A78BFA"
          strokeWidth={0.085}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={trace ? 1 : undefined}
          className={trace ? 'dd-glyph-trace' : undefined}
        />
        <path
          className={trace ? 'dd-glyph-head' : undefined}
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
