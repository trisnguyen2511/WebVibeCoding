'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SettingsPanel } from '@/components/pomodoro/settings-panel'
import { SOUND_NAME, SoundPanel } from '@/components/pomodoro/sound-panel'
import { StatsPanel } from '@/components/pomodoro/stats-panel'
import { TasksPanel } from '@/components/pomodoro/tasks-panel'
import { ToolShell } from '@/components/tool-shell'
import { FOCUS, PRIMARY, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import {
  activeTask, creditTask, finish, freshState, pause, restore, restoreTasks, secondsLeft as remaining, sessionsToday, sessionsUntilLong, setMinutes, skip, start,
  switchTo, type PomodoroMode, type PomodoroState, type PomodoroTask,
} from '@/lib/pomodoro'
import { DEFAULT_SOUND, PomodoroAudio, restoreSound, type ChimeKind, type SoundSettings } from '@/lib/pomodoro-sound'
import { addSession, restoreHistory, sessionOf, type FocusSession } from '@/lib/pomodoro-stats'

const LS_KEY = 'wv-pomodoro-tasks'
const LS_STATE = 'wv-pomodoro-state'
const LS_HISTORY = 'wv-pomodoro-history'
const LS_SOUND = 'wv-pomodoro-sound'

const MODES = [['focus', 'Tập trung'], ['short', 'Nghỉ ngắn'], ['long', 'Nghỉ dài']] as const
const MODE_LABELS: Record<PomodoroMode, string> = { focus: 'Tập trung', short: 'Nghỉ ngắn', long: 'Nghỉ dài' }
const ENDED: Record<PomodoroMode, string> = { focus: 'Hết phiên tập trung, nghỉ một chút nhé.', short: 'Hết giờ nghỉ, quay lại làm việc thôi.', long: 'Hết giờ nghỉ dài, quay lại làm việc thôi.' }
const TABS = [['tasks', 'Việc'], ['sound', 'Âm thanh'], ['stats', 'Thống kê'], ['settings', 'Cài đặt']] as const
type Tab = (typeof TABS)[number][0]
/** How long a sound plays when it is picked while the timer stands still. */
const TRY_MS = 4000
const RING = 2 * Math.PI * 108

function notify(body: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Pomodoro', { body })
  } catch { /* Android Chrome only allows notifications from a service worker — the chime still plays */ }
}

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full or blocked */ }
}

/** Writes the finished session down. False when another tab has already done so. */
function log(session: FocusSession): FocusSession[] | null {
  const before = restoreHistory(read(LS_HISTORY))
  const after = addSession(before, session)
  if (after === before) return null
  write(LS_HISTORY, after)
  return after
}

