'use client'
import { useEffect, useRef, useState } from 'react'
import { LATEST_RELEASE, releasePage, unseenCount } from '@/lib/games/doodle-duel/changelog'
import { WHATS_NEW_KEY, markSeen, parseWhatsNewPrefs, type WhatsNewPrefs } from '@/lib/games/doodle-duel/update-popup'
import { FOCUS, Pill, ProgressBar, ROW, TAP, TEXT_2, TEXT_3 } from './ui'

const PER_PAGE = 2
/** Notes longer than this (characters, all items) start folded to a few lines. */
const LONG_NOTE = 260
/** DOM id of the board (the update popup's "Xem tất cả" jumps here). */
export const WHATS_NEW_ID = 'dd-whats-new'
/** Window event that opens the board and brings it into view. */
const OPEN_EVENT = 'dd-whats-new-open'

type Prefs = WhatsNewPrefs

function readStored(): WhatsNewPrefs | null {
  try {
    return parseWhatsNewPrefs(localStorage.getItem(WHATS_NEW_KEY))
  } catch {
    return null
  }
}

function writeStored(p: WhatsNewPrefs) {
  try {
    localStorage.setItem(WHATS_NEW_KEY, JSON.stringify(p))
  } catch {
    /* ignore */
  }
}

/**
 * The "seen" marker as it was when this page load began (null = never stored).
 * The board marks everything seen as soon as it shows, so the update popup reads
 * this snapshot instead of the live value — both stay on the same marker.
 */
let visitBase: { seen: number | null } | null = null
export function seenAtVisitStart(): number | null {
  if (!visitBase) visitBase = { seen: readStored()?.seen ?? null }
  return visitBase.seen
}

/** The popup was dismissed: everything up to the latest release counts as seen, for good. */
export function markAllSeen() {
  seenAtVisitStart()
  writeStored(markSeen(readStored(), LATEST_RELEASE))
  visitBase = { seen: LATEST_RELEASE }
}

/** Open the board (turning it on if hidden) and scroll to it. */
export function openWhatsNewBoard() {
  window.dispatchEvent(new Event(OPEN_EVENT))
}

