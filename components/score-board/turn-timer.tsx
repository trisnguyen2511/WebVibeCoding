'use client'
import { useEffect, useState } from 'react'
import { Chip, FIELD, FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { playCheckpointChime, playWinFanfare } from '@/lib/games/sound'
import type { ScorePlayer } from '@/lib/score-board'

const PRESETS: [number, string][] = [[15, '15 giây'], [30, '30 giây'], [60, '1 phút'], [120, '2 phút'], [300, '5 phút']]
export const clock = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** Countdown for a turn. Works from the end time, so it stays right when the phone slows the page down. */
export function TurnTimer({ players, onTick }: { players: ScorePlayer[]; onTick: (left: string | null) => void }) {
  const [seconds, setSeconds] = useState(30)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [paused, setPaused] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [turn, setTurn] = useState(0)
  const [auto, setAuto] = useState(false)
  const [custom, setCustom] = useState('')

  useEffect(() => {
    if (endsAt === null) return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [endsAt])

  const left = endsAt !== null ? Math.max(0, endsAt - now) : paused ?? seconds * 1000
  const over = endsAt !== null && left === 0
  const idle = endsAt === null && paused === null
  const label = idle ? null : over ? 'Hết giờ' : clock(left)
  useEffect(() => onTick(label), [label, onTick])
  useEffect(() => {
    if (!over) return
    navigator.vibrate?.([300, 150, 300])
    playWinFanfare()
    if (!auto || players.length < 2) return
    const id = setTimeout(() => { setTurn((t) => (t + 1) % players.length); const start = Date.now(); setNow(start); setEndsAt(start + seconds * 1000) }, 2000)
    return () => clearTimeout(id)
  }, [over, auto, players.length, seconds])
  // A tick for each of the last three seconds
  const closing = endsAt !== null && !over && seconds > 5 && left <= 3000 ? Math.ceil(left / 1000) : 0
  useEffect(() => { if (closing) { navigator.vibrate?.(40); playCheckpointChime(0) } }, [closing])

  function run(ms: number) {
    const start = Date.now()
    setNow(start); setEndsAt(start + ms); setPaused(null)
    playCheckpointChime(0) // browsers only allow sound that starts from a press
  }
  const who = players.length > 1 ? players[turn % players.length] : null

  return (
    <div className="flex min-h-full flex-col items-center gap-5">
      <div role="group" aria-label="Thời gian" className="flex flex-wrap justify-center gap-1.5">
        {PRESETS.map(([s, text]) => <Chip key={s} on={seconds === s} onClick={() => { setSeconds(s); setCustom(''); setEndsAt(null); setPaused(null) }}>{text}</Chip>)}
        <input
          value={custom}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 4)
            setCustom(v)
            if (Number(v) > 0) { setSeconds(Math.min(3600, Number(v))); setEndsAt(null); setPaused(null) }
          }}
          inputMode="numeric"
          aria-label="Số giây khác"
          placeholder="Giây"
          className={`!min-h-[40px] !w-20 !py-1 text-center font-mono ${FIELD}`}
        />
      </div>
      <button
        type="button"
        onClick={() => { if (endsAt !== null && !over) { setPaused(Math.max(0, endsAt - Date.now())); setEndsAt(null) } else run(paused ?? seconds * 1000) }}
        className={`relative flex w-full flex-1 flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl border bg-surface px-4 py-6 ${over ? 'border-red-500' : 'border-border'} ${FOCUS}`}
      >
        <span className="absolute inset-x-0 bottom-0 bg-accent/20 transition-[height] duration-200" style={{ height: `${Math.min(100, (left / (seconds * 1000)) * 100)}%` }} aria-hidden="true" />
        {who && <span className="relative text-lg font-medium text-fg/80">Lượt của {who.name}</span>}
        <span role="timer" className={`relative font-mono text-7xl [@media(max-height:500px)]:text-5xl font-semibold tabular-nums ${over ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-fg'}`}>{clock(left)}</span>
        <span className="relative text-sm text-fg/70">{over ? 'Hết giờ! Bấm để chạy lại' : endsAt !== null ? 'Bấm để tạm dừng' : 'Bấm để chạy'}</span>
      </button>
      <div className="flex flex-wrap justify-center gap-2">
        {who && <button type="button" onClick={() => { setTurn((t) => (t + 1) % players.length); run(seconds * 1000) }} className={PRIMARY}>Tới lượt {players[(turn + 1) % players.length].name}</button>}
        <button type="button" disabled={idle} onClick={() => { setEndsAt(null); setPaused(null) }} className={SECONDARY}>Đặt lại</button>
        {who && <Chip on={auto} onClick={() => setAuto(!auto)}>Tự chuyển lượt</Chip>}
      </div>
    </div>
  )
}
