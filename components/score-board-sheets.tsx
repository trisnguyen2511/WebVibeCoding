'use client'
import { useState } from 'react'
import { Chip, FIELD, Field, FOCUS, PRIMARY, SECONDARY, Sheet } from '@/components/tool-ui'
import { MAX_SCORE, addPlayers, readEntry, removePlayer, signed, type Round, type ScoreBoard } from '@/lib/score-board'
import { parseMoney } from '@/lib/split-bill'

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

export function SettingsSheet({ board, onChange, onClose }: { board: ScoreBoard; onChange: (b: ScoreBoard) => void; onClose: () => void }) {
  const [adding, setAdding] = useState('')
  const [money, setMoney] = useState(board.pointValue ? String(board.pointValue) : '')
  const [target, setTarget] = useState(board.target ? String(board.target) : '')
  const add = () => { if (adding.trim()) { onChange(addPlayers(board, adding)); setAdding('') } }
  const pointValue = parseMoney(money)

  return (
    <Sheet title="Tùy chỉnh" onClose={onClose}>
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Chip on={!board.lowWins} onClick={() => onChange({ ...board, lowWins: false })}>Cao điểm thắng</Chip>
          <Chip on={board.lowWins} onClick={() => onChange({ ...board, lowWins: true })}>Thấp điểm thắng</Chip>
          <Chip on={board.zeroSum} onClick={() => onChange({ ...board, zeroSum: !board.zeroSum })}>Tổng mỗi ván bằng 0</Chip>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kết thúc khi đạt">
            <input value={target} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 5); setTarget(v); onChange({ ...board, target: Math.min(MAX_SCORE, Number(v)) }) }} inputMode="numeric" placeholder="Không giới hạn" className={`font-mono ${FIELD}`} />
          </Field>
          <Field label="Một điểm là" hint={money && pointValue === null ? 'Ví dụ 5k hoặc 5000' : undefined}>
            <input value={money} onChange={(e) => { setMoney(e.target.value); onChange({ ...board, pointValue: Math.min(100_000_000, parseMoney(e.target.value) ?? 0) }) }} placeholder="Chơi vui, 0đ" autoCapitalize="none" className={`font-mono ${FIELD}`} />
          </Field>
        </div>
        <div>
          <p className="mb-2 text-xs text-fg/70">Người chơi</p>
          <ul className="space-y-2">
            {board.players.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <input defaultValue={p.name} aria-label={`Tên của ${p.name}`} maxLength={24} onBlur={(e) => { const name = e.target.value.trim(); if (name) onChange({ ...board, players: board.players.map((x) => (x.id === p.id ? { ...x, name } : x)) }); else e.target.value = p.name }} className={FIELD} />
                <button type="button" aria-label={`Bỏ ${p.name}`} onClick={() => { if (!board.rounds.some((r) => r.scores[p.id]) || window.confirm(`Bỏ ${p.name} và toàn bộ điểm của người này?`)) onChange(removePlayer(board, p.id)) }} className={`h-11 w-11 shrink-0 rounded-xl text-sm text-fg/60 hover:text-fg ${FOCUS}`}>✕</button>
              </li>
            ))}
          </ul>
          <form onSubmit={(e) => { e.preventDefault(); add() }} className="mt-2 flex gap-2">
            <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Thêm người" aria-label="Thêm người" className={FIELD} />
            <button type="submit" disabled={!adding.trim()} className={SECONDARY}>Thêm</button>
          </form>
        </div>
      </div>
    </Sheet>
  )
}
