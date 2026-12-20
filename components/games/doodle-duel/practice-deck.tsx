'use client'
import { FUSIONS, WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'
import { FOCUS, PANEL, PanelHeader, TAP, TEXT_2 } from './ui'

export const PRACTICE_DECK_MAX = 8

interface Props {
  deck: string[]
  onChange: (deck: string[]) => void
}

const CHIP = `min-h-[44px] rounded-full border px-3 py-1 text-[11px] transition ${FOCUS} ${TAP}`

/** Luyện tập: pick which weapons you're dealt (or a fusion recipe to try). */
export function PracticeDeck({ deck, onChange }: Props) {
  const toggle = (id: string) => {
    if (deck.includes(id)) onChange(deck.filter((x) => x !== id))
    else if (deck.length < PRACTICE_DECK_MAX) onChange([...deck, id])
  }
  const full = deck.length >= PRACTICE_DECK_MAX
  return (
    <div className={`mt-2 ${PANEL}`}>
      <PanelHeader
        icon="🎯"
        title="Bài luyện tập"
        counter={deck.length ? `${deck.length}/${PRACTICE_DECK_MAX}` : 'ngẫu nhiên'}
        counterLabel={deck.length ? `Đã chọn ${deck.length} trên ${PRACTICE_DECK_MAX} món` : 'Chia ngẫu nhiên cả kho'}
        sub={full ? 'Đã đủ 8 món — bỏ bớt một món để chọn món khác.' : 'Chọn món muốn tập — chỉ những món này được chia. Bấm một công thức để thử Hợp Thể.'}
      />
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button
          onClick={() => onChange([])}
          aria-pressed={deck.length === 0}
          className={`${CHIP} font-semibold ${deck.length === 0 ? 'border-accent bg-accent/20 text-fg' : `border-border ${TEXT_2} hover:border-accent/40`}`}
        >
          🎲 Ngẫu nhiên
        </button>
        {FUSIONS.map((f) => {
          const on = f.fusion.every((id) => deck.includes(id)) && deck.length === 2
          const label = `${getWeapon(f.fusion[0]).name} + ${getWeapon(f.fusion[1]).name} → ${f.name}`
          return (
            <button
              key={f.id}
              onClick={() => onChange([...f.fusion])}
              title={label}
              aria-label={`Thử hợp thể: ${label}`}
              aria-pressed={on}
              className={`${CHIP} ${on ? 'border-accent bg-accent/20 text-fg' : `border-border ${TEXT_2} hover:border-accent/40`}`}
            >
              ⚗️ {getWeapon(f.fusion[0]).emoji}+{getWeapon(f.fusion[1]).emoji}→{f.emoji}
            </button>
          )
        })}
      </div>
      <div className="mt-2.5 grid grid-cols-4 gap-1.5 sm:grid-cols-7">
        {WEAPONS.map((w) => {
          const on = deck.includes(w.id)
          const blocked = !on && full
          return (
            <button
              key={w.id}
              onClick={() => toggle(w.id)}
              disabled={blocked}
              aria-pressed={on}
              aria-label={`${w.name}${on ? ' (đã chọn)' : ''}`}
              className={`relative flex min-h-[52px] flex-col items-center justify-center rounded-lg border px-0.5 py-1 transition-all ${FOCUS} ${TAP} ${
                on ? 'border-accent bg-accent/20' : 'border-border bg-background/60 hover:border-accent/40'
              } ${blocked ? 'cursor-not-allowed opacity-35' : ''}`}
            >
              {on && (
                <span aria-hidden className="absolute right-0.5 top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-accent text-[8px] font-bold text-white">
                  ✓
                </span>
              )}
              <span aria-hidden className="text-lg leading-none">
                {w.emoji}
              </span>
              <span className={`mt-0.5 line-clamp-1 text-center text-[9px] leading-tight ${on ? 'text-fg' : TEXT_2}`}>{w.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
