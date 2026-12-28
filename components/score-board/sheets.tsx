'use client'
import { useState } from 'react'
import { FIELD, FOCUS, Field, PRIMARY, SECONDARY, Sheet } from '@/components/tool-ui'
import { MAX_BOARDS, MAX_PLAYERS, MAX_SCORE, PLAYER_COLORS, collect, emptyBoard, newId, roundNumbers, signed, standings, totalOf, type ScoreBoard, type ScorePlayer, type ScoreStore } from '@/lib/score-board'

const QUICK = [5, 10, 20, 50]
const DANGER = 'text-red-400 [[data-theme=light]_&]:text-red-700'

/** Any number of points at once, for one player or between them and everybody else. */
export function AmountSheet({ board, player, onSave, onClose }: { board: ScoreBoard; player: ScorePlayer; onSave: (scores: Record<string, number>, tap: boolean) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const n = Math.min(MAX_SCORE, Number(text) || 0)
  const others = board.players.length - 1
  return (
    <Sheet title={`${player.name}: ${signed(totalOf(board, player.id)).replace('+', '')} điểm`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (n) onSave({ [player.id]: n }, true) }} className="space-y-3">
        <input autoFocus value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" enterKeyHint="done" autoComplete="off" placeholder="Số điểm" aria-label="Số điểm" className={`text-center font-mono ${FIELD}`} />
        <div className="grid grid-cols-4 gap-2">
          {QUICK.map((q) => <button key={q} type="button" onClick={() => setText(String(q))} className={`!px-0 font-mono ${SECONDARY}`}>{q}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={!n} onClick={() => onSave({ [player.id]: -n }, true)} className={SECONDARY}>− Trừ {n || ''}</button>
          <button type="submit" disabled={!n} className={PRIMARY}>+ Cộng {n || ''}</button>
        </div>
        <div className="border-t border-border pt-3">
          <p className="mb-2 text-xs text-fg/70">Tính với {others} người còn lại</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!n} onClick={() => onSave(collect(board, player.id, -n), false)} className={SECONDARY}>Chung mỗi người {n || ''}</button>
            <button type="button" disabled={!n} onClick={() => onSave(collect(board, player.id, n), false)} className={SECONDARY}>Ăn mỗi người {n || ''}</button>
          </div>
          {n > 0 && <p className="mt-2 text-xs text-fg/60">Ăn: {player.name} +{n * others}, mỗi người khác −{n}. Chung thì ngược lại.</p>}
        </div>
      </form>
    </Sheet>
  )
}

export function PlayerSheet({ player, onSave, onReset, onRemove, onClose }: { player: ScorePlayer; onSave: (p: ScorePlayer) => void; onReset: () => void; onRemove: () => void; onClose: () => void }) {
  const [name, setName] = useState(player.name)
  const [color, setColor] = useState(player.color)
  return (
    <Sheet title="Sửa người chơi" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave({ ...player, name: name.trim() || player.name, color }) }} className="space-y-4">
        <Field label="Tên"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} enterKeyHint="done" className={FIELD} /></Field>
        <div role="group" aria-label="Màu ô" className="grid grid-cols-6 gap-2">
          {PLAYER_COLORS.map((c, i) => (
            <button key={c.bg} type="button" onClick={() => setColor(i)} aria-label={`Màu ${i + 1}`} aria-pressed={color === i} style={{ backgroundColor: c.bg }} className={`h-11 rounded-xl text-base font-bold ${c.dark ? 'text-black' : 'text-white'} ${FOCUS}`}>{color === i ? '✓' : ''}</button>
          ))}
        </div>
        <button type="submit" className={`w-full ${PRIMARY}`}>Lưu</button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onReset} className={SECONDARY}>Đưa điểm về 0</button>
          <button type="button" onClick={onRemove} className={`${SECONDARY} ${DANGER}`}>Bỏ khỏi bàn</button>
        </div>
      </form>
    </Sheet>
  )
}

export function AddPlayersSheet({ board, onAdd, onClose }: { board: ScoreBoard; onAdd: (names: string) => void; onClose: () => void }) {
  const [names, setNames] = useState('')
  return (
    <Sheet title="Thêm người" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (names.trim()) onAdd(names) }} className="flex gap-2">
        <input autoFocus value={names} onChange={(e) => setNames(e.target.value)} placeholder="Tên, cách nhau bằng dấu phẩy" aria-label="Tên người mới" className={FIELD} />
        <button type="submit" disabled={!names.trim()} className={PRIMARY}>Thêm</button>
      </form>
      <p className="mt-2 text-xs text-fg/60">Đang có {board.players.length} người, tối đa {MAX_PLAYERS}.</p>
    </Sheet>
  )
}