export default function PomodoroPage() {
  const [timer, setTimer] = useState<PomodoroState>(() => freshState(0))
  const [secondsLeft, setSecondsLeft] = useState(timer.secondsLeft)
  const [tasks, setTasks] = useState<PomodoroTask[]>([])
  const [history, setHistory] = useState<FocusSession[]>([])
  const [sound, setSound] = useState<SoundSettings>(DEFAULT_SOUND)
  const [ready, setReady] = useState(false)
  const [missed, setMissed] = useState<PomodoroMode | null>(null)
  const [tab, setTab] = useState<Tab>('tasks')
  const [trying, setTrying] = useState(false)
  /** Bumped when the audio device starts or stops, so the sound is brought back in line. */
  const [audioTurn, setAudioTurn] = useState(0)
  /** Sound is allowed: there has been a tap or a key press since the page opened. */
  const [audioOn, setAudioOn] = useState(false)
  const audio = useRef<PomodoroAudio | null>(null)
  const tryTimer = useRef<ReturnType<typeof setTimeout>>()
  const loaded = useRef(false)
  const tasksRef = useRef(tasks)
  const soundRef = useRef(sound)
  useEffect(() => { tasksRef.current = tasks; soundRef.current = sound })

  const { mode, durations } = timer
  const running = timer.endsAt !== null

  const apply = useCallback((next: PomodoroState) => {
    setTimer(next)
    setSecondsLeft(remaining(next, Date.now()))
  }, [])

  // A running session keeps going when the page is closed: it is saved as the time it ends.
  useEffect(() => {
    // Once only: a second run would find the missed session already written down and not count it for its task.
    if (loaded.current) return
    loaded.current = true
    const now = Date.now()
    const saved = restore(read(LS_STATE), now)
    let list = restoreTasks(read(LS_KEY))
    if (saved.endsAt !== null && saved.endsAt <= now) {
      // It ended while nobody was looking: count it for the moment it ended, not for now.
      const task = activeTask(list, saved.taskId)
      const session = sessionOf(saved, saved.endsAt, task?.text ?? '')
      if (session && log(session) && task) list = creditTask(list, task.id)
      setMissed(saved.mode)
      apply({ ...finish({ ...saved, autoStart: false }, saved.endsAt), autoStart: saved.autoStart })
    } else apply(saved)
    setTasks(list)
    setHistory(restoreHistory(read(LS_HISTORY)))
    setSound(restoreSound(read(LS_SOUND)))
    setReady(true)
  }, [apply])

  useEffect(() => { if (ready) write(LS_KEY, tasks) }, [ready, tasks])
  useEffect(() => { if (ready) write(LS_STATE, timer) }, [ready, timer])
  useEffect(() => { if (ready) write(LS_SOUND, sound) }, [ready, sound])

  // Counts against the clock, not in ticks: browsers slow timers down in
  // background tabs and stop them while a phone is locked.
  useEffect(() => {
    if (timer.endsAt === null) return
    const tick = () => {
      const now = Date.now()
      const left = remaining(timer, now)
      if (left > 0) { setSecondsLeft(left); return }
      // Time's up: tell the user, write the session down and line up the next one.
      if (soundRef.current.chime) audio.current?.ringEnd(timer.mode === 'focus' ? 'focus' : 'break')
      notify(ENDED[timer.mode])
      const task = activeTask(tasksRef.current, timer.taskId)
      const session = sessionOf(timer, timer.endsAt ?? now, task?.text ?? '')
      const logged = session && log(session)
      if (logged) {
        setHistory(logged)
        if (task) setTasks((ts) => creditTask(ts, task.id))
      }
      apply(finish(timer, now))
    }
    const id = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [timer, apply])

  /** Phones and browsers only allow sound from a context opened by a tap or a key press. */
  const unlockAudio = useCallback(() => {
    audio.current ??= new PomodoroAudio()
    audio.current.onChange = () => setAudioTurn((n) => n + 1)
    if (!audio.current.unlock()) return
    setAudioOn(true)
    setAudioTurn((n) => n + 1)
  }, [])

  // The page was reloaded with the timer running: sound comes back with the first tap, never before.
  useEffect(() => {
    if (!running || audio.current?.unlocked) return
    const onGesture = () => unlockAudio()
    window.addEventListener('pointerdown', onGesture, { once: true })
    window.addEventListener('keydown', onGesture, { once: true })
    return () => {
      window.removeEventListener('pointerdown', onGesture)
      window.removeEventListener('keydown', onGesture)
    }
  }, [running, unlockAudio])

  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') { audio.current?.wake(); setAudioTurn((n) => n + 1) } }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      document.removeEventListener('visibilitychange', onShow)
      clearTimeout(tryTimer.current)
      audio.current?.close()
      audio.current = null
    }
  }, [])

  // The loop plays while the timer runs: always in focus, in breaks only if asked.
  const loop = sound.kind !== 'off' && (trying || (running && (mode === 'focus' || sound.onBreak))) ? sound.kind : null
  useEffect(() => {
    if (loop) audio.current?.play(loop, soundRef.current.volume)
    else audio.current?.silence()
  }, [loop, audioTurn])
  useEffect(() => { audio.current?.setVolume(sound.volume) }, [sound.volume])

  // The end is booked on the audio clock, so the chime is on time in a background tab.
  useEffect(() => {
    const a = audio.current
    if (!a) return
    if (timer.endsAt === null) { a.cancelPlan(); return }
    const carriesOn = timer.autoStart && (mode !== 'focus' || sound.onBreak)
    a.planEnd((timer.endsAt - Date.now()) / 1000, sound.chime ? (mode === 'focus' ? 'focus' : 'break') : null, !carriesOn)
  }, [timer.endsAt, timer.autoStart, mode, sound.chime, sound.onBreak, loop, audioTurn])

  const toggle = () => {
    setMissed(null)
    if (running) { apply(pause(timer, Date.now())); return }
    // Safari on iPhone has no Notification outside installed apps — the timer must still start.
    try { if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission() } catch { /* not allowed here */ }
    // No sound wanted, no audio device taken.
    if (sound.chime || sound.kind !== 'off') unlockAudio()
    setTrying(false)
    apply(start(timer, Date.now()))
  }

  // Space starts and pauses, as long as no button or field has the key.
  const toggleRef = useRef(toggle)
  useEffect(() => { toggleRef.current = toggle })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (document.activeElement && document.activeElement !== document.body) return
      e.preventDefault()
      toggleRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const switchMode = (m: PomodoroMode) => { setMissed(null); apply(switchTo(timer, m)) }

  /** Lets a newly picked sound or volume be heard for a moment while the timer stands still. */
  const trySound = (next: SoundSettings) => {
    unlockAudio()
    clearTimeout(tryTimer.current)
    if (running || next.kind === 'off') { setTrying(false); return }
    setTrying(true)
    tryTimer.current = setTimeout(() => setTrying(false), TRY_MS)
  }
  const tryChime = (kind: ChimeKind) => { unlockAudio(); audio.current?.chime(kind) }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')
  const total = durations[mode] * 60
  const progress = Math.min(1, Math.max(0, (total - secondsLeft) / total))

  // Remaining time in the tab title, readable from any other tab.
  useEffect(() => {
    if (!running) return
    const original = document.title
    return () => { document.title = original }
  }, [running])
  useEffect(() => { if (running) document.title = `${mm}:${ss} · ${MODE_LABELS[mode]}` }, [running, mm, ss, mode])

  const now = Date.now()
  const today = sessionsToday(timer, now)
  const goal = timer.dailyGoal
  const untilLong = sessionsUntilLong(today, timer.longEvery)
  const current = activeTask(tasks, timer.taskId)
  const started = secondsLeft < total

  return (
    <ToolShell name="Pomodoro" icon="🍅" description="Đồng hồ tập trung có thống kê, âm thanh nền và danh sách việc">
      <div className="mx-auto max-w-md space-y-4 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-4">
          <Switch label="Loại phiên" value={mode} options={MODES} onChange={switchMode} />

          <section className="rounded-2xl border border-border bg-surface p-4 text-center sm:p-5">
            {missed && <p role="status" className="mb-3 rounded-xl bg-accent/15 px-3 py-2 text-sm text-accent-soft">Phiên {MODE_LABELS[missed].toLowerCase()} đã kết thúc lúc bạn không mở trang.</p>}

            <div className="relative mx-auto aspect-square w-full max-w-[17rem]">
              <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90" aria-hidden>
                <circle cx="120" cy="120" r="108" fill="none" strokeWidth="10" className="stroke-border" />
                <circle
                  cx="120" cy="120" r="108" fill="none" strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={RING} strokeDashoffset={RING * (1 - progress)}
                  className={`motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500 motion-safe:ease-linear ${mode === 'focus' ? 'stroke-accent' : 'stroke-accent-soft'} ${progress === 0 ? 'opacity-0' : ''}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <p className="text-xs font-medium uppercase tracking-widest text-fg/70">{MODE_LABELS[mode]}</p>
                <p role="timer" aria-label={`Còn ${mm} phút ${ss} giây`} className={`mt-1 font-mono font-bold tabular-nums leading-none text-fg ${mm.length > 2 ? 'text-5xl' : 'text-6xl'}`}>{mm}:{ss}</p>
                <p className="mt-2 h-4 text-xs text-fg/60">{running ? 'đang chạy' : started ? 'đang tạm dừng' : ''}</p>
              </div>
            </div>

            <button type="button" onClick={() => setTab('tasks')} className={`mx-auto mt-3 block max-w-full rounded-lg px-3 py-2 text-sm ${FOCUS} ${current ? 'text-fg' : 'text-fg/60 hover:text-fg'}`}>
              {current
                ? <span className="flex items-baseline justify-center gap-2"><span className="min-w-0 truncate">{current.text}</span><span className="shrink-0 font-mono text-xs tabular-nums text-fg/70">{current.spent}/{current.est}</span></span>
                : mode === 'focus' ? 'Chưa chọn việc nào cho phiên này' : 'Nghỉ ngơi, rời mắt khỏi màn hình'}
            </button>

            <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
              <button type="button" onClick={toggle} title="Phím cách" aria-keyshortcuts="Space" className={`${PRIMARY} text-base`}>{running ? 'Tạm dừng' : started ? 'Tiếp tục' : 'Bắt đầu'}</button>
              <button type="button" onClick={() => switchMode(mode)} disabled={!started} className={SECONDARY}>Đặt lại</button>
              <button type="button" onClick={() => { setMissed(null); apply(skip(timer, Date.now())) }} className={SECONDARY}>Bỏ qua</button>
            </div>

            <div className="mt-4 border-t border-border pt-3.5 text-left">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-fg/80">Hôm nay</span>
                <span className="text-xs text-fg/70">
                  <span className="font-mono text-base font-semibold tabular-nums text-fg">{today}</span>
                  {goal > 0 && <span className="font-mono tabular-nums">/{goal}</span>} phiên
                </span>
              </div>
              {goal > 0 && (
                <div className="mt-2 flex gap-1" role="progressbar" aria-label="Mục tiêu hôm nay" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(today, goal)}>
                  {goal <= 12
                    ? Array.from({ length: goal }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < today ? 'bg-accent' : 'bg-border'}`} />)
                    : <span className="h-2 flex-1 overflow-hidden rounded-full bg-border"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (today / goal) * 100)}%` }} /></span>}
                </div>
              )}
              <p className="mt-2 text-xs text-fg/60">
                {goal > 0 && today >= goal ? 'Đạt mục tiêu hôm nay rồi. ' : ''}
                {untilLong === 1 ? 'Xong phiên tới là được nghỉ dài.' : <>Còn <span className="font-mono tabular-nums">{untilLong}</span> phiên nữa đến giờ nghỉ dài.</>}
              </p>
            </div>

            <button type="button" onClick={() => setTab('sound')} className={`${QUIET} mt-1 w-full`}>
              Âm thanh nền: <span className="text-fg">{SOUND_NAME[sound.kind]}</span>{loop && !trying ? (audioOn ? ' · đang phát' : ' · chạm để phát') : ''}
            </button>
          </section>
        </div>

        <div className="space-y-4">
          <Switch label="Mục" value={tab} options={TABS} onChange={setTab} />
          {tab === 'tasks' && <TasksPanel tasks={tasks} activeId={current?.id ?? null} focusMinutes={durations.focus} onChange={setTasks} onPick={(taskId) => setTimer((t) => ({ ...t, taskId }))} />}
          {tab === 'sound' && <SoundPanel sound={sound} running={running} onChange={(next) => { setSound(next); unlockAudio() }} onTry={trySound} onChime={tryChime} />}
          {tab === 'stats' && <StatsPanel history={history} now={now} onClear={() => { write(LS_HISTORY, []); setHistory([]) }} />}
          {tab === 'settings' && <SettingsPanel timer={timer} onMinutes={(m, v) => apply(setMinutes(timer, m, v))} onChange={(patch) => setTimer((t) => ({ ...t, ...patch }))} />}
        </div>
      </div>
    </ToolShell>
  )
}
