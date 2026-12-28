'use client'
import { useState } from 'react'
import { FIELD, FOCUS, PRIMARY, SECONDARY, Sheet } from '@/components/tool-ui'
import { readEntry, signed, type Round, type ScoreBoard } from '@/lib/score-board'

/** Points of one round, new or being corrected. */
export function RoundSheet({ board, round, number, onSave, onDelete, onClose }: {
  board: ScoreBoard
  round: Round | null
  number: number
  onSave: (scores: Record<string, number>) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(board.players.map((p) => [p.id, round?.scores[p.id] !== undefined ? String(round.scores[p.id]) : ''])))
  const entry = readEntry(board, typed)
  const set = (id: string, v: string) => setTyped((t) => ({ ...t, [id]: v }))
  // Number pads on phones have no minus key.
  const flip = (id: string) => set(id, typed[id]?.startsWith('-') ? typed[id].slice(1) : `-${typed[id] ?? ''}`)

  return (
    <Sheet title={`${round ? 'Sửa ván' : 'Ván'} ${number}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (entry.ok) onSave(entry.scores) }}>
        <ul className="space-y-2">
          {board.players.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2">
              <label htmlFor={`score-${p.id}`} className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{p.name}</label>
              <button type="button" onClick={() => flip(p.id)} aria-label={`Đổi dấu điểm của ${p.name}`} className={`h-11 w-11 shrink-0 rounded-xl border border-border bg-background font-mono text-base text-fg/80 hover:border-accent/50 ${FOCUS}`}>±</button>
              <input
                id={`score-${p.id}`}
                autoFocus={i === 0}
                value={typed[p.id] ?? ''}
                onChange={(e) => set(p.id, e.target.value.replace(/[^\d+\-−]/g, '').slice(0, 7))}
                inputMode="numeric"
                enterKeyHint={i === board.players.length - 1 ? 'done' : 'next'}
                autoComplete="off"
                placeholder={entry.ok && entry.filled === p.id ? signed(entry.scores[p.id]) : '0'}
                className={`!w-24 text-right font-mono ${FIELD}`}
              />
            </li>
          ))}
        </ul>
        <p role="status" className="mt-3 min-h-[1.25rem] text-xs text-fg/70">
          {entry.ok ? (entry.filled ? 'Người để trống được tự tính cho tổng bằng 0' : '') : entry.error}
        </p>
        <div className="mt-2 flex gap-2">
          {round && <button type="button" onClick={onDelete} className={`${SECONDARY} text-red-400 [[data-theme=light]_&]:text-red-700`}>Xóa ván</button>}
          <button type="submit" disabled={!entry.ok} className={`flex-1 ${PRIMARY}`}>Lưu</button>
        </div>
      </form>
    </Sheet>
  )
}
