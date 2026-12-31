'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { TET_LINKS, tetSeason, tetSeasonLabel, type TetSeason } from '@/lib/season'
import { readTetCornerHidden, writeTetCornerHidden } from '@/lib/app-prefs'
import { useSeasonFx } from '@/hooks/use-season-fx'
import { FOCUS } from '@/components/tool-ui'

/**
 * The Tết things in one place on the home page, from 45 days before Tết through rằm tháng Giêng. Nothing on
 * the server or outside the season (the date is the visitor's, known only after mount), nothing once closed
 * for this Tết, and nothing while "Hiệu ứng ngày lễ" is off in Settings.
 */
export function TetCorner() {
  const [wanted] = useSeasonFx()
  const [season, setSeason] = useState<TetSeason | null>(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const refresh = () => {
      const now = tetSeason(new Date())
      setSeason(now)
      setHidden(now !== null && readTetCornerHidden() === now.year)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])

  if (!wanted || !season || hidden) return null

  return (
    <section aria-labelledby="tet-corner-title" data-tet-corner className="mx-auto max-w-5xl px-6 pt-5 motion-safe:animate-panel-in">
      <div className="flex items-center justify-between gap-2">
        <h2 id="tet-corner-title" className="flex min-w-0 flex-wrap items-baseline gap-x-2 font-display text-base font-bold text-fg">
          <span><span aria-hidden>🧧 </span>Góc Tết</span>
          <span className="font-mono text-xs font-normal text-accent-soft">{tetSeasonLabel(season)}</span>
        </h2>
        <button
          type="button"
          aria-label="Ẩn Góc Tết"
          title="Ẩn Góc Tết"
          onClick={() => { writeTetCornerHidden(season.year); setHidden(true) }}
          className={`-mr-2.5 flex h-11 w-11 shrink-0 sm:h-10 sm:w-10 items-center justify-center rounded-lg text-fg/60 transition-colors hover:bg-overlay/[0.05] hover:text-fg ${FOCUS}`}
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      {/* A row that swipes inside itself on a phone, bleeding to the screen edges (each card as wide as its
          words); a grid from `sm` up. */}
      <ul className="-mx-6 flex snap-x gap-2 overflow-x-auto scroll-px-6 px-6 pb-1 pt-0.5 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        {TET_LINKS.map((l) => (
          <li key={l.href} className="shrink-0 snap-start sm:min-w-0">
            <Link
              href={l.href}
              className={`flex h-full min-h-[56px] items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2 transition-colors hover:border-accent/50 hover:bg-accent/[0.06] ${FOCUS}`}
            >
              <span aria-hidden className="text-xl leading-none">{l.icon}</span>
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-sm font-semibold leading-tight text-fg sm:whitespace-normal">{l.name}</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs leading-snug text-fg/70 sm:whitespace-normal">{l.note}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
