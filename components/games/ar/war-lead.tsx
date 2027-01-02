'use client'
// Chiến Tranh Trên Bàn — one soldier led by hand: a stick to run with, and his great blow.
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { FOCUS } from '@/components/tool-ui'
import { LEAD, SPEC, type Command } from '@/lib/games/ar/war'
import type { UnitView } from '@/lib/games/ar/war-room'
import { cx, HoldButton } from './camera'
import { iconOf } from './war-names'
import type { WarView } from './war-scene'

/** Pixels from the middle of the stick to its edge. */
const FAR = 52
/** Said again this often (ms) while the finger is down: the phone may turn meanwhile, and a word is only good for a second. */
const SAY_MS = 110

export function Lead({ view, unit, slash, gold, felled, left, onDo, onSlash, children }: {
  view: RefObject<WarView>
  unit: UnitView
  /** Seconds until the next great blow. */
  slash: number
  gold: number
  /** So far in this battle, by hand. */
  felled: number
  /** For the other hand: the stick on the right. */
  left: boolean
  onDo: (c: Command) => void
  onSlash: () => void
  /** What to buy meanwhile, eight in a row. */
  children: ReactNode
}) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null)
  const at = useRef<readonly [number, number]>([0, 0])
  const knob = useRef<HTMLSpanElement>(null)
  const [down, setDown] = useState(false)
  const say = useCallback(() => onDo({ c: 'steer', ...(view.current?.steer(...at.current) ?? { dx: 0, dz: 0 }) }), [onDo, view])
  useEffect(() => {
    if (!down) return
    const timer = setInterval(say, SAY_MS)
    return () => clearInterval(timer)
  }, [down, say])
  const move = (e: PointerEvent) => {
    const s = stick.current
    if (!s || s.id !== e.pointerId) return
    const [x, y] = [e.clientX - s.x, e.clientY - s.y]
    const over = Math.max(1, Math.hypot(x, y) / FAR)
    at.current = [x / over / FAR, -y / over / FAR]
    if (knob.current) knob.current.style.transform = `translate(${x / over}px, ${y / over}px)`
  }
  const end = (e: PointerEvent) => {
    if (stick.current?.id !== e.pointerId) return
    stick.current = null
    at.current = [0, 0]
    if (knob.current) knob.current.style.transform = ''
    setDown(false)
    onDo({ c: 'steer', dx: 0, dz: 0 })
  }
  const ready = slash <= 0.05
  return (
    <div className={cx('pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 bg-gradient-to-t from-black/75 to-transparent pt-6 [&_button]:pointer-events-auto', left && 'flex-row-reverse')} style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', paddingLeft: 'max(0.75rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))' }}>
      <div
        data-testid="stick"
        role="group"
        aria-label="Cần gạt để chạy"
        className="pointer-events-auto flex h-44 w-44 items-center justify-center"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (stick.current) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const r = e.currentTarget.getBoundingClientRect()
          stick.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 }
          move(e)
          setDown(true)
          say()
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        <span className={cx('flex h-32 w-32 items-center justify-center rounded-full border-2 bg-black/50', down ? 'border-white' : 'border-white/40')}>
          <span ref={knob} className={cx('h-14 w-14 rounded-full border border-white/50', down ? 'bg-white' : 'bg-white/70')} />
        </span>
      </div>
      <div className="order-first grid basis-full grid-cols-8 gap-1.5 [@media(max-height:500px)]:order-none [@media(max-height:500px)]:min-w-0 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:basis-0">{children}</div>
      <div className="flex flex-col items-center gap-3">
        <button type="button" onClick={() => onDo({ c: 'lead', id: null })} className={cx('min-h-[44px] rounded-full border border-white/25 bg-black/60 px-4 text-sm font-semibold', FOCUS)}>Thôi cầm</button>
        <HoldButton label={ready ? 'Ra đòn' : `Ra đòn, còn ${Math.ceil(slash)} giây`} disabled={!ready} every={250} onAct={onSlash} className="relative h-[92px] w-[92px] overflow-hidden bg-accent text-base">
          {!ready && <span aria-hidden className="absolute inset-x-0 bottom-0 bg-black/45" style={{ height: `${(slash / LEAD.every) * 100}%` }} />}
          <span className="relative">{ready ? 'Ra đòn' : <span className="font-mono">{Math.ceil(slash)}</span>}</span>
        </HoldButton>
      </div>
      <p className="absolute inset-x-0 bottom-full flex justify-center">
        <span className="flex items-center gap-2 rounded-full border border-white/15 bg-[#0F0F1A]/80 px-3 py-1.5 text-xs font-semibold" role="meter" aria-label={`Máu của ${SPEC[unit.age][unit.kind].name} bạn đang cầm`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(unit.hp * 100)}>
          <span className="font-mono">🪙 {gold}</span>
          <span>{iconOf(unit.kind, unit.age)} {SPEC[unit.age][unit.kind].name}</span>
          <span className="font-mono" aria-label={`Đã tự tay hạ ${felled}`}>⚔️ {felled}</span>
          <span className="h-2 w-16 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-white transition-[width]" style={{ width: `${unit.hp * 100}%` }} /></span>
        </span>
      </p>
    </div>
  )
}
