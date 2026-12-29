'use client'
import { useEffect, useRef, useState } from 'react'
import { CARDS, deckOf, MEME_PACKS, packSize } from '@/lib/meme-party/cards'
import { Btn, CardViewer, cx, MemeCard, Sheet } from './ui'

/** Every card in the game, one pack at a time. */
export function LibrarySheet({ first, onClose }: { first?: string; onClose: () => void }) {
  const [pack, setPack] = useState(first ?? MEME_PACKS[0].id)
  const [open, setOpen] = useState<number | null>(null)
  const top = useRef<HTMLDivElement>(null)
  const cards = deckOf([pack]).map((c) => c.id)
  // The list scrolls inside the sheet: another pack starts from its first card again.
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }) }, [pack])
  return (
    <>
      <Sheet title={`Kho meme: ${CARDS.length} lá`} onClose={onClose} tall>
        <div ref={top} />
        <div className="sticky top-0 z-10 -mx-5 bg-background px-5 pb-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Gói meme">
            {MEME_PACKS.map((p) => (
              <button
                key={p.id} type="button" aria-pressed={p.id === pack} onClick={() => setPack(p.id)}
                className={cx('min-h-11 rounded-2xl border px-3 text-sm font-medium transition', p.id === pack ? 'border-accent bg-accent/15 text-fg' : 'border-border bg-surface text-fg/80 hover:border-accent/50')}
              >{p.icon} {p.name} <span className="font-mono text-fg/70">{packSize(p.id)}</span></button>
            ))}
          </div>
        </div>
        <div key={pack} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {cards.map((id, i) => (
            <button key={id} type="button" onClick={() => setOpen(i)} className="rounded-2xl text-left outline-offset-4 transition active:scale-[0.97]">
              <MemeCard card={id} low lazy />
            </button>
          ))}
        </div>
      </Sheet>
      {open !== null && <CardViewer title="Kho meme" cards={cards} index={open} onIndex={setOpen} onClose={() => setOpen(null)} action={<Btn className="w-full" onClick={() => setOpen(null)}>Coi lá khác</Btn>} />}
    </>
  )
}
