'use client'
import { useState } from 'react'
import { Chip, FIELD, FOCUS, PRIMARY, SECONDARY, Sheet, Switch } from '@/components/tool-ui'
import { PLAYER_COLORS, placeName, rankPoints, readEntry, scoresByRank, signed, type Round, type ScoreBoard } from '@/lib/score-board'

/** Whole number with a sign button, because number pads on phones have no minus key. */
export function ScoreInput({ id, name, value, onChange, placeholder = '0', autoFocus, last }: { id: string; name: string; value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; last?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{name}</label>
      <button type="button" onClick={() => onChange(value.startsWith('-') ? value.slice(1) : `-${value}`)} aria-label={`Đổi dấu điểm của ${name}`} className={`h-11 w-11 shrink-0 rounded-xl border border-border bg-background font-mono text-base text-fg/80 hover:border-accent/50 ${FOCUS}`}>±</button>
      <input
        id={id}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/−/g, '-').replace(/[^\d+-]/g, '').slice(0, 7))}
        inputMode="numeric"
        enterKeyHint={last ? 'done' : 'next'}
        autoComplete="off"
        placeholder={placeholder}
        className={`!w-24 text-right font-mono ${FIELD}`}
      />
    </div>
  )
}

/** One round, new or being corrected: typed as points, or tapped as a finishing order. */
export function RoundSheet({ board, round, number, onSave, onMode, onDelete, onClose }: {
  board: ScoreBoard
  round: Round | null
  number: number
  onSave: (scores: Record<string, number>) => void
  onMode: (byRank: boolean) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(board.players.map((p) => [p.id, round?.scores[p.id] !== undefined ? String(round.scores[p.id]) : ''])))
  const [order, setOrder] = useState<string[]>([])
  const [times, setTimes] = useState(1)
  const byRank = board.byRank && !round
  const entry = readEntry(board, typed)
  const ranked = scoresByRank(board, order, times)
  const points = rankPoints(board).map((v) => v * times)
  const n = board.players.length
  const off = points.reduce((a, b) => a + b, 0)

  return (
    <Sheet title={`${round ? 'Sửa ván' : 'Ván'} ${number}`} onClose={onClose}>
      {!round && <div className="mb-4"><Switch label="Cách ghi ván" value={board.byRank ? 'rank' : 'points'} options={[['points', 'Nhập điểm'], ['rank', 'Theo thứ hạng']] as const} onChange={(v) => onMode(v === 'rank')} /></div>}
      <form onSubmit={(e) => { e.preventDefault(); if (byRank ? ranked : entry.ok) onSave(byRank ? ranked! : (entry as { scores: Record<string, number> }).scores) }}>
        {byRank ? (
          <>
            <p className="mb-2 text-xs text-fg/70">Bấm theo thứ tự về đích, bấm lại để bỏ chọn</p>
            <ul className="space-y-2">
              {board.players.map((p) => {
                const at = order.indexOf(p.id)
                const place = at >= 0 ? at : ranked ? n - 1 : -1
                const color = PLAYER_COLORS[p.color] ?? PLAYER_COLORS[0]
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-pressed={at >= 0}
                      onClick={() => setOrder((o) => (o.includes(p.id) ? o.filter((x) => x !== p.id) : [...o, p.id]))}
                      style={place >= 0 ? { backgroundColor: color.bg } : undefined}
                      className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-3.5 text-left transition-colors ${FOCUS} ${place >= 0 ? `border-transparent ${color.dark ? 'text-black' : 'text-white'}` : 'border-border bg-background text-fg'}`}
                    >
                      <span className="w-12 shrink-0 text-sm font-semibold">{place >= 0 ? placeName(place, n) : '·'}</span>
                      <span className="min-w-0 flex-1 truncate text-base font-medium">{p.name}</span>
                      {place >= 0 && <span className="font-mono text-base font-semibold">{signed(points[place])}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
            <div role="group" aria-label="Nhân điểm ván này" className="mt-3 flex flex-wrap gap-1.5">
              {[1, 2, 3, 4].map((t) => <Chip key={t} on={times === t} onClick={() => setTimes(t)}>{t === 1 ? 'Thường' : `×${t}`}</Chip>)}
            </div>
            <p role="status" className="mt-3 text-xs text-fg/70">{board.zeroSum && off !== 0 ? `Các mức điểm đang cộng lại bằng ${signed(off)}, chưa bằng 0. ` : ''}Đổi mức điểm từng hạng trong Cài đặt.</p>
          </>
        ) : (
          <>
            <ul className="space-y-2">
              {board.players.map((p, i) => (
                <li key={p.id}>
                  <ScoreInput id={`score-${p.id}`} name={p.name} value={typed[p.id] ?? ''} onChange={(v) => setTyped((t) => ({ ...t, [p.id]: v }))} autoFocus={i === 0} last={i === n - 1} placeholder={entry.ok && entry.filled === p.id ? signed(entry.scores[p.id]) : '0'} />
                </li>
              ))}
            </ul>
            <p role="status" className="mt-3 min-h-[1.25rem] text-xs text-fg/70">
              {entry.ok ? (entry.filled ? 'Người để trống được tự tính cho tổng bằng 0' : '') : entry.error}
            </p>
          </>
        )}
        <div className="mt-3 flex gap-2">
          {round && <button type="button" onClick={onDelete} className={`${SECONDARY} text-red-400 [[data-theme=light]_&]:text-red-700`}>Xóa ván</button>}
          <button type="submit" disabled={byRank ? !ranked : !entry.ok} className={`flex-1 ${PRIMARY}`}>Lưu</button>
        </div>
      </form>
    </Sheet>
  )
}
