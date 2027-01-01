'use client'
import { useEffect, useRef, useState } from 'react'
import { Portal } from '@/components/portal'
import { COLORS, seat, SLOTS, type Player } from '@/lib/chop-mau/core'
import type { Engine, View } from '@/lib/chop-mau/engine'
import { buzz, sounds } from '@/lib/chop-mau/sound'
import { ColorIcon, colorLabel, cx } from './ui'

interface Burst { key: number; slot: number; points: number }
interface Noise { key: number; slot: number }

/** Re-renders a few times a second while the clock matters, and hands back the engine's "now". */
function useClock(engine: Engine, every: number) {
  const [now, setNow] = useState(() => engine.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(engine.now()), every)
    return () => clearInterval(timer)
  }, [engine, every])
  return now
}

/** While the phone is a piece of the board, the page behind must not scroll, zoom or get selected. */
function useLockedPage() {
  useEffect(() => {
    const html = document.documentElement
    const before = { overflow: html.style.overflow, overscroll: html.style.overscrollBehavior }
    html.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    const stop = (e: Event) => e.preventDefault()
    document.addEventListener('contextmenu', stop)
    document.addEventListener('gesturestart', stop)
    return () => {
      html.style.overflow = before.overflow
      html.style.overscrollBehavior = before.overscroll
      document.removeEventListener('contextmenu', stop)
      document.removeEventListener('gesturestart', stop)
    }
  }, [])
}

function Countdown({ engine, view, me, spare, sound, onCancel }: { engine: Engine; view: View; me: Player | undefined; spare: boolean; sound: boolean; onCancel?: () => void }) {
  const now = useClock(engine, 100)
  const left = Math.max(1, Math.ceil((view.startAt - now) / 1000))
  const said = useRef(0)
  useEffect(() => {
    if (said.current === left) return
    said.current = left
    if (sound) sounds.tick()
  }, [left, sound])
  const c = me ? COLORS[me.color] : null
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center" style={{ backgroundColor: c?.hex ?? '#08080E', color: c?.ink ?? '#FAFAFA' }}>
      {me ? (
        <>
          <p className="font-display text-lg font-semibold opacity-80">{me.name}, bạn là</p>
          <ColorIcon color={me.color} className="h-[26vmin] w-[26vmin]" />
          <p className="font-display text-3xl font-bold">{colorLabel(me.color)}</p>
        </>
      ) : spare ? (
        <>
          <span aria-hidden className="flex h-[26vmin] w-[26vmin] items-center justify-center rounded-3xl border-4 border-dashed border-white/50 text-[13vmin]">📱</span>
          <p className="font-display text-3xl font-bold">Máy phụ</p>
          <p className="text-sm text-white/70">Không có màu riêng. Màu của mọi người sẽ nhảy tới máy này.</p>
        </>
      ) : (
        <p className="font-display text-2xl font-bold">Ván sắp bắt đầu</p>
      )}
      <p key={left} className="cm-count font-mono text-[28vmin] font-bold leading-none" aria-live="assertive">{left}</p>
      <p className="font-display text-xl font-semibold">Đặt máy ngửa lên bàn!</p>
      {onCancel && (
        <button type="button" onClick={onCancel} className="mt-2 min-h-[44px] rounded-full border-2 border-current px-6 text-sm font-semibold opacity-80">
          Huỷ ván
        </button>
      )}
    </div>
  )
}

function TimeBar({ engine, view, sound }: { engine: Engine; view: View; sound: boolean }) {
  const now = useClock(engine, 200)
  const total = Math.max(1, view.endAt - view.startAt)
  const left = Math.max(0, view.endAt - now)
  const seconds = Math.ceil(left / 1000)
  const hurry = seconds <= 5 && left > 0
  const said = useRef(0)
  useEffect(() => {
    if (!hurry || said.current === seconds) return
    said.current = seconds
    if (sound) sounds.hurry()
  }, [hurry, seconds, sound])
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1.5 bg-white/10" role="timer" aria-label={`Còn ${seconds} giây`}>
      <div className={cx('h-full bg-white transition-[width] duration-200 ease-linear', hurry && 'cm-blink')} style={{ width: `${(left / total) * 100}%` }} />
    </div>
  )
}

