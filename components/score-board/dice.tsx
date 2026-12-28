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
    <span className="grid h-20 w-20 grid-cols-3 grid-rows-3 place-items-center rounded-2xl bg-white p-3 shadow-lg ring-1 ring-black/10 sm:h-24 sm:w-24" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={`h-3.5 w-3.5 rounded-full ${PIPS[value - 1].includes(i) ? 'bg-accent' : ''}`} />)}
    </span>
  )
}

/** Heads or tails: one fair flip, drawn as a coin with its side written on it. */
function Coin() {
  const [side, setSide] = useState<'Sấp' | 'Ngửa' | null>(null)
  const [flips, setFlips] = useState(0)
  return (
    <>
    <button type="button" onClick={() => { setSide(pick(2) ? 'Sấp' : 'Ngửa'); setFlips((n) => n + 1); navigator.vibrate?.(30) }} className={`flex w-full flex-1 flex-col items-center justify-center gap-6 rounded-2xl border border-border bg-surface px-4 py-8 ${FOCUS}`}>
      <span key={flips} className={`flex h-36 w-36 items-center justify-center rounded-full border-4 text-2xl font-semibold motion-safe:animate-fade-in ${side === 'Sấp' ? 'border-accent bg-accent text-white' : 'border-accent bg-white text-black'}`}>{side ?? '?'}</span>
      <span className="text-sm text-fg/70">{side ? `Tung lại, đã tung ${flips} lần` : 'Bấm để tung'}</span>
    </button>
    <p role="status" className="sr-only">{side && `Lần ${flips}: ${side}`}</p>
    </>
  )
}

export function Dice({ players }: { players: ScorePlayer[] }) {
  const [count, setCount] = useState(2)
  const [coin, setCoin] = useState(false)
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
      <div role="group" aria-label="Số xúc xắc hoặc đồng xu" className="flex flex-wrap justify-center gap-1.5">
        {[1, 2, 3, 4, 5, 6].map((n) => <Chip key={n} on={!coin && count === n} onClick={() => { if (!rolling) { setCoin(false); setCount(n); setFaces(Array(n).fill(1)); setPast([]) } }}>{n}</Chip>)}
        <Chip on={coin} onClick={() => { if (!rolling) setCoin(true) }}>Đồng xu</Chip>
      </div>
      {coin ? <Coin /> : (<>
      <button type="button" onClick={throwDice} className={`flex w-full flex-1 flex-col items-center justify-center gap-6 rounded-2xl border border-border bg-surface px-4 py-8 ${FOCUS}`}>
        <span className={`flex max-w-xs flex-wrap justify-center gap-4 ${rolling ? 'motion-safe:animate-pulse' : ''}`}>{faces.map((f, i) => <Die key={i} value={f} />)}</span>
        <span className="text-sm text-fg/70">{past.length ? 'Gieo lại' : 'Bấm để gieo'}</span>
      </button>
      <p role="status" className="min-h-[2.25rem] text-center font-mono text-3xl font-semibold text-fg">{!rolling && past.length > 0 && (count > 1 ? `${faces.join(' + ')} = ${total}` : total)}</p>
      {past.length > 1 && <p className="text-center text-xs text-fg/60">Trước đó: <span className="font-mono">{past.slice(1).map((r) => r.reduce((a, b) => a + b, 0)).join(', ')}</span></p>}
      </>)}
      {players.length > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => setFirst(players[pick(players.length)].name)} className={SECONDARY}>Bốc thăm người đi trước</button>
          {first && <p role="status" className="text-base font-semibold text-fg">{first}</p>}
        </div>
      )}
    </div>
  )
}
