// Tiny shared presentational pieces for the lobby panels, so quests, achievements,
// bosses, daily, practice and "Có gì mới" read as one system.
import type { ReactNode } from 'react'

/** Card shell used by every lobby panel. */
export const PANEL = 'rounded-2xl border border-border bg-surface p-3.5'
/** Row / tile inside a panel. */
export const ROW = 'rounded-xl border border-border bg-background/60'
/** Keyboard focus ring for every tappable thing in the panels. */
export const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-background'
/**
 * Press feedback for every tappable button / card: a quick brighten, plus a tiny
 * squash only when motion is OK (reduced motion keeps it still). Pair with an
 * element's own `transition` so the squash eases back.
 */
export const TAP = 'active:brightness-110 motion-safe:active:scale-[0.97]'
/** Bottom-sheet panel entrance: slides up + fades in (motion-safe only). */
export const SHEET_IN = 'motion-safe:animate-sheet-up'
/** Sheet / modal backdrop: fades in (motion-safe only). */
export const BACKDROP_IN = 'motion-safe:animate-fade-in'
/** Main action in a sheet footer ("Xong", "Chơi thôi!"…). Pair with FOCUS + TAP. */
export const BTN_PRIMARY =
  'min-h-[48px] rounded-2xl bg-accent px-3 font-display text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-60'
/** Second action next to BTN_PRIMARY ("Xem tất cả", "Bỏ cuộc"…). Pair with FOCUS + TAP. */
export const BTN_SECONDARY =
  'min-h-[48px] rounded-2xl border border-border bg-overlay/[0.04] px-3 text-sm font-semibold text-fg transition hover:border-accent/40'
/** Secondary text that must stay readable (descriptions, labels). */
export const TEXT_2 = 'text-fg/70'
/** Minor text (dates, hints). */
export const TEXT_3 = 'text-fg/50'

/** Panel header: icon + title + right-aligned mono counter (+ optional extra on the right). */
export function PanelHeader({
  icon,
  title,
  counter,
  counterLabel,
  right,
  sub,
}: {
  icon: string
  title: string
  counter?: ReactNode
  /** Screen-reader reading of the counter, e.g. "đã xong 2 trên 3". */
  counterLabel?: string
  right?: ReactNode
  sub?: ReactNode
}) {
  return (
    <div>
      <div className="flex min-h-[28px] items-center gap-2">
        <span aria-hidden className="text-lg leading-none">
          {icon}
        </span>
        <h3 className="min-w-0 flex-1 truncate font-display text-sm font-semibold text-fg">{title}</h3>
        {counter !== undefined && (
          <span aria-label={counterLabel} className="shrink-0 rounded-full bg-overlay/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-soft">
            {counter}
          </span>
        )}
        {right}
      </div>
      {sub && <p className={`mt-1 text-[11px] leading-snug ${TEXT_2}`}>{sub}</p>}
    </div>
  )
}

/** Progress bar with a visible track; `value` is 0..1. */
export function ProgressBar({
  value,
  label,
  size = 'sm',
  done = false,
  className = '',
}: {
  value: number
  label: string
  size?: 'xs' | 'sm' | 'md'
  done?: boolean
  className?: string
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  const h = size === 'xs' ? 'h-1' : size === 'sm' ? 'h-1.5' : 'h-2'
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`${h} overflow-hidden rounded-full bg-overlay/10 ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${done ? 'bg-accent-soft' : 'bg-accent'}`}
        // A sliver stays visible once you've started, so 1/400 doesn't look like 0.
        style={{ width: `${pct > 0 ? Math.max(pct, 4) : 0}%` }}
      />
    </div>
  )
}

/** ★★☆ rating: filled stars in accent-soft, empty ones as faint outlines. */
export function Stars({ n, max = 3, className = '' }: { n: number; max?: number; className?: string }) {
  return (
    <span aria-label={`${n}/${max} sao`} className={`font-mono tracking-tight ${className}`}>
      <span aria-hidden className="text-accent-soft">
        {'★'.repeat(n)}
      </span>
      <span aria-hidden className="text-fg/20">
        {'★'.repeat(Math.max(0, max - n))}
      </span>
    </span>
  )
}

/** Status chip. solid = done/won, outline = new/available, quiet = info. */
export function Pill({ tone, children, className = '' }: { tone: 'solid' | 'outline' | 'quiet'; children: ReactNode; className?: string }) {
  const t =
    tone === 'solid'
      ? 'bg-accent text-white'
      : tone === 'outline'
        ? 'border border-accent-soft/60 text-accent-soft'
        : 'bg-overlay/[0.07] text-fg/70'
  return <span className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none ${t} ${className}`}>{children}</span>
}

/** Round check / lock marker at the start of a row. */
export function StateDot({ state }: { state: 'done' | 'progress' | 'locked' }) {
  if (state === 'done')
    return (
      <span aria-label="Đã xong" className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-white">
        ✓
      </span>
    )
  return (
    <span
      aria-label={state === 'progress' ? 'Đang làm' : 'Chưa bắt đầu'}
      className={`h-5 w-5 shrink-0 rounded-full border-2 ${state === 'progress' ? 'border-accent-soft' : 'border-dashed border-fg/25'}`}
    />
  )
}