/** "Có gì mới" — paged release notes at the bottom of the lobby, with an on/off toggle. */
export function WhatsNew() {
  const [prefs, setPrefs] = useState<Prefs>({ show: true, seen: LATEST_RELEASE })
  const [page, setPage] = useState(0)
  const [unseen, setUnseen] = useState(0)
  const [expanded, setExpanded] = useState<number[]>([])
  const sectionRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    // Snapshot the marker for the update popup before the board moves it.
    seenAtVisitStart()
    // First visit: only the latest release counts as new.
    let p: Prefs = readStored() ?? { show: true, seen: LATEST_RELEASE - 1 }
    setUnseen(unseenCount(p.seen))
    // Showing the board counts as having seen what's new (the badge stays for this visit).
    if (p.show) p = markSeen(p, LATEST_RELEASE)
    setPrefs(p)
    writeStored(p)
  }, [])

  const save = (next: Prefs) => {
    setPrefs(next)
    writeStored(next)
  }

  // "Xem tất cả" from the update popup: show the board, jump to it, focus its header.
  useEffect(() => {
    const onOpen = () => {
      const next = markSeen(readStored(), LATEST_RELEASE)
      const shown = { ...next, show: true }
      setPrefs(shown)
      writeStored(shown)
      setPage(0)
      setExpanded([])
      requestAnimationFrame(() => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        sectionRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
        toggleRef.current?.focus({ preventScroll: true })
      })
    }
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])

  const { notes, pages, page: p } = releasePage(page, PER_PAGE)
  const go = (i: number) => {
    setPage(i)
    setExpanded([])
  }

  return (
    <section ref={sectionRef} id={WHATS_NEW_ID} className="scroll-mt-4 rounded-2xl border border-border bg-surface">
      <button
        ref={toggleRef}
        type="button"
        role="switch"
        aria-checked={prefs.show}
        onClick={() => save({ show: !prefs.show, seen: prefs.show ? prefs.seen : LATEST_RELEASE })}
        className={`flex min-h-[52px] w-full items-center gap-2 rounded-2xl px-3.5 py-2.5 text-left ${FOCUS} ${TAP}`}
      >
        <span aria-hidden className="text-lg leading-none">
          📰
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="font-display text-sm font-semibold text-fg">Có gì mới</span>
          {unseen > 0 && <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[10px] font-bold text-white">{unseen} mới</span>}
        </span>
        <span className={`text-[11px] ${TEXT_2}`}>{prefs.show ? 'Đang hiện' : 'Đang ẩn'}</span>
        <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition ${prefs.show ? 'bg-accent' : 'bg-overlay/15'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${prefs.show ? 'left-[22px]' : 'left-0.5'}`} />
        </span>
      </button>

      {prefs.show && (
        <div className="border-t border-border px-3.5 pb-3.5 pt-3">
          <ol className="space-y-2.5">
            {notes.map((n) => {
              const long = n.items.join('').length > LONG_NOTE
              const open = !long || expanded.includes(n.version)
              const isNew = n.version > LATEST_RELEASE - unseen
              return (
                <li key={n.version} className={`p-3 ${ROW} ${isNew ? 'border-accent/40' : ''}`}>
                  <div className="flex items-start gap-2">
                    <span aria-hidden className="text-lg leading-none">
                      {n.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold leading-snug text-fg">{n.title.startsWith(n.emoji) ? n.title.slice(n.emoji.length).trim() : n.title}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px]">
                        <span className="text-accent-soft">v{n.version}</span>
                        <span className={TEXT_3}>· {n.date}</span>
                        {isNew && <Pill tone="outline">MỚI</Pill>}
                      </span>
                    </span>
                  </div>
                  <ul id={`dd-note-${n.version}`} className={`mt-2 space-y-1.5 ${open ? '' : 'max-h-[6.5rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]'}`}>
                    {n.items.map((it) => (
                      <li key={it} className="flex gap-1.5 text-xs leading-relaxed text-fg/75">
                        <span aria-hidden className="text-accent-soft">
                          •
                        </span>
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                  {long && (
                    <button
                      type="button"
                      onClick={() => setExpanded((e) => (open ? e.filter((v) => v !== n.version) : [...e, n.version]))}
                      aria-expanded={open}
                      aria-controls={`dd-note-${n.version}`}
                      className={`-mb-2 min-h-[44px] rounded-lg px-1 text-[11px] font-semibold text-accent-soft ${FOCUS} ${TAP}`}
                    >
                      {open ? 'Thu gọn ▲' : 'Đọc hết ▼'}
                    </button>
                  )}
                </li>
              )
            })}
          </ol>
          {pages > 1 && (
            <nav aria-label="Trang ghi chú cập nhật" className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
              <button
                onClick={() => go(p - 1)}
                disabled={p === 0}
                className={`min-h-[44px] whitespace-nowrap rounded-xl border border-border px-3 text-xs font-semibold text-fg transition hover:border-accent/40 disabled:opacity-30 disabled:hover:border-border ${FOCUS} ${TAP}`}
              >
                ← Mới hơn
              </button>
              <div className="flex min-w-0 flex-col items-center gap-1">
                {p > 0 ? (
                  <button onClick={() => go(0)} aria-label="Về trang mới nhất" className={`min-h-[28px] rounded-lg px-1.5 font-mono text-[11px] font-semibold text-fg ${FOCUS} ${TAP}`}>
                    {p + 1}/{pages} <span className="text-accent-soft">⤒</span>
                  </button>
                ) : (
                  <span className="min-h-[28px] font-mono text-[11px] font-semibold leading-[28px] text-fg">
                    {p + 1}/{pages}
                  </span>
                )}
                <ProgressBar value={(p + 1) / pages} size="xs" label={`Trang ${p + 1} trên ${pages}`} className="w-full max-w-[96px]" />
              </div>
              <button
                onClick={() => go(p + 1)}
                disabled={p >= pages - 1}
                className={`min-h-[44px] whitespace-nowrap rounded-xl border border-border px-3 text-xs font-semibold text-fg transition hover:border-accent/40 disabled:opacity-30 disabled:hover:border-border ${FOCUS} ${TAP}`}
              >
                Cũ hơn →
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  )
}
