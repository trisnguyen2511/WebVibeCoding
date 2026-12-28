'use client'
import { useState } from 'react'
import { FIELD, Panel, SECONDARY, Chip } from '@/components/tool-ui'
import { MAX_YEAR, MIN_YEAR, fromJd, isRealDate, leapMonthOf, lunarMonthLabel, toJd, toLunar, toSolar, weekday, yearName } from '@/lib/lunar'
import { formatSolar } from '@/lib/lunar-events'
import { WEEKDAYS, inRange } from './month-grid'

/** Typed date in either calendar → the other one, live. */
export function Converter({ today, onShow }: { today: number; onShow: (jd: number) => void }) {
  const [fromLunar, setFromLunar] = useState(true)
  const [leap, setLeap] = useState(false)
  const [date, setDate] = useState(() => {
    const l = toLunar(fromJd(today))
    return { d: String(l.d), m: String(l.m), y: String(l.y) }
  })

  const d = Number(date.d), m = Number(date.m), y = Number(date.y)
  const yearOk = Number.isInteger(y) && y >= MIN_YEAR && y <= MAX_YEAR
  const filled = date.d !== '' && date.m !== '' && date.y.length === 4
  const canLeap = fromLunar && yearOk && leapMonthOf(y) === m
  const useLeap = canLeap && leap

  let jd: number | null = null
  if (filled && yearOk && m >= 1 && m <= 12 && d >= 1) {
    const solar = fromLunar ? toSolar({ d, m, y, leap: useLeap }) : isRealDate({ d, m, y }) ? { d, m, y } : null
    if (solar && inRange(toJd(solar))) jd = toJd(solar)
  }
  const solar = jd === null ? null : fromJd(jd)
  const lunar = solar && toLunar(solar)

  // Switching sides keeps the same day.
  const flip = (toLunarInput: boolean) => {
    if (toLunarInput === fromLunar) return
    setFromLunar(toLunarInput)
    const next = toLunarInput ? lunar : solar
    if (next) setDate({ d: String(next.d), m: String(next.m), y: String(next.y) })
    setLeap(toLunarInput && !!lunar?.leap)
  }

  const field = (key: 'd' | 'm' | 'y', label: string, max: number) => (
    <label className="min-w-0 flex-1 text-xs text-fg/70">
      {label}
      <input
        inputMode="numeric"
        autoComplete="off"
        maxLength={max}
        value={date[key]}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDate({ ...date, [key]: e.target.value.replace(/\D/g, '') })}
        className={`${FIELD} mt-1 font-mono`}
      />
    </label>
  )

  return (
    <Panel title="Đổi ngày">
      <div className="flex gap-2">
        <Chip on={fromLunar} onClick={() => flip(true)}>Âm → Dương</Chip>
        <Chip on={!fromLunar} onClick={() => flip(false)}>Dương → Âm</Chip>
      </div>
      <div className="mt-3 flex gap-2">
        {field('d', 'Ngày', 2)}
        {field('m', 'Tháng', 2)}
        {field('y', 'Năm', 4)}
      </div>
      {canLeap && (
        <label className="mt-2 flex min-h-[44px] items-center gap-2.5 text-sm text-fg/80">
          <input type="checkbox" checked={leap} onChange={(e) => setLeap(e.target.checked)} className="h-5 w-5 accent-accent" />
          Tháng {m} nhuận
        </label>
      )}
      <div className="mt-3 flex min-h-[52px] items-center justify-between gap-3" aria-live="polite">
        {jd !== null && solar && lunar ? (
          <>
            <p className="min-w-0 text-sm text-fg/70">
              <span className="block font-mono text-lg font-semibold text-fg">
                {fromLunar ? formatSolar(solar) : `${lunar.d}/${lunar.m}/${lunar.y}`}
              </span>
              {fromLunar ? WEEKDAYS[weekday(jd)] : `${lunarMonthLabel(lunar.m, lunar.leap)}, ${yearName(lunar.y)}`}
            </p>
            <button type="button" onClick={() => onShow(jd as number)} className={SECONDARY}>Xem trên lịch</button>
          </>
        ) : (
          <p className="text-sm text-fg/70">
            {!filled ? 'Nhập đủ ngày, tháng, năm.'
              : !yearOk ? `Năm từ ${MIN_YEAR} đến ${MAX_YEAR}.`
                : fromLunar && d === 30 && m >= 1 && m <= 12 ? `Tháng ${m} âm năm ${y} chỉ có 29 ngày.` : 'Ngày này không có trong lịch.'}
          </p>
        )}
      </div>
    </Panel>
  )
}
