'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { EVE_FROM_HOUR, isOccasionKind, occasionOn, previewMoment, timeLeft, type Occasion } from '@/lib/season'
import { readSeasonFx, readSeasonSeen, writeSeasonSeen } from '@/lib/app-prefs'
import { useSeasonFx } from '@/hooks/use-season-fx'
import { Fireworks } from '@/components/season-fireworks'

const pad = (n: number) => String(n).padStart(2, '0')
const calm = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * On the two New Years (and the evenings before) this takes the place of whatever it wraps: a greeting, a
 * countdown to midnight on the eves, and fireworks once per celebration per device. On every other day, and
 * on the server, it renders its children untouched — the date is the visitor's, so it is only known after mount.
 *
 * To look at an occasion on any day, open the home page with `?le=ny`, `?le=ny-eve`, `?le=tet` or
 * `?le=tet-eve`: the page behaves as if it were that moment (the eves start a few seconds before midnight),
 * and "already seen" is neither read nor written.
 */
export function SeasonGreeting({ children }: { children?: ReactNode }) {
  const [wanted] = useSeasonFx()
  const [view, setView] = useState<{ occasion: Occasion | null; now: number } | null>(null)
  const [playing, setPlaying] = useState(false)
  // Preview: how far the pretended clock is from the real one.
  const shift = useRef(0)
  const preview = useRef(false)

  useEffect(() => {
    if (!wanted) { setView(null); return }
    const asked = new URLSearchParams(window.location.search).get('le')
    const when = isOccasionKind(asked) ? previewMoment(asked, new Date()) : null
    preview.current = when !== null
    shift.current = when ? when.getTime() - Date.now() : 0

    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      const now = Date.now() + shift.current
      const date = new Date(now)
      const occasion = occasionOn(date)
      setView({ occasion, now })
      // During a countdown, look again as each second turns; otherwise at the next moment anything can
      // change, which is 18:00 or midnight.
      const next = occasion?.until !== undefined ? Math.floor(now / 1000) * 1000 + 1000
        : date.getHours() < EVE_FROM_HOUR ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), EVE_FROM_HOUR).getTime()
          : new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
      timer = window.setTimeout(refresh, Math.max(next - now, 0) + 20)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [wanted])

  const occasion = wanted ? view?.occasion ?? null : null
  const isEve = occasion?.until !== undefined
  // The day itself, not its eve: this is what the fireworks are for.
  const celebrating = occasion && !isEve ? occasion.id : ''

  useEffect(() => {
    if (!celebrating) { setPlaying(false); return }
    if (!readSeasonFx()) return
    if (!preview.current) {
      if (readSeasonSeen() === celebrating) return
      writeSeasonSeen(celebrating)
    }
    if (!calm()) setPlaying(true)
  }, [celebrating])

  if (!occasion) return <>{children}</>

  const left = timeLeft((occasion.until ?? 0) - (view?.now ?? 0))
  return (
    <>
      <div
        data-season={occasion.kind}
        className="relative mb-5 w-full max-w-md rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 motion-safe:animate-panel-in sm:mb-7"
      >
        <p className="pr-8 font-mono text-[11px] uppercase tracking-wider text-accent-soft">{occasion.label}</p>
        {isEve ? (
          <>
            <p aria-hidden className="mt-1 font-mono text-[1.75rem] font-semibold leading-none tabular-nums text-fg">
              {pad(left.h)}:{pad(left.m)}:{pad(left.s)}
            </p>
            <p aria-hidden className="mt-1.5 text-sm text-fg/80">nữa là {occasion.ahead}</p>
            <p className="sr-only">{occasion.title}. {occasion.line}</p>
          </>
        ) : (
          <>
            <p className="mt-0.5 text-balance font-display text-lg font-bold leading-tight text-fg sm:text-xl">{occasion.title}</p>
            <p className="mt-1 text-pretty text-sm leading-snug text-fg/80">{occasion.line}</p>
            {/* The whole card is the button; with reduced motion there is nothing to replay. */}
            <button
              type="button"
              aria-label="Bắn pháo hoa lần nữa"
              onClick={() => { if (!calm()) setPlaying(true) }}
              className="absolute inset-0 rounded-2xl transition-colors hover:bg-accent/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 motion-reduce:hidden"
            />
          </>
        )}
        <Sparkles aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-3 text-accent-soft" />
      </div>
      {playing && !isEve && <Fireworks onDone={() => setPlaying(false)} />}
    </>
  )
}
