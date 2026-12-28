'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Converter } from '@/components/lunar-calendar/converter'
import { DayDetail } from '@/components/lunar-calendar/day-detail'
import { MonthGrid, shiftMonth, type MonthView } from '@/components/lunar-calendar/month-grid'
import { Reminders } from '@/components/lunar-calendar/reminders'
import { FOCUS, SECONDARY } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { MAX_YEAR, MIN_YEAR, fromJd, toJd, yearName, yearZodiac } from '@/lib/lunar'
import { formatSolar, nextTet, occurrence, sanitizeReminders, type Reminder } from '@/lib/lunar-events'

const LS_KEY = 'wv-lunar-reminders'
const ARROW = `flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-40 ${FOCUS}`
const PICK = `min-h-[44px] rounded-xl border border-transparent bg-transparent px-1 font-display text-base font-semibold text-fg hover:border-border sm:text-lg ${FOCUS}`

function todayJd(): number {
  const now = new Date()
  return toJd({ d: now.getDate(), m: now.getMonth() + 1, y: now.getFullYear() })
}

function loadReminders(): Reminder[] {
  try { return sanitizeReminders(JSON.parse(localStorage.getItem(LS_KEY) ?? '[]')) } catch { return [] }
}

export default function LunarCalendarPage() {
  // null until mounted: the prerendered page cannot know the visitor's date.
  const [today, setToday] = useState<number | null>(null)
  const [selected, setSelected] = useState(0)
  const [view, setView] = useState<MonthView>({ m: 1, y: 2026 })
  const [reminders, setReminders] = useState<Reminder[]>([])
  const calendar = useRef<HTMLDivElement>(null)

  const select = (jd: number) => {
    setSelected(jd)
    const { m, y } = fromJd(jd)
    setView({ m, y })
  }

  useEffect(() => {
    const now = todayJd()
    setToday(now)
    select(now)
    setReminders(loadReminders())
    // An app left open overnight must not keep yesterday as "today".
    const refresh = () => setToday(todayJd())
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])

  const save = (next: Reminder[]) => {
    setReminders(next)
    try { localStorage.setItem(LS_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
  }

  const marks = useMemo(() => {
    const map = new Map<number, string[]>()
    for (const r of reminders) {
      // A lunar year runs into the next solar one, and the grid shows days of neighbouring months.
      for (const y of [view.y - 1, view.y, view.y + 1]) {
        const jd = occurrence(r, y)
        if (jd !== null) map.set(jd, [...(map.get(jd) ?? []), r.name])
      }
    }
    return map
  }, [reminders, view.y])

  const showOnCalendar = (jd: number) => {
    select(jd)
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    calendar.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }

  const tet = today === null ? null : nextTet(today)

  return (
    <ToolShell name="Lịch Âm" icon="🌙" description="Lịch âm dương, đổi ngày, nhắc giỗ và sinh nhật" wide>
      {today === null ? (
        <div className="min-h-[70vh]" aria-busy="true" />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-4">
            <div ref={calendar} className="scroll-mt-20 rounded-2xl border border-border bg-surface p-3 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <button type="button" aria-label="Tháng trước" disabled={view.y === MIN_YEAR && view.m === 1} onClick={() => setView(shiftMonth(view, -1))} className={ARROW}>‹</button>
                <div className="flex min-w-0 items-center">
                  <select aria-label="Tháng" value={view.m} onChange={(e) => setView({ ...view, m: Number(e.target.value) })} className={PICK}>
                    {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Tháng {i + 1}</option>)}
                  </select>
                  <select aria-label="Năm" value={view.y} onChange={(e) => setView({ ...view, y: Number(e.target.value) })} className={PICK}>
                    {Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => <option key={i} value={MIN_YEAR + i}>{MIN_YEAR + i}</option>)}
                  </select>
                </div>
                <button type="button" aria-label="Tháng sau" disabled={view.y === MAX_YEAR && view.m === 12} onClick={() => setView(shiftMonth(view, 1))} className={ARROW}>›</button>
              </div>
              <MonthGrid view={view} today={today} selected={selected} marks={marks} onSelect={select} onShift={(by) => setView(shiftMonth(view, by))} />
              <div className="mt-3 flex min-h-[44px] items-center justify-between gap-3">
                <p className="text-xs leading-relaxed text-fg/60">
                  <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full border border-accent-soft align-middle" aria-hidden="true" /> ngày lễ
                  <span className="ml-3 mr-1 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" aria-hidden="true" /> ngày của bạn
                </p>
                <button type="button" onClick={() => select(today)} className={SECONDARY}>Hôm nay</button>
              </div>
            </div>
            <DayDetail jd={selected} today={today} own={marks.get(selected) ?? []} />
          </div>

          <div className="min-w-0 space-y-4">
            {tet && (
              <button type="button" onClick={() => showOnCalendar(tet.jd)} className={`flex w-full items-center justify-between gap-4 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-left transition-colors hover:bg-accent/15 sm:p-5 ${FOCUS}`}>
                <span className="min-w-0">
                  <span className="block font-display text-base font-semibold text-fg">Tết {yearName(tet.year)} <span aria-hidden="true">{yearZodiac(tet.year)}</span></span>
                  <span className="block text-sm text-fg/70">Mùng 1 là {formatSolar(fromJd(tet.jd))}</span>
                </span>
                <span className="shrink-0 text-right">
                  {tet.jd === today ? <span className="font-display text-lg font-bold text-accent-soft">Hôm nay!</span> : (
                    <><span className="block font-mono text-3xl font-bold leading-none text-accent-soft">{tet.jd - today}</span><span className="text-xs text-fg/70">ngày nữa</span></>
                  )}
                </span>
              </button>
            )}
            <Reminders reminders={reminders} today={today} selected={selected} onChange={save} onShow={showOnCalendar} />
            <Converter today={today} onShow={showOnCalendar} />
          </div>
        </div>
      )}
    </ToolShell>
  )
}
