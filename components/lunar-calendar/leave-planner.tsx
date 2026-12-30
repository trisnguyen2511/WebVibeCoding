'use client'
import { FOCUS, Panel, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { isRestDay, type Week } from '@/lib/date-time'
import {
  ANNOUNCED_TO, MAX_BUDGET, PLAN_TO, adviceByPeriod, bestPlan, dayLabel, leaveLabel, leaveMessage, leaveReminder, planMessage, toIsoDays,
  type Bridge, type Plan,
} from '@/lib/leave-planner'
import { fromJd, weekday } from '@/lib/lunar'
import { WEEKDAYS, type Reminder } from '@/lib/lunar-events'
import { WEEK_OPTIONS, YearPick } from './holidays'

const STEP = `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-lg text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-40 ${FOCUS}`

const sameDays = (a: string[], b: string[]) => a.length === b.length && a.every((d, i) => d === b[i])
const weekdaysOf = (leave: number[]) => leave.map((jd) => WEEKDAYS[weekday(jd)]).filter((w, i, all) => all.indexOf(w) === i).join(', ')

/** Every day of a break as one small cell: leave dashed, holidays filled, weekly rest days dim. */
function Strip({ bridge, week }: { bridge: Bridge; week: Week }) {
  const days = Array.from({ length: bridge.length }, (_, i) => bridge.from + i)
  return (
    <div className="mt-2 flex flex-wrap gap-[3px]" aria-hidden="true">
      {days.map((jd) => {
        const leave = bridge.leave.includes(jd)
        const weekly = !leave && isRestDay(jd, week) && !bridge.periods.some((p) => p.days.some((d) => d.jd === jd))
        return (
          <span
            key={jd}
            className={`flex h-7 min-w-[17px] max-w-[30px] flex-1 items-center justify-center rounded-md border font-mono text-[10px] ${
              leave ? 'border-dashed border-accent font-bold text-accent-soft' : weekly ? 'border-transparent bg-overlay/[0.07] text-fg/60' : 'border-transparent bg-accent/25 text-fg'
            }`}
          >
            {fromJd(jd).d}
          </span>
        )
      })}
    </div>
  )
}

interface Actions {
  week: Week
  picked: string[]
  reminders: Reminder[]
  onPick: (leave: number[]) => void
  /** False when the list of days to remember is full. */
  onRemember: (items: Omit<Reminder, 'id'>[]) => boolean
}

const remembered = (b: Bridge, reminders: Reminder[]) => {
  const want = leaveReminder(b)
  return reminders.some((r) => r.name === want.name && r.d === want.d && r.m === want.m && r.y === want.y && !r.lunar)
}

function Buttons({ leave, message, saved, shown, onPick, onSave, label }: { leave: number[]; message: string; saved: boolean; shown: boolean; onPick: (leave: number[]) => void; onSave: () => void; label: string }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <div className="-mx-2 mt-1 flex flex-wrap">
      <button type="button" onClick={() => onPick(leave)} aria-label={`Xem trên lịch: ${label}`} className={QUIET}>{shown ? 'Đang đánh dấu ✓' : 'Xem trên lịch'}</button>
      <button type="button" onClick={() => copy(message)} aria-label={`Copy lời xin nghỉ: ${label}`} className={QUIET}>{copied ? 'Đã copy ✓' : 'Copy lời xin nghỉ'}</button>
      <button type="button" onClick={onSave} disabled={saved} aria-label={`Lưu vào ngày cần nhớ: ${label}`} className={`${QUIET} disabled:opacity-70`}>{saved ? 'Đã lưu ✓' : 'Lưu nhắc'}</button>
    </div>
  )
}

