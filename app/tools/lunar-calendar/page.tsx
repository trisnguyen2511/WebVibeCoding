'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Converter } from '@/components/lunar-calendar/converter'
import { DayDetail } from '@/components/lunar-calendar/day-detail'
import { GoodDays, type GoodDaysStart } from '@/components/lunar-calendar/good-days'
import { Holidays, NextHoliday } from '@/components/lunar-calendar/holidays'
import { LeavePlanner } from '@/components/lunar-calendar/leave-planner'
import { MonthGrid, shiftMonth, type MonthView } from '@/components/lunar-calendar/month-grid'
import { Reminders } from '@/components/lunar-calendar/reminders'
import { FOCUS, QUIET, SECONDARY } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { isoToJd, type Week } from '@/lib/date-time'
import { PURPOSES } from '@/lib/good-days'
import {
  DEFAULT_LEAVE, LEAVE_KEY, MAX_BUDGET, PLAN_FROM, PLAN_TO, dayTags, holidayEvents, leaveLabel, loadLeave, nextHoliday, toIsoDays, type LeaveState,
} from '@/lib/leave-planner'
import { MAX_YEAR, MIN_YEAR, fromJd, yearName, yearZodiac } from '@/lib/lunar'
import { MAX_REMINDERS, REMINDERS_KEY, formatSolar, loadReminders, nextTet, occurrence, todayJd, type Reminder } from '@/lib/lunar-events'

const ARROW = `flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-40 ${FOCUS}`
const PICK = `min-h-[44px] rounded-xl border border-transparent bg-transparent px-1 font-display text-base font-semibold text-fg hover:border-border sm:text-lg ${FOCUS}`

type Tab = 'calendar' | 'holidays' | 'leave' | 'pick'
/** Id, its name in the address (?tab=), the label on a phone and the one beside the calendar on a wide screen. */
const TABS: [Tab, string, string, string][] = [
  ['calendar', '', 'Lịch', 'Ngày cần nhớ'],
  ['holidays', 'nghi-le', 'Nghỉ lễ', 'Nghỉ lễ'],
  ['leave', 'nghi-phep', 'Nghỉ phép', 'Nghỉ phép'],
  ['pick', 'chon-ngay', 'Chọn ngày', 'Chọn ngày'],
]

const validYear = (y: number) => Number.isInteger(y) && y >= PLAN_FROM && y <= PLAN_TO

