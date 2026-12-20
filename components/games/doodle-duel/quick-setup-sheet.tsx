'use client'
import type { BattleMode } from '@/components/games/doodle-duel/battle'
import { ARENAS, ArenaChoice } from '@/lib/games/doodle-duel/arenas'
import { Sheet } from './sheet'
import { BTN_PRIMARY, FOCUS, TAP } from './ui'

export type QuickSection = 'opponent' | 'arena' | 'input'

export interface QuickMode {
  id: BattleMode
  avatar: string
  name: string
  label: string
}

const RANDOM_ARENA = { id: 'random' as const, name: 'Ngẫu nhiên', emoji: '🎲', sky: { top: '#7C3AED', mid: '#A78BFA', low: '#1A1A2E' } }

/**
 * Bottom sheet opened from the start bar's chips: change opponent, arena and
 * controls without scrolling the long lobby. Escape / backdrop / swipe / "Xong" close it.
 */
export function QuickSetupSheet({
  focus,
  onClose,
  modes,
  mode,
  modeNote,
  onMode,
  arena,
  onArena,
  input,
  onInput,
}: {
  /** Which group to bring into view first. */
  focus: QuickSection
  onClose: () => void
  modes: QuickMode[]
  /** The picked bot, or null while a special mode (boss, tower…) is selected. */
  mode: BattleMode | null
  /** Shown while a special mode is selected: what picking a bot will replace. */
  modeNote: string | null
  onMode: (id: BattleMode) => void
  arena: ArenaChoice
  onArena: (id: ArenaChoice) => void
  input: 'camera' | 'touch'
  onInput: (v: 'camera' | 'touch') => void
}) {
  return (
    <Sheet
      icon="⚔️"
      title="Thiết lập trận"
      onClose={onClose}
      initialFocus={(panel) => {
        const group = panel.querySelector<HTMLElement>(`[data-group="${focus}"]`)
        group?.scrollIntoView({ block: 'nearest' })
        return group?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? group?.querySelector<HTMLElement>('button')
      }}
      footer={
        <button type="button" onClick={onClose} className={`w-full ${BTN_PRIMARY} ${FOCUS} ${TAP}`}>
          Xong
        </button>
      }
    >
      <section data-group="opponent" aria-labelledby="dd-quick-opponent" className="mt-1">
        <h3 id="dd-quick-opponent" className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg/50">
          Đối thủ
        </h3>
        {modeNote && <p className="mb-1.5 text-[11px] text-accent-soft">{modeNote}</p>}
        <div className="grid grid-cols-5 gap-1.5">
          {modes.map((m) => {
            const on = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                aria-label={`${m.name} — ${m.label}`}
                onClick={() => onMode(m.id)}
                className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border px-0.5 py-1.5 transition ${FOCUS} ${TAP} ${
                  on ? 'border-accent bg-accent/15' : 'border-border hover:border-accent/40'
                }`}
              >
                <span className="text-2xl leading-none" aria-hidden>
                  {m.avatar}
                </span>
                <span className={`mt-1 text-[10px] font-semibold leading-tight ${on ? 'text-fg' : 'text-fg/70'}`}>{m.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      <section data-group="arena" aria-labelledby="dd-quick-arena" className="mt-4">
        <h3 id="dd-quick-arena" className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg/50">
          Đấu trường <span className="normal-case tracking-normal">· chỉ đổi cảnh</span>
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {[RANDOM_ARENA, ...ARENAS].map((a) => {
            const on = arena === a.id
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={on}
                onClick={() => onArena(a.id)}
                className={`flex flex-col overflow-hidden rounded-xl border text-left transition ${FOCUS} ${TAP} ${on ? 'border-accent' : 'border-border hover:border-accent/40'}`}
              >
                <span aria-hidden className="flex h-7 items-end px-2 pb-0.5 text-base" style={{ background: `linear-gradient(180deg, ${a.sky.top}, ${a.sky.mid} 55%, ${a.sky.low})` }}>
                  {a.emoji}
                </span>
                <span className={`line-clamp-2 flex-1 px-2 py-1.5 text-[11px] font-semibold leading-tight ${on ? 'bg-accent/15 text-fg' : 'text-fg/70'}`}>{a.name}</span>
              </button>
            )
          })}
        </div>
      </section>

      <section data-group="input" aria-labelledby="dd-quick-input" className="mt-4">
        <h3 id="dd-quick-input" className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg/50">
          Điều khiển
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'camera', label: '✋ Tay thật', hint: 'mở camera khi vào trận' },
              { id: 'touch', label: '👆 Cảm ứng', hint: 'vẽ & kéo trên màn hình' },
            ] as const
          ).map((o) => {
            const on = input === o.id
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                onClick={() => onInput(o.id)}
                className={`min-h-[52px] rounded-xl border px-3 py-1.5 text-left transition ${FOCUS} ${TAP} ${on ? 'border-accent bg-accent/15' : 'border-border hover:border-accent/40'}`}
              >
                <span className="block text-xs font-semibold text-fg">{o.label}</span>
                <span className="block text-[10px] text-fg/60">{o.hint}</span>
              </button>
            )
          })}
        </div>
      </section>
    </Sheet>
  )
}