/** One way to take leave: what to ask for, what it gives, and what to do with it. */
function Break({ bridge, title, best, actions }: { bridge: Bridge; title?: string; best?: boolean; actions: Actions }) {
  const n = bridge.leave.length
  const label = `xin ${n} ngày ${leaveLabel(bridge.leave)}`
  return (
    <div>
      {title && (
        <p className="flex items-baseline justify-between gap-2 text-sm font-semibold text-fg">
          <span className="min-w-0">{title}</span>
          {best && <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent-soft">Lợi nhất</span>}
        </p>
      )}
      <p className="mt-0.5 text-sm text-fg/80">
        Xin <strong className="font-semibold text-fg">{n} ngày</strong> <span className="font-mono text-[13px] text-fg">{leaveLabel(bridge.leave)}</span>{n <= 3 && <span className="text-fg/60"> ({weekdaysOf(bridge.leave)})</span>}
      </p>
      <p className="text-sm text-fg/80">
        Nghỉ liền <strong className="font-semibold text-accent-soft">{bridge.length} ngày</strong> thay vì {bridge.base}
      </p>
      <p className="font-mono text-xs text-fg/70">{dayLabel(bridge.from)} – {dayLabel(bridge.to)}</p>
      <Strip bridge={bridge} week={actions.week} />
      <Buttons
        leave={bridge.leave}
        label={label}
        message={leaveMessage(bridge.leave, actions.week)}
        shown={sameDays(actions.picked, toIsoDays(bridge.leave))}
        saved={remembered(bridge, actions.reminders)}
        onPick={actions.onPick}
        onSave={() => actions.onRemember([leaveReminder(bridge)])}
      />
    </div>
  )
}

function WholePlan({ plan, year, actions }: { plan: Plan; year: number; actions: Actions }) {
  const all = plan.breaks.flatMap((b) => b.leave)
  const message = planMessage(plan, year, actions.week)
  return (
    <section aria-label={`Kế hoạch nghỉ phép năm ${year}`} className="rounded-2xl border border-accent/40 bg-accent/10 p-4 sm:p-5">
      <h2 className="text-xs text-fg/70">Cách dùng {plan.used + plan.spare} ngày phép lợi nhất năm {year}</h2>
      <p className="mt-1 font-display text-xl font-bold leading-tight text-fg">
        {plan.breaks.length === 1
          ? <>Nghỉ liền <span className="font-mono text-accent-soft">{plan.daysOff}</span> ngày</>
          : <><span className="font-mono text-accent-soft">{plan.breaks.length}</span> kỳ nghỉ, <span className="font-mono text-accent-soft">{plan.daysOff}</span> ngày nghỉ</>}
      </p>
      <p className="text-sm text-fg/70">
        Các kỳ nghỉ dài thêm {plan.gained} ngày so với không xin phép.{plan.spare > 0 && ` Còn ${plan.spare} ngày phép không nối thêm được kỳ nào, để dành dùng lúc khác.`}
      </p>
      <ul className="mt-3 space-y-3">
        {plan.breaks.map((b) => (
          <li key={b.from} className="rounded-xl border border-border bg-surface p-3">
            <p className="text-sm font-semibold text-fg">{b.periods.map((p) => p.title).join(' + ')}</p>
            <p className="mt-0.5 text-sm text-fg/80">
              Xin <strong className="font-semibold text-fg">{b.leave.length} ngày</strong> <span className="font-mono text-[13px] text-fg">{leaveLabel(b.leave)}</span>, nghỉ liền <strong className="font-semibold text-accent-soft">{b.length} ngày</strong>
            </p>
            <p className="font-mono text-xs text-fg/70">{dayLabel(b.from)} – {dayLabel(b.to)}</p>
            <Strip bridge={b} week={actions.week} />
          </li>
        ))}
      </ul>
      <p className="mt-3 whitespace-pre-wrap break-words rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed text-fg/80">{message}</p>
      <Buttons
        leave={all}
        label={`cả kế hoạch ${plan.used} ngày`}
        message={message}
        shown={sameDays(actions.picked, toIsoDays(all))}
        saved={plan.breaks.every((b) => remembered(b, actions.reminders))}
        onPick={actions.onPick}
        onSave={() => actions.onRemember(plan.breaks.filter((b) => !remembered(b, actions.reminders)).map(leaveReminder))}
      />
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg/60" aria-hidden="true">
        <span><span className="mr-1 inline-block h-3 w-3 rounded border border-dashed border-accent align-[-2px]" />ngày phép</span>
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-accent/25 align-[-2px]" />nghỉ lễ</span>
        <span><span className="mr-1 inline-block h-3 w-3 rounded bg-overlay/[0.12] align-[-2px]" />nghỉ hằng tuần</span>
      </p>
    </section>
  )
}

interface Props extends Actions {
  year: number
  budget: number
  today: number
  onYear: (y: number) => void
  onWeek: (w: Week) => void
  onBudget: (n: number) => void
  /** True once saving a reminder failed because the list is full. */
  full: boolean
}

export function LeavePlanner({ year, budget, today, full, onYear, onWeek, onBudget, ...actions }: Props) {
  const { week } = actions
  const plan = bestPlan(year, week, budget, today)
  const advice = adviceByPeriod(year, week, budget, today)
  const within = advice.filter((a) => a.options.length > 0)
  const beyond = advice.filter((a) => a.options.length === 0)
  const over = fromJd(today).y > year
  // Late in a year the page opens on the next one; December leave still reaches its January 1st.
  const lastYear = fromJd(today).y === year - 1 && adviceByPeriod(year - 1, week, MAX_BUDGET, today).length > 0

  return (
    <>
      <Panel title="Xin nghỉ phép" aside={<YearPick year={year} onChange={onYear} />}>
        <p className="text-sm leading-relaxed text-fg/70">Bạn định dùng mấy ngày phép? Tool xếp chúng vào cạnh ngày lễ và cuối tuần để được nghỉ liền dài nhất.</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span id="leave-budget" className="text-sm text-fg/80">Số ngày phép</span>
          <div className="flex items-center gap-2" role="group" aria-labelledby="leave-budget">
            <button type="button" aria-label="Bớt một ngày phép" disabled={budget <= 1} onClick={() => onBudget(budget - 1)} className={STEP}>−</button>
            <output aria-live="polite" className="w-10 text-center font-mono text-2xl font-bold text-fg">{budget}</output>
            <button type="button" aria-label="Thêm một ngày phép" disabled={budget >= MAX_BUDGET} onClick={() => onBudget(budget + 1)} className={STEP}>+</button>
          </div>
        </div>
        <div className="mt-3">
          <Switch label="Tuần làm việc" value={week} options={WEEK_OPTIONS} onChange={onWeek} />
        </div>
        {lastYear && (
          <p className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-overlay/[0.05] py-1 pl-3.5 pr-1 text-xs leading-relaxed text-fg/80">
            <span className="min-w-0">Ngày phép cuối năm {year - 1} vẫn nối được với Tết Dương lịch {year}.</span>
            <button type="button" onClick={() => onYear(year - 1)} className={`${QUIET} shrink-0 whitespace-nowrap`}>Xem {year - 1}</button>
          </p>
        )}
        {full && <p role="alert" className="mt-3 text-sm text-red-500 [[data-theme=light]_&]:text-red-700">Danh sách ngày cần nhớ đã đầy, hãy xoá bớt rồi lưu lại.</p>}
      </Panel>

      {plan.breaks.length > 0 ? <WholePlan plan={plan} year={year} actions={actions} /> : (
        <div className="rounded-2xl border border-border bg-surface p-4 text-sm leading-relaxed text-fg/70 sm:p-5">
          {advice.length === 0 ? (
            <>
              <p>{over ? `Năm ${year} đã qua.` : `Năm ${year} không còn kỳ nghỉ lễ nào để nối thêm ngày phép.`}</p>
              {year < PLAN_TO && <button type="button" onClick={() => onYear(Math.max(year + 1, fromJd(today).y))} className={`${SECONDARY} mt-3`}>Xem năm {Math.max(year + 1, fromJd(today).y)}</button>}
            </>
          ) : (
            <p>{budget} ngày phép chưa đủ để nối kỳ nghỉ lễ nào của năm {year} với cuối tuần. Xem bên dưới mỗi kỳ cần mấy ngày.</p>
          )}
        </div>
      )}

      {advice.length > 0 && (
        <Panel title="Từng kỳ nghỉ lễ">
          {within.length > 0 && (
            <ul className="divide-y divide-border">
              {within.map((a, i) => (
                <li key={a.period.from} className="py-3 first:pt-0">
                  <Break bridge={a.options[0]} title={a.period.title} best={i === 0} actions={actions} />
                  {a.options.length > 1 && (
                    <details className="mt-1">
                      <summary className={`flex min-h-[40px] cursor-pointer items-center rounded-lg text-xs font-medium text-fg/70 hover:text-fg ${FOCUS}`}>{a.options.length - 1} cách khác cho {a.period.title}</summary>
                      <div className="space-y-3 pb-1 pt-1">
                        {a.options.slice(1).map((b) => <Break key={`${b.from}-${b.to}`} bridge={b} actions={actions} />)}
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
          {beyond.length > 0 && (
            <div className={within.length > 0 ? 'border-t border-border pt-3' : ''}>
              <p className="text-xs text-fg/60">Cần nhiều ngày phép hơn mới nối được với cuối tuần:</p>
              <ul className="mt-1">
                {beyond.map((a) => (
                  <li key={a.period.from} className="flex min-h-[44px] items-center justify-between gap-2">
                    <span className="min-w-0 text-sm text-fg/80">{a.period.title}</span>
                    <button type="button" onClick={() => onBudget(a.need ?? budget)} className={`${QUIET} shrink-0 whitespace-nowrap`}>Thử {a.need} ngày</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-fg/60">
            Kỳ nào thêm được nhiều ngày nghỉ liền nhất cho mỗi ngày phép thì đứng trên.
            Chỉ tính ngày phép trong năm {year}, kể từ ngày mai; kỳ nghỉ cuối tháng 12 có thể kéo sang Tết Dương lịch năm sau.
            {year > ANNOUNCED_TO && ` Ngày nghỉ Tết và Quốc khánh ${year} mới là dự kiến, hãy xem lại khi có thông báo.`}
          </p>
        </Panel>
      )}
    </>
  )
}
