'use client'
import { useEffect, useRef, useState } from 'react'

const MINUTES = [1, 2, 3, 5]
const KEY = 'wv-werewolf-day-minutes'
const BUTTON = 'min-h-[40px] rounded-lg border border-border px-3 text-xs text-fg/70 transition-colors hover:border-accent/40 hover:text-fg'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Đếm giờ thảo luận ban ngày. Tính theo giờ kết thúc nên vẫn đúng khi điện thoại chạy chậm lúc ẩn trang. */
export function DayTimer() {
  const [minutes, setMinutes] = useState(3)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  /** Mili giây còn lại khi đang tạm dừng; null khi chưa bấm chạy. */
  const [paused, setPaused] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const audio = useRef<AudioContext | null>(null)

  useEffect(() => {
    const saved = Number(localStorage.getItem(KEY))
    if (MINUTES.includes(saved)) setMinutes(saved)
    return () => { void audio.current?.close().catch(() => {}) }
  }, [])

  useEffect(() => {
    if (endsAt === null) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [endsAt])

  const left = endsAt !== null ? Math.max(0, endsAt - now) : paused ?? minutes * 60_000
  const over = endsAt !== null && left === 0

  useEffect(() => {
    if (!over) return
    navigator.vibrate?.([300, 150, 300])
    const ctx = audio.current
    if (!ctx) return
    for (const at of [0, 0.35, 0.7]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.25, ctx.currentTime + at)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.25)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + at)
      osc.stop(ctx.currentTime + at + 0.25)
    }
  }, [over])

  function run(ms: number) {
    // Trình duyệt chỉ cho phát tiếng nếu âm thanh được mở ngay trong lúc bấm nút.
    try { audio.current ??= new AudioContext(); void audio.current.resume() } catch { /* không có âm thanh thì vẫn đếm */ }
    const start = Date.now()
    setNow(start)
    setEndsAt(start + ms)
    setPaused(null)
  }

  function choose(m: number) {
    setMinutes(m)
    setPaused(null)
    try { localStorage.setItem(KEY, String(m)) } catch { /* bộ nhớ đầy */ }
  }

  const reset = () => { setEndsAt(null); setPaused(null) }
  const idle = endsAt === null && paused === null

  return (
    <div className={`rounded-2xl border bg-surface px-4 py-3 ${over ? 'border-red-500/60' : 'border-border'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-fg/70">{over ? 'Hết giờ, bỏ phiếu thôi!' : 'Thảo luận'}</p>
        <p role="timer" className={`font-mono text-2xl tabular-nums ${over ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-fg'}`}>{clock(Math.ceil(left / 1000))}</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {idle ? (
          <>
            {MINUTES.map((m) => (
              <button key={m} type="button" onClick={() => choose(m)} aria-pressed={m === minutes} className={m === minutes ? `${BUTTON} !border-accent bg-accent/10 !text-fg` : BUTTON}>{m} phút</button>
            ))}
            <button type="button" onClick={() => run(minutes * 60_000)} className={`${BUTTON} ml-auto !text-fg`}>▶ Bắt đầu</button>
          </>
        ) : (
          <>
            {!over && (endsAt !== null
              ? <button type="button" onClick={() => { setPaused(Math.max(0, endsAt - Date.now())); setEndsAt(null) }} className={BUTTON}>⏸ Tạm dừng</button>
              : <button type="button" onClick={() => run(paused ?? 0)} className={`${BUTTON} !text-fg`}>▶ Tiếp tục</button>)}
            <button type="button" onClick={() => (endsAt === null ? setPaused((p) => (p ?? 0) + 30_000) : run(left + 30_000))} className={BUTTON}>+30 giây</button>
            <button type="button" onClick={reset} className={`${BUTTON} ml-auto`}>Đặt lại</button>
          </>
        )}
      </div>
    </div>
  )
}
