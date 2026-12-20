'use client'
import { useEffect, useState } from 'react'
import { LATEST_RELEASE, pageWindow, releasePage, unseenCount } from '@/lib/games/doodle-duel/changelog'

const PREFS_KEY = 'doodle-duel-whats-new'
const PER_PAGE = 2

interface Prefs {
  /** Show the board at all. */
  show: boolean
  /** Newest release the player has already looked at. */
  seen: number
}

/** "Có gì mới" — paged release notes at the bottom of the lobby, with an on/off toggle. */
export function WhatsNew() {
  const [prefs, setPrefs] = useState<Prefs>({ show: true, seen: LATEST_RELEASE })
  const [page, setPage] = useState(0)
  const [unseen, setUnseen] = useState(0)

  useEffect(() => {
    // First visit: only the latest release counts as new.
    let p: Prefs = { show: true, seen: LATEST_RELEASE - 1 }
    try {
      const raw = localStorage.getItem(PREFS_KEY)
      if (raw) p = { ...p, ...(JSON.parse(raw) as Partial<Prefs>) }
    } catch {
      /* ignore */
    }
    setUnseen(unseenCount(p.seen))
    // Showing the board counts as having seen what's new (the badge stays for this visit).
    if (p.show) p = { ...p, seen: LATEST_RELEASE }
    setPrefs(p)
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(p))
    } catch {
      /* ignore */
    }
  }, [])

  const save = (next: Prefs) => {
    setPrefs(next)
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  const { notes, pages, page: p } = releasePage(page, PER_PAGE)

  return (
    <section className="rounded-2xl border border-border bg-surface">
      <button
        onClick={() => save({ show: !prefs.show, seen: prefs.show ? prefs.seen : LATEST_RELEASE })}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
        aria-expanded={prefs.show}
      >
        <span className="text-lg">📰</span>
        <span className="flex-1 font-display text-sm font-semibold text-fg">
          Có gì mới
          {unseen > 0 && (
            <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle font-mono text-[10px] font-bold text-white">{unseen} mới</span>
          )}
        </span>
        <span className="text-[11px] text-muted">{prefs.show ? 'Đang hiện' : 'Đang ẩn'}</span>
        <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${prefs.show ? 'bg-accent' : 'bg-border'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${prefs.show ? 'left-[22px]' : 'left-0.5'}`} />
        </span>
      </button>

      {prefs.show && (
        <div className="border-t border-border px-4 pb-3 pt-2">
          <ol className="space-y-3">
            {notes.map((n) => (
              <li key={n.version} className="rounded-xl border border-border bg-background/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base">{n.emoji}</span>
                  <span className="font-mono text-[10px] text-accent-soft">v{n.version}</span>
                  <span className="min-w-0 flex-1 text-xs font-semibold text-fg">{n.title}</span>
                  <span className="font-mono text-[10px] text-muted">{n.date}</span>
                  {n.version > LATEST_RELEASE - unseen && (
                    <span className="rounded-full border border-accent-soft/60 px-1.5 text-[9px] font-bold text-accent-soft">MỚI</span>
                  )}
                </div>
                <ul className="mt-1.5 space-y-1">
                  {n.items.map((it) => (
                    <li key={it} className="flex gap-1.5 text-[11px] leading-snug text-muted">
                      <span className="text-accent-soft">•</span>
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {pages > 1 && (
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                onClick={() => setPage(p - 1)}
                disabled={p === 0}
                className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border border-border px-3 py-1.5 text-[11px] font-semibold text-fg disabled:opacity-30"
              >
                ← Mới hơn
              </button>
              <div className="flex min-w-0 items-center gap-1">
                {pageWindow(p, pages).map((i) => (
                  <button
                    key={i}
                    onClick={() => setPage(i)}
                    aria-label={`Trang ${i + 1}`}
                    className={`h-1.5 shrink-0 rounded-full transition-all ${i === p ? 'w-5 bg-accent' : 'w-1.5 bg-border'}`}
                  />
                ))}
                <span className="ml-1 font-mono text-[10px] text-muted">
                  {p + 1}/{pages}
                </span>
              </div>
              <button
                onClick={() => setPage(p + 1)}
                disabled={p >= pages - 1}
                className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border border-border px-3 py-1.5 text-[11px] font-semibold text-fg disabled:opacity-30"
              >
                Cũ hơn →
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
