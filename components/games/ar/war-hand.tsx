'use client'
// Chiến Tranh Trên Bàn — fingers on the field.
//   on a soldier of mine: drag to send him and his kind around him; hold still first to take everybody nearby
//   tap a soldier: he and his kind stay picked, tap again for all of his kind; then tap where they should go
//   a line drawn around some of them picks those
//   tap an enemy: the crossbow shoots at him
// Whoever is picked by a tap can also be led by hand (`onChief`).
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Mark } from '@/lib/games/ar/war'
import { ROLE } from './war-names'
import type { Picked, WarView } from './war-scene'
import { fingerOf, type Finger } from './war-hud'

/** Pixels a finger may tremble and still have tapped. */
const STILL = 12
const HOLD_MS = 450
/** Picked and then forgotten: let go after this long. */
const FORGET_MS = 9000

const words = ({ kind, count, mixed }: Picked) => (mixed ? `${count} lính` : `${count} ${ROLE[kind][0].toLowerCase()}`)

export function Hand({ view, onHold, onChief, onSend, onFire, onMiss }: {
  view: RefObject<WarView>
  /** What the finger has, in words. */
  onHold: (text: string | null) => void
  /** Somebody waits for a word: he could be led by hand. */
  onChief: (who: ReturnType<WarView['chief']>) => void
  onSend: (go: { ids: number[]; x: number; z: number }) => void
  onFire: (mark: Mark) => void
  onMiss: () => void
}) {
  const finger = useRef<{ id: number; x: number; y: number; moved: boolean; who: string | null; /** Was picked before this touch. */ again: boolean } | null>(null)
  const line = useRef<Finger[]>([])
  const [drawn, setDrawn] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const forget = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => {
    clearTimeout(timer.current)
    clearTimeout(forget.current)
    onHold(null)
    onChief(null)
  }, [onHold, onChief])

  const letGo = () => {
    clearTimeout(forget.current)
    view.current?.letGo()
    onHold(null)
    onChief(null)
  }
  const wait = (who: string) => {
    onHold(`Đã chọn ${who}: chạm chỗ muốn đến`)
    onChief(view.current?.chief() ?? null)
    clearTimeout(forget.current)
    forget.current = setTimeout(letGo, FORGET_MS)
  }
  const stop = () => {
    clearTimeout(timer.current)
    finger.current = null
    line.current = []
    setDrawn('')
  }
  const send = (at: Finger) => {
    const go = view.current?.send(...at)
    if (!go) return false
    letGo()
    onSend(go)
    return true
  }

  return (
    <>
      <div
        data-testid="field"
        className="absolute inset-0"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (finger.current || !view.current) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const at = fingerOf(e)
          const had = view.current.picked() > 0
          const got = had ? null : view.current.grab(...at, 'some')
          finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, who: got && words(got), again: had }
          line.current = [at]
          if (!got) return
          navigator.vibrate?.(8)
          onHold(`${words(got)}: kéo tới chỗ muốn đến`)
          timer.current = setTimeout(() => {
            const f = finger.current
            const all = f && !f.moved && view.current?.grab(...at, 'near')
            if (!all) return
            navigator.vibrate?.(20)
            f.who = words(all)
            onHold(`Cả nhóm ${all.count} lính: kéo tới chỗ muốn đến`)
          }, HOLD_MS)
        }}
        onPointerMove={(e) => {
          const f = finger.current
          if (!f || f.id !== e.pointerId || !view.current) return
          if (!f.moved && Math.hypot(e.clientX - f.x, e.clientY - f.y) < STILL) return
          const at = fingerOf(e)
          if (!f.moved && !f.who) {
            // Picked already, and now a finger on one of them: that is dragging too.
            const got = f.again ? view.current.grab(...line.current[0], 'some') : null
            if (got) f.who = words(got)
          }
          f.moved = true
          if (f.who) return onHold(view.current.drag(...at) ? `${f.who}: thả để chiếm mỏ` : `${f.who}: thả tay là đi`)
          line.current.push(at)
          setDrawn(line.current.map(([x, y]) => `${((x + 1) * 50).toFixed(1)},${((1 - y) * 50).toFixed(1)}`).join(' '))
        }}
        onPointerUp={(e) => {
          const f = finger.current
          if (!f || f.id !== e.pointerId || !view.current) return
          const at = fingerOf(e)
          const path = line.current
          stop()
          if (f.moved && f.who) {
            if (!send(at)) { letGo(); onMiss() }
            return
          }
          if (f.moved) {
            const got = view.current.lasso(path)
            if (!got) return letGo()
            navigator.vibrate?.(15)
            return wait(words(got))
          }
          if (f.who) return wait(f.who)
          if (f.again) {
            // The same soldier again: every one of his kind. Anywhere else: go there.
            const all = view.current.grab(...at, 'kind')
            if (all) {
              navigator.vibrate?.(15)
              return wait(`cả ${words(all)}`)
            }
            if (!send(at)) { letGo(); onMiss() }
            return
          }
          const foe = view.current.foe(...at)
          if (foe) onFire(foe)
        }}
        onPointerCancel={() => { stop(); letGo() }}
      />
      {drawn && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon points={drawn} fill="rgba(255,255,255,0.14)" stroke="#FFFFFF" strokeWidth={2.5} strokeDasharray="7 6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </>
  )
}
