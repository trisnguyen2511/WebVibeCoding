'use client'
// Chiến Tranh Trên Bàn — everything to press and to read while a battle is on.
import { useEffect, useRef, useState, type PointerEvent as Press, type ReactNode } from 'react'
import { FOCUS } from '@/components/tool-ui'
import { AGE_COST, AGES, FIGHTERS, POINTS, POWERS, WAVES, type Age, type Buy, type Side } from '@/lib/games/ar/war'
import { colorOf, type War } from '@/lib/games/ar/war-room'
import { cx, HoldButton } from './camera'
import { AGE_ICON, POWER_ICON } from './war-names'

/** Dark glass: what everything to press lies on. */
export const GLASS = 'border border-white/15 bg-[#0F0F1A]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
/** The same as the bottom of the screen: a sheet with round shoulders. */
export const SHEET = 'rounded-t-[28px] border-t border-white/15 bg-[#0F0F1A]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'

const FACES = ['mo', ...FIGHTERS] as const
/** The soldier himself, as he looks in this age and in the colours of this side. */
export function Portrait({ who, age, side, dim, className = 'h-10 w-10' }: { who: Buy; age: Age; side: Side; dim?: boolean; className?: string }) {
  return <span aria-hidden className={cx('block shrink-0 bg-no-repeat', className, dim && 'opacity-60')} style={{ backgroundImage: `url(/games/ar/linh-${side ? 'xanh' : 'do'}.webp)`, backgroundSize: '800% 300%', backgroundPosition: `${(FACES.indexOf(who) / 7) * 100}% ${age * 50}%` }} />
}

/** From the stone age to the modern one: where one is, and how far it is to the next. */
export function AgeTrack({ age, merit, top }: { age: Age; merit: number; top: Age }) {
  const part = (i: number) => (age > i ? 1 : age === i && i < top ? Math.min(1, merit / (AGE_COST[i] ?? 1)) : 0)
  return (
    <ol className="flex items-center gap-1.5 text-xs [@media(max-height:500px)]:hidden" aria-label="Các thời đại" data-testid="ages">
      {AGES.map((name, i) => (
        <li key={name} className={cx('flex items-center gap-1.5', i < 2 && 'flex-1')} aria-current={i === age ? 'step' : undefined}>
          <span className={cx('flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-semibold', i === age ? 'bg-accent text-white' : i < age ? 'text-accent-soft' : 'text-white/60')}><span aria-hidden>{AGE_ICON[i]}</span>{name}</span>
          {i < 2 && <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-accent-soft transition-[width]" style={{ width: `${part(i) * 100}%` }} /></span>}
        </li>
      ))}
    </ol>
  )
}

/** Across the whole screen for a moment: this is a new age. */
export function Dawn({ age }: { age: Age }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[24%] z-[2] flex justify-center motion-safe:animate-[dawn_2.2s_ease-out_both]" data-testid="dawn" aria-hidden>
      <style>{'@keyframes dawn{0%{opacity:0;transform:scale(1.7) rotate(-3deg)}12%{opacity:1;transform:scale(.94) rotate(-3deg)}20%,78%{opacity:1;transform:scale(1) rotate(-3deg)}100%{opacity:0;transform:scale(1.06) rotate(-3deg)}}'}</style>
      <p className="text-center font-display font-bold uppercase leading-none text-white" style={{ textShadow: '0 0 2px #15122B, 3px 3px 0 #15122B, -2px -2px 0 #15122B, 2px -2px 0 #15122B, -2px 2px 0 #15122B, 0 6px 24px rgba(255,160,60,0.8)' }}>
        <span className="block text-lg tracking-[0.3em] text-[#FFD65A]">Lên đời</span>
        <span className="block text-5xl">{AGES[age]}</span>
      </p>
    </div>
  )
}

