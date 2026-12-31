'use client'
import { FOCUS } from '@/components/tool-ui'
import { numberWords, type Ticket } from '@/lib/lo-to'

/**
 * One lô tô ticket: 3 rows × 9 columns. `lit` numbers carry the ink stamp; a row in `glow` is complete.
 * With `onToggle` the numbers are buttons (the player's ticket); without, it is a read-only copy (the caller's check).
 */
export function TicketGrid({ ticket, lit, glow, onToggle, label }: {
  ticket: Ticket
  lit: readonly number[]
  glow: readonly number[]
  onToggle?: (n: number) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="space-y-1 rounded-2xl border border-border bg-background p-1">
      {ticket.map((row, r) => {
        const full = glow.indexOf(r) >= 0
        return (
          <div
            key={r}
            data-row={r}
            data-full={full || undefined}
            className={`grid grid-cols-9 gap-px overflow-hidden rounded-xl border transition-shadow ${
              full ? 'border-accent bg-accent/40 shadow-[0_0_18px_rgba(124,58,237,0.55)]' : 'border-border bg-border'
            }`}
          >
            {row.map((n, c) => {
              if (n === null) return <div key={c} aria-hidden="true" className="h-12 bg-overlay/[0.05] sm:h-14" />
              const on = lit.indexOf(n) >= 0
              const face = (
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full font-mono text-lg font-bold leading-none transition-transform sm:h-10 sm:w-10 sm:text-xl ${
                    on ? '-rotate-6 bg-accent text-white ring-2 ring-accent-soft/70' : 'text-fg'
                  }`}
                >
                  {n}
                </span>
              )
              const cell = `flex h-12 items-center justify-center sm:h-14 ${full ? 'bg-accent/15' : 'bg-surface'}`
              return onToggle ? (
                <button
                  key={c}
                  type="button"
                  data-n={n}
                  aria-pressed={on}
                  aria-label={`${n}, ${numberWords(n)}${on ? ', đã dò' : ''}`}
                  onClick={() => onToggle(n)}
                  className={`${cell} ${FOCUS} focus-visible:ring-inset active:bg-accent/20`}
                >
                  {face}
                </button>
              ) : (
                <div key={c} data-n={n} data-lit={on || undefined} className={cell}>{face}</div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
