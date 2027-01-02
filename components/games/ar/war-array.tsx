'use client'
// Chiến Tranh Trên Bàn, Xếp quân — setting up an army: pick a soldier, tap or stroke the field to put him there.
//   drag one of mine: move him; tap one of mine: take him back for his full price
import { useEffect, useRef, useState, type RefObject } from 'react'
import { FOCUS } from '@/components/tool-ui'
import { AGES, ARRAY, arrayCost, FIGHTERS, SINCE, SPEC, WALL, type Age, type Command, type Fighter, type Side } from '@/lib/games/ar/war'
import type { War } from '@/lib/games/ar/war-room'
import { play } from '@/lib/games/ar/war-sound'
import { cx } from './camera'
import { fingerOf, Item, Portrait, SHEET, type Finger } from './war-hud'
import type { WarView } from './war-scene'

const STILL = 12
/** Steps between two soldiers put there in one stroke. */
const APART = 0.85
/** Out of a thumb's way, and wide enough to see where he will stand. */
const RING = 0.55

export interface Brush { what: Fighter; age: Age }

/** The best that there is gold for. */
export const firstBrush = (war: War): Brush => {
  const only = war.mission?.setup.only?.[war.side]
  return { what: FIGHTERS.find((k) => only?.includes(k) ?? true) ?? 'kiem', age: 0 }
}

/** Is this my half, far enough from the middle? */
export const myHalf = (side: Side, x: number) => (side === 0 ? x <= -ARRAY.apart : x >= ARRAY.apart) && Math.abs(x) <= WALL - 1

export function ArrayHand({ view, war, brush, onNote }: { view: RefObject<WarView>; war: War; brush: Brush; onNote: (text: string | null) => void }) {
  const finger = useRef<{ id: number; x: number; y: number; moved: boolean; mine: boolean; last: { x: number; z: number } | null } | null>(null)
  const why = (x: number) => {
    const { snap, side } = war
    const army = snap.units.filter((u) => u.side === side)
    if (!myHalf(side, x)) return 'Chỉ xếp được trên nửa sân của bạn'
    if (army.length >= ARRAY.most) return `Đủ ${ARRAY.most} lính rồi`
    const short = arrayCost(brush.what, brush.age) - snap.camps[side].gold
    return short > 0 ? `Thiếu ${short} vàng` : null
  }
  const put = (at: Finger, first: boolean) => {
    const f = finger.current
    const spot = view.current?.place(at, RING)
    if (!f || !spot) return
    if (f.last && Math.hypot(f.last.x - spot.x, f.last.z - spot.z) < APART) return
    const no = why(spot.x)
    if (no) {
      if (first) { play('no'); onNote(no) }
      return
    }
    f.last = spot
    navigator.vibrate?.(8)
    play('buy')
    war.do({ c: 'put', ...brush, x: spot.x, z: spot.z })
  }
  const stop = () => {
    finger.current = null
    view.current?.place(null)
    view.current?.letGo()
  }
  // Time may run out with a finger still on the field.
  useEffect(() => () => {
    if (!finger.current) return
    view.current?.place(null)
    view.current?.letGo()
  }, [view])
  return (
    <div
      data-testid="array-field"
      className="absolute inset-0"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (finger.current || !view.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const at = fingerOf(e)
        const mine = !!view.current.grab(...at, 'one')
        finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, mine, last: null }
        if (!mine) view.current.place(at, RING)
      }}
      onPointerMove={(e) => {
        const f = finger.current
        if (!f || f.id !== e.pointerId) return
        if (!f.moved && Math.hypot(e.clientX - f.x, e.clientY - f.y) < STILL) return
        f.moved = true
        if (f.mine) view.current?.drag(...fingerOf(e))
        else put(fingerOf(e), false)
      }}
      onPointerUp={(e) => {
        const f = finger.current
        if (!f || f.id !== e.pointerId) return
        const at = fingerOf(e)
        if (f.mine) {
          const go = view.current?.send(...at)
          if (go && f.moved) {
            if (myHalf(war.side, go.x)) war.do({ c: 'move', ...go })
            else { play('no'); onNote('Chỉ xếp được trên nửa sân của bạn') }
          } else if (go) {
            play('tick')
            war.do({ c: 'lift', ids: go.ids })
          }
        } else if (!f.moved) put(at, true)
        stop()
      }}
      onPointerCancel={stop}
    />
  )
}