/** A spot on the screen: -1..1, up is +. */
export type Finger = readonly [number, number]
export const fingerOf = (e: Press): Finger => {
  const r = (e.currentTarget.closest('[data-phase]') ?? document.documentElement).getBoundingClientRect()
  return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
/** Look here: the thing the lesson is about. */
const GLOW = 'outline outline-[3px] outline-offset-2 outline-white animate-pulse motion-reduce:animate-none'
/** The finger has to leave the button this far behind (pixels) before it counts as carrying something out. */
const OUT = 26

/**
 * One thing to buy. `done` 0..1 fills it from below. With `onCarry` it can also be dragged out onto the field: told where
 * the finger is, then `onPut` when it lets go (null: changed their mind).
 */
export function Item({ icon, name, price, label, dim, tall, lean, glow, on, done = 0, onClick, onCarry, onPut, children }: { icon: ReactNode; name: string; price?: number; label: string; dim: boolean; tall?: boolean; /** One of eight in a row: no name, the price below. */ lean?: boolean; glow?: boolean; /** One of several, and this is the one. */ on?: boolean; done?: number; onClick: () => void; onCarry?: (at: Finger) => void; onPut?: (at: Finger | null) => void; children?: ReactNode }) {
  const from = useRef<{ y: number; out: boolean } | null>(null)
  /** A finger that carried something out has not pressed the button, whatever the browser says afterwards. */
  const carried = useRef(false)
  const [out, setOut] = useState(false)
  const end = (e: Press, put: boolean) => {
    const was = from.current
    from.current = null
    setOut(false)
    if (!was?.out) return
    setTimeout(() => { carried.current = false })
    onPut?.(put && was.y - e.clientY > OUT ? fingerOf(e) : null)
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={() => { if (!carried.current) onClick() }}
      onPointerDown={(e) => {
        carried.current = false
        if (!onCarry) return
        from.current = { y: e.clientY, out: false }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const f = from.current
        if (!f) return
        if (!f.out) {
          if (f.y - e.clientY < OUT) return
          f.out = carried.current = true
          setOut(true)
        }
        onCarry?.(fingerOf(e))
      }}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
      className={cx('relative overflow-hidden rounded-2xl border px-1 py-1 text-center transition-transform active:scale-95 motion-reduce:transition-none', FOCUS, on ? 'border-white bg-accent' : 'bg-white/10', out ? 'scale-95 border-white' : !on && 'border-white/15', tall ? 'min-h-[110px] [@media(max-height:500px)]:min-h-[52px]' : 'min-h-[52px]', dim && 'text-white/60', glow && GLOW)}
      style={{ touchAction: 'none' }}
    >
      {done > 0 && <span aria-hidden className="absolute inset-x-0 bottom-0 bg-white/20" style={{ height: `${done * 100}%` }} />}
      <span className={cx('relative flex items-center justify-center gap-x-1', lean && 'flex-col')}>
        {typeof icon === 'string' ? <span aria-hidden className={cx('text-lg leading-6', dim && 'opacity-60')}>{icon}</span> : icon}
        {price !== undefined && <span className={cx('font-mono font-bold', lean ? 'text-xs' : 'text-sm [@media(max-height:500px)_and_(max-width:760px)]:text-xs')}>{price}</span>}
      </span>
      {!lean && <span className="relative block truncate text-xs">{name}</span>}
      {children}
    </button>
  )
}

export function AgeButton({ merit, age, top, glow, onEvolve, onNo }: { merit: number; age: Age; /** As far as this battle goes. */ top: Age; glow: boolean; onEvolve: () => void; onNo: (text: string) => void }) {
  const cost = age >= top ? undefined : AGE_COST[age]
  const ripe = cost !== undefined && merit >= cost
  const next = cost === undefined ? null : AGES[age + 1]
  return (
    <button
      type="button"
      data-testid="age"
      aria-label={next ? `Lên ${next}, cần ${cost} chiến công, đang có ${merit}` : `Đã ở thời ${AGES[age]}, đang có ${merit} chiến công`}
      onClick={() => (ripe ? onEvolve() : onNo(cost !== undefined ? `Cần thêm ${cost - merit} chiến công: đánh địch và giữ mỏ` : age < 2 ? 'Màn này chỉ tới đây, dùng chiến công cho tuyệt chiêu' : 'Đã ở thời cao nhất, dùng chiến công cho tuyệt chiêu'))}
      className={cx('relative min-h-[44px] min-w-[104px] flex-1 overflow-hidden rounded-2xl border px-3 text-left', FOCUS, ripe ? 'animate-pulse border-white bg-accent motion-reduce:animate-none' : 'border-white/15 bg-white/10', glow && GLOW)}
    >
      {!ripe && cost !== undefined && <span aria-hidden className="absolute inset-y-0 left-0 bg-accent/50" style={{ width: `${(merit / cost) * 100}%` }} />}
      <span className="relative block font-mono text-xs font-bold">⭐ {merit}{cost !== undefined && `/${cost}`}</span>
      <span className="relative block truncate text-xs font-semibold">{next ? `Lên ${next}` : AGES[age]}</span>
    </button>
  )
}

/**
 * Press to see how wide it falls. Aim by turning the phone, or carry the finger out onto the field and aim with that; let
 * go to strike. `onAim` is told the finger's place once it has left the button, until then true.
 */
export function PowerButton({ age, merit, rest, onAim, onStrike, onNo }: { age: Age; merit: number; rest: number; onAim: (at: Finger | boolean) => void; onStrike: (at: Finger | null) => void; onNo: (text: string) => void }) {
  const { name, cost } = POWERS[age]
  const [aiming, setAiming] = useState(false)
  const from = useRef<{ x: number; y: number; out: boolean } | null>(null)
  const ready = merit >= cost && rest <= 0.05
  const no = () => onNo(rest > 0.05 ? `${name} còn nghỉ ${Math.ceil(rest)} giây` : `${name} cần ${cost} chiến công`)
  const end = () => {
    from.current = null
    setAiming(false)
    onAim(false)
  }
  const tell = useRef(onAim)
  tell.current = onAim
  // The battle may end with the finger still on it.
  useEffect(() => () => { if (from.current) tell.current(false) }, [])
  return (
    <button
      type="button"
      aria-label={`${name}, ${cost} chiến công`}
      aria-disabled={!ready}
      onPointerDown={(e) => {
        if (!ready) return no()
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = { x: e.clientX, y: e.clientY, out: false }
        setAiming(true)
        onAim(true)
      }}
      onPointerMove={(e) => {
        const f = from.current
        if (!f) return
        f.out ||= Math.hypot(e.clientX - f.x, e.clientY - f.y) > 2 * OUT
        if (f.out) onAim(fingerOf(e))
      }}
      onPointerUp={(e) => {
        const f = from.current
        if (!f) return
        const at = f.out ? fingerOf(e) : null
        end()
        onStrike(at)
      }}
      onPointerCancel={end}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (ready) onStrike(null); else no() } }}
      className={cx('min-h-[52px] w-[84px] rounded-2xl border px-1 text-center', FOCUS, aiming ? 'border-white bg-white text-black' : ready ? 'border-white bg-white/20' : 'border-white/15 bg-white/10 text-white/60')}
      style={{ touchAction: 'none' }}
    >
      <span className="flex items-center justify-center gap-1"><span aria-hidden className={cx('text-lg leading-6', !ready && 'opacity-60')}>{POWER_ICON[age]}</span><span className="font-mono text-xs font-bold">{rest > 0.05 ? `${Math.ceil(rest)}s` : `⭐${cost}`}</span></span>
      <span className="block truncate text-xs">{name}</span>
    </button>
  )
}