export default function LunarCalendarPage() {
  // null until mounted: the prerendered page cannot know the visitor's date.
  const [today, setToday] = useState<number | null>(null)
  const [selected, setSelected] = useState(0)
  const [view, setView] = useState<MonthView>({ m: 1, y: 2026 })
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [tab, setTab] = useState<Tab>('calendar')
  // The year of the next holiday, and the one the two holiday tabs show.
  const [nextYear, setNextYear] = useState(PLAN_FROM)
  const [year, setYear] = useState(PLAN_FROM)
  const [leave, setLeave] = useState<LeaveState>(DEFAULT_LEAVE)
  const [full, setFull] = useState(false)
  const [pickStart, setPickStart] = useState<GoodDaysStart>({})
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
    const params = new URLSearchParams(window.location.search)
    // ?phep=3 sets the leave days for this visit; it is kept once the person changes anything.
    const askedBudget = Number(params.get('phep'))
    const saved = { ...loadLeave(), ...(Number.isInteger(askedBudget) && askedBudget >= 1 && askedBudget <= MAX_BUDGET ? { budget: askedBudget } : {}) }
    setLeave(saved)
    const upcoming = nextHoliday(now, saved.week)
    const planYear = Math.min(Math.max(upcoming ? fromJd(upcoming.days[0].jd).y : fromJd(now).y, PLAN_FROM), PLAN_TO)
    setNextYear(planYear)
    // ?tab=nghi-le&nam=2027 opens a tab straight away (links from the search box).
    const asked = TABS.find(([, name]) => name && name === params.get('tab'))
    if (asked) setTab(asked[0])
    // ?tab=chon-ngay&tu=2027-02-01&den=2027-02-28&viec=opening opens "Chọn ngày" on that question.
    const [askedFrom, askedTo] = [isoToJd(params.get('tu') ?? ''), isoToJd(params.get('den') ?? '')]
    const askedPurpose = PURPOSES.find((p) => p.id === params.get('viec'))?.id
    setPickStart({ ...(askedFrom !== null && askedTo !== null && askedTo >= askedFrom ? { from: askedFrom, to: askedTo } : {}), ...(askedPurpose ? { purpose: askedPurpose } : {}) })
    const askedYear = Number(params.get('nam'))
    setYear(params.has('nam') && validYear(askedYear) ? askedYear : planYear)
    // An app left open overnight must not keep yesterday as "today".
    const refresh = () => setToday(todayJd())
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])

  const address = (nextTab: Tab, nextYearShown: number) => {
    const name = TABS.find(([id]) => id === nextTab)?.[1]
    try { window.history.replaceState(null, '', name ? (nextTab === 'pick' ? `?tab=${name}` : `?tab=${name}&nam=${nextYearShown}`) : window.location.pathname) } catch { /* the address stays as it is */ }
  }
  const openTab = (next: Tab) => { setTab(next); address(next, year) }
  const openYear = (y: number) => { if (validYear(y)) { setYear(y); address(tab, y) } }

  const save = (next: Reminder[]) => {
    setReminders(next)
    try { localStorage.setItem(REMINDERS_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
  }

  const keepLeave = (patch: Partial<LeaveState>) => {
    const next = { ...leave, ...patch }
    setLeave(next)
    try { localStorage.setItem(LEAVE_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
  }
  // Suggestions depend on the week, so the days marked for another week go.
  const setWeek = (week: Week) => keepLeave({ week, picked: [] })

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

  const tags = useMemo(() => dayTags(view.y, leave.week, leave.picked), [view.y, leave.week, leave.picked])
  const picked = useMemo(() => leave.picked.map(isoToJd).filter((jd): jd is number => jd !== null && !!tags.get(jd)?.leave), [leave.picked, tags])

  const showOnCalendar = (jd: number) => {
    select(jd)
    // On a phone the calendar is its own tab.
    if (!window.matchMedia('(min-width: 1024px)').matches) openTab('calendar')
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => calendar.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }))
  }

  const pickLeave = (days: number[]) => {
    if (days.length === 0) return
    keepLeave({ picked: toIsoDays(days) })
    showOnCalendar(days[0])
  }

  const remember = (items: Omit<Reminder, 'id'>[]) => {
    if (reminders.length + items.length > MAX_REMINDERS) { setFull(true); return false }
    setFull(false)
    save([...reminders, ...items.map((item, i) => ({ ...item, id: `${Date.now().toString(36)}${i}${Math.random().toString(36).slice(2, 7)}` }))])
    return true
  }

  const tet = today === null ? null : nextTet(today)
  const upcoming = today === null ? null : nextHoliday(today, leave.week)
  const spans = today === null ? [] : holidayEvents(nextYear, leave.week).filter((s) => s.to >= today)

  return (
    <ToolShell name="Lịch Âm" icon="🌙" description="Lịch âm dương, nghỉ lễ, xin nghỉ phép, chọn ngày hoàng đạo, nhắc giỗ và sinh nhật" wide>
      {today === null ? (
        <div className="min-h-[70vh]" aria-busy="true" />
      ) : (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
          <div className={`order-2 min-w-0 space-y-4 lg:order-none ${tab === 'calendar' ? '' : 'hidden lg:block'}`}>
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
              <MonthGrid view={view} today={today} selected={selected} marks={marks} tags={tags} onSelect={select} onShift={(by) => setView(shiftMonth(view, by))} />
              <div className="mt-3 flex min-h-[44px] items-center justify-between gap-3">
                <p className="flex min-w-0 flex-wrap gap-x-3 text-xs leading-relaxed text-fg/60">
                  <span className="whitespace-nowrap"><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full border border-accent-soft align-middle" aria-hidden="true" /> ngày lễ</span>
                  <span className="whitespace-nowrap"><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" aria-hidden="true" /> ngày của bạn</span>
                  <span className="whitespace-nowrap"><span className="mr-1 text-[9px] text-accent-soft" aria-hidden="true">✦</span>hoàng đạo</span>
                  <span className="whitespace-nowrap"><strong className="font-semibold text-accent-soft">Lễ</strong>, <strong className="font-semibold text-accent-soft">Bù</strong>: được nghỉ</span>
                </p>
                <button type="button" onClick={() => select(today)} className={`${SECONDARY} shrink-0 whitespace-nowrap`}>Hôm nay</button>
              </div>
              {picked.length > 0 && (
                <p className="mt-1 flex items-center justify-between gap-2 rounded-xl bg-overlay/[0.05] py-1 pl-3.5 pr-1 text-xs text-fg/80">
                  <span className="min-w-0"><strong className="font-semibold text-accent-soft">Phép</strong>: {picked.length} ngày phép gợi ý, <span className="font-mono">{leaveLabel(picked)}</span></span>
                  <button type="button" onClick={() => keepLeave({ picked: [] })} className={`${QUIET} shrink-0`}>Bỏ đánh dấu</button>
                </p>
              )}
            </div>
            <DayDetail jd={selected} today={today} own={marks.get(selected) ?? []} tag={tags.get(selected)?.name} />
          </div>

          <div className="contents lg:block lg:min-w-0 lg:space-y-4">
            <div className="order-1 grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border bg-surface p-1 lg:order-none" role="group" aria-label="Phần của tool">
              {TABS.map(([id, , phone, wide]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => openTab(id)}
                  className={`min-h-[44px] whitespace-nowrap rounded-lg px-1 text-sm font-medium transition-colors ${FOCUS} ${tab === id ? 'bg-accent text-white' : 'text-fg/70 hover:text-fg'}`}
                >
                  <span className="lg:hidden">{phone}</span>
                  <span className="hidden lg:inline">{wide}</span>
                </button>
              ))}
            </div>

            <div hidden={tab !== 'calendar'} className="order-3 min-w-0 space-y-4 lg:order-none">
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
              <Reminders
                reminders={reminders}
                today={today}
                selected={selected}
                onChange={save}
                onShow={showOnCalendar}
                holidays={{ year: nextYear, spans, on: leave.holidaysInFile, onToggle: (on) => keepLeave({ holidaysInFile: on }) }}
              />
              <Converter today={today} onShow={showOnCalendar} />
            </div>

            <div hidden={tab !== 'holidays'} className="order-3 min-w-0 space-y-4 lg:order-none">
              {upcoming && <NextHoliday period={upcoming} today={today} onShow={showOnCalendar} />}
              <Holidays year={year} week={leave.week} today={today} onYear={openYear} onWeek={setWeek} onShow={showOnCalendar} onPlan={() => openTab('leave')} />
            </div>

            <div hidden={tab !== 'leave'} className="order-3 min-w-0 space-y-4 lg:order-none">
              <LeavePlanner
                year={year}
                week={leave.week}
                budget={leave.budget}
                today={today}
                picked={leave.picked}
                reminders={reminders}
                full={full}
                onYear={openYear}
                onWeek={setWeek}
                onBudget={(budget) => keepLeave({ budget })}
                onPick={pickLeave}
                onRemember={remember}
              />
            </div>

            <div hidden={tab !== 'pick'} className="order-3 min-w-0 space-y-4 lg:order-none">
              <GoodDays today={today} start={pickStart} reminders={reminders} full={full} onShow={showOnCalendar} onRemember={remember} />
            </div>
          </div>
        </div>
      )}
    </ToolShell>
  )
}
