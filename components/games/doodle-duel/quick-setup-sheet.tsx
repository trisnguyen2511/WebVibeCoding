'use client'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { BattleMode } from '@/components/games/doodle-duel/battle'
import { ARENAS, ArenaChoice } from '@/lib/games/doodle-duel/arenas'
import { BACKDROP_IN, SHEET_IN, TAP } from './ui'
import { UI_SFX_AREA, useSheetSfx } from './use-ui-sfx'

export type QuickSection = 'opponent' | 'arena' | 'input'

export interface QuickMode {
  id: BattleMode
  avatar: string
  name: string
  label: string
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background'

const RANDOM_ARENA = { id: 'random' as const, name: 'Ngẫu nhiên', emoji: '🎲', sky: { top: '#7C3AED', mid: '#A78BFA', low: '#1A1A2E' } }

/**
 * Bottom sheet opened from the start bar's chips: change opponent, arena and
 * controls without scrolling the long lobby. Escape / backdrop / "Xong" close it.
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
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useSheetSfx()

  // Lock the page behind, focus the requested group, close on Escape, keep Tab inside.
  useEffect(() => {
    const panel = panelRef.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const group = panel?.querySelector<HTMLElement>(`[data-group="${focus}"]`)
    group?.scrollIntoView({ block: 'nearest' })
    const first = group?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? group?.querySelector<HTMLElement>('button')
    first?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled])'))
      if (items.length === 0) return
      const head = items[0]
      const tail = items[items.length - 1]
      if (e.shiftKey && document.activeElement === head) {
        e.preventDefault()
        tail.focus()
      } else if (!e.shiftKey && document.activeElement === tail) {
        e.preventDefault()
        head.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus({ preventScroll: true })
    }
  }, [focus])

  // Portalled to <body> so it sits above the page header's stacking context too.
  return createPortal(
    <div {...UI_SFX_AREA} className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label="Đóng thiết lập nhanh" tabIndex={-1} onClick={onClose} className={`absolute inset-0 bg-black/60 backdrop-blur-[2px] ${BACKDROP_IN}`} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dd-quick-title"
        className={`relative max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-b-0 border-border bg-surface px-4 pt-2 shadow-[0_-10px_40px_rgba(0,0,0,0.45)] ${SHEET_IN}`}
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-border" />
        <div className="flex items-center justify-between gap-2">
          <h2 id="dd-quick-title" className="font-display text-base font-bold text-fg">
            Thiết lập trận
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className={`flex h-11 w-11 items-center justify-center rounded-full border border-border text-muted transition hover:text-fg ${FOCUS} ${TAP}`}
          >
            ✕
          </button>
        </div>

        <section data-group="opponent" aria-labelledby="dd-quick-opponent" className="mt-3">
          <h3 id="dd-quick-opponent" className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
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
                  <span className={`mt-1 text-[10px] font-semibold leading-tight ${on ? 'text-fg' : 'text-muted'}`}>{m.label}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section data-group="arena" aria-labelledby="dd-quick-arena" className="mt-4">
          <h3 id="dd-quick-arena" className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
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
                  <span className={`line-clamp-2 flex-1 px-2 py-1.5 text-[11px] font-semibold leading-tight ${on ? 'bg-accent/15 text-fg' : 'text-muted'}`}>{a.name}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section data-group="input" aria-labelledby="dd-quick-input" className="mt-4">
          <h3 id="dd-quick-input" className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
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
                  <span className="block text-[10px] text-muted">{o.hint}</span>
                </button>
              )
            })}
          </div>
        </section>

        <button
          type="button"
          onClick={onClose}
          className={`mt-4 min-h-[48px] w-full rounded-2xl bg-accent font-display text-sm font-bold text-white transition active:scale-[0.98] motion-reduce:active:scale-100 ${FOCUS} ${TAP}`}
        >
          Xong
        </button>
      </div>
    </div>,
    document.body,
  )
}
