'use client'
import { useEffect, useState } from 'react'
import { cardById, cardImage } from '@/lib/meme-party/cards'
import { DARES } from '@/lib/meme-party/mc'
import { ballots, countedAt } from '@/lib/meme-party/score'
import type { RoomView } from '@/lib/meme-party/types'
import { Btn, cx } from './ui'

/** Counts the votes out loud, one ballot at a time, before anyone is told who won. */
export function Tally({ view, elapsed, big }: { view: RoomView; elapsed: number; big?: boolean }) {
  const r = view.round!
  const all = ballots(r.entries)
  const n = countedAt(elapsed, all.length)
  const now = n > 0 ? all[n - 1] : null
  // In seat order: the result list has the winner on top, which would give it away.
  const rows = view.members.flatMap((m) => r.entries.filter((e) => e.playerId === m.id))
  const full = r.entries.length > 5
  const missing = r.entries.filter((e) => !rows.includes(e))
  const name = (id: string) => r.entries.find((e) => e.playerId === id)?.name
  return (
    <div className={cx('flex flex-col justify-center', big ? cx('h-full', full ? 'gap-[1.5vh]' : 'gap-[3vh]') : cx('min-h-[60vh]', full ? 'gap-2' : 'gap-5'))}>
      <div className="text-center">
        <p className={cx('mk-wiggle leading-none', full ? 'hidden' : big ? 'text-[10vh]' : 'text-5xl')}>🥁</p>
        <p className={cx('mt-2 font-display font-bold text-fg', big ? 'text-[5vh]' : 'text-2xl')}>{r.duel ? 'Đang cộng điểm cười...' : 'Đang kiểm phiếu...'}</p>
        <p key={n} className={cx('font-medium text-accent-soft', big ? 'h-[4vh] text-[2.8vh]' : 'h-6 truncate text-base', now && 'mk-twist')}>{now && (now.from ? `${now.from} vote cho ${name(now.to)}` : `Thêm một cho ${name(now.to)}`)}</p>
      </div>
      <ul className={cx('mx-auto w-full', big ? 'max-w-[70vw] space-y-[1.2vh]' : full ? 'space-y-1.5' : 'space-y-2')}>
        {[...rows, ...missing].map((e) => {
          const got = all.slice(0, n).filter((b) => b.to === e.playerId).length
          return (
            <li key={e.playerId} className={cx('flex items-center rounded-2xl border bg-surface transition-colors', big ? 'gap-4 px-4 py-[0.6vh] text-[clamp(1rem,2.8vh,2rem)]' : cx('gap-3 px-3 text-base', full ? 'py-1' : 'py-1.5'), now?.to === e.playerId ? 'border-accent' : 'border-border')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cardImage(e.card)} alt={e.text ?? cardById(e.card)?.text ?? ''} className={cx('shrink-0 rounded-lg bg-white object-contain', big ? 'h-[6vh] w-[8vh]' : 'h-10 w-12')} />
              <span className="min-w-0 flex-1 truncate text-left font-medium text-fg">{e.avatar} {e.name}</span>
              {e.bet && <span aria-label="tất tay" className={cx('mk-twist shrink-0 whitespace-nowrap font-semibold text-accent-soft', big ? 'text-[2.2vh]' : 'text-base')}>🎲{big && ' Tất tay'}</span>}
              <span aria-hidden className={cx('flex shrink-0', big || got < 5 ? 'gap-1' : '-space-x-1')}>{Array.from({ length: got }, (_, i) => <span key={i} className={cx('mk-twist rounded-full bg-accent', big ? 'h-[2.2vh] w-[2.2vh]' : 'h-3 w-3')} />)}</span>
              <span className={cx('shrink-0 text-right font-mono font-bold text-fg', big ? 'w-[1.6em] text-[1.3em]' : 'w-6 text-xl')}>{got}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export const REEL_MS = 1500

/** Runs through a few dares like a slot machine, then stops at the one the server picked. */
export function DareReel({ dare, big }: { dare: NonNullable<RoomView['dare']>; big?: boolean }) {
  const [tick, setTick] = useState(0)
  const [done, setDone] = useState(false)
  useEffect(() => {
    const spin = setInterval(() => setTick((n) => n + 1), 90)
    const stop = setTimeout(() => { clearInterval(spin); setDone(true) }, REEL_MS)
    return () => { clearInterval(spin); clearTimeout(stop) }
  }, [])
  return (
    <div className={cx('rounded-3xl border border-accent bg-accent/15 text-center', big ? 'px-[2.5vw] py-[4vh]' : 'px-4 py-4')}>
      <p className={cx('text-fg/80', big ? 'text-[2.8vh]' : 'text-sm')}>🎡 Hình phạt cho người đội sổ</p>
      <p className={cx('font-display font-bold text-fg', big ? 'mt-[1vh] text-[5vh] leading-tight' : 'mt-1 text-xl')}>{dare.avatar} {dare.name}</p>
      <p aria-live="polite" className={cx('flex items-center justify-center font-semibold leading-snug [text-wrap:balance]', big ? 'mt-[2vh] min-h-[18vh] text-[4vh]' : 'mt-2 min-h-[4.2rem] text-lg', done ? 'mk-twist text-fg' : 'text-fg/45 blur-[1px]')}>{done ? dare.text : DARES[(tick * 7 + dare.n) % DARES.length]}</p>
    </div>
  )
}

export function DareBox({ view, busy, spin }: { view: RoomView; busy: boolean; spin?: () => void }) {
  if (!view.dare && !spin) return null
  return (
    <div className="space-y-2">
      {view.dare && <DareReel key={view.dare.n} dare={view.dare} />}
      {spin && <Btn className="w-full" disabled={busy} onClick={spin}>{view.dare ? '🎡 Quay lại, phạt vậy nhẹ quá' : '🎡 Quay hình phạt cho người đội sổ'}</Btn>}
    </div>
  )
}
