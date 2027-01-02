import { COLORS, ROUND, THICK, WIDE, type Piece } from '@/lib/games/ar/domino'

const INK = { bong: '#E5484D', chuong: '#F5B82E', phao: '#7C3AED', binh: '#4F8FD9' } as const

/** A layout from above. */
export function DominoMap({ pieces, className }: { pieces: readonly Omit<Piece, 'id'>[]; className?: string }) {
  const [x0, x1, z0, z1] = pieces.reduce(([a, b, c, d], p) => [Math.min(a, p.x), Math.max(b, p.x), Math.min(c, p.z), Math.max(d, p.z)], [Infinity, -Infinity, Infinity, -Infinity])
  if (!pieces.length) return null
  return (
    <svg viewBox={`${x0 - 1} ${z0 - 1} ${x1 - x0 + 2} ${z1 - z0 + 2}`} className={className} aria-hidden>
      {pieces.map((p, i) => (p.kind === 'quan'
        ? <rect key={i} x={-WIDE / 2} y={-THICK / 2} width={WIDE} height={THICK * 1.15} rx={0.05} fill={COLORS[p.color]} transform={`translate(${p.x} ${p.z}) rotate(${(-p.yaw * 180) / Math.PI})`} stroke="#08080E" strokeOpacity={0.35} strokeWidth={0.03} />
        : <circle key={i} cx={p.x} cy={p.z} r={ROUND[p.kind]} fill={INK[p.kind]} />))}
    </svg>
  )
}
