'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PROFILE_KEY, parseProfile } from '@/lib/games/doodle-duel/achievements'
import { LATEST_RELEASE, RELEASE_NOTES } from '@/lib/games/doodle-duel/changelog'
import { UPDATE_POPUP_DELAY_MS, shouldShowUpdatePopup, updateCountLabel, updateSummary, type UpdateSummary } from '@/lib/games/doodle-duel/update-popup'
import { BACKDROP_IN, FOCUS, ROW, SHEET_IN, TAP, TEXT_2, TEXT_3 } from './ui'
import { UI_SFX_AREA, useSheetSfx } from './use-ui-sfx'
import { markAllSeen, openWhatsNewBoard, seenAtVisitStart } from './whats-new'

/** How often to look again while another sheet / dialog is in the way. */
const RETRY_MS = 1000

function readMatches(): number {
  try {
    return parseProfile(localStorage.getItem(PROFILE_KEY)).matches
  } catch {
    return 0
  }
}

/**
 * "✨ Có gì mới từ lần trước" — opens once, shortly after the lobby mounts, for a
 * returning player who hasn't seen the latest releases. Shares the "Có gì mới"
 * board's seen marker, so closing it (any way) also clears the board's news.
 */
export function UpdatePopup({ blocked }: { blocked: boolean }) {
  const [summary, setSummary] = useState<UpdateSummary | null>(null)
  const [open, setOpen] = useState(false)

  // Decide once per lobby visit (the snapshot ignores the board's own "seen" write).
  useEffect(() => {
    const lastSeen = seenAtVisitStart()
    if (!shouldShowUpdatePopup({ lastSeen, latest: LATEST_RELEASE, matches: readMatches() })) return
    setSummary(updateSummary(RELEASE_NOTES, lastSeen ?? LATEST_RELEASE))
  }, [])

  // Wait a beat, and never cover a match start or another sheet.
  useEffect(() => {
    if (!summary || open || blocked) return
    let id = 0
    const attempt = () => {
      if (document.querySelector('[aria-modal="true"]')) {
        id = window.setTimeout(attempt, RETRY_MS)
        return
      }
      setOpen(true)
    }
    id = window.setTimeout(attempt, UPDATE_POPUP_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [summary, open, blocked])

  if (!summary || !open) return null

  const close = (all: boolean) => {
    markAllSeen()
    setOpen(false)
    setSummary(null)
    // After the sheet has unmounted (and handed focus back), jump to the board.
    if (all) window.setTimeout(openWhatsNewBoard, 0)
  }

  return <UpdateSheet summary={summary} onPlay={() => close(false)} onAll={() => close(true)} />
}

function UpdateSheet({ summary, onPlay, onAll }: { summary: UpdateSummary; onPlay: () => void; onAll: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null)
  const playBtn = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onPlay)
  closeRef.current = onPlay
  const [expanded, setExpanded] = useState<number | null>(null)
  useSheetSfx()

  // Lock the page behind, focus "Chơi thôi!", close on Escape, keep Tab inside.
  useEffect(() => {
    const panel = panelRef.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    playBtn.current?.focus({ preventScroll: true })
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
  }, [])

  return createPortal(
    <div {...UI_SFX_AREA} className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label="Đóng có gì mới" tabIndex={-1} onClick={onPlay} className={`absolute inset-0 bg-black/60 backdrop-blur-[2px] ${BACKDROP_IN}`} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dd-update-title"
        aria-describedby="dd-update-count"
        className={`relative max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-b-0 border-border bg-surface px-4 pt-2 shadow-[0_-10px_40px_rgba(0,0,0,0.45)] ${SHEET_IN}`}
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-border" />
        <div className="relative overflow-hidden rounded-2xl border border-accent/30 bg-accent/10 px-3.5 py-3">
          <div aria-hidden className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-accent/25 blur-2xl" />
          <h2 id="dd-update-title" className="relative font-display text-base font-bold text-fg">
            <span aria-hidden>✨ </span>Có gì mới từ lần trước
          </h2>
          <p id="dd-update-count" className={`relative mt-0.5 text-xs ${TEXT_2}`}>
            <span className="font-mono font-semibold text-accent-soft">{updateCountLabel(summary.count)}</span> kể từ lần cuối bạn ghé sảnh
          </p>
        </div>

        <ul className="mt-3 space-y-2">
          {summary.highlights.map((h) => {
            const isOpen = expanded === h.version
            const listId = `dd-update-items-${h.version}`
            return (
              <li key={h.version} className={ROW}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  onClick={() => setExpanded(isOpen ? null : h.version)}
                  className={`flex min-h-[48px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left ${FOCUS} ${TAP}`}
                >
                  <span aria-hidden className="text-lg leading-none">
                    {h.emoji}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{h.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-accent-soft">v{h.version}</span>
                  <span aria-hidden className={`shrink-0 text-[10px] ${TEXT_3} transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}>
                    ▼
                  </span>
                </button>
                {isOpen && (
                  <ul id={listId} className="space-y-1.5 px-3 pb-3">
                    {h.items.map((it) => (
                      <li key={it} className="flex gap-1.5 text-xs leading-relaxed text-fg/75">
                        <span aria-hidden className="text-accent-soft">
                          •
                        </span>
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
        {summary.more > 0 && <p className={`mt-2 text-center font-mono text-[11px] ${TEXT_3}`}>+{summary.more} bản cập nhật khác trong “Có gì mới”</p>}

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-2">
          <button
            type="button"
            onClick={onAll}
            className={`min-h-[48px] rounded-2xl border border-border px-3 text-sm font-semibold text-fg transition hover:border-accent/40 ${FOCUS} ${TAP}`}
          >
            Xem tất cả
          </button>
          <button ref={playBtn} type="button" onClick={onPlay} className={`min-h-[48px] rounded-2xl bg-accent px-3 text-sm font-bold text-white ${FOCUS} ${TAP}`}>
            Chơi thôi!
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
