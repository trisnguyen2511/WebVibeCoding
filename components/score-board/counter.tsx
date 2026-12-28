'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Minus, Pencil, Plus, RotateCcw } from 'lucide-react'
import { BURST_MS, PLAYER_COLORS, signed, standings, type ScoreBoard, type ScorePlayer } from '@/lib/score-board'

const HOLD_MS = 450
const REPEAT_MS = 110
/** The ring takes the tile's own text colour, the usual accent ring would vanish on some tiles. */
const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-current'

/** Half of a tile. A press counts once; holding keeps counting. */
function Half({ label, side, onPress }: { label: string; side: 'left' | 'right'; onPress: () => void }) {
  const latest = useRef(onPress)
  useEffect(() => { latest.current = onPress })
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const held = useRef(false)
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])

  function repeat() {
    held.current = true
    latest.current()
    timer.current = setTimeout(repeat, REPEAT_MS)
  }

  const Icon = side === 'left' ? Minus : Plus
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => { if (e.button !== 0) return; held.current = false; stop(); timer.current = setTimeout(repeat, HOLD_MS) }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (held.current) held.current = false; else onPress() }}
      className={`flex min-w-0 flex-1 touch-manipulation select-none items-center rounded-2xl px-2.5 transition-colors [-webkit-touch-callout:none] active:bg-black/10 sm:px-5 ${side === 'left' ? 'justify-start' : 'justify-end'} ${RING}`}
    >
      <Icon className="h-7 w-7 shrink-0" strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
}

function Tile({ player, total, leading, burst, step, dense, wide, flipped, onPress, onAmount, onReset, onEdit }: {
  player: ScorePlayer
  total: number
  leading: boolean
  /** What the latest presses added up to, and when. */
  burst: { sum: number; at: number } | null
  step: number
  dense: boolean
  wide: boolean
  flipped: boolean
  onPress: (delta: number) => void
  onAmount: () => void
  onReset: () => void
  onEdit: () => void
}) {
  const { bg, dark } = PLAYER_COLORS[player.color] ?? PLAYER_COLORS[0]
  const [fresh, setFresh] = useState(false)
  const at = burst?.at ?? 0
  useEffect(() => {
    const left = at + BURST_MS - Date.now()
    if (left <= 0) { setFresh(false); return }
    setFresh(true)
    const id = setTimeout(() => setFresh(false), left)
    return () => clearTimeout(id)
  }, [at])
  const text = total < 0 ? `−${-total}` : String(total)
  const corner = `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl active:bg-black/10 ${RING}`

  return (
    <section
      aria-label={player.name}
      style={{ backgroundColor: bg }}
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl ${dark ? 'text-black' : 'text-white'} ${wide ? 'portrait:col-span-2' : ''} ${flipped ? 'portrait:rotate-180' : ''}`}
    >
      <div className="flex shrink-0 items-center">
        {!dense && <button type="button" onClick={onReset} disabled={total === 0} aria-label={`Đưa ${player.name} về 0`} className={`${corner} disabled:opacity-40`}><RotateCcw size={18} aria-hidden="true" /></button>}
        <h2 className="min-w-0 flex-1 truncate px-1 text-center text-base font-semibold">{leading && <span aria-label="Dẫn đầu">👑 </span>}{player.name}</h2>
        <button type="button" onClick={onEdit} aria-label={`Sửa ${player.name}`} className={corner}><Pencil size={17} aria-hidden="true" /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 [container-type:size]">
        <Half side="left" label={`Trừ ${step} điểm của ${player.name}`} onPress={() => onPress(-step)} />
        <Half side="right" label={`Cộng ${step} điểm cho ${player.name}`} onPress={() => onPress(step)} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={onAmount}
            aria-label={`${player.name} ${text} điểm, bấm để nhập số`}
            // As wide as the room between − and +, so a negative number never runs into the button's own minus
            style={{ fontSize: `min(calc((100cqw - 92px) / ${(Math.max(2, text.length) * 0.6).toFixed(1)}), 46cqh)` }}
            className={`pointer-events-auto rounded-xl px-1 font-mono text-5xl font-medium leading-none tracking-tight tabular-nums ${RING}`}
          >
            {text}
          </button>
          <span className={`absolute bottom-[8%] rounded-full bg-black/20 px-2.5 py-0.5 font-mono text-sm font-semibold transition-opacity ${dark ? 'text-black' : 'text-white'} ${fresh && burst?.sum ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">{signed(burst?.sum ?? 0)}</span>
        </div>
      </div>
    </section>
  )
}

/** Every player as a big tile filling the screen: left half takes points away, right half adds them. */
export function Counter({ board, onPress, onAmount, onReset, onEdit }: {
  board: ScoreBoard
  onPress: (id: string, delta: number) => void
  onAmount: (id: string) => void
  onReset: (id: string) => void
  onEdit: (id: string) => void
}) {
  const n = board.players.length
  const rows = standings(board)
  const leaders = board.rounds.length > 0 ? rows.filter((r) => r.rank === 1) : []
  const last = board.rounds[board.rounds.length - 1]
  const portrait = n <= 2 ? 1 : n <= 8 ? 2 : 3
  const landscape = n <= 3 ? n : n === 4 ? 2 : n <= 10 ? Math.ceil(n / 2) : 4
  const columns = { '--p': portrait, '--l': landscape } as CSSProperties

  return (
    <div style={columns} className="grid h-full auto-rows-fr grid-cols-[repeat(var(--p),minmax(0,1fr))] gap-1.5 px-1.5 landscape:grid-cols-[repeat(var(--l),minmax(0,1fr))]">
      {board.players.map((p, i) => (
        <Tile
          key={p.id}
          player={p}
          total={rows.find((r) => r.player.id === p.id)?.total ?? 0}
          leading={leaders.length === 1 && leaders[0].player.id === p.id}
          burst={last?.scores[p.id] !== undefined ? { sum: last.scores[p.id], at: last.at } : null}
          step={board.step}
          dense={n > 8}
          flipped={board.flip && n === 2 && i === 0}
          wide={portrait === 2 && n % 2 === 1 && i === n - 1}
          onPress={(delta) => onPress(p.id, delta)}
          onAmount={() => onAmount(p.id)}
          onReset={() => onReset(p.id)}
          onEdit={() => onEdit(p.id)}
        />
      ))}
    </div>
  )
}
