'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PRIMARY, QUIET, SECONDARY, Sheet } from '@/components/tool-ui'
import {
  MAX_TICKETS, ROWS, PER_ROW,
  addTicket, clearMarks, completeRows, freshTicketNo, makeTicket, removeTicket, replaceTicket, rowNumbers, toggleMark,
  type LoTo,
} from '@/lib/lo-to'
import { randomInt } from '@/lib/password'
import { useWakeLock } from '@/lib/use-wake-lock'
import { TicketGrid } from './ticket'

type Ask = { kind: 'swap' | 'drop'; no: number } | { kind: 'clear' } | null

export function Player({ game, room, update, onSwitchRole, onRules }: {
  game: LoTo
  room: string
  update: (change: (g: LoTo) => LoTo) => void
  onSwitchRole: () => void
  onRules: () => void
}) {
  const { tickets } = game.player
  const [ask, setAsk] = useState<Ask>(null)
  useWakeLock(true) // nobody wants the ticket to go dark between two numbers
  const numbers = tickets.map((t) => t.no).join(',')
  const sheets = useMemo(() => numbers.split(',').filter(Boolean).map((no) => makeTicket(room, Number(no))), [room, numbers])

  const wins: { no: number; row: number; numbers: number[] }[] = []
  tickets.forEach((t, i) => {
    const sheet = sheets[i]
    if (sheet) completeRows(sheet, t.marks).forEach((row) => wins.push({ no: t.no, row, numbers: rowNumbers(sheet, row) }))
  })
  const marked = tickets.reduce((sum, t) => sum + t.marks.length, 0)

  // A short buzz when a row is completed (phones that can), never on reload.
  const winCount = wins.length
  const buzzed = useRef(winCount)
  useEffect(() => {
    if (winCount > buzzed.current) { try { if ('vibrate' in navigator) navigator.vibrate([80, 60, 160]) } catch { /* optional */ } }
    buzzed.current = winCount
  }, [winCount])

  const swap = (no: number) => update((g) => {
    const next = freshTicketNo(g.player.tickets.map((t) => t.no), randomInt)
    return next === null ? g : replaceTicket(g, no, next)
  })
  const add = () => update((g) => {
    const next = freshTicketNo(g.player.tickets.map((t) => t.no), randomInt)
    return next === null ? g : addTicket(g, next)
  })
  const confirm = () => {
    if (ask?.kind === 'swap') swap(ask.no)
    else if (ask?.kind === 'drop') { const { no } = ask; update((g) => removeTicket(g, no)) }
    else if (ask?.kind === 'clear') update(clearMarks)
    setAsk(null)
  }
  const hasMarks = (no: number) => tickets.some((t) => t.no === no && t.marks.length > 0)

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex min-h-[40px] items-center gap-2 rounded-xl border border-border bg-surface px-3">
          <span className="text-xs text-fg/60">Phòng</span>
          <span data-room className="font-mono text-base font-bold tracking-widest text-fg">{room}</span>
        </span>
        <span className="flex-1" />
        <button type="button" onClick={onRules} className={QUIET}>Luật chơi</button>
        <button type="button" onClick={onSwitchRole} className={QUIET}>Đổi vai</button>
      </div>

      {wins.length > 0 ? (
        <section data-kinh role="status" className="rounded-2xl border-2 border-accent bg-accent/15 p-4 text-center shadow-[0_0_28px_rgba(124,58,237,0.45)]">
          <p className="font-display text-5xl font-bold tracking-wide text-accent-soft motion-safe:animate-pulse">KINH!</p>
          <p className="mt-1 text-sm text-fg/80">Hô thật to, rồi đọc số vé và hàng số cho người kêu dò:</p>
          {wins.map((w) => (
            <p key={`${w.no}-${w.row}`} className="mt-2 text-sm text-fg">
              Vé <span className="font-mono font-bold">{w.no}</span> · hàng {w.row + 1}:{' '}
              <span data-kinh-row className="inline-block whitespace-nowrap font-mono text-base font-bold">{w.numbers.join(' · ')}</span>
            </p>
          ))}
        </section>
      ) : (
        <p className="text-sm text-fg/70">Nghe người kêu, chạm vào số để dò. Chạm lần nữa để bỏ dấu. Đủ một hàng ngang {PER_ROW} số là “Kinh!”.</p>
      )}

      {tickets.map((t, i) => {
        const sheet = sheets[i]
        if (!sheet) return null
        return (
          <section key={t.no} data-ticket={t.no} className="rounded-2xl border border-border bg-surface p-2 sm:p-3">
            <div className="mb-2 flex min-h-[40px] items-center gap-2 px-1">
              <h2 className="font-display text-lg font-semibold text-fg">Vé <span data-ticket-no className="font-mono">{t.no}</span></h2>
              <span className="text-xs text-fg/60">đã dò <span className="font-mono">{t.marks.length}/{ROWS * PER_ROW}</span></span>
              <span className="flex-1" />
              <button type="button" data-swap onClick={() => (hasMarks(t.no) ? setAsk({ kind: 'swap', no: t.no }) : swap(t.no))} className={QUIET}>Đổi vé</button>
              {tickets.length > 1 && (
                <button type="button" data-drop onClick={() => (hasMarks(t.no) ? setAsk({ kind: 'drop', no: t.no }) : update((g) => removeTicket(g, t.no)))} className={QUIET}>Bỏ</button>
              )}
            </div>
            <TicketGrid ticket={sheet} lit={t.marks} glow={completeRows(sheet, t.marks)} onToggle={(n) => update((g) => toggleMark(g, t.no, n))} label={`Vé ${t.no}`} />
          </section>
        )
      })}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" data-add onClick={add} disabled={tickets.length >= MAX_TICKETS} className={SECONDARY}>
          {tickets.length >= MAX_TICKETS ? `Tối đa ${MAX_TICKETS} vé` : `＋ Thêm vé (${tickets.length}/${MAX_TICKETS})`}
        </button>
        <button type="button" data-clear onClick={() => setAsk({ kind: 'clear' })} disabled={marked === 0} className={SECONDARY}>Xoá hết dấu</button>
      </div>

      {ask && (
        <Sheet title={ask.kind === 'clear' ? 'Xoá hết dấu đã dò?' : ask.kind === 'swap' ? `Đổi vé ${ask.no}?` : `Bỏ vé ${ask.no}?`} onClose={() => setAsk(null)}>
          <p className="text-sm text-fg/70">
            {ask.kind === 'clear' ? 'Dùng khi người kêu bắt đầu ván mới. Các tờ dò giữ nguyên, chỉ xoá dấu.'
              : ask.kind === 'swap' ? 'Vé này đang có số đã dò. Đổi sang vé khác thì các dấu trên vé sẽ mất.'
              : 'Vé này đang có số đã dò. Bỏ vé thì các dấu trên vé sẽ mất.'}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAsk(null)} className={SECONDARY}>Thôi</button>
            <button type="button" data-confirm onClick={confirm} className={PRIMARY}>{ask.kind === 'clear' ? 'Xoá dấu' : ask.kind === 'swap' ? 'Đổi vé' : 'Bỏ vé'}</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
