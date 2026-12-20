'use client'
import { useEffect, useRef, useState } from 'react'
import { LOBBY_SECTIONS, LobbySectionId, SectionBox, activeSection, edgeFades } from '@/lib/games/doodle-duel/lobby-nav'
import { TAP } from './ui'

/** px from the top of the viewport where a section counts as "being read" (header + this bar + a bit). */
const READ_LINE = 140

/**
 * Sticky chip bar under the page header: jump straight to a lobby section.
 * Scrolls sideways at 390px; the chip of the section you're reading lights up.
 */
export function LobbyJumpBar({ onJump }: { onJump: (id: LobbySectionId) => void }) {
  const [active, setActive] = useState<LobbySectionId | null>(null)
  const [fades, setFades] = useState({ left: false, right: false })
  const stripRef = useRef<HTMLDivElement>(null)

  // Fade the edge(s) that still hide chips, so the strip reads as "scroll me".
  useEffect(() => {
    const strip = stripRef.current
    if (!strip) return
    const check = () => {
      const next = edgeFades(strip.scrollLeft, strip.scrollWidth, strip.clientWidth)
      setFades((prev) => (prev.left === next.left && prev.right === next.right ? prev : next))
    }
    check()
    strip.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      strip.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [])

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
      const doc = document.documentElement
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= doc.scrollHeight - 4
      setActive(activeSection(boxes, READ_LINE, atEnd ? { viewportH: window.innerHeight } : undefined))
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
    // Leave room for the edge fade so the lit chip is never half-hidden under it.
    const left = chip.offsetLeft - 32
    const right = chip.offsetLeft + chip.offsetWidth + 32 - strip.clientWidth
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    if (strip.scrollLeft > left) strip.scrollTo({ left: Math.max(0, left), behavior })
    else if (strip.scrollLeft < right) strip.scrollTo({ left: right, behavior })
  }, [active])

  return (
    <nav aria-label="Mục trong sảnh" className="sticky top-[53px] z-10 -mx-4 border-b border-border bg-background/85 backdrop-blur-md [@media(orientation:landscape)_and_(max-height:500px)]:relative [@media(orientation:landscape)_and_(max-height:500px)]:top-0">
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
              className={`flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${TAP} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                on ? 'border-accent bg-accent/20 text-fg' : 'border-border bg-surface text-muted hover:border-accent/40 hover:text-fg'
              }`}
            >
              <span aria-hidden>{s.emoji}</span>
              {s.label}
            </button>
          )
        })}
      </div>
      {/* Edge fades: more chips hide there (the strip scrolls sideways at 390px). */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background to-transparent transition-opacity ${fades.left ? 'opacity-100' : 'opacity-0'}`}
      />
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-end bg-gradient-to-l from-background via-background/80 to-transparent pr-1 text-xs text-accent-soft transition-opacity ${
          fades.right ? 'opacity-100' : 'opacity-0'
        }`}
      >
        ›
      </span>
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
      className={`flex min-h-[48px] w-full items-center gap-2 rounded-2xl border px-3 py-2 text-left transition ${TAP} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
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