function Board({ engine, view, sound }: { engine: Engine; view: View; sound: boolean }) {
  const here = view.board.flatMap((t, c) => (t && t.at === engine.me ? [c] : []))
  // Places are kept in a ref so a colour that just arrived is on screen in this very frame.
  const slots = useRef<(number | null)[]>([])
  slots.current = seat(slots.current, here, Math.random)
  const [bursts, setBursts] = useState<Burst[]>([])
  const [noise, setNoise] = useState<Noise | null>(null)
  const nextKey = useRef(1)
  const withNoise = view.room?.settings.noise ?? false

  // Static shows up in an empty place for a moment, now and then. It is only there to fool the eye.
  useEffect(() => {
    if (!withNoise) return
    let show: ReturnType<typeof setTimeout>
    let hide: ReturnType<typeof setTimeout>
    const plan = () => {
      show = setTimeout(() => {
        const free = slots.current.flatMap((c, i) => (c === null && i < SLOTS ? [i] : []))
        if (free.length) setNoise({ key: nextKey.current++, slot: free[Math.floor(Math.random() * free.length)] })
        hide = setTimeout(() => setNoise(null), 1100 + Math.random() * 900)
        plan()
      }, 3500 + Math.random() * 4500)
    }
    plan()
    return () => {
      clearTimeout(show)
      clearTimeout(hide)
    }
  }, [withNoise])

  const tap = (color: number, slot: number) => {
    const double = view.board[color]?.x2 ?? false
    const points = engine.tap(color)
    if (!points) return
    if (sound) sounds.tap(color, double)
    buzz(double ? 30 : 15)
    const key = nextKey.current++
    setBursts((list) => [...list.slice(-5), { key, slot, points }])
    setTimeout(() => setBursts((list) => list.filter((b) => b.key !== key)), 520)
  }

  return (
    <div className="absolute inset-0 flex flex-col gap-1.5 p-1.5 pt-3">
      {slots.current.map((color, i) => {
        const tile = color === null ? null : view.board[color]
        const static_ = color === null && noise?.slot === i ? noise : null
        return (
          <div key={i} className="relative min-h-0 flex-1 overflow-hidden rounded-[28px] border border-white/[0.06]">
            {color !== null && tile && (
              <button
                key={`${color}-${tile.n}`}
                type="button"
                aria-label={`${colorLabel(color)}${tile.x2 ? ', ô nhân đôi' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault()
                  tap(color, i)
                }}
                className="cm-pop absolute inset-0 flex items-center justify-center gap-[4vmin] outline-none"
                style={{ backgroundColor: COLORS[color].hex, color: COLORS[color].ink }}
              >
                <ColorIcon color={color} className="h-[min(42vmin,62%)] w-auto" />
                {tile.x2 && <span className="font-mono text-[18vmin] font-bold leading-none">×2</span>}
                {tile.x2 && <span aria-hidden className="cm-ring pointer-events-none absolute inset-3 rounded-[20px] border-[6px] border-dashed border-current opacity-70" />}
              </button>
            )}
            {static_ && (
              <button
                key={static_.key}
                type="button"
                aria-label="Ô nhiễu"
                onPointerDown={(e) => {
                  e.preventDefault()
                  if (sound) sounds.miss()
                  setNoise(null)
                }}
                className="cm-static absolute inset-0 outline-none"
              />
            )}
            {bursts.filter((b) => b.slot === i).map((b) => (
              // White, not the colour that left: another colour may already be landing in this very place.
              <span key={b.key} aria-hidden className="pointer-events-none absolute inset-0">
                <span className="cm-burst absolute inset-0 bg-white" />
                <span className="cm-plus absolute inset-0 flex items-center justify-center font-mono text-[22vmin] font-bold text-white [text-shadow:0_2px_12px_rgb(0_0_0/0.55)]">+{b.points}</span>
              </span>
            ))}
          </div>
        )
      })}
    </div>
  )
}

/**
 * The phone as a piece of the board: the countdown, then nothing but colours to tap, edge to edge.
 * Rendered over the whole page — the header, the address bar's leftovers, everything.
 */
export function Table({ engine, view, sound }: { engine: Engine; view: View; sound: boolean }) {
  useLockedPage()
  const room = view.room
  const me = room?.players.find((p) => p.id === engine.me)
  const seated = room?.seats.includes(engine.me) ?? false
  const spare = room?.extras.some((x) => x.id === engine.me) ?? false
  const phase = view.phase
  const was = useRef(phase)
  useEffect(() => {
    if (was.current === phase) return
    if (sound && phase === 'play' && was.current === 'countdown') sounds.go()
    if (sound && phase === 'over') sounds.end()
    if (phase === 'over') buzz(200)
    was.current = phase
  }, [phase, sound])

  return (
    <Portal>
      <div className="no-callout fixed inset-0 z-[80] touch-none select-none overflow-hidden bg-[#08080E] text-[#FAFAFA]" data-phase={phase}>
        {phase === 'countdown' && <Countdown engine={engine} view={view} me={seated ? me : undefined} spare={seated && spare} sound={sound} onCancel={engine.host ? () => engine.toLobby() : undefined} />}
        {phase === 'play' && seated && (
          <>
            <TimeBar engine={engine} view={view} sound={sound} />
            <Board engine={engine} view={view} sound={sound} />
          </>
        )}
        {phase === 'play' && !seated && (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
            <TimeBar engine={engine} view={view} sound={false} />
            <p className="font-display text-2xl font-bold">Ván đang chơi</p>
            <p className="text-sm text-white/70">{spare ? 'Máy này vào sau nên chưa có màu nhảy tới. Từ ván kế tiếp nó là một phần của bàn chơi.' : 'Bạn vào sau nên ngồi xem ván này. Ván kế tiếp sẽ có màu của bạn.'}</p>
          </div>
        )}
        {phase === 'over' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
            <p className="cm-count font-display text-[16vmin] font-bold leading-none">Hết giờ!</p>
            <p className="text-sm text-white/70">Đang đếm điểm…</p>
          </div>
        )}
      </div>
    </Portal>
  )
}
