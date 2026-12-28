'use client'
import { useState } from 'react'
import { ScoreChart } from '@/components/score-board/chart'
import { ShareResult } from '@/components/score-board/share'
import { FOCUS, PRIMARY, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { boardText, payments, plain, playerStats, roundNumbers, signed, standings, type ScoreBoard } from '@/lib/score-board'
import { saveFile } from '@/lib/save-file'
import { scoreImage } from '@/lib/score-image'
import { formatMoney } from '@/lib/split-bill'

const tone = (n: number) => (n > 0 ? 'text-emerald-400 [[data-theme=light]_&]:text-emerald-700' : n < 0 ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-fg/60')

/** Ranking, who pays whom, and every round in a table. Without `onWrite` it is somebody else's result, only to look at. */
export function Rounds({ board, skipped = 0, link, onWrite, onHistory }: {
  board: ScoreBoard
  /** Rounds that a shared link had to add up into one line. */
  skipped?: number
  link?: string
  onWrite?: (id: string) => void
  onHistory?: () => void
}) {
  const { copied, copy } = useCopyToClipboard()
  const [image, setImage] = useState<'idle' | 'busy' | 'failed'>('idle')
  const share = async () => {
    setImage('busy')
    try {
      const file = await scoreImage(board, new Date(), skipped)
      if (file) await saveFile(file)
      setImage(file ? 'idle' : 'failed')
    } catch { setImage('failed') }
  }
  const rows = standings(board)
  const numbers = roundNumbers(board)
  const count = numbers.size + skipped
  const rounds = board.rounds.filter((r) => !r.tap)
  const taps = board.rounds.filter((r) => r.tap)
  const started = board.rounds.length > 0
  const pay = board.pointValue > 0 && started ? payments(board) : undefined
  const nameOf = (id: string) => board.players.find((p) => p.id === id)?.name ?? '?'
  const byHand = (id: string) => taps.reduce((sum, r) => sum + (r.scores[id] ?? 0), 0)

  return (
    <div className="space-y-4">
      <Panel title={count ? `Sau ${count} ván` : 'Xếp hạng'} aside={started && <ShareResult board={board} skipped={skipped} link={link} className={`-mr-2 flex items-center gap-1.5 ${QUIET}`} />}>
        <ol className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.player.id} className="flex items-center gap-3 py-2.5">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-sm ${r.rank === 1 && started ? 'bg-accent font-semibold text-white' : 'border border-border text-fg/70'}`}>{started ? r.rank : '·'}</span>
              <span className="min-w-0 flex-1 truncate text-base font-medium text-fg">{r.player.name}{!!r.player.wins && <span className="ml-2 whitespace-nowrap font-mono text-xs font-normal text-fg/70">🏆 {r.player.wins} trận</span>}</span>
              {r.last !== null && <span className={`font-mono text-xs ${tone(board.lowWins ? -r.last : r.last)}`}>{signed(r.last)}</span>}
              <span className="min-w-[3.5rem] text-right font-mono text-2xl font-semibold tabular-nums text-fg">{plain(r.total)}</span>
            </li>
          ))}
        </ol>
        {onWrite && <button type="button" onClick={() => onWrite('new')} className={`mt-3 w-full ${PRIMARY}`}>Ghi ván {count + 1}</button>}
      </Panel>

      {pay !== undefined && (
        <Panel title="Thanh toán">
          {pay === null ? <p className="text-sm text-fg/70">Tổng điểm chưa bằng 0 nên chưa quy ra tiền được.</p>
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

      <ScoreChart key={board.id} board={board} skipped={skipped} />

      {rounds.length > 2 && (
        <Panel title="Thống kê">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-xs text-fg/70">
                <th scope="col" className="py-1.5 pr-2 text-left font-normal">Người chơi</th>
                <th scope="col" className="px-2 py-1.5 text-right font-normal">Nhất ván</th>
                <th scope="col" className="px-2 py-1.5 text-right font-normal">Cao nhất</th>
                <th scope="col" className="py-1.5 pl-2 text-right font-normal">Thấp nhất</th>
              </tr>
            </thead>
            <tbody>
              {playerStats(board).map((s) => (
                <tr key={s.player.id} className="border-t border-border">
                  <th scope="row" className="max-w-0 truncate py-2.5 pr-2 text-left font-medium text-fg" style={{ width: '34%' }}>{s.player.name}</th>
                  <td className="px-2 text-right font-mono tabular-nums text-fg">{s.firsts}</td>
                  <td className="px-2 text-right font-mono tabular-nums text-fg">{signed(s.best)}</td>
                  <td className="pl-2 text-right font-mono tabular-nums text-fg">{signed(s.worst)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {started && (
        <Panel title="Từng ván" aside={onWrite && rounds.length > 0 && <span className="text-xs text-fg/60">Bấm để sửa</span>}>
          <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5" tabIndex={0} role="region" aria-label="Điểm từng ván">
            <table className="w-full border-collapse font-mono text-sm">
              <thead>
                <tr className="text-xs text-fg/70">
                  <th scope="col" className="sticky left-0 bg-surface py-2 pr-3 text-left font-normal">Ván</th>
                  {board.players.map((p) => <th key={p.id} scope="col" className="max-w-[6rem] truncate px-2 py-2 text-right font-sans font-medium">{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {rounds.map((r) => (
                  <tr key={r.id} onClick={() => onWrite?.(r.id)} className={`border-t border-border ${onWrite ? 'cursor-pointer hover:bg-overlay/[0.04]' : ''}`}>
                    <th scope="row" className="sticky left-0 bg-surface pr-3 text-left font-normal">
                      {onWrite ? <button type="button" aria-label={`Sửa ván ${numbers.get(r.id)}`} className={`min-h-[44px] min-w-[32px] rounded text-left text-fg/70 underline decoration-fg/30 underline-offset-4 ${FOCUS}`}>{numbers.get(r.id)}</button> : <span className="flex min-h-[40px] items-center text-fg/70">{(numbers.get(r.id) ?? 0) + skipped}</span>}
                    </th>
                    {board.players.map((p) => <td key={p.id} className={`px-2 text-right tabular-nums ${r.scores[p.id] === undefined ? 'text-fg/60' : tone(board.lowWins ? -r.scores[p.id] : r.scores[p.id])}`}>{r.scores[p.id] === undefined ? '·' : signed(r.scores[p.id])}</td>)}
                  </tr>
                )).reverse()}
                {taps.length > 0 && (
                  <tr onClick={onHistory} className={`border-t border-border ${onHistory ? 'cursor-pointer hover:bg-overlay/[0.04]' : ''}`}>
                    <th scope="row" className="sticky left-0 bg-surface pr-3 text-left font-normal">
                      {onHistory ? <button type="button" aria-label="Điểm cộng trừ ở Bộ đếm, xem lịch sử" className={`min-h-[44px] rounded text-left font-sans text-xs text-fg/70 underline decoration-fg/30 underline-offset-4 ${FOCUS}`}>Đếm</button> : <span className="flex min-h-[40px] items-center font-sans text-xs text-fg/70">{skipped ? 'Trước đó' : 'Đếm'}</span>}
                    </th>
                    {board.players.map((p) => <td key={p.id} className={`px-2 text-right tabular-nums ${tone(board.lowWins ? -byHand(p.id) : byHand(p.id))}`}>{signed(byHand(p.id))}</td>)}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {started && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={image === 'busy'} onClick={() => void share()} className={SECONDARY}>{image === 'busy' ? 'Đang tạo ảnh…' : 'Ảnh kết quả'}</button>
          <button type="button" onClick={() => void copy(boardText(board, formatMoney, skipped))} className={SECONDARY}>{copied ? 'Đã copy' : 'Copy kết quả'}</button>
          {image === 'failed' && <p role="alert" className="text-sm text-red-400 [[data-theme=light]_&]:text-red-700">Không tạo được ảnh, thử lại nhé.</p>}
        </div>
      )}
    </div>
  )
}
