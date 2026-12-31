'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { fromJd, lunarMonthLabel, toLunar, weekday } from '@/lib/lunar'
import { WEEKDAYS, countdown, holidaysOn, loadReminders, nextOccurrences, nextTet, todayJd } from '@/lib/lunar-events'

/** Reminders show up here this many days ahead; before that the slot counts down to Tết. */
const SOON = 14

function describe(today: number): { date: string; note: string } {
  const s = fromJd(today)
  const l = toLunar(s)
  const next = loadReminders()
    .map((r) => ({ name: r.name, jd: nextOccurrences(r, today, 1)[0] }))
    .filter((r) => r.jd !== undefined && r.jd - today <= SOON)
    .sort((a, b) => a.jd - b.jd)[0]
  const holiday = holidaysOn(s, l)[0]
  const tet = nextTet(today)
  return {
    date: `${WEEKDAYS[weekday(today)]} ${s.d}/${s.m} · ${l.d} ${lunarMonthLabel(l.m, l.leap).toLowerCase()} âm`,
    note: next ? `${countdown(next.jd - today).replace(/^c/, 'C')}: ${next.name}`
      : holiday ? holiday.name
        : tet ? `Tết ${countdown(tet.jd - today).toLowerCase()}` : '',
  }
}

/** Today in both calendars and the next thing worth remembering; opens Lịch Âm. */
export function TodayStrip() {
  const [text, setText] = useState<ReturnType<typeof describe> | null>(null)
  useEffect(() => {
    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      setText(describe(todayJd()))
      // A page left open over midnight (New Year's Eve, giao thừa) turns to the new day with the clock.
      const now = new Date()
      timer = window.setTimeout(refresh, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 50)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return (
    // Height is held before the date is known, so the page does not jump.
    <div className="mt-4 min-h-[44px]">
      {text && (
        <Link
          href="/tools/lunar-calendar"
          className="-mx-3 inline-flex min-h-[44px] max-w-[calc(100%+1.5rem)] flex-wrap items-center gap-x-2 rounded-xl px-3 py-1.5 text-sm text-fg/80 transition-colors hover:bg-overlay/[0.05] hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
        >
          <span aria-hidden>🌙</span>
          <span>{text.date}</span>
          {text.note && <span className="min-w-0 truncate font-medium text-accent-soft">{text.note}</span>}
        </Link>
      )}
    </div>
  )
}