/** Both castles and the clock, and who has which mine. */
export function Score({ war }: { war: War }) {
  const { snap, names, side } = war
  const one = (s: Side) => (
    <div className="min-w-0 flex-1">
      <p className={cx('flex gap-1 text-xs', s === 1 && 'justify-end', s === side ? 'font-bold' : 'text-white/85')}>
        {snap.mode !== 'quan' && <span role="img" aria-label={AGES[snap.camps[s].age]}>{AGE_ICON[snap.camps[s].age]}</span>}
        <span className="truncate">{snap.wave >= 0 && s !== side ? (snap.wave ? `Đợt ${snap.wave}` : 'Sắp tới') : names[s]}</span>
        {snap.mode === 'mo' && <b className="shrink-0 font-mono" aria-label={`${snap.camps[s].points} trên ${POINTS.win} điểm`}>{snap.camps[s].points}<span className="font-normal text-white/70">/{POINTS.win}</span></b>}
        {snap.mode === 'quan' && <b className="shrink-0 font-mono">{snap.units.filter((u) => u.side === s).length}</b>}
      </p>
      <div className={cx('mt-1 flex h-2.5 overflow-hidden rounded-full bg-white/20', s === 0 && 'justify-start', s === 1 && 'justify-end')} role="meter" aria-label={`${snap.mode === 'quan' ? 'Quân còn lại của' : 'Thành'} ${names[s]}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(snap.camps[s].hp * 100)}>
        <div className="h-full rounded-full transition-[width]" style={{ width: `${(snap.wave >= 0 && s !== side ? Math.min(1, Math.max(0, 1 - (WAVES.first + WAVES.every * snap.wave - snap.time) / WAVES.every)) : snap.camps[s].hp) * 100}%`, backgroundColor: colorOf(s) }} />
      </div>
    </div>
  )
  return (
    <div className={cx('flex min-h-[48px] items-center gap-2.5 rounded-2xl px-3 py-1.5 text-left', GLASS)}>
      {one(0)}
      <div className="text-center">
        <span className="font-mono text-sm font-bold tabular-nums">{snap.wave >= 0 ? clock(snap.time) : snap.mode === 'quan' && snap.stage === 'place' && war.code ? `⏳${snap.count}` : snap.mode === 'tru' ? `⏳${clock(Math.max(0, Math.ceil(snap.last - snap.time)))}` : clock(snap.time)}</span>
        {snap.mode !== 'quan' && snap.rate && <span className="ml-1 text-xs" role="img" aria-label="Đang chạy nhanh gấp đôi">⏩</span>}
        {snap.mode !== 'quan' && <span className="mt-0.5 flex justify-center gap-1" role="img" aria-label={`Mỏ vàng: bạn giữ ${snap.mines.filter((c) => c.owner === side).length}, địch giữ ${snap.mines.filter((c) => c.owner === 1 - side).length}`}>
          {snap.mines.map((c, i) => <span key={i} className="h-2 w-2 rounded-full border border-white/60" style={{ backgroundColor: c.owner === null ? 'transparent' : colorOf(c.owner) }} />)}
        </span>}
      </div>
      {one(1)}
    </div>
  )
}

export function FireButton({ reload, onFire }: { reload: number; onFire: () => void }) {
  const ready = reload <= 0.05
  return (
    <HoldButton label="Bắn nỏ" disabled={!ready} every={150} onAct={onFire} className="h-[80px] w-[80px] bg-accent text-lg">{ready ? 'Bắn' : <span className="font-mono text-base">{reload.toFixed(1)}</span>}</HoldButton>
  )
}
