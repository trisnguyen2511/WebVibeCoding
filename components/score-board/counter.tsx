'use client'
import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject, type PointerEvent } from 'react'
import { Minus, Pencil, Plus, RotateCcw } from 'lucide-react'
import { BURST_MS, PLAYER_COLORS, signed, standings, type ScoreBoard, type ScorePlayer } from '@/lib/score-board'

const HOLD_MS = 450
const REPEAT_MS = 110
/** How far a finger moves before the tile comes along; more on − and +, where a quick press may slip a little. */
const GRAB_PX = 8
const GRAB_PX_HALF = 24
/** The ring takes the tile's own text colour, the usual accent ring would vanish on some tiles. */
const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-current'

/**
 * Half of a tile. A press counts once; holding keeps counting.
 * Counted when the finger lifts: browsers send no click when two people press at the same time.
 */
function Half({ label, side, dragging, onPress }: { label: string; side: 'left' | 'right'; dragging: MutableRefObject<string | null>; onPress: () => void }) {
  const latest = useRef(onPress)
  useEffect(() => { latest.current = onPress })
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const held = useRef(false)
  const lifted = useRef(0)
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])

  function repeat() {
    if (dragging.current) return
    held.current = true
    latest.current()
    timer.current = setTimeout(repeat, REPEAT_MS)
  }

  const Icon = side === 'left' ? Minus : Plus
  return (
    <button
      type="button"
      data-half
      aria-label={label}
      onPointerDown={(e) => { if (e.button !== 0) return; held.current = false; stop(); timer.current = setTimeout(repeat, HOLD_MS) }}
      onPointerUp={(e) => {
        if (e.button !== 0) return
        stop()
        lifted.current = e.timeStamp
        const box = e.currentTarget.getBoundingClientRect()
        const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
        if (!held.current && inside) onPress()
      }}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // Keyboards and screen readers; after a finger it has been counted already
      onClick={(e) => { if (!lifted.current || e.timeStamp - lifted.current > 700) onPress() }}
      className={`flex min-w-0 flex-1 touch-manipulation select-none items-center rounded-2xl px-2.5 transition-colors [-webkit-touch-callout:none] active:bg-black/10 lg:px-5 ${side === 'left' ? 'justify-start' : 'justify-end'} ${RING}`}
    >
      <Icon className="h-7 w-7 shrink-0" strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
}

function Tile({ player, total, leading, burst, step, dense, wide, flipped, dragging, look, onPress, onAmount, onReset, onEdit }: {
  player: ScorePlayer
  total: number
  leading: boolean
  /** What the latest presses added up to, and when. */
  burst: { sum: number; at: number } | null
  step: number
  dense: boolean
  wide: boolean
  flipped: boolean
  dragging: MutableRefObject<string | null>
  /** Being carried, or the seat it would be dropped on. */
  look: 'carried' | 'target' | null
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
      data-player={player.id}
      style={{ backgroundColor: bg }}
      className={`relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl ${look === 'carried' ? 'pointer-events-none z-10 opacity-90 shadow-2xl [scale:0.94]' : look === 'target' ? 'ring-4 ring-fg' : ''} ${dark ? 'text-black' : 'text-white'} ${wide ? 'portrait:col-span-2' : ''} ${flipped ? 'portrait:rotate-180' : ''}`}
    >
      <span className="pointer-events-none absolute left-1/2 top-1 h-[3px] w-7 -translate-x-1/2 rounded-full bg-current opacity-40" aria-hidden="true" />
      <div className="flex shrink-0 cursor-grab items-center">
        {!dense && <button type="button" onClick={onReset} disabled={total === 0} aria-label={`Đưa ${player.name} về 0`} className={`${corner} disabled:opacity-40`}><RotateCcw size={18} aria-hidden="true" /></button>}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-1">
          <h2 className="min-w-0 truncate text-base font-semibold">{leading && <span aria-label="Dẫn đầu">👑 </span>}{player.name}</h2>
          {fresh && !!burst?.sum && <span className="shrink-0 rounded-full bg-black/20 px-1.5 font-mono text-sm font-semibold motion-safe:animate-fade-in" aria-hidden="true">{signed(burst.sum)}</span>}
        </div>
        <button type="button" onClick={onEdit} aria-label={`Sửa ${player.name}`} className={corner}><Pencil size={17} aria-hidden="true" /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 [container-type:size]">
        <Half side="left" dragging={dragging} label={`Trừ ${step} điểm của ${player.name}`} onPress={() => onPress(-step)} />
        <Half side="right" dragging={dragging} label={`Cộng ${step} điểm cho ${player.name}`} onPress={() => onPress(step)} />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <button
            type="button"
            onClick={onAmount}
            aria-label={`${player.name} ${text} điểm, bấm để nhập số`}
            // As wide as the room between − and +, so a negative number never runs into the button's own minus
            style={{ fontSize: `min(calc((100cqw - 100px) / ${(Math.max(2, text.length) * 0.6).toFixed(1)}), 46cqh)` }}
            className={`pointer-events-auto rounded-xl px-1 font-mono text-5xl font-medium leading-none tracking-tight tabular-nums ${RING}`}
          >
            {text}
          </button>
        </div>
      </div>
    </section>
  )
}

