import { placeOf, slopeOf, solid, wedgeOf, type Hole } from '@/lib/games/ar/golf'

const INK: Record<string, string> = { '#': '#F3D9B8', t: '#58A968', w: '#7DB9EA', s: '#F2D796', i: '#CFEFFF' }
const TURN: Record<string, number> = { v: 0, '<': 90, '^': 180, '>': 270 }

/** The hole from above, as on the board at the tee. */
export function GolfMap({ hole, className, lines, decorative }: { hole: Hole; className?: string; /** Between the tiles, to draw by. */ lines?: boolean; decorative?: boolean }) {
  const { rows } = hole
  return (
    <svg viewBox={`0 0 ${rows[0].length} ${rows.length}`} className={className} {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `Bản đồ lỗ ${hole.name}` })} shapeRendering="crispEdges">
      {rows.flatMap((row, z) => Array.from(row).map((c, x) => {
        if (c === ' ') return null
        const wedge = wedgeOf(c)
        const key = `${x},${z}`
        return (
          <g key={key}>
            <rect x={x} y={z} width={1.02} height={1.02} fill={INK[c] ?? ((x + z) % 2 ? '#6CC276' : '#7BCB84')} opacity={solid(c) ? 0.95 : 1} />
            {wedge && <path fill={INK['#']} d={`M${x + (wedge[0] > 0 ? 0 : 1)} ${z + (wedge[1] > 0 ? 0 : 1)}h${wedge[0]}l${-wedge[0]} ${wedge[1]}z`} />}
            {slopeOf(c) && <path d="M-0.25 -0.12L0 0.14L0.25 -0.12" transform={`translate(${x + 0.5} ${z + 0.5}) rotate(${TURN[c]})`} fill="none" stroke="#FFFFFF" strokeWidth={0.12} opacity={0.8} />}
            {c === 'o' && <circle cx={x + 0.5} cy={z + 0.5} r={0.36} fill="#EE6A4E" />}
            {(c === '1' || c === '2') && <circle cx={x + 0.5} cy={z + 0.5} r={0.36} fill="#3A2B33" stroke={c === '1' ? '#F59E0B' : '#7C3AED'} strokeWidth={0.14} />}
            {c === 'T' && <circle cx={x + 0.5} cy={z + 0.5} r={0.26} fill="#FFFFFF" />}
            {c === 'H' && <><circle cx={x + 0.5} cy={z + 0.5} r={0.32} fill="#3A2B33" /><path d={`M${x + 0.5} ${z + 0.5}v-1.3l0.75 0.28l-0.75 0.28`} fill="#EE6A4E" stroke="#FFFFFF" strokeWidth={0.08} /></>}
          </g>
        )
      }))}
      {hole.movers?.map((m, i) => {
        const at = placeOf(m, 0.6)
        return m.kind === 'bar'
          ? <line key={i} x1={at.x - Math.cos(at.turn) * m.long} y1={at.z - Math.sin(at.turn) * m.long} x2={at.x + Math.cos(at.turn) * m.long} y2={at.z + Math.sin(at.turn) * m.long} stroke="#FFFFFF" strokeWidth={0.3} />
          : <rect key={i} x={at.x - m.size[0]} y={at.z - m.size[1]} width={m.size[0] * 2} height={m.size[1] * 2} fill="#7C3AED" />
      })}
      {lines && <path d={rows.map((_, z) => `M0 ${z}H${rows[0].length}`).concat(Array.from(rows[0], (_, x) => `M${x} 0V${rows.length}`)).join('')} stroke="#3A2B33" strokeWidth={0.03} opacity={0.35} />}
    </svg>
  )
}