export function HistorySheet({ board, onRemove, onClose }: { board: ScoreBoard; onRemove: (id: string) => void; onClose: () => void }) {
  const numbers = roundNumbers(board)
  const entries = board.rounds.slice(-200).reverse()
  return (
    <Sheet title="Lịch sử" onClose={onClose}>
      {entries.length === 0 ? <p className="text-sm text-fg/70">Chưa có gì.</p> : (
        <ol className="divide-y divide-border">
          {entries.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-1.5">
              <span className="w-12 shrink-0 font-mono text-xs text-fg/60">{r.at ? new Date(r.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
              <p className="min-w-0 flex-1 break-words text-sm text-fg">
                {numbers.has(r.id) && <span className="text-fg/60">Ván {numbers.get(r.id)}: </span>}
                {board.players.filter((p) => r.scores[p.id] !== undefined).map((p, i) => <span key={p.id}>{i > 0 && ', '}{p.name} <span className="font-mono font-medium">{signed(r.scores[p.id])}</span></span>)}
              </p>
              <button type="button" onClick={() => onRemove(r.id)} aria-label={`Xóa dòng ${numbers.has(r.id) ? `ván ${numbers.get(r.id)}` : 'này'}`} className={`h-11 w-11 shrink-0 rounded-lg text-sm text-fg/60 hover:text-fg ${FOCUS}`}>✕</button>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  )
}

/** Tables: switch, rename, start another with the same people. */
export function BoardsSheet({ store, onChange, onClose }: { store: ScoreStore; onChange: (s: ScoreStore) => void; onClose: () => void }) {
  const current = store.boards.find((b) => b.id === store.current) ?? store.boards[0]
  const [name, setName] = useState(current.name)
  const add = (withPlayers: boolean) => {
    let n = store.boards.length + 1
    while (store.boards.some((b) => b.name === `Bàn ${n}`)) n++
    const fresh: ScoreBoard = withPlayers ? { ...current, id: newId(), name: `Bàn ${n}`, rounds: [], players: current.players.map((p) => ({ ...p, wins: undefined })) } : emptyBoard(`Bàn ${n}`)
    onChange({ ...store, boards: [...store.boards, fresh], current: fresh.id })
    onClose()
  }
  const remove = (b: ScoreBoard) => {
    if (b.rounds.length > 0 && !window.confirm(`Xóa ${b.name} và toàn bộ điểm của bàn này?`)) return
    const boards = store.boards.filter((x) => x.id !== b.id)
    onChange({ ...store, boards, current: b.id === store.current ? boards[0].id : store.current })
    if (b.id === store.current) onClose()
  }
  return (
    <Sheet title="Các bàn" onClose={onClose}>
      <Field label="Tên bàn đang chơi">
        <input value={name} maxLength={24} onChange={(e) => { setName(e.target.value); if (e.target.value.trim()) onChange({ ...store, boards: store.boards.map((b) => (b.id === current.id ? { ...b, name: e.target.value.trim() } : b)) }) }} className={FIELD} />
      </Field>
      <ul className="my-4 space-y-2">
        {store.boards.map((b) => {
          const top = b.rounds.length > 0 ? standings(b)[0] : null
          return (
            <li key={b.id} className={`flex items-center rounded-xl border ${b.id === store.current ? 'border-accent bg-accent/10' : 'border-border'}`}>
              <button type="button" aria-current={b.id === store.current} onClick={() => { onChange({ ...store, current: b.id }); onClose() }} className={`min-h-[52px] min-w-0 flex-1 rounded-xl px-3.5 text-left ${FOCUS}`}>
                <span className="block truncate text-sm font-medium text-fg">{b.name}</span>
                <span className="block truncate text-xs text-fg/60">{b.players.length === 0 ? 'Chưa có ai' : top ? `${top.player.name} dẫn đầu, ${b.players.length} người` : b.players.map((p) => p.name).join(', ')}</span>
              </button>
              {store.boards.length > 1 && <button type="button" onClick={() => remove(b)} aria-label={`Xóa ${b.name}`} className={`h-11 w-11 shrink-0 rounded-lg text-sm text-fg/60 hover:text-fg ${FOCUS}`}>✕</button>}
            </li>
          )
        })}
      </ul>
      {store.boards.length < MAX_BOARDS && (
        <div className="flex flex-wrap gap-2">
          {current.players.length > 0 && <button type="button" onClick={() => add(true)} className={PRIMARY}>Bàn mới, cùng người chơi</button>}
          <button type="button" onClick={() => add(false)} className={SECONDARY}>Bàn mới, trống</button>
        </div>
      )}
    </Sheet>
  )
}
