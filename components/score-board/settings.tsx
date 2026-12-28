'use client'
import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Chip, FIELD, FOCUS, Field, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { ScoreInput } from '@/components/score-board/round-sheet'
import { MAX_PLAYERS, MAX_SCORE, MAX_STEP, PLAYER_COLORS, movePlayer, RANK_STYLES, placeName, rankPoints, stylePoints, type ScoreBoard } from '@/lib/score-board'
import { parseMoney } from '@/lib/split-bill'

const STEPS = [1, 5, 10]

/** Points for each finishing place. Keyed by the number of players, whose usual points it starts from. */
function PlacePoints({ board, onChange }: { board: ScoreBoard; onChange: (b: ScoreBoard) => void }) {
  const [typed, setTyped] = useState(() => rankPoints(board).map(String))
  const set = (i: number, v: string) => {
    const next = typed.map((t, j) => (j === i ? v : t))
    setTyped(next)
    const values = next.map((t) => (/^[-+]?\d+$/.test(t) ? Math.max(-MAX_SCORE, Math.min(MAX_SCORE, Number(t))) || 0 : 0))
    onChange({ ...board, rankPoints: values })
  }
  const now = rankPoints(board)
  const sum = now.reduce((a, b) => a + b, 0)
  const styles = RANK_STYLES.map(([id, label]) => ({ id, label, points: stylePoints(id, typed.length, board.lowWins) }))
  return (
    <Panel title="Điểm theo thứ hạng" aside={<span className="text-xs text-fg/60">Tổng {sum < 0 ? `−${-sum}` : sum}</span>}>
      {/* With two people the styles are all the same */}
      {typed.length > 2 && (
        <div role="group" aria-label="Kiểu tính sẵn" className="mb-4 flex flex-wrap gap-1.5">
          {styles.map((s) => <Chip key={s.id} on={s.points.join() === now.join()} onClick={() => { setTyped(s.points.map(String)); onChange({ ...board, rankPoints: s.points }) }}>{s.label}</Chip>)}
        </div>
      )}
      <ul className="space-y-2">
        {typed.map((v, i) => <li key={i}><ScoreInput id={`place-${i}`} name={placeName(i, typed.length)} value={v} onChange={(x) => set(i, x)} last={i === typed.length - 1} /></li>)}
      </ul>
    </Panel>
  )
}

/** Rules of one table. Keyed by the board, so the fields start from its own values. */
export function BoardSettings({ board, onChange, onAdd, onEdit }: { board: ScoreBoard; onChange: (b: ScoreBoard) => void; onAdd: () => void; onEdit: (id: string) => void }) {
  const [money, setMoney] = useState(board.pointValue ? String(board.pointValue) : '')
  const [target, setTarget] = useState(board.target ? String(board.target) : '')
  const [step, setStep] = useState(STEPS.includes(board.step) ? '' : String(board.step))
  const MOVE = `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-fg/70 hover:text-fg disabled:opacity-30 ${FOCUS}`
  const digits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max)

  return (
    <div className="space-y-4">
      <Panel title="Mỗi lần bấm + hoặc −">
        <div className="flex flex-wrap items-center gap-2">
          {STEPS.map((n) => <Chip key={n} on={board.step === n} onClick={() => { setStep(''); onChange({ ...board, step: n }) }}>{n} điểm</Chip>)}
          <input
            value={step}
            onChange={(e) => { const v = digits(e.target.value, 4); setStep(v); onChange({ ...board, step: Math.min(MAX_STEP, Number(v)) || 1 }) }}
            inputMode="numeric"
            placeholder="Số khác"
            aria-label="Số điểm khác cho mỗi lần bấm"
            className={`!w-28 font-mono ${FIELD}`}
          />
        </div>
      </Panel>

      <Panel title="Chỗ ngồi" aside={board.players.length < MAX_PLAYERS && <button type="button" onClick={onAdd} className={`-mr-2 ${QUIET}`}>Thêm người</button>}>
        {board.players.length === 0 ? <p className="text-sm text-fg/70">Chưa có ai.</p> : (
          <ul className="divide-y divide-border">
            {board.players.map((p, i) => (
              <li key={p.id} className="flex items-center gap-1 py-1">
                <button type="button" onClick={() => onEdit(p.id)} aria-label={`${p.name}, sửa tên và màu`} className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-3 rounded-xl text-left text-sm font-medium text-fg ${FOCUS}`}>
                  <span className="h-5 w-5 shrink-0 rounded-full" style={{ backgroundColor: PLAYER_COLORS[p.color]?.bg }} aria-hidden="true" />
                  <span className="truncate">{p.name}</span>
                </button>
                <button type="button" disabled={i === 0} onClick={() => onChange(movePlayer(board, p.id, -1))} aria-label={`Đưa ${p.name} lên`} className={MOVE}><ArrowUp size={18} aria-hidden="true" /></button>
                <button type="button" disabled={i === board.players.length - 1} onClick={() => onChange(movePlayer(board, p.id, 1))} aria-label={`Đưa ${p.name} xuống`} className={MOVE}><ArrowDown size={18} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-fg/60">Thứ tự này dùng cho Bộ đếm và lượt ở Hẹn giờ. Ở Bộ đếm, kéo ô này thả lên ô kia cũng đổi chỗ.</p>
        {board.players.length === 2 && <div className="mt-3"><Chip on={board.flip} onClick={() => onChange({ ...board, flip: !board.flip })}>Ngồi đối diện: xoay ô phía trên</Chip></div>}
      </Panel>

      <Panel title="Luật tính điểm">
        <div className="flex flex-wrap gap-2">
          <Chip on={!board.lowWins} onClick={() => onChange({ ...board, lowWins: false })}>Cao điểm thắng</Chip>
          <Chip on={board.lowWins} onClick={() => onChange({ ...board, lowWins: true })}>Thấp điểm thắng</Chip>
          <Chip on={board.zeroSum} onClick={() => onChange({ ...board, zeroSum: !board.zeroSum })}>Tổng luôn bằng 0</Chip>
        </div>
        <p className="mt-2 text-xs text-fg/60">Tổng luôn bằng 0: khi ghi ván, người để trống được tự tính; ở Bộ đếm, ô Tổng báo khi còn lệch.</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label="Kết thúc khi đạt">
            <input value={target} onChange={(e) => { const v = digits(e.target.value, 5); setTarget(v); onChange({ ...board, target: Math.min(MAX_SCORE, Number(v)) }) }} inputMode="numeric" placeholder="Không có" className={`font-mono ${FIELD}`} />
          </Field>
          <Field label="Một điểm là" hint={money && parseMoney(money) === null ? 'Ví dụ 5k hoặc 5000' : undefined}>
            <input value={money} onChange={(e) => { setMoney(e.target.value); onChange({ ...board, pointValue: Math.min(100_000_000, parseMoney(e.target.value) ?? 0) }) }} placeholder="0đ" autoCapitalize="none" className={`font-mono ${FIELD}`} />
          </Field>
        </div>
      </Panel>

      {board.players.length > 1 && <PlacePoints key={`${board.players.length}${board.lowWins}`} board={board} onChange={onChange} />}

      {board.rounds.length > 0 && (
        <button type="button" onClick={() => { if (window.confirm('Xóa hết điểm và chơi lại từ đầu với những người này?')) onChange({ ...board, rounds: [] }) }} className={SECONDARY}>Chơi lại từ 0</button>
      )}
    </div>
  )
}
