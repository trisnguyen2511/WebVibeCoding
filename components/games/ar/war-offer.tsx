'use client'
// Chiến Tranh Trên Bàn — the three cards held out between the waves of a survival, and the ones already in hand.
import { useEffect, useRef, useState } from 'react'
import { FOCUS } from '@/components/tool-ui'
import { CARD, CARDS, DEEP, type Card, type Hand } from '@/lib/games/ar/war-cards'
import { play } from '@/lib/games/ar/war-sound'
import { cx } from './camera'

/** Somebody tapping away at the buttons below should not pick one by mistake. */
const PATIENCE = 500

export function InHand({ hand, className }: { hand: Hand; className?: string }) {
  const have = CARDS.filter((c) => hand[c])
  if (!have.length) return null
  return (
    <ul className={cx('flex flex-wrap justify-center gap-1.5', className)} aria-label="Thẻ đang có">
      {have.map((c) => (
        <li key={c} className="rounded-full bg-white/15 px-2.5 py-1 text-sm">
          <span aria-hidden>{CARD[c].icon}</span><span className="sr-only">{CARD[c].name}</span>{(hand[c] ?? 0) > 1 && <span className="ml-1 font-mono text-xs">×{hand[c]}</span>}
        </li>
      ))}
    </ul>
  )
}

export function Offer({ cards, hand, wave, waits, onPick }: { cards: readonly Card[]; hand: Hand; wave: number; /** It is this friend's turn. */ waits: string | null; onPick: (c: Card) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    play('flag')
    box.current?.focus()
    const timer = setTimeout(() => setOpen(true), PATIENCE)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="absolute inset-0 z-[3] flex items-center justify-center bg-black/45 p-4">
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Đợt ${wave}: ${waits ? `${waits} đang chọn thẻ` : 'chọn một thẻ'}`} className="max-h-full w-full max-w-sm space-y-2.5 overflow-y-auto rounded-3xl bg-black/80 p-4 text-center outline-none [@media(max-height:500px)]:max-w-3xl">
        <p className="font-display text-xl font-bold">{waits ? `${waits} đang chọn thẻ` : 'Chọn một thẻ'}</p>
        <p className="text-sm text-white/80">{waits ? 'Hai bạn thay phiên nhau. Lần sau tới lượt bạn.' : 'Trận đang chờ bạn. Lấy lại thẻ cũ thì mạnh thêm.'}</p>
        <div className="grid gap-2 [@media(max-height:500px)]:grid-cols-3">
          {cards.map((c) => {
            const { icon, name, text } = CARD[c]
            const have = hand[c] ?? 0
            return (
              <button
                key={c}
                type="button"
                disabled={!open || !!waits}
                onClick={() => { play('age'); navigator.vibrate?.([20, 30, 40]); onPick(c) }}
                className={cx('flex min-h-[84px] w-full items-center gap-3 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 text-left transition-opacity motion-reduce:transition-none', FOCUS, waits ? '' : open ? 'active:bg-accent' : 'opacity-60')}
              >
                <span aria-hidden className="w-10 shrink-0 text-center text-3xl">{icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">{name}</span>
                    <span className="font-mono text-xs tracking-widest text-accent-soft"><span aria-hidden>{'●'.repeat(have)}{'○'.repeat(DEEP - have)}</span><span className="sr-only">{have ? `, đang có ${have}` : ', thẻ mới'}</span></span>
                  </span>
                  <span className="block text-sm text-white/85">{text}</span>
                </span>
              </button>
            )
          })}
        </div>
        <InHand hand={hand} />
      </div>
    </div>
  )
}
