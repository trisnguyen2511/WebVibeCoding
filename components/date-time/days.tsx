'use client'
import { useState } from 'react'
import { FIELD, Field, Panel, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { FIRST_YEAR, HOLIDAYS_FROM, addMonths, addWorkdays, isoToJd, jdToIso, span, spanText, type DayOff, type Week } from '@/lib/date-time'
import { MAX_YEAR, MIN_YEAR, fromJd, toLunar, weekday } from '@/lib/lunar'
import { WEEKDAYS, formatSolar } from '@/lib/lunar-events'

export const WEEKS = [['sat-sun', 'Nghỉ T7, CN'], ['sun', 'Chỉ nghỉ CN']] as const

const LIMITS = { min: `${FIRST_YEAR}-01-01`, max: `${MAX_YEAR}-12-31` }
const long = (jd: number) => `${WEEKDAYS[weekday(jd)]} ${formatSolar(fromJd(jd))}`
const count = (n: number) => n.toLocaleString('vi-VN')

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="min-w-0 text-sm text-fg/80">{label}</dt>
      <dd className="shrink-0 font-mono text-sm tabular-nums text-fg">{value}</dd>
    </div>
  )
}

/** Holidays in a row under one name, as one line. */
function group(list: DayOff[]): { name: string; from: number; to: number; n: number }[] {
  const out: { name: string; from: number; to: number; n: number }[] = []
  for (const h of list) {
    const last = out[out.length - 1]
    if (last && last.name === h.name && h.jd - last.to <= 3) { last.to = h.jd; last.n++ } else out.push({ name: h.name, from: h.jd, to: h.jd, n: 1 })
  }
  return out
}

