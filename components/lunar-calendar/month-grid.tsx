'use client'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { FOCUS } from '@/components/tool-ui'
import { MAX_YEAR, MIN_YEAR, fromJd, toJd, toLunar, weekday } from '@/lib/lunar'
import { spiritOf } from '@/lib/good-days'
import type { DayTag } from '@/lib/leave-planner'
import { WEEKDAYS, formatSolar, holidaysOn } from '@/lib/lunar-events'

const SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const FIRST = toJd({ d: 1, m: 1, y: MIN_YEAR })
const LAST = toJd({ d: 31, m: 12, y: MAX_YEAR })

export interface MonthView { m: number; y: number }

export const inRange = (jd: number) => jd >= FIRST && jd <= LAST
export function shiftMonth({ m, y }: MonthView, by: number): MonthView {
  const i = Math.min(Math.max(y * 12 + m - 1 + by, MIN_YEAR * 12), MAX_YEAR * 12 + 11)
  return { m: (i % 12) + 1, y: Math.floor(i / 12) }
}

interface Props {
  view: MonthView
  today: number
  selected: number
  /** Names of the user's own reminders, by day. */
  marks: Map<number, string[]>
  /** Paid holidays, days given back and suggested leave, by day. */
  tags: Map<number, DayTag>
  onSelect: (jd: number) => void
  onShift: (by: number) => void
}

export function MonthGrid({ view, today, selected, marks, tags, onSelect, onShift }: Props) {
  const first = toJd({ d: 1, m: view.m, y: view.y })
  const start = first - weekday(first)
  const next = shiftMonth(view, 1)
  const end = view.m === 12 ? toJd({ d: 31, m: 12, y: view.y }) + 1 : toJd({ d: 1, ...next })
  const rows = Math.ceil((end - start) / 7)
  const days = Array.from({ length: rows * 7 }, (_, i) => start + i)

  const grid = useRef<HTMLDivElement>(null)
  const byKey = useRef(false)
  const touch = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!byKey.current) return
    byKey.current = false
    grid.current?.querySelector<HTMLElement>(`[data-jd="${selected}"]`)?.focus()
  }, [selected])

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!step || !inRange(selected + step)) return
    e.preventDefault()
    byKey.current = true
    onSelect(selected + step)
  }

  // Tab stops on one day only; arrow keys move between days.
  const tabStop = days.includes(selected) ? selected : first
  // A month with a tagged day keeps a third line in every cell, so the numbers stay level.
  const tagged = days.some((jd) => tags.has(jd))

  return (
    <div
      onTouchStart={(e) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }}
      onTouchEnd={(e) => {
        const from = touch.current
        touch.current = null
        if (!from) return
        const dx = e.changedTouches[0].clientX - from.x
        const dy = e.changedTouches[0].clientY - from.y
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) onShift(dx < 0 ? 1 : -1)
      }}
    >
      <div className="mb-1 grid grid-cols-7 text-center text-xs font-medium text-fg/60" aria-hidden="true">
        {SHORT.map((d) => <span key={d} className="py-1.5">{d}</span>)}
      </div>
      <div ref={grid} role="group" aria-label={`Tháng ${view.m} năm ${view.y}`} onKeyDown={onKeyDown} className="grid grid-cols-7 gap-1">
        {days.map((jd) => {
          if (!inRange(jd)) return <span key={jd} />
          const s = fromJd(jd)
          const l = toLunar(s)
          const holidays = holidaysOn(s, l)
          const own = marks.get(jd) ?? []
          const isToday = jd === today
          const isSelected = jd === selected
          const outside = s.m !== view.m
          const tag = tags.get(jd)
          const paid = !!tag && !tag.leave
          const festive = paid || holidays.some((h) => h.big)
          const spirit = spiritOf(l.m, jd)
          const lunarText = l.d === 1 || s.d === 1 ? `${l.d}/${l.m}${l.leap ? 'n' : ''}` : String(l.d)
          const label = [
            `${WEEKDAYS[weekday(jd)]} ${formatSolar(s)}`,
            `âm lịch ${l.d}/${l.m}${l.leap ? ' nhuận' : ''}`,
            isToday ? 'hôm nay' : '', ...holidays.map((h) => h.name), tag?.name ?? '', ...own, spirit.good ? 'ngày hoàng đạo' : '',
          ].filter(Boolean).join(', ')
          return (
            <button
              key={jd}
              type="button"
              data-jd={jd}
              tabIndex={jd === tabStop ? 0 : -1}
              aria-label={label}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => onSelect(jd)}
              className={`relative flex h-14 flex-col items-center justify-center rounded-xl border font-mono transition-colors sm:h-16 ${FOCUS} ${
                isToday ? 'border-accent bg-accent text-white'
                  : isSelected ? 'border-accent bg-accent/15 text-fg'
                    : `${tag?.leave ? 'border-dashed border-accent/80' : 'border-transparent'} ${paid ? 'bg-accent/10 hover:bg-accent/15' : 'hover:bg-overlay/[0.06]'} ${outside ? 'text-fg/60' : festive ? 'text-accent-soft' : weekday(jd) === 6 ? 'text-fg/70' : 'text-fg'}`
              } ${isToday && isSelected ? 'ring-2 ring-accent/50 ring-offset-2 ring-offset-surface' : ''}`}
            >
              <span className={`text-base leading-5 ${outside ? '' : festive ? 'font-bold' : 'font-medium'}`}>{s.d}</span>
              <span className={`text-[11px] leading-4 ${isToday ? 'text-white/90' : !outside && (l.d === 1 || l.d === 15 || festive) ? 'text-accent-soft' : 'text-fg/60'}`}>{lunarText}</span>
              {tagged && (
                <span className={`h-3 font-sans text-[10px] font-semibold leading-3 ${isToday ? 'text-white' : outside ? 'text-fg/60' : 'text-accent-soft'}`} aria-hidden="true">{tag?.text}</span>
              )}
              {spirit.good && (
                <span className={`absolute left-1.5 top-1 font-sans text-[8px] leading-none ${isToday ? 'text-white' : outside ? 'text-fg/40' : 'text-accent-soft'}`} aria-hidden="true">✦</span>
              )}
              {(own.length > 0 || holidays.length > 0) && (
                <span className={`absolute right-1.5 top-1.5 flex gap-0.5 ${outside ? 'opacity-50' : ''}`} aria-hidden="true">
                  {own.length > 0 && <span className={`h-1.5 w-1.5 rounded-full ${isToday ? 'bg-white' : 'bg-accent'}`} />}
                  {holidays.length > 0 && <span className={`h-1.5 w-1.5 rounded-full border ${isToday ? 'border-white' : 'border-accent-soft'}`} />}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
