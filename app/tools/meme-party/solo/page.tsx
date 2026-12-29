'use client'
import { useEffect, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { useHand } from '@/components/meme-party/hand'
import { ActionBar, Btn, CardViewer, topRoom, useBox } from '@/components/meme-party/ui'
import { SaveButton } from '@/components/meme-party/save-button'
import { CARDS } from '@/lib/meme-party/cards'
import { loadProfile } from '@/lib/meme-party/client'
import { roundPicture } from '@/lib/meme-party/picture'
import { ALL_LINES, lineOfDay } from '@/lib/meme-party/situations'

const HAND = 7
type Line = (typeof ALL_LINES)[number]

/** `n` different ones, none of which was on the table a moment ago. */
function draw<T>(from: T[], n: number, not: T[]): T[] {
  const left = from.filter((x) => !not.includes(x))
  return Array.from({ length: n }, () => left.splice(Math.floor(Math.random() * left.length), 1)[0])
}

function Table({ cards, line, name, onLine, onCards }: { cards: string[]; line: Line; name: string; onLine: () => void; onCards: () => void }) {
  const h = useHand(cards, name ? [name] : [], Infinity)
  const top = useBox()
  const save = (size: string) => (
    <SaveButton tone="primary" className={size} label="🖼️ Lưu ảnh gửi bạn" make={() => roundPicture({ situation: line.text, card: h.card, plain: h.plain && !h.text, text: h.text ?? null, name, note: line.label.startsWith('📅') ? `Meme Khó Đỡ · ${line.label.slice(3)}` : 'Meme Khó Đỡ' })} />
  )
  return (
    <div className="mx-auto max-w-xl space-y-3" style={topRoom(top.h)}>
      <div ref={top.ref} className="rounded-3xl border border-accent/50 bg-accent/15 px-4 py-3">
        <div className="flex items-center justify-between gap-3 text-sm text-fg/80">
          <span className="min-w-0 truncate">{line.label}</span>
          <button type="button" onClick={onLine} className="-my-3 min-h-11 shrink-0 font-medium text-accent-soft">🎲 Câu khác</button>
        </div>
        <p key={line.text} aria-live="polite" className="mk-drop mt-1 font-display text-lg font-bold leading-snug text-fg">{line.text}</p>
      </div>
      {h.hand}
      <ActionBar>
        <div className="flex gap-2">
          <Btn className="shrink-0 px-4" onClick={onCards}>🔄 Đổi bài</Btn>
          {save('min-w-0 flex-1')}
        </div>
      </ActionBar>
      {h.open && <CardViewer title="Lá này hả?" {...h.viewer} action={save('w-full py-4 text-lg')} />}
    </div>
  )
}

export default function SoloPage() {
  // Drawn after the page is up: the server cannot know what luck this phone has.
  const [table, setTable] = useState<{ cards: string[]; line: Line; name: string } | null>(null)
  useEffect(() => { setTable({ cards: draw(CARDS, HAND, []).map((c) => c.id), line: new URLSearchParams(window.location.search).has('today') ? lineOfDay(new Date()) : draw(ALL_LINES, 1, [])[0], name: loadProfile()?.name ?? '' }) }, [])
  return (
    <ToolShell name="Chế meme" icon="🙃">
      {table && (
        <Table
          key={table.cards.join()} {...table}
          onLine={() => setTable({ ...table, line: draw(ALL_LINES, 1, [table.line])[0] })}
          onCards={() => setTable({ ...table, cards: draw(CARDS.map((c) => c.id), HAND, table.cards) })}
        />
      )}
    </ToolShell>
  )
}
