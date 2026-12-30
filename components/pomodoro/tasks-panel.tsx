'use client'
import { useState } from 'react'
import { FIELD, FOCUS, QUIET } from '@/components/tool-ui'
import { MAX_ESTIMATE, durationText, moveTask, newTask, setEstimate, workload, type PomodoroTask } from '@/lib/pomodoro'

const ICON = `flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm text-fg/70 transition-colors hover:bg-overlay/[0.06] hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent ${FOCUS}`

/** The to-do list: what each task should take, what it took, and which one the timer is counting for. */
export function TasksPanel({ tasks, activeId, focusMinutes, onChange, onPick }: {
  tasks: PomodoroTask[]
  activeId: string | null
  focusMinutes: number
  onChange: (next: PomodoroTask[]) => void
  onPick: (id: string | null) => void
}) {
  const [text, setText] = useState('')
  const [est, setEst] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const load = workload(tasks)
  const left = durationText(load.left * focusMinutes)

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    const task = newTask(text, Date.now(), est)
    onChange([...tasks, task])
    if (activeId === null) onPick(task.id)
    setText('')
    setEst(1)
  }
  const toggle = (t: PomodoroTask) => {
    onChange(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
    if (!t.done && t.id === activeId) onPick(null)
  }
  const remove = (t: PomodoroTask) => {
    onChange(tasks.filter((x) => x.id !== t.id))
    if (t.id === activeId) onPick(null)
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <form onSubmit={add} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Thêm việc cần làm" aria-label="Việc mới" className={`min-w-0 flex-1 ${FIELD}`} />
        <div className="flex shrink-0 items-center rounded-xl border border-border bg-background" role="group" aria-label="Số phiên dự tính">
          <button type="button" onClick={() => setEst(Math.max(1, est - 1))} disabled={est <= 1} aria-label="Bớt một phiên" className={`h-11 w-8 rounded-l-xl text-fg/70 hover:text-fg disabled:opacity-30 ${FOCUS}`}>−</button>
          <span className="w-5 text-center font-mono text-sm tabular-nums text-fg" aria-live="polite">{est}</span>
          <button type="button" onClick={() => setEst(Math.min(MAX_ESTIMATE, est + 1))} disabled={est >= MAX_ESTIMATE} aria-label="Thêm một phiên" className={`h-11 w-8 rounded-r-xl text-fg/70 hover:text-fg disabled:opacity-30 ${FOCUS}`}>+</button>
        </div>
        <button type="submit" disabled={!text.trim()} aria-label="Thêm việc" className={`h-11 w-11 shrink-0 rounded-xl bg-accent text-lg font-semibold text-white transition-colors hover:bg-accent/85 disabled:opacity-40 ${FOCUS}`}>+</button>
      </form>
      <p className="mt-2 text-xs text-fg/60">Số bên cạnh là số phiên bạn dự tính cho việc đó.</p>

      {tasks.length === 0 ? (
        <p className="mt-4 text-sm text-fg/70">Chưa có việc nào. Thêm việc, chọn nó, rồi mỗi phiên làm xong sẽ được tính cho việc đó.</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {tasks.map((t, i) => {
            const active = t.id === activeId && !t.done
            return (
              <li key={t.id} className={`rounded-xl border transition-colors ${active ? 'border-accent/60 bg-accent/10' : 'border-border bg-background'}`}>
                <div className="flex items-center gap-1 pl-1.5 pr-1">
                  <button type="button" role="checkbox" aria-checked={t.done} aria-label={`Xong: ${t.text}`} onClick={() => toggle(t)} className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-lg ${FOCUS}`}>
                    <span className={`flex h-5 w-5 items-center justify-center rounded-md border text-[11px] text-white transition-colors ${t.done ? 'border-accent bg-accent' : 'border-fg/30'}`}>{t.done && '✓'}</span>
                  </button>
                  <button type="button" disabled={t.done} aria-pressed={active} onClick={() => onPick(active ? null : t.id)} title={t.done ? undefined : active ? 'Bỏ chọn' : 'Chọn để tính phiên cho việc này'} className={`min-w-0 flex-1 rounded-lg py-2.5 text-left text-sm ${FOCUS} ${t.done ? 'text-fg/60 line-through' : 'text-fg'}`}>
                    <span className="block break-words">{t.text}</span>
                    {active && <span className="mt-0.5 block text-xs font-medium text-accent-soft">Đang làm việc này</span>}
                  </button>
                  <span className={`shrink-0 px-1 font-mono text-xs tabular-nums ${t.spent > t.est ? 'text-amber-400 [[data-theme=light]_&]:text-amber-700' : 'text-fg/70'}`} aria-label={`Đã làm ${t.spent} trên ${t.est} phiên dự tính`}>{t.spent}/{t.est}</span>
                  <button type="button" aria-expanded={open === t.id} aria-label={`Tuỳ chọn cho ${t.text}`} onClick={() => setOpen(open === t.id ? null : t.id)} className={ICON}>⋯</button>
                </div>
                {open === t.id && (
                  <div className="flex flex-wrap items-center gap-1 border-t border-border px-1.5 py-1">
                    <span className="flex items-center" role="group" aria-label="Số phiên dự tính">
                      <button type="button" onClick={() => onChange(setEstimate(tasks, t.id, t.est - 1))} disabled={t.est <= 1} aria-label="Bớt một phiên dự tính" className={ICON}>−</button>
                      <span className="min-w-[3.25rem] text-center text-xs text-fg/70"><span className="font-mono tabular-nums text-fg">{t.est}</span> phiên</span>
                      <button type="button" onClick={() => onChange(setEstimate(tasks, t.id, t.est + 1))} disabled={t.est >= MAX_ESTIMATE} aria-label="Thêm một phiên dự tính" className={ICON}>+</button>
                    </span>
                    <span className="ml-auto flex items-center">
                      <button type="button" onClick={() => onChange(moveTask(tasks, t.id, -1))} disabled={i === 0} aria-label="Đưa lên trên" className={ICON}>↑</button>
                      <button type="button" onClick={() => onChange(moveTask(tasks, t.id, 1))} disabled={i === tasks.length - 1} aria-label="Đưa xuống dưới" className={ICON}>↓</button>
                      <button type="button" onClick={() => remove(t)} aria-label={`Xoá ${t.text}`} className={`${ICON} hover:text-red-400`}>✕</button>
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {tasks.length > 0 && (
        <div className="mt-3 flex min-h-[40px] flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-xs text-fg/70">
            {load.left > 0 ? <>Còn <span className="font-mono tabular-nums text-fg">{load.left}</span> phiên, khoảng {left}</> : tasks.some((t) => !t.done) ? 'Đã làm đủ số phiên dự tính' : 'Xong hết việc rồi'}
          </p>
          {tasks.some((t) => t.done) && <button type="button" onClick={() => onChange(tasks.filter((t) => !t.done))} className={QUIET}>Xoá việc đã xong</button>}
        </div>
      )}
    </div>
  )
}
