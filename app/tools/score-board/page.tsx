'use client'
import { useEffect, useState } from 'react'
import { RoundSheet, SettingsSheet } from '@/components/score-board-sheets'
import { FIELD, FOCUS, PRIMARY, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { MAX_ROUNDS, MIN_PLAYERS, SCORES_KEY, addPlayers, boardText, emptyBoard, newId, payments, sanitizeBoard, signed, standings, winners, type ScoreBoard } from '@/lib/score-board'
import { formatMoney } from '@/lib/split-bill'
import { useWakeLock } from '@/lib/use-wake-lock'

const plain = (n: number) => (n < 0 ? `−${-n}` : String(n))
const tone = (n: number) => (n > 0 ? 'text-emerald-400 [[data-theme=light]_&]:text-emerald-700' : n < 0 ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-fg/60')

export default function ScoreBoardPage() {
  const [board, setBoard] = useState<ScoreBoard | null>(null)
  const [names, setNames] = useState('')
  /** Round being written: its id, 'new', or null when the sheet is closed. */
  const [editing, setEditing] = useState<string | null>(null)
  const [settings, setSettings] = useState(false)
  const { copied, copy } = useCopyToClipboard()

  useEffect(() => {
    try { setBoard(sanitizeBoard(JSON.parse(localStorage.getItem(SCORES_KEY) ?? 'null'))) } catch { setBoard(emptyBoard()) }
  }, [])
  useEffect(() => {
    if (board) try { localStorage.setItem(SCORES_KEY, JSON.stringify(board)) } catch { /* storage full or blocked */ }
  }, [board])

  const playing = !!board && board.players.length >= MIN_PLAYERS
  useWakeLock(playing && board.rounds.length > 0)

  if (!board) return <ToolShell name="Ghi Điểm" icon="🏆" description="Tính điểm các ván bài"><div className="h-64 rounded-2xl border border-border bg-surface motion-safe:animate-pulse" aria-label="Đang tải" /></ToolShell>

  const add = () => { if (names.trim()) { setBoard(addPlayers(board, names)); setNames('') } }
  const rows = standings(board)
  const won = winners(board)
  const pay = board.pointValue > 0 && board.rounds.length > 0 ? payments(board) : undefined
  const nameOf = (id: string) => board.players.find((p) => p.id === id)?.name ?? '?'
  const round = board.rounds.find((r) => r.id === editing) ?? null

  function save(scores: Record<string, number>) {
    setBoard((b) => b && { ...b, rounds: editing === 'new' ? [...b.rounds, { id: newId(), scores }] : b.rounds.map((r) => (r.id === editing ? { ...r, scores } : r)) })
    setEditing(null)
  }

  return (
    <ToolShell name="Ghi Điểm" icon="🏆" description="Tính điểm các ván bài, quy ra tiền">
      <div className="mx-auto max-w-2xl space-y-4">
        {!playing ? (
          <Panel title="Ai đang chơi?">
            <form onSubmit={(e) => { e.preventDefault(); add() }} className="flex gap-2">
              <input
                value={names}
                onChange={(e) => setNames(e.target.value)}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text')
                  if (!text.trim().includes('\n')) return
                  e.preventDefault()
                  setBoard(addPlayers(board, text))
                }}
                placeholder="An, Bình, Chi, Dũng"
                aria-label="Tên người chơi, cách nhau bằng dấu phẩy"
                className={FIELD}
              />
              <button type="submit" disabled={!names.trim()} className={PRIMARY}>Thêm</button>
            </form>
            {board.players.length > 0 && <p className="mt-3 text-sm text-fg/80">Đã có {board.players.map((p) => p.name).join(', ')}. Thêm ít nhất một người nữa.</p>}
          </Panel>
        ) : (
          <>
            {won.length > 0 && (
              <p role="status" className="rounded-2xl border border-accent/50 bg-accent/15 px-4 py-3 text-center font-display text-lg font-semibold text-fg">🏆 {won.map((p) => p.name).join(', ')} thắng!</p>
            )}
            <Panel title={board.rounds.length ? `Sau ${board.rounds.length} ván` : 'Sẵn sàng'} aside={<button type="button" onClick={() => setSettings(true)} className={`-mr-2 ${QUIET}`}>Tùy chỉnh</button>}>
              <ol className="divide-y divide-border">
                {rows.map((r) => (
                  <li key={r.player.id} className="flex items-center gap-3 py-2.5">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-sm ${r.rank === 1 && board.rounds.length ? 'bg-accent font-semibold text-white' : 'border border-border text-fg/70'}`}>{board.rounds.length ? r.rank : '·'}</span>
                    <span className="min-w-0 flex-1 truncate text-base font-medium text-fg">{r.player.name}</span>
                    {r.last !== null && <span className={`font-mono text-xs ${tone(board.lowWins ? -r.last : r.last)}`}>{signed(r.last)}</span>}
                    <span className="min-w-[3.5rem] text-right font-mono text-2xl font-semibold tabular-nums text-fg">{plain(r.total)}</span>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={() => setEditing('new')} disabled={board.rounds.length >= MAX_ROUNDS} className={`mt-3 w-full ${PRIMARY}`}>Ghi ván {board.rounds.length + 1}</button>
            </Panel>

            {pay !== undefined && (
              <Panel title="Thanh toán">
                {pay === null ? <p className="text-sm text-fg/70">Tổng điểm chưa bằng 0 nên chưa quy ra tiền được. Bật “Tổng mỗi ván bằng 0” trong Tùy chỉnh.</p>
                  : pay.length === 0 ? <p className="text-sm text-fg/70">Đang hòa, không ai nợ ai.</p>
                    : (
                      <ul className="divide-y divide-border">
                        {pay.map((t) => (
                          <li key={`${t.from}-${t.to}`} className="flex items-baseline justify-between gap-3 py-2 text-sm text-fg">
                            <span className="min-w-0 break-words">{nameOf(t.from)} → {nameOf(t.to)}</span>
                            <span className="shrink-0 font-mono font-semibold">{formatMoney(t.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
              </Panel>
            )}

            {board.rounds.length > 0 && (
              <Panel title="Từng ván" aside={<span className="text-xs text-fg/60">Bấm để sửa</span>}>
                <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5" tabIndex={0} role="region" aria-label="Điểm từng ván">
                  <table className="w-full border-collapse font-mono text-sm">
                    <thead>
                      <tr className="text-xs text-fg/70">
                        <th scope="col" className="sticky left-0 bg-surface py-2 pr-3 text-left font-normal">Ván</th>
                        {board.players.map((p) => <th key={p.id} scope="col" className="max-w-[6rem] truncate px-2 py-2 text-right font-sans font-medium">{p.name}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {board.rounds.map((r, i) => (
                        <tr key={r.id} onClick={() => setEditing(r.id)} className="cursor-pointer border-t border-border hover:bg-overlay/[0.04]">
                          <th scope="row" className="sticky left-0 bg-surface pr-3 text-left font-normal">
                            <button type="button" aria-label={`Sửa ván ${i + 1}`} className={`min-h-[44px] min-w-[32px] rounded text-left text-fg/70 underline decoration-fg/30 underline-offset-4 ${FOCUS}`}>{i + 1}</button>
                          </th>
                          {board.players.map((p) => <td key={p.id} className={`px-2 text-right tabular-nums ${r.scores[p.id] === undefined ? 'text-fg/60' : tone(board.lowWins ? -r.scores[p.id] : r.scores[p.id])}`}>{r.scores[p.id] === undefined ? '·' : signed(r.scores[p.id])}</td>)}
                        </tr>
                      )).reverse()}
                    </tbody>
                  </table>
                </div>
              </Panel>
            )}

            <div className="flex flex-wrap gap-2">
              {board.rounds.length > 0 && <button type="button" onClick={() => void copy(boardText(board, formatMoney))} className={SECONDARY}>{copied ? 'Đã copy' : 'Copy kết quả'}</button>}
              {board.rounds.length > 0 && <button type="button" onClick={() => { if (window.confirm('Xóa hết điểm và chơi lại từ đầu với những người này?')) setBoard({ ...board, rounds: [] }) }} className={SECONDARY}>Chơi lại từ 0</button>}
            </div>
          </>
        )}
      </div>
      {editing && <RoundSheet key={editing} board={board} round={round} number={round ? board.rounds.indexOf(round) + 1 : board.rounds.length + 1} onSave={save} onDelete={() => { setBoard({ ...board, rounds: board.rounds.filter((r) => r.id !== editing) }); setEditing(null) }} onClose={() => setEditing(null)} />}
      {settings && <SettingsSheet board={board} onChange={setBoard} onClose={() => setSettings(false)} />}
    </ToolShell>
  )
}
