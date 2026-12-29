'use client'
import { useState } from 'react'
import { cardById } from '@/lib/meme-party/cards'
import { cut } from '@/lib/meme-party/text'
import { MAX_CAPTION, MAX_CUSTOM_LENGTH, type Command } from '@/lib/meme-party/types'
import { Btn, MemeCard, Sheet } from './ui'

const STARTS = ['Tao lúc', 'Mặt sếp khi', 'Không phải tao, là', 'Khi người ta nói', 'Ngoài miệng thì', '5 phút sau']

/** One line to type a situation in. */
export function LineForm({ send, busy, label = 'Thêm' }: { send: (c: Command) => Promise<boolean>; busy: boolean; label?: string }) {
  const [text, setText] = useState('')
  return (
    <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: 'ADD_LINE', text })) setText('') }}>
      <input value={text} maxLength={MAX_CUSTOM_LENGTH} onChange={(e) => setText(e.target.value)} aria-label="Tình huống của bạn" placeholder="VD: Tèo hứa trả nợ lần thứ 9" className="min-w-0 flex-1 rounded-2xl border border-border bg-background px-4 py-3 text-fg outline-none placeholder:text-fg/50 focus:border-accent" />
      <Btn type="submit" disabled={busy || text.trim().length < 5}>{label}</Btn>
    </form>
  )
}

/** Puts the player's own line on a card. The names of everyone at the table are one tap away, because that is what the jokes are about. */
export function WriteSheet({ card, text: before, left, names, onSave, onClose }: { card: string; text: string; left: number; names: string[]; onSave: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(before)
  const add = (piece: string) => setText((t) => cut(`${t.trimEnd()}${t.trim() ? ' ' : ''}${piece} `, MAX_CAPTION))
  const chip = 'min-h-11 shrink-0 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-fg'
  return (
    <Sheet title="✍️ Chế chữ cho lá này" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSave(text.trim()) }}>
        <div className="flex gap-2">
          <input
            value={text} maxLength={MAX_CAPTION} autoComplete="off" enterKeyHint="done" aria-label="Chữ mới" placeholder={cardById(card)?.text}
            onChange={(e) => setText(e.target.value)}
            className="min-w-0 flex-1 rounded-2xl border border-border bg-surface px-4 py-3 text-fg outline-none placeholder:text-fg/45 focus:border-accent"
          />
          <Btn type="submit" tone="primary" disabled={!text.trim()}>Dùng</Btn>
        </div>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
          {names.map((n) => <button key={n} type="button" onClick={() => add(n)} className={chip}>{n}</button>)}
          {STARTS.map((s) => <button key={s} type="button" onClick={() => add(s)} className={chip}>{s}...</button>)}
        </div>
        <div className="mx-auto w-52 pt-1"><MemeCard card={card} text={text.trim()} /></div>
        {Number.isFinite(left) && <p className="text-center text-xs text-fg/70">Còn <span className="font-mono">{left}</span> lần trong trận này. Khoá lá rồi mới tính.</p>}
        {before && <Btn className="w-full" onClick={() => onSave('')}>Trả lại chữ cũ</Btn>}
      </form>
    </Sheet>
  )
}
