import { TRUC, readDay } from '@/lib/good-days'
import { dayName, fromJd, goodHours, lunarMonthLabel, monthName, solarTerm, toLunar, weekday, yearName, yearZodiac } from '@/lib/lunar'
import { WEEKDAYS, countdown, holidaysOn } from '@/lib/lunar-events'

const distance = (days: number) => (days < -1 ? `${-days} ngày trước` : days === -1 ? 'Hôm qua' : countdown(days))

export function DayDetail({ jd, today, own, tag }: { jd: number; today: number; own: string[]; tag?: string }) {
  const s = fromJd(jd)
  const l = toLunar(s)
  const term = solarTerm(jd)
  const reading = readDay(jd, l)
  const avoided = [reading.tamNuong ? 'Tam nương' : '', reading.nguyetKy ? 'Nguyệt kỵ' : ''].filter(Boolean).join(', ')
  const events = [...holidaysOn(s, l).map((h) => h.name), ...own]
  const rows: [string, string][] = [
    ['Ngày', dayName(jd)],
    ['Tháng', l.leap ? `${monthName(l.m, l.y)} (nhuận)` : monthName(l.m, l.y)],
    ['Tiết khí', term.starts ? `${term.name} (bắt đầu)` : term.name],
  ]
  return (
    <section aria-label="Ngày đang chọn" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-4" aria-live="polite">
        <div>
          <p className="text-xs text-fg/60">{WEEKDAYS[weekday(jd)]}</p>
          <p className="font-mono text-5xl font-bold leading-[1.15] text-fg">{s.d}</p>
          <p className="text-sm text-fg/80">Tháng {s.m}, {s.y}</p>
        </div>
        <div className="border-l border-border pl-4">
          <p className="text-xs text-fg/60">Âm lịch</p>
          <p className="font-mono text-5xl font-bold leading-[1.15] text-accent-soft">{l.d}</p>
          <p className="text-sm text-fg/80">{lunarMonthLabel(l.m, l.leap)}, <span className="whitespace-nowrap">{yearName(l.y)} <span aria-hidden="true">{yearZodiac(l.y)}</span></span></p>
        </div>
      </div>
      <p className="mt-3 text-sm text-fg/70">
        {distance(jd - today)}
        {events.length > 0 && <> · <strong className="font-semibold text-fg">{events.join(', ')}</strong></>}
        {tag && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent-soft">{tag}</span>}
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-border pt-3">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-fg/60">{k}</dt>
            <dd className="mt-0.5 text-sm font-medium text-fg">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 border-t border-border pt-3">
        <h2 className="text-xs text-fg/60">Theo lịch dân gian</h2>
        <p className="mt-0.5 text-sm text-fg">
          {reading.spirit.good && <span aria-hidden="true" className="mr-1 text-accent-soft">✦</span>}
          <strong className="font-medium">{reading.spirit.good ? 'Ngày hoàng đạo' : 'Ngày hắc đạo'}</strong> <span className="text-fg/70">({reading.spirit.name})</span> · Trực {TRUC[reading.truc]}
        </p>
        {avoided && <p className="mt-0.5 text-xs text-fg/70">{avoided}: dân gian thường tránh việc lớn.</p>}
      </div>
      <div className="mt-3 border-t border-border pt-3">
        <h2 className="text-xs text-fg/60">Giờ hoàng đạo</h2>
        <ul className="mt-1.5 grid grid-cols-3 gap-x-3 gap-y-1.5">
          {goodHours(jd).map((h) => (
            <li key={h.name} className="text-sm text-fg">
              {h.name} <span className="font-mono text-xs text-fg/60">{h.from}–{h.to}h</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
