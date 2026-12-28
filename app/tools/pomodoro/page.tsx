'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import {
  MAX_MINUTES, POMODORO_MODES, finish, freshState, pause, restore, restoreTasks, secondsLeft as remaining, sessionsUntilLong, setMinutes, start,
  switchTo, type PomodoroMode, type PomodoroState, type PomodoroTask,
} from '@/lib/pomodoro'

const LS_KEY = 'wv-pomodoro-tasks'
const LS_STATE = 'wv-pomodoro-state'

const MODE_LABELS: Record<PomodoroMode, string> = { focus: 'Focus', short: 'Short Break', long: 'Long Break' }

function beep(ctx: AudioContext | null) {
  if (!ctx) return
  try {
    [0, 0.35, 0.7].forEach((at) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain); gain.connect(ctx.destination)
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.3, ctx.currentTime + at)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.3)
      osc.start(ctx.currentTime + at); osc.stop(ctx.currentTime + at + 0.3)
    })
  } catch { /* AudioContext not available */ }
}

function notify(body: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification('⏰ Time\'s up!', { body })
  } catch { /* Android Chrome only allows notifications from a service worker — the beep still plays */ }
}

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full or blocked */ }
}

export default function PomodoroPage() {
  const [timer, setTimer] = useState<PomodoroState>(() => freshState(0))
  const [secondsLeft, setSecondsLeft] = useState(timer.secondsLeft)
  const [tasks, setTasks] = useState<PomodoroTask[]>([])
  const [ready, setReady] = useState(false)
  const [missed, setMissed] = useState<PomodoroMode | null>(null)
  const [newTask, setNewTask] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const audio = useRef<AudioContext | null>(null)

  const { mode, durations, sessions } = timer
  const running = timer.endsAt !== null

  const apply = useCallback((next: PomodoroState) => {
    setTimer(next)
    setSecondsLeft(remaining(next, Date.now()))
  }, [])

  // A running session keeps going when the page is closed: it is saved as the time it ends.
  useEffect(() => {
    const now = Date.now()
    const saved = restore(read(LS_STATE), now)
    if (saved.endsAt !== null && saved.endsAt <= now) {
      setMissed(saved.mode)
      apply(finish({ ...saved, autoStart: false }, now))
      setTimer((t) => ({ ...t, autoStart: saved.autoStart }))
    } else apply(saved)
    setTasks(restoreTasks(read(LS_KEY)))
    setReady(true)
  }, [apply])

  useEffect(() => { if (ready) write(LS_KEY, tasks) }, [ready, tasks])
  useEffect(() => { if (ready) write(LS_STATE, timer) }, [ready, timer])

  // Counts against the clock, not in ticks: browsers slow timers down in
  // background tabs and stop them while a phone is locked.
  useEffect(() => {
    if (timer.endsAt === null) return
    const tick = () => {
      const now = Date.now()
      const left = remaining(timer, now)
      if (left > 0) { setSecondsLeft(left); return }
      // Time's up: tell the user and line up the next session.
      beep(audio.current)
      notify(`${MODE_LABELS[timer.mode]} session ended.`)
      apply(finish(timer, now))
    }
    const id = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [timer, apply])

  const toggle = () => {
    setMissed(null)
    if (running) { apply(pause(timer, Date.now())); return }
    // Safari on iPhone has no Notification outside installed apps — the timer must still start.
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    // Phones only allow sound from a context opened by a tap.
    try {
      audio.current ??= new AudioContext()
      void audio.current.resume()
    } catch { /* no Web Audio */ }
    apply(start(timer, Date.now()))
  }

  const switchMode = (m: PomodoroMode) => { setMissed(null); apply(switchTo(timer, m)) }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')
  const total = durations[mode] * 60

  // Remaining time in the tab title, readable from any other tab.
  useEffect(() => {
    if (!running) return
    const original = document.title
    return () => { document.title = original }
  }, [running])
  useEffect(() => { if (running) document.title = `${mm}:${ss} · ${MODE_LABELS[mode]}` }, [running, mm, ss, mode])
  const progress = ((total - secondsLeft) / total) * 100

  const addTask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTask.trim()) return
    setTasks((t) => [...t, { id: Date.now().toString(), text: newTask.trim(), done: false }])
    setNewTask('')
  }

  const untilLong = sessionsUntilLong(sessions)

  return (
    <ToolShell name="Pomodoro" icon="🍅" description="Focus timer with task list and break reminders">
      <div className="mx-auto max-w-md space-y-6">
        {/* Mode tabs */}
        <div className="flex gap-1 rounded-xl border border-border bg-surface p-1">
          {POMODORO_MODES.map((m) => (
            <button key={m} onClick={() => switchMode(m)} aria-pressed={mode === m}
              className={`min-h-[40px] flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${mode === m ? 'bg-accent/20 text-accent-soft' : 'text-fg/60 hover:text-fg'}`}>
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {/* Timer */}
        <div className="rounded-2xl border border-border bg-surface p-8 text-center space-y-4">
          {missed && <p role="status" className="text-sm text-accent-soft">{MODE_LABELS[missed]} session ended while this page was closed.</p>}
          <p role="timer" className="font-mono text-6xl font-bold tabular-nums tracking-wider text-fg sm:text-7xl">{mm}:{ss}</p>
          {/* Progress bar */}
          <div className="h-1.5 rounded-full bg-border overflow-hidden">
            <div className="h-full rounded-full bg-accent transition-all duration-1000"
              style={{ width: `${progress}%` }} />
          </div>
          <div className="flex justify-center gap-3">
            <button onClick={toggle}
              className="rounded-xl bg-accent px-8 py-3 font-bold text-white transition-colors hover:bg-accent/80">
              {running ? '⏸ Pause' : '▶ Start'}
            </button>
            <button onClick={() => switchMode(mode)} aria-label="Reset timer"
              className="rounded-xl border border-border bg-background px-4 py-3 text-fg/60 hover:text-fg transition-colors">
              ↺
            </button>
          </div>
          <p className="text-xs text-fg/60">
            {sessions} focus session{sessions === 1 ? '' : 's'} today · {untilLong === 1 ? 'long break after the next one' : `${untilLong} until long break`}
          </p>
        </div>

        {/* Settings toggle */}
        <button onClick={() => setShowSettings((v) => !v)}
          aria-expanded={showSettings}
          className="min-h-[36px] text-xs text-fg/70 hover:text-fg transition-colors">
          {showSettings ? '▲ Hide' : '▼'} Settings
        </button>
        {showSettings && (
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="grid grid-cols-3 gap-3">
              {POMODORO_MODES.map((m) => (
                <MinutesField key={m} label={`${MODE_LABELS[m]} (min)`} value={durations[m]} onChange={(v) => apply(setMinutes(timer, m, v))} />
              ))}
            </div>
            <label className="mt-3 flex min-h-[44px] items-center gap-2.5 text-sm text-fg/80">
              <input type="checkbox" checked={timer.autoStart} onChange={(e) => setTimer({ ...timer, autoStart: e.target.checked })} className="h-5 w-5 accent-accent" />
              Start the next session automatically
            </label>
          </div>
        )}

        {/* Task list */}
        <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
          <p className="text-xs uppercase tracking-widest text-fg/60">Tasks</p>
          <form onSubmit={addTask} className="flex gap-2">
            <input value={newTask} onChange={(e) => setNewTask(e.target.value)}
              placeholder="Add a task..." aria-label="New task"
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-fg outline-none placeholder:text-fg/45 focus:border-accent" />
            <button type="submit" aria-label="Add task"
              className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent/80 transition-colors">+</button>
          </form>
          {tasks.length === 0 && <p className="text-sm text-fg/60">No tasks yet.</p>}
          <div className="space-y-0.5 max-h-60 overflow-y-auto">
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-3">
                <button onClick={() => setTasks((ts) => ts.map((x) => x.id === t.id ? { ...x, done: !x.done } : x))}
                  role="checkbox" aria-checked={t.done} aria-label={t.text}
                  className={`relative h-5 w-5 rounded border flex items-center justify-center shrink-0 transition-colors after:absolute after:-inset-2 ${t.done ? 'border-accent bg-accent' : 'border-border bg-background hover:border-accent'}`}>
                  {t.done && <span className="text-[10px] text-white">✓</span>}
                </button>
                <span className={`min-w-0 flex-1 break-words text-sm ${t.done ? 'line-through text-fg/60' : 'text-fg'}`}>{t.text}</span>
                <button onClick={() => setTasks((ts) => ts.filter((x) => x.id !== t.id))} aria-label={`Delete ${t.text}`}
                  className="h-8 w-8 shrink-0 text-xs text-fg/60 hover:text-red-400 transition-colors">✕</button>
              </div>
            ))}
          </div>
          {tasks.some((t) => t.done) && (
            <button onClick={() => setTasks((ts) => ts.filter((t) => !t.done))}
              className="min-h-[36px] text-xs text-fg/60 hover:text-fg transition-colors">Clear completed</button>
          )}
        </div>
      </div>
    </ToolShell>
  )
}

/** Applies on leaving the field or Enter, so a number can be typed freely; the running session is only reset by a real change. */
function MinutesField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const v = Number(draft)
    if (draft !== null && draft !== '' && Number.isFinite(v) && v !== value) onChange(v)
    setDraft(null)
  }
  return (
    <label className="flex flex-col justify-between text-xs text-fg/70">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_MINUTES}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit() }}
        className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 font-mono text-sm text-fg outline-none focus:border-accent"
      />
    </label>
  )
}