/** Every player as a big tile filling the screen: left half takes points away, right half adds them. */
export function Counter({ board, onPress, onAmount, onReset, onEdit, onSwap }: {
  board: ScoreBoard
  onPress: (id: string, delta: number) => void
  onAmount: (id: string) => void
  onReset: (id: string) => void
  onEdit: (id: string) => void
  onSwap: (a: string, b: string) => void
}) {
  const n = board.players.length
  const rows = standings(board)
  const leaders = board.rounds.length > 0 ? rows.filter((r) => r.rank === 1) : []
  const latest = board.rounds.slice(-24).reverse()
  const burstFor = (id: string) => { const r = latest.find((x) => x.scores[id] !== undefined); return r ? { sum: r.scores[id], at: r.at } : null }
  const portrait = n <= 2 ? 1 : n <= 8 ? 2 : 3
  const landscape = n <= 3 ? n : n === 4 ? 2 : n <= 10 ? Math.ceil(n / 2) : 4
  const columns = { '--p': portrait, '--l': landscape } as CSSProperties

  const fingers = useRef(new Map<number, { id: string; x: number; y: number; at: number; half: boolean }>())
  const carrier = useRef<number | null>(null)
  const dragging = useRef<string | null>(null)
  const dropped = useRef(0)
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null)
  const tileOf = (el: Element | null) => el?.closest<HTMLElement>('[data-player]') ?? null

  function down(e: PointerEvent<HTMLDivElement>) {
    const id = tileOf(e.target as Element)?.dataset.player
    if (e.button === 0 && id && n > 1) fingers.current.set(e.pointerId, { id, x: e.clientX, y: e.clientY, at: e.timeStamp, half: !!(e.target as Element).closest('[data-half]') })
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const f = fingers.current.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x
    const dy = e.clientY - f.y
    if (carrier.current === null) {
      if (Math.hypot(dx, dy) < (f.half ? GRAB_PX_HALF : GRAB_PX)) return
      // Holding − or + is already counting
      if (f.half && e.timeStamp - f.at > HOLD_MS) { fingers.current.delete(e.pointerId); return }
      carrier.current = e.pointerId
      dragging.current = f.id
      e.currentTarget.setPointerCapture(e.pointerId)
      navigator.vibrate?.(15)
      setDrag({ id: f.id, over: null })
    }
    if (carrier.current !== e.pointerId) return
    const tile = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-player]')).find((t) => t.dataset.player === f.id)
    if (tile) tile.style.translate = `${dx}px ${dy}px`
    const over = tileOf(document.elementsFromPoint(e.clientX, e.clientY).find((el) => { const t = tileOf(el); return t && t.dataset.player !== f.id }) ?? null)?.dataset.player ?? null
    setDrag((d) => (d && d.over !== over ? { ...d, over } : d))
  }
  function end(e: PointerEvent<HTMLDivElement>, drop: boolean) {
    const f = fingers.current.get(e.pointerId)
    fingers.current.delete(e.pointerId)
    if (carrier.current !== e.pointerId || !f) return
    e.currentTarget.querySelectorAll<HTMLElement>('[data-player]').forEach((t) => { t.style.translate = '' })
    carrier.current = null
    dragging.current = null
    dropped.current = e.timeStamp
    setDrag(null)
    if (drop && drag?.over) onSwap(f.id, drag.over)
  }

  return (
    <div
      style={columns}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
      // Letting go of a tile isn't a press on whatever is under it
      onClickCapture={(e) => { if (dropped.current && e.timeStamp - dropped.current < 300) { e.stopPropagation(); e.preventDefault() } }}
      className="grid h-full touch-none select-none auto-rows-fr grid-cols-[repeat(var(--p),minmax(0,1fr))] gap-1.5 px-1.5 landscape:grid-cols-[repeat(var(--l),minmax(0,1fr))]"
    >
      {board.players.map((p, i) => (
        <Tile
          key={p.id}
          player={p}
          total={rows.find((r) => r.player.id === p.id)?.total ?? 0}
          leading={leaders.length === 1 && leaders[0].player.id === p.id}
          burst={burstFor(p.id)}
          step={board.step}
          dense={n > 8}
          flipped={board.flip && n === 2 && i === 0}
          wide={portrait === 2 && n % 2 === 1 && i === n - 1}
          dragging={dragging}
          look={drag?.id === p.id ? 'carried' : drag?.over === p.id ? 'target' : null}
          onPress={(delta) => onPress(p.id, delta)}
          onAmount={() => onAmount(p.id)}
          onReset={() => onReset(p.id)}
          onEdit={() => onEdit(p.id)}
        />
      ))}
    </div>
  )
}
