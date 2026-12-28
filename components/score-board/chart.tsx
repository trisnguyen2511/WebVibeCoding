'use client'
import { useMemo, useState } from 'react'
import { FOCUS, Panel } from '@/components/tool-ui'
import { PLAYER_COLORS, niceTicks, plain, progress, standings, type ScoreBoard } from '@/lib/score-board'

/** More lines than this can't be told apart; the table below has everyone. */
const MAX_LINES = 8

/** Everyone's running total. The list under it is both the legend and the readout for the touched point. */
export function ScoreChart({ board, skipped = 0 }: { board: ScoreBoard; skipped?: number }) {
  const points = useMemo(() => progress(board, skipped), [board, skipped])
  const [at, setAt] = useState<number | null>(null)
  const [only, setOnly] = useState<string | null>(null)
  if (points.length < 3) return null

  const last = points.length - 1
  const i = Math.min(at ?? last, last)
  const shown = standings(board).slice(0, MAX_LINES).map((s) => s.player)
  const focus = shown.some((p) => p.id === only) ? only : null
  const values = points.flatMap((pt) => shown.map((p) => pt.totals[p.id]))
  const ticks = niceTicks(Math.min(0, ...minMax(values)), Math.max(0, ...minMax(values)))
  const low = ticks[0]
  const span = ticks[ticks.length - 1] - low
  const x = (k: number) => (k / last) * 100
  const y = (v: number) => 100 - ((v - low) / span) * 100
  const rows = shown.slice().sort((a, b) => (board.lowWins ? 1 : -1) * (points[i].totals[a.id] - points[i].totals[b.id]))
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last))))
  }

  return (
    <Panel title="Diễn biến" aside={<span className="text-xs text-fg/70" aria-hidden="true">{i === last ? 'Hiện tại' : points[i].label}</span>}>
      <div className="flex gap-2">
        <div className="relative h-44 w-10 shrink-0 font-mono text-[11px] text-fg/60" aria-hidden="true">
          {ticks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>{plain(t)}</span>)}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Xem điểm tại từng thời điểm"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={i}
          aria-valuetext={`${i === last ? 'Hiện tại' : points[i].label}: ${rows.map((p) => `${p.name} ${points[i].totals[p.id]}`).join(', ')}`}
          onPointerDown={pick}
          onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e) }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }}
          onKeyDown={(e) => {
            const to = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: last }[e.key]
            if (to === undefined) return
            e.preventDefault()
            setAt(Math.max(0, Math.min(last, to)))
          }}
          className={`relative mr-1.5 h-44 min-w-0 flex-1 cursor-crosshair touch-pan-y rounded ${FOCUS}`}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            {ticks.map((t) => <line key={t} x1="0" x2="100" y1={y(t)} y2={y(t)} stroke="currentColor" vectorEffect="non-scaling-stroke" className={t === 0 ? 'text-fg/40' : 'text-fg/10'} />)}
            {i !== last && <line x1={x(i)} x2={x(i)} y1="0" y2="100" stroke="currentColor" vectorEffect="non-scaling-stroke" className="text-fg/40" />}
            {shown.slice().sort((a, b) => Number(a.id === focus) - Number(b.id === focus)).map((p) => (
              <polyline
                key={p.id}
                points={points.map((pt, k) => `${x(k).toFixed(2)},${y(pt.totals[p.id]).toFixed(2)}`).join(' ')}
                fill="none"
                stroke={PLAYER_COLORS[p.color]?.bg}
                strokeWidth={p.id === focus ? 3 : 2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity={focus && p.id !== focus ? 0.2 : 1}
              />
            ))}
          </svg>
          {shown.map((p) => <span key={p.id} className="pointer-events-none absolute -ml-[5px] -mt-[5px] h-2.5 w-2.5 rounded-full ring-2 ring-surface" style={{ left: `${x(i)}%`, top: `${y(points[i].totals[p.id])}%`, backgroundColor: PLAYER_COLORS[p.color]?.bg, opacity: focus && p.id !== focus ? 0.2 : 1 }} aria-hidden="true" />)}
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 sm:grid-cols-3">
        {rows.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={focus === p.id} onClick={() => setOnly(focus === p.id ? null : p.id)} className={`flex min-h-[40px] w-full items-center gap-2 rounded-lg px-1 text-left text-sm hover:bg-overlay/[0.05] ${FOCUS} ${focus === p.id ? 'font-semibold text-fg' : 'text-fg/80'}`}>
              <span className="h-0.5 w-4 shrink-0 rounded-full" style={{ backgroundColor: PLAYER_COLORS[p.color]?.bg }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="font-mono font-semibold tabular-nums text-fg">{plain(points[i].totals[p.id])}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-fg/60">Kéo trên biểu đồ để xem lại, bấm tên để làm nổi một người{board.players.length > MAX_LINES ? `. Chỉ vẽ ${MAX_LINES} người dẫn đầu` : ''}.</p>
    </Panel>
  )
}

/** Math.min/max with thousands of arguments is fine, but a loop is safe at any length. */
function minMax(values: number[]): [number, number] {
  return values.reduce<[number, number]>(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [values[0], values[0]])
}