/** Bottom of the screen while setting up. */
export function ArrayBar({ war, brush, onBrush, onNote }: { war: War; brush: Brush; onBrush: (b: Brush) => void; onNote: (text: string) => void }) {
  const { snap, side, mission, code } = war
  const mine = snap.camps[side]
  const top = mission?.setup.top?.[side] ?? 2
  const only = mission?.setup.only?.[side]
  const army = snap.units.filter((u) => u.side === side).length
  const [sure, setSure] = useState(false)
  const act = (cmd: Command) => { play('tick'); war.do(cmd) }
  const foe = snap.units.filter((u) => u.side !== side).length
  return (
    <div className={cx('pointer-events-none absolute inset-x-0 bottom-0 space-y-2 pt-3 [&_button]:pointer-events-auto', SHEET)} style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', paddingLeft: 'max(0.75rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))' }}>
      <div className="flex items-end justify-between gap-2">
        <p className="font-mono text-sm" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
          <span className="text-lg font-bold" data-testid="gold">🪙 {mine.gold}</span>
          <span className="ml-1.5 text-white/85">quân {army}/{ARRAY.most}{!code && ` · địch ${foe}`}</span>
        </p>
        {mine.ready
          ? <p className="rounded-xl bg-black/65 px-4 py-3 text-sm font-semibold" role="status">Xong! Chờ đối thủ xếp quân</p>
          : <button type="button" disabled={!army} onClick={() => { navigator.vibrate?.([20, 30, 40]); act({ c: 'ready' }) }} className={cx('min-h-[52px] rounded-2xl bg-accent px-7 font-display text-lg font-bold disabled:bg-white/25', FOCUS)}>{code ? 'Xong' : 'Đánh!'}</button>}
      </div>
      {!mine.ready && (
        <>
          <div className="flex gap-2">
            {top > 0 && (
              <div className="grid flex-1 auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-white/15 bg-white/10 p-1" role="group" aria-label="Lính thời nào">
                {AGES.slice(0, top + 1).map((name, age) => (
                  <button key={name} type="button" aria-pressed={brush.age === age} onClick={() => { play('tick'); onBrush({ age: age as Age, what: SINCE[brush.what] > age ? (FIGHTERS.find((k) => SINCE[k] <= age && (only?.includes(k) ?? true)) ?? 'kiem') : brush.what }) }} className={cx('min-h-[44px] truncate rounded-lg px-1 text-xs font-semibold', FOCUS, brush.age === age ? 'bg-white text-black' : 'text-white/85')}>{name}</button>
                ))}
              </div>
            )}
            <button type="button" onClick={() => act({ c: 'auto' })} className={cx('min-h-[44px] rounded-2xl border border-white/15 bg-white/10 px-3 text-sm font-semibold', FOCUS, !top && 'flex-1')}>Xếp giúp</button>
            <button type="button" disabled={!army} onBlur={() => setSure(false)} onClick={() => { if (sure) act({ c: 'lift' }); setSure(!sure) }} className={cx('min-h-[44px] rounded-xl border border-white/20 px-3 text-sm font-semibold disabled:opacity-50', FOCUS, sure ? 'bg-white text-black' : 'bg-white/10', !top && 'flex-1')}>{sure ? 'Xoá hết?' : 'Xoá'}</button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 [@media(max-height:500px)]:grid-cols-7">
            {FIGHTERS.filter((k) => SINCE[k] <= brush.age && (only?.includes(k) ?? true)).map((k) => {
              const cost = arrayCost(k, brush.age)
              const { name } = SPEC[brush.age][k]
              return <Item key={k} icon={<Portrait who={k} age={brush.age} side={side} dim={mine.gold < cost} />} name={name} price={cost} dim={mine.gold < cost} glow={false} on={k === brush.what} label={`Chọn ${name}, ${cost} vàng`} onClick={() => { play('tick'); onBrush({ ...brush, what: k }); if (mine.gold < cost) onNote(`Thiếu ${cost - mine.gold} vàng`) }} />
            })}
          </div>
        </>
      )}
    </div>
  )
}
