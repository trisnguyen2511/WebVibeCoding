'use client'
import { useEffect, useRef, useState } from 'react'
import { PROFILE_KEY, parseProfile } from '@/lib/games/doodle-duel/achievements'
import { LATEST_RELEASE, RELEASE_NOTES } from '@/lib/games/doodle-duel/changelog'
import { UPDATE_POPUP_DELAY_MS, shouldShowUpdatePopup, updateCountLabel, updateSummary, type UpdateSummary } from '@/lib/games/doodle-duel/update-popup'
import { Sheet } from './sheet'
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS, ROW, TAP, TEXT_3 } from './ui'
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
  const playBtn = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState<number | null>(null)

  return (
    <Sheet
      icon="✨"
      title="Có gì mới từ lần trước"
      description={
        <>
          <span className="font-mono font-semibold text-accent-soft">{updateCountLabel(summary.count)}</span> kể từ lần cuối bạn ghé sảnh
        </>
      }
      onClose={onPlay}
      initialFocus={playBtn}
      footer={
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-2">
          <button type="button" onClick={onAll} className={`${BTN_SECONDARY} ${FOCUS} ${TAP}`}>
            Xem tất cả
          </button>
          <button ref={playBtn} type="button" onClick={onPlay} className={`${BTN_PRIMARY} ${FOCUS} ${TAP}`}>
            Chơi thôi!
          </button>
        </div>
      }
    >
      <ul className="mt-1 space-y-2">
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
    </Sheet>
  )
}
