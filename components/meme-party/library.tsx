'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cardById, CARDS, deckOf, MEME_PACKS, packSize } from '@/lib/meme-party/cards'
import { loadWins } from '@/lib/meme-party/client'
import { findCards } from '@/lib/meme-party/search'
import { Btn, CardViewer, cx, MemeCard, Sheet } from './ui'

const MINE = 'mine'

/** Every card in the game, one pack at a time, or whatever matches the words typed in. */
export function LibrarySheet({ first, onClose }: { first?: string; onClose: () => void }) {
  const [wins] = useState(loadWins)
  const mine = useMemo(() => Object.keys(wins).filter((id) => cardById(id)).sort((a, b) => wins[b] - wins[a]), [wins])
  const [pack, setPack] = useState(first ?? MEME_PACKS[0].id)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const top = useRef<HTMLDivElement>(null)
  const words = query.trim()
  const cards = words
    ? findCards(words).map((c) => c.id)
    : pack === MINE ? mine : deckOf([pack]).map((c) => c.id)
  const list = words ? `tìm ${words}` : pack
  // The list scrolls inside the sheet: another pack starts from its first card again.
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }) }, [list])
  const tabs = [...(mine.length ? [{ id: MINE, icon: '🏆', name: 'Lá ruột', n: mine.length }] : []), ...MEME_PACKS.map((p) => ({ id: p.id as string, icon: p.icon, name: p.name, n: packSize(p.id) }))]
  return (
    <>
      <Sheet title={`Kho meme: ${CARDS.length} lá`} onClose={onClose} tall>
        <div ref={top} />
        <div className="sticky top-0 z-10 -mx-5 space-y-2 bg-background pb-3">
          <div className="px-5">
            <input
              type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm lá meme" placeholder="Tìm theo chữ trên lá, VD: tiền" autoComplete="off" enterKeyHint="search"
              className="w-full rounded-2xl border border-border bg-surface px-4 py-2.5 text-base text-fg outline-none placeholder:text-fg/50 focus:border-accent"
            />
          </div>
          {!words && (
            <div className="flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]" role="group" aria-label="Gói meme">
              {tabs.map((p) => (
                <button
                  key={p.id} type="button" aria-pressed={p.id === pack} onClick={(e) => { setPack(p.id); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }}
                  className={cx('min-h-11 shrink-0 whitespace-nowrap rounded-2xl border px-3 text-sm font-medium transition', p.id === pack ? 'border-accent bg-accent/15 text-fg' : 'border-border bg-surface text-fg/80 hover:border-accent/50')}
                >{p.icon} {p.name} <span className="font-mono text-fg/70">{p.n}</span></button>
              ))}
            </div>
          )}
          {words && <p role="status" className="px-5 text-sm text-fg/70">{cards.length ? <>Có <span className="font-mono">{cards.length}</span> lá</> : 'Không có lá nào nói vậy hết. Thử chữ khác coi'}</p>}
        </div>
        {!words && pack === MINE && <p className="mb-3 text-sm text-fg/70">Những lá từng giúp bạn thắng ván trên máy này.</p>}
        <div key={list} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {cards.map((id, i) => (
            <button key={id} type="button" onClick={() => setOpen(i)} className="relative rounded-2xl text-left outline-offset-4 transition active:scale-[0.97]">
              <MemeCard card={id} low lazy />
              {wins[id] > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-accent px-2 py-0.5 font-mono text-xs font-bold text-white">🏆 {wins[id]}</span>}
            </button>
          ))}
        </div>
      </Sheet>
      {open !== null && cards[open] && <CardViewer title="Kho meme" cards={cards} index={open} onIndex={setOpen} onClose={() => setOpen(null)} action={<Btn className="w-full" onClick={() => setOpen(null)}>Coi lá khác</Btn>} />}
    </>
  )
}
