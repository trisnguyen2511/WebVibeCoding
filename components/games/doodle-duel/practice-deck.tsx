'use client'
import { FUSIONS, WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

export const PRACTICE_DECK_MAX = 8

interface Props {
  deck: string[]
  onChange: (deck: string[]) => void
}

/** Luyện tập: pick which weapons you're dealt (or a fusion recipe to try). */
export function PracticeDeck({ deck, onChange }: Props) {
  const toggle = (id: string) => {
    if (deck.includes(id)) onChange(deck.filter((x) => x !== id))
    else if (deck.length < PRACTICE_DECK_MAX) onChange([...deck, id])
  }
  return (
    <div className="mt-2 rounded-2xl border border-border bg-surface p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-xs font-semibold text-fg">🎯 Bài luyện tập</span>
        <span className="font-mono text-[10px] text-muted">
          {deck.length ? `${deck.length}/${PRACTICE_DECK_MAX} món` : 'ngẫu nhiên cả kho'}
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-muted">Chọn món muốn tập — chỉ những món này được chia. Bấm một công thức để thử Hợp Thể.</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          onClick={() => onChange([])}
          className={`min-h-[40px] rounded-full border px-3 py-1 text-[11px] font-semibold ${deck.length === 0 ? 'border-accent bg-accent/20 text-fg' : 'border-border text-muted hover:border-accent/40'}`}
        >
          🎲 Ngẫu nhiên
        </button>
        {FUSIONS.map((f) => {
          const on = f.fusion.every((id) => deck.includes(id)) && deck.length === 2
          return (
            <button
              key={f.id}
              onClick={() => onChange([...f.fusion])}
              title={`${getWeapon(f.fusion[0]).name} + ${getWeapon(f.fusion[1]).name} → ${f.name}`}
              className={`min-h-[40px] rounded-full border px-3 py-1 text-[11px] ${on ? 'border-accent bg-accent/20 text-fg' : 'border-border text-muted hover:border-accent/40'}`}
            >
              ⚗️ {getWeapon(f.fusion[0]).emoji}+{getWeapon(f.fusion[1]).emoji}→{f.emoji}
            </button>
          )
        })}
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1 sm:grid-cols-7">
        {WEAPONS.map((w) => {
          const on = deck.includes(w.id)
          const full = !on && deck.length >= PRACTICE_DECK_MAX
          return (
            <button
              key={w.id}
              onClick={() => toggle(w.id)}
              disabled={full}
              aria-pressed={on}
              className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-0.5 py-1 transition-all ${
                on ? 'border-accent bg-accent/20' : 'border-border bg-background/60 hover:border-accent/40'
              } ${full ? 'opacity-40' : ''}`}
            >
              <span className="text-lg leading-none">{w.emoji}</span>
              <span className={`mt-0.5 line-clamp-1 text-center text-[9px] leading-tight ${on ? 'text-fg' : 'text-muted'}`}>{w.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
