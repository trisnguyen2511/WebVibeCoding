'use client'
import { useState } from 'react'
import { Chip } from '@/components/tool-ui'
import { DAILY_GOAL, LONG_EVERY, MAX_MINUTES, type PomodoroMode, type PomodoroState } from '@/lib/pomodoro'

/** Applies on leaving the field or Enter, so a number can be typed freely; the running session is only reset by a real change. */
function NumberField({ label, unit, value, min, max, onChange }: { label: string; unit: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const v = Number(draft)
    if (draft !== null && draft.trim() !== '' && Number.isFinite(v) && v !== value) onChange(v)
    setDraft(null)
  }
  return (
    <label className="flex flex-col justify-between text-xs text-fg/70">
      <span>{label}</span>
      <span className="relative mt-1.5 block">
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={draft ?? value}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') commit() }}
          className="min-h-[44px] w-full rounded-xl border border-border bg-background pl-3 pr-12 font-mono text-sm tabular-nums text-fg outline-none transition-colors focus:border-accent"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-fg/60" aria-hidden>{unit}</span>
      </span>
    </label>
  )
}

const MODE_FIELD: [PomodoroMode, string][] = [['focus', 'Tập trung'], ['short', 'Nghỉ ngắn'], ['long', 'Nghỉ dài']]

/** Lengths of the three sessions, the long-break rhythm, the daily goal and auto-start. */
export function SettingsPanel({ timer, onMinutes, onChange }: {
  timer: PomodoroState
  onMinutes: (mode: PomodoroMode, minutes: number) => void
  onChange: (patch: Partial<Pick<PomodoroState, 'longEvery' | 'dailyGoal' | 'autoStart'>>) => void
}) {
  const clamp = (v: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, Math.round(v)))
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div>
        <h3 className="font-display text-sm font-semibold text-fg">Độ dài mỗi phiên</h3>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {MODE_FIELD.map(([m, label]) => (
            <NumberField key={m} label={label} unit="phút" value={timer.durations[m]} min={1} max={MAX_MINUTES} onChange={(v) => onMinutes(m, v)} />
          ))}
        </div>
        <p className="mt-2 text-xs text-fg/60">Đổi độ dài của phiên đang chạy sẽ đặt lại đồng hồ.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-border pt-4">
        <NumberField label="Nghỉ dài sau mỗi" unit="phiên" value={timer.longEvery} min={LONG_EVERY.min} max={LONG_EVERY.max} onChange={(v) => onChange({ longEvery: clamp(v, LONG_EVERY) })} />
        <NumberField label="Mục tiêu mỗi ngày" unit="phiên" value={timer.dailyGoal} min={DAILY_GOAL.min} max={DAILY_GOAL.max} onChange={(v) => onChange({ dailyGoal: clamp(v, DAILY_GOAL) })} />
      </div>
      <p className="!mt-2 text-xs text-fg/60">Đặt mục tiêu là <span className="font-mono">0</span> nếu không muốn theo dõi.</p>

      <div className="border-t border-border pt-4">
        <Chip on={timer.autoStart} onClick={() => onChange({ autoStart: !timer.autoStart })}>Tự chạy phiên kế tiếp</Chip>
        <p className="mt-2 text-xs text-fg/60">{timer.autoStart ? 'Hết giờ là phiên sau chạy luôn, không cần bấm.' : 'Hết giờ, đồng hồ chờ bạn bấm Bắt đầu.'}</p>
      </div>
    </div>
  )
}
