'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useShowVersion } from '@/hooks/use-show-version'
import {
  APP_VERSION, RELEASES, SEEN_VERSION_KEY, compareVersions, formatReleaseDate, releasePage, type ChangeKind,
} from '@/lib/app-changelog'

const PER_PAGE = 3
export const CHANGELOG_ID = 'co-gi-moi'
/** Fired once the notes have been seen, so the header badge can drop its dot. */
const SEEN_EVENT = 'wv-changelog-seen'

const KIND: Record<ChangeKind, { label: string; className: string }> = {
  new:     { label: 'Mới',      className: 'border-accent/40 bg-accent/15 text-accent-soft' },
  improve: { label: 'Cải tiến', className: 'border-overlay/15 bg-overlay/[0.06] text-fg/80' },
  fix:     { label: 'Sửa lỗi',  className: 'border-overlay/15 text-fg/60' },
}

function readSeen(): string | null {
  try { return localStorage.getItem(SEEN_VERSION_KEY) } catch { return null }
}

/** Version pill for the home header — a dot marks a version you haven't looked at yet. */
export function VersionBadge() {
  const [unseen, setUnseen] = useState(false)
  const [shown] = useShowVersion()

  useEffect(() => {
    const seen = readSeen()
    setUnseen(seen === null || compareVersions(seen, APP_VERSION) < 0)
    const clear = () => setUnseen(false)
    window.addEventListener(SEEN_EVENT, clear)
    return () => window.removeEventListener(SEEN_EVENT, clear)
  }, [])

  if (!shown) return null

  return (
    <Link
      href={`#${CHANGELOG_ID}`}
      aria-label={`v${APP_VERSION}${unseen ? ', có cập nhật mới' : ''} — xem có gì mới`}
      className="relative rounded-full border border-accent/20 bg-accent/[0.08] px-2.5 py-1 font-mono text-[11px] leading-none text-accent-soft transition-colors hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
    >
      v{APP_VERSION}
      {unseen && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent-soft ring-2 ring-background" />}
    </Link>
  )
}

/** "Có gì mới" — paged release notes, newest first. */
export function AppChangelog() {
  const [page, setPage] = useState(0)
  const [shown] = useShowVersion()
  const sectionRef = useRef<HTMLElement>(null)
  const { items, page: current, pages } = releasePage(page, PER_PAGE)

  // Notes count as seen once the block is actually on screen, not on page load.
  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      try { localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION) } catch { /* storage blocked */ }
      window.dispatchEvent(new Event(SEEN_EVENT))
      io.disconnect()
    }, { rootMargin: '0px 0px -120px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [shown])

  // The block is drawn after the saved choice is read, later than the browser's own jump to "#co-gi-moi":
  // arriving with that address (from Settings, say) still has to land here.
  useEffect(() => {
    if (shown && window.location.hash === `#${CHANGELOG_ID}`) sectionRef.current?.scrollIntoView?.({ block: 'start' })
  }, [shown])

  const go = (next: number) => {
    setPage(next)
    // Pages differ in height — keep the block's top in view so the reader
    // never lands in the middle of the footer.
    requestAnimationFrame(() => {
      const top = sectionRef.current?.getBoundingClientRect().top ?? 0
      if (top < 0) sectionRef.current?.scrollIntoView({ block: 'start' })
    })
  }

  const navBtn =
    'flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70'

  if (!shown) return null

  return (
    <section
      ref={sectionRef}
      id={CHANGELOG_ID}
      aria-labelledby={`${CHANGELOG_ID}-title`}
      className="scroll-mt-20 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${CHANGELOG_ID}-title`} className="font-display text-lg font-semibold text-fg">Có gì mới</h2>
        <p className="font-mono text-xs text-fg/60">
          Đang dùng v{APP_VERSION} · {RELEASES.length} phiên bản
        </p>
      </div>

      <ol className="mt-2 divide-y divide-border" aria-live="polite">
        {items.map((r) => (
          <li key={r.version} className="grid gap-x-6 gap-y-2.5 py-4 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
            <div className="flex items-baseline gap-2.5 sm:flex-col sm:gap-1">
              <span className={`font-mono text-sm font-semibold ${r.version === APP_VERSION ? 'text-accent-soft' : 'text-fg'}`}>
                v{r.version}
              </span>
              <time dateTime={r.date} className="font-mono text-[11px] text-fg/60">{formatReleaseDate(r.date)}</time>
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold text-fg">{r.title}</h3>
              <ul className="mt-2 space-y-1.5">
                {r.changes.map((c) => (
                  <li key={c.text} className="flex items-start gap-2.5 text-[13px] leading-5 text-fg/75">
                    <span className={`w-[4.25rem] shrink-0 rounded border px-1.5 text-center text-[11px] leading-[18px] ${KIND[c.kind].className}`}>
                      {KIND[c.kind].label}
                    </span>
                    <span className="min-w-0">{c.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>

      <nav aria-label="Phân trang phiên bản" className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <button type="button" className={navBtn} disabled={current === 0} onClick={() => go(current - 1)}>← Mới hơn</button>
        <span className="font-mono text-xs text-fg/60">Trang {current + 1}/{pages}</span>
        <button type="button" className={navBtn} disabled={current === pages - 1} onClick={() => go(current + 1)}>Cũ hơn →</button>
      </nav>
    </section>
  )
}

/** "v1.2.3 · " in the home footer, only when version details are switched on. */
export function FooterVersion() {
  const [shown] = useShowVersion()
  return shown ? <>v{APP_VERSION} · </> : null
}
