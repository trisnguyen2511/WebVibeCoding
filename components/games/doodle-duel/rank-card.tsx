'use client'
import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'
import { FOCUS, PANEL, ProgressBar, TAP, TEXT_2 } from './ui'
import { RANK_LOSS, RankResult, RankState, RankedMode, rankProgress, suggestedDifficulty, winPoints } from '@/lib/games/doodle-duel/rank'

interface Props {
  rank: RankState
  /** The opponent currently picked (null = an unranked mode is picked). */
  mode: RankedMode | null
  onPickSuggested: (d: ReturnType<typeof suggestedDifficulty>) => void
}

/** Lobby card for the ranked ladder: tier badge, progress to the next tier, what the picked opponent pays. */
export function RankCard({ rank, mode, onPickSuggested }: Props) {
  const p = rankProgress(rank.points)
  const sug = suggestedDifficulty(rank.points)
  const sugBot = DIFFICULTIES[sug]
  return (
    <div className={`mb-2 ${PANEL}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-2xl leading-none">
          {p.tier.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-display text-sm font-bold text-fg">Hạng {p.tier.name}</span>
            <span className="font-mono text-[11px] font-semibold text-accent-soft">{rank.points} điểm</span>
            {rank.streak >= 2 && <span className="font-mono text-[10px] text-accent-soft">🔥 {rank.streak} trận thắng</span>}
          </span>
          <ProgressBar
            value={p.frac}
            size="md"
            label={p.next ? `Tiến độ lên hạng ${p.next.name}` : 'Đã ở hạng cao nhất'}
            done={!p.next}
            className="mt-1.5"
          />
          <span className={`mt-1 block font-mono text-[10px] ${TEXT_2}`}>
            {p.next ? `còn ${p.toNext} điểm lên ${p.next.emoji} ${p.next.name}` : 'Đỉnh cao rồi — giữ vững phong độ!'}
            {rank.played > 0 ? ` · ${rank.won}/${rank.played} thắng` : ''}
          </span>
        </span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-[11px]">
        <span className={`font-mono ${TEXT_2}`}>
          {mode ? (
            <>
              Đối thủ đang chọn: <span className="font-semibold text-accent-soft">thắng +{winPoints(rank.points, mode)}</span> ·{' '}
              <span className="font-semibold text-fg">thua −{Math.min(RANK_LOSS[mode], rank.points - p.tier.min)}</span>
            </>
          ) : (
            'Chế độ này không tính điểm hạng'
          )}
        </span>
        {mode !== sug && (
          <button
            onClick={() => onPickSuggested(sug)}
            className={`min-h-[44px] rounded-full border border-accent/50 px-3 py-1 font-semibold text-accent-soft hover:bg-accent/15 ${FOCUS} ${TAP}`}
          >
            Hợp hạng: {sugBot.avatar} {sugBot.label}
          </button>
        )}
      </div>
    </div>
  )
}

/** Result-modal line: points won/lost on the ladder, and a banner when you move up a tier. */
export function RankResultLine({ r }: { r: RankResult }) {
  const p = rankProgress(r.state.points)
  return (
    <div className="mt-4 rounded-2xl border border-border bg-background/50 p-3 text-left">
      {r.promoted && (
        <p className="mb-1.5 text-center font-display text-base font-bold text-accent-soft">
          ⬆️ Lên hạng {r.promoted.emoji} {r.promoted.name}!
        </p>
      )}
      <div className="flex items-center gap-2">
        <span className="text-2xl leading-none">{p.tier.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold">Hạng {p.tier.name}</span>
            <span className={`font-mono text-sm font-bold ${r.delta > 0 ? 'text-accent-soft' : 'text-white/60'}`}>
              {r.delta > 0 ? `+${r.delta}` : r.delta < 0 ? `−${-r.delta}` : '±0'} điểm
            </span>
          </span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/10">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(p.frac * 100)}%` }} />
          </span>
          <span className="mt-0.5 block font-mono text-[10px] text-white/50">
            {r.state.points} điểm{p.next ? ` · còn ${p.toNext} lên ${p.next.name}` : ''}
            {r.delta === 0 && !r.promoted ? ' · được bảo vệ hạng' : ''}
            {r.state.streak >= 2 ? ` · 🔥 ${r.state.streak} trận thắng` : ''}
          </span>
        </span>
      </div>
    </div>
  )
}
