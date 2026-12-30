'use client'
import { FOCUS, PRIMARY, Panel, SECONDARY, Switch } from '@/components/tool-ui'
import type { Week } from '@/lib/date-time'
import {
  ANNOUNCED_TO, PLAN_FROM, PLAN_TO, dayLabel, holidayEvents, holidayPeriods, isProvisional, lunarNote, makeupNote, type HolidayPeriod,
} from '@/lib/leave-planner'
import { fromJd } from '@/lib/lunar'
import { buildIcs, countdown } from '@/lib/lunar-events'
import { saveFile } from '@/lib/save-file'

export const WEEK_OPTIONS = [['sat-sun', 'Nghỉ T7, CN'], ['sun', 'Chỉ nghỉ CN']] as const

const STEP = `flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-40 ${FOCUS}`

/** ‹ 2027 › with every year the holidays are known for. */
export function YearPick({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" aria-label="Năm trước" disabled={year <= PLAN_FROM} onClick={() => onChange(year - 1)} className={STEP}>‹</button>
      <select aria-label="Năm" value={year} onChange={(e) => onChange(Number(e.target.value))} className={`h-10 rounded-xl border border-transparent bg-transparent px-1 font-mono text-base font-semibold text-fg hover:border-border ${FOCUS}`}>
        {Array.from({ length: PLAN_TO - PLAN_FROM + 1 }, (_, i) => <option key={i} value={PLAN_FROM + i}>{PLAN_FROM + i}</option>)}
      </select>
      <button type="button" aria-label="Năm sau" disabled={year >= PLAN_TO} onClick={() => onChange(year + 1)} className={STEP}>›</button>
    </div>
  )
}

/** "Còn 36 ngày", "Đang nghỉ", "Đã qua" */
function status(p: HolidayPeriod, today: number): { text: string; on: boolean } {
  if (p.to < today) return { text: 'Đã qua', on: false }
  if (p.from <= today) return { text: 'Đang nghỉ', on: true }
  return { text: countdown(p.days[0].jd - today), on: true }
}

const lengthOf = (p: HolidayPeriod) => p.to - p.from + 1

/** The next holiday, as large as the Tết countdown. */
export function NextHoliday({ period, today, onShow }: { period: HolidayPeriod; today: number; onShow: (jd: number) => void }) {
  const first = period.days[0].jd
  const days = first - today
  return (
    <button type="button" onClick={() => onShow(first)} className={`flex w-full items-center justify-between gap-4 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-left transition-colors hover:bg-accent/15 sm:p-5 ${FOCUS}`}>
      <span className="min-w-0">
        <span className="block text-xs text-fg/70">Kỳ nghỉ lễ sắp tới</span>
        <span className="block font-display text-base font-semibold text-fg">{period.title}</span>
        <span className="block text-sm text-fg/70">
          {lengthOf(period) > 1 ? `Nghỉ liền ${lengthOf(period)} ngày từ ` : ''}{dayLabel(period.from)}/{fromJd(period.from).y}
        </span>
      </span>
      <span className="shrink-0 text-right">
        {days <= 0 ? <span className="font-display text-lg font-bold text-accent-soft">{period.from <= today ? 'Đang nghỉ' : 'Hôm nay!'}</span> : (
          <><span className="block font-mono text-3xl font-bold leading-none text-accent-soft">{days}</span><span className="text-xs text-fg/70">ngày nữa</span></>
        )}
      </span>
    </button>
  )
}

interface Props {
  year: number
  week: Week
  today: number
  onYear: (y: number) => void
  onWeek: (w: Week) => void
  onShow: (jd: number) => void
  /** Opens the leave planner. */
  onPlan: () => void
}

export function Holidays({ year, week, today, onYear, onWeek, onShow, onPlan }: Props) {
  const periods = holidayPeriods(year, week)
  const paid = periods.flatMap((p) => p.days)
  const back = paid.filter((d) => d.makeUp).length
  const upcoming = periods.find((p) => p.to >= today)
  const exportYear = () => saveFile(new File([buildIcs([], today, 0, new Date(), holidayEvents(year, week))], `nghi-le-${year}.ics`, { type: 'text/calendar' }))

  return (
    <Panel title="Nghỉ lễ năm" aside={<YearPick year={year} onChange={onYear} />}>
      <Switch label="Tuần làm việc" value={week} options={WEEK_OPTIONS} onChange={onWeek} />
      <p className="mt-3 text-sm leading-relaxed text-fg/70">
        <strong className="font-semibold text-fg">{paid.length - back} ngày lễ có lương</strong>
        {back > 0 && <>, {back} ngày trùng ngày nghỉ hằng tuần nên được nghỉ bù</>}. Chạm một dòng để xem trên lịch.
      </p>

      <ul className="mt-2 divide-y divide-border">
        {periods.map((p) => {
          const st = status(p, today)
          const lunar = lunarNote(p)
          const n = lengthOf(p)
          return (
            <li key={p.from}>
              <button type="button" onClick={() => onShow(p.days[0].jd)} aria-current={p === upcoming ? 'true' : undefined} className={`block w-full rounded-lg py-3 text-left ${FOCUS} ${st.on ? '' : 'opacity-60'}`}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-sm font-semibold text-fg">
                    {p.title}
                    {isProvisional(p, year) && <span className="ml-2 whitespace-nowrap rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-fg/70">dự kiến</span>}
                  </span>
                  <span className={`shrink-0 text-xs font-medium ${p === upcoming ? 'text-accent-soft' : 'text-fg/60'}`}>{st.text}</span>
                </span>
                <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-mono text-xs text-fg/80">{n > 1 ? `${dayLabel(p.from)} – ${dayLabel(p.to)}` : dayLabel(p.from)}</span>
                  <span className="text-sm text-fg/80">{n > 1 ? <><strong className="font-semibold text-accent-soft">{n} ngày</strong> liền</> : '1 ngày'}</span>
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-fg/60">
                  {makeupNote(p)}{lunar && <> · âm lịch {lunar}</>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-4">
        <button type="button" onClick={onPlan} className={`${PRIMARY} flex-1 whitespace-nowrap`}>Xin phép ngày nào lợi nhất?</button>
        <button type="button" onClick={exportYear} className={`${SECONDARY} flex-1 whitespace-nowrap`}>Thêm vào lịch điện thoại</button>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-fg/60">
        Số ngày nghỉ do Bộ luật Lao động quy định (điều 112): Tết Dương lịch 1, Tết Âm lịch 5, Giỗ Tổ 1, 30/4 và 1/5 mỗi lễ 1, Quốc khánh 2 ngày;
        thêm 24/11 từ 2026 và 27/7 từ 2027. Lễ trùng ngày nghỉ hằng tuần thì nghỉ bù vào ngày làm việc kế tiếp.
        Riêng Tết Âm lịch và Quốc khánh nghỉ những ngày nào quanh đó thì mỗi năm mới công bố:{' '}
        {year > ANNOUNCED_TO
          ? <strong className="font-semibold text-fg/80">lịch {year} ở đây mới là dự kiến theo cách xếp của các năm trước, hãy xem lại khi có thông báo.</strong>
          : `lịch ở đây theo thông báo đến hết ${ANNOUNCED_TO}, từ ${ANNOUNCED_TO + 1} là dự kiến.`}
        {' '}Công ty có thể hoán đổi ngày làm, hãy hỏi lại nơi bạn làm việc.
      </p>
    </Panel>
  )
}
