'use client'
import { useState } from 'react'
import { Chip, FIELD, Field, Panel, SECONDARY } from '@/components/tool-ui'
import { MAX_SCORE, MAX_STEP, type ScoreBoard } from '@/lib/score-board'
import { parseMoney } from '@/lib/split-bill'

const STEPS = [1, 5, 10]

/** Rules of one table. Keyed by the board, so the fields start from its own values. */
export function BoardSettings({ board, onChange }: { board: ScoreBoard; onChange: (b: ScoreBoard) => void }) {
  const [money, setMoney] = useState(board.pointValue ? String(board.pointValue) : '')
  const [target, setTarget] = useState(board.target ? String(board.target) : '')
  const [step, setStep] = useState(STEPS.includes(board.step) ? '' : String(board.step))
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
            <input value={money} onChange={(e) => { setMoney(e.target.value); onChange({ ...board, pointValue: Math.min(100_000_000, parseMoney(e.target.value) ?? 0) }) }} placeholder="Chơi vui, 0đ" autoCapitalize="none" className={`font-mono ${FIELD}`} />
          </Field>
        </div>
      </Panel>

      {board.rounds.length > 0 && (
        <button type="button" onClick={() => { if (window.confirm('Xóa hết điểm và chơi lại từ đầu với những người này?')) onChange({ ...board, rounds: [] }) }} className={SECONDARY}>Chơi lại từ 0</button>
      )}
    </div>
  )
}
