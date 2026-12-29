'use client'
import { useState } from 'react'
import { loadPlain, savePlain } from '@/lib/meme-party/client'
import { Fan } from './fan'
import { Btn } from './ui'
import { WriteSheet } from './write'

/** Swiping through the hand, with or without the lines under the pictures. The phone remembers which. `edits`: own lines that may still be written, 0 = no writing now, Infinity = as many as you like. */
export function useHand(cards: string[], names: string[], edits = 0) {
  const [at, setAt] = useState(Math.floor((cards.length - 1) / 2))
  const [plain, setPlain] = useState(loadPlain)
  const [open, setOpen] = useState(false)
  const [writing, setWriting] = useState(false)
  const [texts, setTexts] = useState<Record<string, string>>({})
  const now = Math.min(at, cards.length - 1)
  const turn = (d: number) => setAt((now + d + cards.length) % cards.length)
  const hand = (
    <div>
      <Fan cards={cards} at={now} onAt={setAt} onOpen={() => setOpen(true)} plain={plain} texts={texts} />
      <div className="relative flex items-center justify-center">
        {edits > 0 && <button type="button" onClick={() => setWriting(true)} className="absolute left-0 min-h-11 px-1 text-sm font-medium text-fg/70">✍️ {texts[cards[now]] ? 'Sửa chữ' : 'Chế chữ'}</button>}
        <Btn tone="quiet" aria-label="Lá trước" onClick={() => turn(-1)}><span className="text-xl">←</span></Btn>
        <span className="min-w-12 text-center font-mono text-sm text-fg/80">{now + 1}/{cards.length}</span>
        <Btn tone="quiet" aria-label="Lá sau" onClick={() => turn(1)}><span className="text-xl">→</span></Btn>
        {/* Quiet on purpose: there for whoever looks for it, out of the way for everybody else. */}
        <button type="button" role="switch" aria-checked={!plain} aria-label="Chữ dưới hình" onClick={() => { setPlain(!plain); savePlain(!plain) }} className="absolute right-0 min-h-11 px-1 text-xs text-fg/45">{plain ? 'Hiện chữ' : 'Ẩn chữ'}</button>
      </div>
      {writing && <WriteSheet card={cards[now]} text={texts[cards[now]] ?? ''} left={edits} names={names} onSave={(text) => { setTexts({ ...texts, [cards[now]]: text }); setWriting(false) }} onClose={() => setWriting(false)} />}
    </div>
  )
  return { hand, card: cards[now], text: texts[cards[now]] || undefined, plain, open, setOpen, viewer: { cards, index: now, onIndex: setAt, onClose: () => setOpen(false), look: (i: number) => ({ plain, text: texts[cards[i]] }) } }
}
