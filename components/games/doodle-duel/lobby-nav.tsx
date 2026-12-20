'use client'
import { useEffect, useRef, useState } from 'react'
import { LOBBY_SECTIONS, LobbySectionId, SectionBox, activeSection } from '@/lib/games/doodle-duel/lobby-nav'

/** px from the top of the viewport where a section counts as "being read" (header + this bar + a bit). */
const READ_LINE = 140

/**
 * Sticky chip bar under the page header: jump straight to a lobby section.
 * Scrolls sideways at 390px; the chip of the section you're reading lights up.
 */
export function LobbyJumpBar({ onJump }: { onJump: (id: LobbySectionId) => void }) {
  const [active, setActive] = useState<LobbySectionId | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const boxes: SectionBox[] = []
      for (const s of LOBBY_SECTIONS) {
        const el = document.getElementById(s.anchor)
        if (!el) continue
        const r = el.getBoundingClientRect()
        if (r.height > 0) boxes.push({ id: s.id, top: r.top, bottom: r.bottom })
      }
      setActive(activeSection(boxes, READ_LINE))
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  // Keep the lit chip visible inside the sideways-scrolling strip.
  useEffect(() => {
    const strip = stripRef.current
    if (!strip || !active) return
    const chip = strip.querySelector<HTMLElement>(`[data-section="${active}"]`)
    if (!chip) return
    const left = chip.offsetLeft - 12
    const right = chip.offsetLeft + chip.offsetWidth + 12 - strip.clientWidth
    if (strip.scrollLeft > left) strip.scrollTo({ left })
    else if (strip.scrollLeft < right) strip.scrollTo({ left: right })
  }, [active])

  return (
    <nav aria-label="Mục trong sảnh" className="sticky top-[53px] z-10 -mx-4 border-b border-border bg-background/85 backdrop-blur-md">
      <div ref={stripRef} className="flex gap-1.5 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {LOBBY_SECTIONS.map((s) => {
          const on = active === s.id
          return (
            <button
              key={s.id}
              type="button"
              data-section={s.id}
              onClick={() => onJump(s.id)}
              aria-current={on ? 'location' : undefined}
              className={`flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                on ? 'border-accent bg-accent/20 text-fg' : 'border-border bg-surface text-muted hover:border-accent/40 hover:text-fg'
              }`}
            >
              <span aria-hidden>{s.emoji}</span>
              {s.label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

/** Header row of a long lobby list that folds away; the summary says what's inside / picked while closed. */
export function CollapseHeader({
  open,
  onToggle,
  controls,
  title,
  summary,
}: {
  open: boolean
  onToggle: () => void
  /** id of the element this header shows / hides. */
  controls: string
  title: React.ReactNode
  summary?: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className={`flex min-h-[48px] w-full items-center gap-2 rounded-2xl border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        open ? 'border-border bg-transparent' : 'border-border bg-surface hover:border-accent/40'
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block font-display text-sm font-semibold text-fg">{title}</span>
        {summary && <span className="block truncate text-[11px] text-muted">{summary}</span>}
      </span>
      <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-accent-soft">{open ? 'Thu gọn ▲' : 'Mở ▼'}</span>
    </button>
  )
}
