'use client'
import { useMemo, useState } from 'react'
import { Chip, QUIET } from '@/components/tool-ui'
import { byTask, dayStart, hoursMinutes, summarize, type FocusSession, type Totals } from '@/lib/pomodoro-stats'

const SHORT_DAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const LONG_DAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const MAX_ROWS = 8

/** "2 giờ 15 phút" with the numbers in mono. */
function Duration({ minutes, big = false }: { minutes: number; big?: boolean }) {
  const t = hoursMinutes(minutes)
  const number = `font-mono tabular-nums text-fg ${big ? 'text-2xl font-semibold' : ''}`
  return (
    <span className="whitespace-nowrap">
      {t.hours > 0 && <><span className={number}>{t.hours}</span> giờ </>}
      {(t.minutes > 0 || t.hours === 0) && <><span className={number}>{t.minutes}</span> phút</>}
    </span>
  )
}

function Tile({ label, children, note }: { label: string; children: React.ReactNode; note: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-background px-3 py-2.5">
      <p className="text-xs text-fg/70">{label}</p>
      <p className="mt-1 text-xs text-fg/70">{children}</p>
      <p className="mt-0.5 text-xs text-fg/60">{note}</p>
    </div>
  )
}

const Sessions = ({ totals }: { totals: Totals }) => <><span className="font-mono tabular-nums">{totals.sessions}</span> phiên</>

/** Today, this week, the last seven days and the time each task took. */
export function StatsPanel({ history, now, onClear }: { history: FocusSession[]; now: number; onClear: () => void }) {
  const today = dayStart(now)
  const summary = useMemo(() => summarize(history, today), [history, today])
  const [picked, setPicked] = useState<string | null>(null)
  const [range, setRange] = useState<'week' | 'all'>('week')
  const [asking, setAsking] = useState(false)
  const tasks = useMemo(() => byTask(history, range === 'week' ? dayStart(today, -6) : 0), [history, range, today])

  if (history.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-5 text-center">
        <p className="text-sm font-medium text-fg">Chưa có phiên nào</p>
        <p className="mt-1.5 text-sm text-fg/70">Làm xong một phiên tập trung, thống kê sẽ hiện ở đây: hôm nay, tuần này, chuỗi ngày và thời gian cho từng việc.</p>
      </div>
    )
  }

  const { days } = summary
  const peak = Math.max(1, ...days.map((d) => d.minutes))
  const shown = days.find((d) => d.day === picked) ?? days[days.length - 1]
  const most = Math.max(1, ...tasks.map((t) => t.minutes))
  const average = Math.round(days.reduce((n, d) => n + d.minutes, 0) / days.length)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Tile label="Hôm nay" note={<Sessions totals={summary.today} />}><Duration minutes={summary.today.minutes} big /></Tile>
        <Tile label="Tuần này" note={<Sessions totals={summary.week} />}><Duration minutes={summary.week.minutes} big /></Tile>
        <Tile label="Chuỗi ngày" note={summary.streak > 0 ? 'liên tiếp có tập trung' : 'làm một phiên để bắt đầu'}>
          <span className="font-mono text-2xl font-semibold tabular-nums text-fg">{summary.streak}</span> ngày
        </Tile>
        <Tile label="Tất cả" note={<Sessions totals={summary.all} />}><Duration minutes={summary.all.minutes} big /></Tile>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-sm font-semibold text-fg">7 ngày qua</h3>
          <p className="text-xs text-fg/60">phút mỗi ngày · trung bình <span className="font-mono tabular-nums text-fg/80">{average}</span></p>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1" role="group" aria-label="Số phút tập trung mỗi ngày, 7 ngày qua">
          {days.map((d, i) => {
            const isToday = i === days.length - 1
            const on = d.day === shown.day
            return (
              <button
                key={d.day}
                type="button"
                aria-pressed={on}
                aria-label={`${LONG_DAY[d.weekday]}: ${d.minutes} phút, ${d.sessions} phiên`}
                onClick={() => setPicked(d.day)}
                className={`group flex flex-col items-center rounded-lg pb-1 pt-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${on ? 'bg-overlay/[0.06]' : 'hover:bg-overlay/[0.04]'}`}
              >
                <span className="flex h-28 w-full flex-col items-center justify-end">
                  <span className={`mb-1 font-mono text-[11px] tabular-nums leading-none ${d.minutes > 0 ? 'text-fg/80' : 'text-fg/40'}`}>{d.minutes}</span>
                  <span
                    className={`w-full max-w-[24px] rounded-t-[4px] ${d.minutes === 0 ? 'bg-border' : isToday ? 'bg-accent' : 'bg-accent/50'}`}
                    style={{ height: d.minutes === 0 ? 2 : `${Math.max(4, Math.round((d.minutes / peak) * 88))}px` }}
                  />
                </span>
                <span className={`mt-1.5 w-full border-t border-border pt-1.5 text-center text-[11px] leading-none ${isToday ? 'font-semibold text-fg' : 'text-fg/70'}`}>{SHORT_DAY[d.weekday]}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-fg/70" aria-live="polite">
          {LONG_DAY[shown.weekday]} <span className="font-mono tabular-nums">{shown.day.slice(8)}/{shown.day.slice(5, 7)}</span>
          {shown.sessions === 0 && shown.minutes === 0 ? ': chưa có phiên nào' : <>: <Sessions totals={shown} /> · <Duration minutes={shown.minutes} /></>}
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-fg">Theo từng việc</h3>
          <div className="flex gap-1.5">
            <Chip on={range === 'week'} onClick={() => setRange('week')}>7 ngày</Chip>
            <Chip on={range === 'all'} onClick={() => setRange('all')}>Tất cả</Chip>
          </div>
        </div>
        {tasks.length === 0 && <p className="mt-3 text-sm text-fg/70">Chưa có phiên nào trong 7 ngày qua.</p>}
        <ul className="mt-3 space-y-3">
          {tasks.slice(0, MAX_ROWS).map((t) => (
            <li key={t.task}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={`min-w-0 truncate ${t.task ? 'text-fg' : 'text-fg/60'}`}>{t.task || 'Không gắn việc nào'}</span>
                <span className="shrink-0 text-xs text-fg/70"><Sessions totals={t} /> · <Duration minutes={t.minutes} /></span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-border" aria-hidden>
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (t.minutes / most) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
        {tasks.length > MAX_ROWS && <p className="mt-3 text-xs text-fg/60">và <span className="font-mono">{tasks.length - MAX_ROWS}</span> việc khác</p>}
      </section>

      <div className="flex min-h-[40px] flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fg/60">Lưu trên máy này, giữ <span className="font-mono">400</span> phiên gần nhất.</p>
        {asking ? (
          <span className="flex gap-1.5">
            <button type="button" autoFocus onClick={() => { setAsking(false); onClear() }} className="min-h-[40px] rounded-lg bg-red-500/15 px-3 text-xs font-medium text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 [[data-theme=light]_&]:text-red-700">Xoá hết <span className="font-mono">{history.length}</span> phiên</button>
            <button type="button" onClick={() => setAsking(false)} className={QUIET}>Thôi</button>
          </span>
        ) : (
          <button type="button" onClick={() => setAsking(true)} className={QUIET}>Xoá lịch sử</button>
        )}
      </div>
    </div>
  )
}
