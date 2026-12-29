'use client'
import { useRef, useState } from 'react'
import { cardById } from '@/lib/meme-party/cards'
import { cx, MemeCard } from './ui'

/** Distance between two neighbours, as a part of the card's width. */
const SPREAD = 0.5
const inside = (n: number, last: number) => Math.min(last, Math.max(0, n))

/**
 * The hand as you would hold it: the card in the middle stands up, the rest fan out behind it.
 * Swipe left or right to go through it, tap a side card to bring it forward, tap the middle one to see it large.
 */
export function Fan({ cards, at, onAt, onOpen, plain, texts }: { cards: string[]; at: number; onAt: (i: number) => void; onOpen: () => void; plain: boolean; texts: Record<string, string> }) {
  const last = cards.length - 1
  // Where the hand is while a finger moves it; null = resting on `at`.
  const [drag, setDrag] = useState<number | null>(null)
  const from = useRef<{ x: number; y: number; at: number; step: number; time: number; moving: boolean } | null>(null)
  const swiped = useRef(false)
  const pos = drag ?? at

  const release = (e: React.PointerEvent) => {
    const f = from.current
    from.current = null
    if (!f?.moving) return
    const moved = (f.x - e.clientX) / f.step
    // A quick flick goes one card further than the finger did.
    const flick = Math.abs(moved) > 0.12 && e.timeStamp - f.time < 260 ? Math.sign(moved) * 0.5 : 0
    onAt(inside(Math.round(f.at + moved + flick), last))
    setDrag(null)
  }

  return (
    <div
      role="group" aria-label="Bài trên tay" className="relative -mx-4 touch-pan-y select-none overflow-hidden pb-8 pt-3"
      onPointerDown={(e) => {
        swiped.current = false
        if (e.button !== 0) return
        const card = e.currentTarget.querySelector<HTMLElement>('[data-card]')
        from.current = { x: e.clientX, y: e.clientY, at, step: (card?.offsetWidth ?? 220) * SPREAD, time: e.timeStamp, moving: false }
      }}
      onPointerMove={(e) => {
        const f = from.current
        if (!f) return
        const dx = f.x - e.clientX
        if (!f.moving) {
          if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - f.y)) return
          f.moving = true
          swiped.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
        }
        // Past either end the hand follows only a little.
        const raw = f.at + dx / f.step
        const held = inside(raw, last)
        setDrag(held + (raw - held) * 0.25)
      }}
      onPointerUp={release}
      onPointerCancel={() => { from.current = null; setDrag(null) }}
      onKeyDown={(e) => {
        swiped.current = false
        if (e.key === 'ArrowRight') onAt(inside(at + 1, last))
        else if (e.key === 'ArrowLeft') onAt(inside(at - 1, last))
      }}
    >
      {/* Holds the height of one card; the cards themselves lie on top of each other. */}
      <div data-card aria-hidden className="mk-fan-card invisible mx-auto" />
      {cards.map((id, i) => {
        const d = Math.min(3.4, Math.max(-3.4, i - pos))
        const far = Math.abs(d)
        return (
          <button
            key={id} type="button" tabIndex={i === at ? 0 : -1} aria-current={i === at} aria-label={`Lá ${i + 1}: ${texts[id] || (cardById(id)?.text ?? '')}`}
            draggable={false}
            onClick={() => { if (swiped.current) return; if (i === at) onOpen(); else onAt(i) }}
            className={cx('mk-fan-card absolute left-1/2 top-3 origin-bottom rounded-2xl outline-offset-4', drag === null && 'transition-transform duration-300 ease-out')}
            style={{
              transform: `translate(${-50 + d * SPREAD * 100}%, ${far * far * 2.2}%) rotate(${d * 7}deg) scale(${1 - Math.min(far, 1) * 0.12})`,
              zIndex: 20 - Math.round(far * 4),
              visibility: Math.abs(i - pos) > 3.3 ? 'hidden' : undefined,
            }}
          >
            <span className="mk-drop block h-full" style={{ animationDelay: `${Math.min(i, 6) * 60}ms` }}>
              <MemeCard card={id} fill plain={plain} text={texts[id]} className="!shadow-md ring-1 ring-black/15" />
              <span aria-hidden className="absolute inset-0 rounded-2xl bg-black transition-opacity" style={{ opacity: Math.min(far, 1) * 0.35 }} />
            </span>
          </button>
        )
      })}
    </div>
  )
}