function HolidayNote({ holidays }: { holidays: DayOff[] }) {
  return (
    <>
      {holidays.length > 0 && (
        <details className="mt-3 border-t border-border pt-1">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-fg/80 hover:text-fg">Xem {holidays.length} ngày lễ đã trừ</summary>
          <ul className="space-y-1.5 pb-1 text-sm">
            {group(holidays).map((g) => (
              <li key={g.from} className="flex justify-between gap-3">
                <span className="min-w-0 text-fg/80">{g.name}</span>
                <span className="shrink-0 font-mono text-fg/80">{formatSolar(fromJd(g.from)).slice(0, 5)}{g.to > g.from ? `–${formatSolar(fromJd(g.to)).slice(0, 5)}` : ''}/{fromJd(g.to).y}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="mt-3 text-xs leading-relaxed text-fg/60">Ngày lễ theo luật, kể cả nghỉ bù; chưa tính ngày làm bù do hoán đổi. Lịch từ 2028 là dự kiến.</p>
    </>
  )
}

export function Between({ today, week, onWeek }: { today: string; week: Week; onWeek: (w: Week) => void }) {
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(`${today.slice(0, 4)}-12-31`)
  const [a, b] = [isoToJd(from), isoToJd(to)]
  const s = a !== null && b !== null ? span(a, b, week) : null
  const oldYears = a !== null && b !== null && fromJd(Math.min(a, b)).y < HOLIDAYS_FROM

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      <Panel title="Hai ngày" aside={<button type="button" onClick={() => { setFrom(to); setTo(from) }} className={`-mr-3 ${QUIET}`}>Đổi chỗ</button>}>
        <div className="space-y-3">
          <Field label="Từ ngày"><input type="date" {...LIMITS} value={from} onChange={(e) => setFrom(e.target.value)} className={`${FIELD} font-mono`} /></Field>
          <Field label="Đến ngày"><input type="date" {...LIMITS} value={to} onChange={(e) => setTo(e.target.value)} className={`${FIELD} font-mono`} /></Field>
          <div>
            <p className="mb-1.5 text-xs text-fg/70">Tuần làm việc</p>
            <Switch label="Tuần làm việc" value={week} options={WEEKS} onChange={onWeek} />
          </div>
        </div>
      </Panel>
      <Panel title="Kết quả">
        {!s ? <p className="text-sm text-fg/70">Chọn đủ hai ngày trong khoảng {FIRST_YEAR}–{MAX_YEAR}.</p> : (
          <>
            <p role="status"><span className="font-mono text-4xl font-semibold text-fg">{count(s.days)}</span> <span className="text-base text-fg/80">ngày</span></p>
            {s.days >= 28 && <p className="mt-1 text-sm text-fg/70">{spanText(s)}</p>}
            <dl className="mt-3 divide-y divide-border border-t border-border">
              <Row label="Tính cả ngày đầu và ngày cuối" value={count(s.days + 1)} />
              {s.days >= 14 && <Row label="Số tuần" value={`${count(Math.floor(s.days / 7))} tuần${s.days % 7 ? ` ${s.days % 7} ngày` : ''}`} />}
              <Row label="Ngày làm việc (tính cả hai đầu)" value={count(s.workdays)} />
              <Row label="Ngày nghỉ tuần" value={count(s.restDays)} />
              <Row label="Ngày lễ rơi vào ngày làm việc" value={count(s.holidays.length)} />
            </dl>
            {oldYears && <p className="mt-3 text-xs text-fg/70">Trước năm {HOLIDAYS_FROM} chưa trừ ngày lễ.</p>}
            <HolidayNote holidays={s.holidays} />
          </>
        )}
      </Panel>
    </div>
  )
}

type Unit = 'day' | 'workday' | 'week' | 'month'
const UNITS = [['day', 'Ngày'], ['workday', 'Ngày làm'], ['week', 'Tuần'], ['month', 'Tháng']] as const

export function AddDays({ today, week, onWeek }: { today: string; week: Week; onWeek: (w: Week) => void }) {
  const [from, setFrom] = useState(today)
  const [text, setText] = useState('30')
  const [unit, setUnit] = useState<Unit>('day')
  const [back, setBack] = useState(false)
  const start = isoToJd(from)
  const n = /^\d{1,5}$/.test(text.trim()) ? Number(text) * (back ? -1 : 1) : null

  let end: number | null = null
  if (start !== null && n !== null) {
    end = unit === 'day' ? start + n : unit === 'week' ? start + n * 7 : unit === 'month' ? addMonths(start, n) : addWorkdays(start, n, week)
    const y = fromJd(end).y
    if (y < FIRST_YEAR || y > MAX_YEAR) end = null
  }
  const lunar = end !== null && fromJd(end).y > MIN_YEAR ? toLunar(fromJd(end)) : null
  const skipped = unit === 'workday' && start !== null && end !== null && end !== start
    ? span(end > start ? start + 1 : start - 1, end, week).holidays : null

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      <Panel title="Từ một ngày">
        <div className="space-y-3">
          <Field label="Ngày bắt đầu"><input type="date" {...LIMITS} value={from} onChange={(e) => setFrom(e.target.value)} className={`${FIELD} font-mono`} /></Field>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-2">
            <button type="button" onClick={() => setBack(!back)} aria-label={back ? 'Đang trừ, bấm để cộng' : 'Đang cộng, bấm để trừ'} className={`w-20 ${SECONDARY}`}>{back ? '− Trừ' : '+ Cộng'}</button>
            <input value={text} onChange={(e) => setText(e.target.value)} inputMode="numeric" aria-label="Số lượng" maxLength={5} className={`${FIELD} font-mono`} />
          </div>
          <Switch label="Đơn vị" value={unit} options={UNITS} onChange={setUnit} />
          {unit === 'workday' && <Switch label="Tuần làm việc" value={week} options={WEEKS} onChange={onWeek} />}
        </div>
      </Panel>
      <Panel title="Kết quả">
        {end === null ? <p className="text-sm text-fg/70">Nhập ngày và số lượng, kết quả trong khoảng {FIRST_YEAR}–{MAX_YEAR}.</p> : (
          <>
            <p role="status">
              <span className="block text-sm text-fg/80">{WEEKDAYS[weekday(end)]}</span>
              <span className="font-mono text-3xl font-semibold text-fg">{formatSolar(fromJd(end))}</span>
            </p>
            {lunar && <p className="mt-1 text-sm text-fg/70">{lunar.d}/{lunar.m}{lunar.leap ? ' nhuận' : ''} âm lịch</p>}
            <dl className="mt-3 divide-y divide-border border-t border-border">
              <Row label="Bắt đầu" value={start === null ? '' : long(start)} />
              {start !== null && unit !== 'day' && <Row label="Cách nhau" value={`${count(Math.abs(end - start))} ngày`} />}
              <Row label="Dạng ISO" value={jdToIso(end)} />
            </dl>
            {skipped && <HolidayNote holidays={skipped} />}
          </>
        )}
      </Panel>
    </div>
  )
}
