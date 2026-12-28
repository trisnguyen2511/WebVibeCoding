'use client'
import { useEffect, useRef, useState } from 'react'
import { Chip, FOCUS, SECONDARY } from '@/components/tool-ui'
import type { ScorePlayer } from '@/lib/score-board'

/** Which cells of a 3×3 grid have a dot. */
const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const pick = (n: number) => Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * n)
const roll = (count: number) => Array.from({ length: count }, () => pick(6) + 1)

function Die({ value }: { value: number }) {
  return (
    <span className="grid h-20 w-20 grid-cols-3 grid-rows-3 place-items-center rounded-2xl bg-white p-3 shadow-lg ring-1 ring-black/10 sm:h-24 sm:w-24">
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={`h-3.5 w-3.5 rounded-full ${PIPS[value - 1].includes(i) ? 'bg-accent' : ''}`} />)}
    </span>
  )
}

export function Dice({ players }: { players: ScorePlayer[] }) {
  const [count, setCount] = useState(2)
  const [faces, setFaces] = useState([1, 1])
  const [rolling, setRolling] = useState(false)
  const [past, setPast] = useState<number[][]>([])
  const [first, setFirst] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setInterval>>()
  useEffect(() => () => clearInterval(timer.current), [])

  function throwDice() {
    if (rolling) return
    const result = roll(count)
    const land = () => { setFaces(result); setRolling(false); setPast((p) => [result, ...p].slice(0, 6)); navigator.vibrate?.(30) }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { land(); return }
    setRolling(true)
    let left = 8
    timer.current = setInterval(() => {
      left -= 1
      if (left > 0) setFaces(roll(count))
      else { clearInterval(timer.current); land() }
    }, 75)
  }

  const total = faces.reduce((a, b) => a + b, 0)
  return (
    <div className="flex min-h-full flex-col items-center gap-5">
      <div role="group" aria-label="Số xúc xắc" className="flex flex-wrap justify-center gap-1.5">
        {[1, 2, 3, 4, 5, 6].map((n) => <Chip key={n} on={count === n} onClick={() => { if (!rolling) { setCount(n); setFaces(Array(n).fill(1)); setPast([]) } }}>{n}</Chip>)}
      </div>
      <button type="button" onClick={throwDice} aria-label="Gieo xúc xắc" className={`flex w-full flex-1 flex-col items-center justify-center gap-6 rounded-2xl border border-border bg-surface px-4 py-8 ${FOCUS}`}>
        <span className={`flex max-w-xs flex-wrap justify-center gap-4 ${rolling ? 'motion-safe:animate-pulse' : ''}`}>{faces.map((f, i) => <Die key={i} value={f} />)}</span>
        <span className="text-sm text-fg/70">{past.length ? 'Bấm để gieo lại' : 'Bấm để gieo'}</span>
      </button>
      <p role="status" className="min-h-[2.25rem] text-center font-mono text-3xl font-semibold text-fg">{!rolling && past.length > 0 && (count > 1 ? `${faces.join(' + ')} = ${total}` : total)}</p>
      {past.length > 1 && <p className="text-center text-xs text-fg/60">Trước đó: <span className="font-mono">{past.slice(1).map((r) => r.reduce((a, b) => a + b, 0)).join(', ')}</span></p>}
      {players.length > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => setFirst(players[pick(players.length)].name)} className={SECONDARY}>Bốc thăm người đi trước</button>
          {first && <p role="status" className="text-base font-semibold text-fg">{first}</p>}
        </div>
      )}
    </div>
  )
}
