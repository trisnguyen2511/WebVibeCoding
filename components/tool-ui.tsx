'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'

export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70'
export const FIELD = `min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 text-sm text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent`
export const PRIMARY = `min-h-[44px] rounded-xl bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent/85 disabled:opacity-40 ${FOCUS}`
export const SECONDARY = `min-h-[44px] rounded-xl border border-border bg-background px-4 text-sm font-medium text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-40 ${FOCUS}`
export const QUIET = `min-h-[40px] rounded-lg px-3 text-xs font-medium text-fg/70 transition-colors hover:bg-overlay/[0.06] hover:text-fg ${FOCUS}`

export function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-3.5 flex min-h-[28px] items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-fg">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** Label, control and an optional line below it. */
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-fg/70">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-fg/60">{hint}</span>}
    </label>
  )
}

/** Toggle pill for picking people. */
export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-[40px] max-w-full truncate rounded-full border px-4 text-sm transition-colors ${FOCUS} ${
        on ? 'border-accent bg-accent/15 font-medium text-accent-soft' : 'border-border bg-background text-fg/70 hover:text-fg'
      }`}
    >
      {children}
    </button>
  )
}

/** Two or more exclusive views, as one full-width switch. */
export function Switch<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border bg-surface p-1" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`min-h-[44px] rounded-lg px-2 text-sm font-medium transition-colors ${FOCUS} ${value === id ? 'bg-accent text-white' : 'text-fg/70 hover:text-fg'}`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** One row of a <dl>, with an optional copy button. */
export function CopyLine({ label, value, copyText }: { label: string; value: string; copyText?: string }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <div className="flex items-center gap-3 py-1">
      <dt className="w-24 shrink-0 text-xs text-fg/60">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center gap-3">
        <span className="min-w-0 flex-1 break-words font-mono text-sm text-fg">{value}</span>
        {copyText && (
          <button type="button" onClick={() => copy(copyText)} aria-label={`Copy ${label.toLowerCase()}`} className="min-h-[40px] w-14 shrink-0 text-xs text-fg/70 hover:text-accent-soft">
            {copied ? '✓' : 'Copy'}
          </button>
        )}
      </dd>
    </div>
  )
}

/** Bottom sheet on phones, centered dialog from sm up. Esc / backdrop closes; focus returns to the opener. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab' || !box.current) return
      const items = Array.from(box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, a[href]'))
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const at = document.activeElement
      if (e.shiftKey && (at === first || at === box.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      opener?.focus({ preventScroll: true })
    }
  }, [])

  // Portal: the page's <main> is its own stacking layer below the sticky header.
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-sm motion-safe:animate-fade-in sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-border bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none motion-safe:animate-sheet-up sm:rounded-3xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-lg font-semibold leading-snug text-fg">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className={`-mr-2 -mt-1.5 h-11 w-11 shrink-0 rounded-lg text-sm text-fg/60 hover:text-fg ${FOCUS}`}>✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
