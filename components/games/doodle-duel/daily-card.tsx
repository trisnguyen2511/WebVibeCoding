'use client'
import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'
import { DailyChallenge, DailyRecord, MUTATOR_BY_ID } from '@/lib/games/doodle-duel/daily'
import { FOCUS, Pill, ROW, TAP, TEXT_2, TEXT_3 } from './ui'

interface Props {
  challenge: DailyChallenge
  record: DailyRecord | null
  streak: number
  active: boolean
  onSelect: () => void
}

/** Lobby card for Thử Thách Hôm Nay: today's opponent, its two mutators and your record. */
export function DailyCard({ challenge, record, streak, active, onSelect }: Props) {
  const bot = DIFFICULTIES[challenge.difficulty]
  return (
    <button
      onClick={onSelect}
      aria-pressed={active}
      className={`mt-2 w-full rounded-2xl border p-3.5 text-left transition-all ${FOCUS} ${TAP} ${
        active ? 'border-accent bg-accent/15 shadow-[0_0_24px_rgba(124,58,237,0.3)]' : 'border-border bg-surface hover:border-accent/40'
      }`}
    >
      <div className="flex items-center gap-2">
        <span aria-hidden className="text-lg leading-none">
          📅
        </span>
        <span className="min-w-0 flex-1 truncate font-display text-sm font-semibold text-fg">Thử Thách Hôm Nay</span>
        {record?.won ? <Pill tone="solid">✓ ĐÃ THẮNG</Pill> : <Pill tone="outline">MỚI MỖI NGÀY</Pill>}
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <span aria-hidden className="text-3xl leading-none">
          {bot.avatar}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-fg">{bot.botName}</span>
          <span className={`block text-[11px] ${active ? 'text-accent-soft' : TEXT_2}`}>Đối thủ: {bot.label}</span>
        </span>
        <span className="shrink-0 text-right font-mono text-[10px]">
          <span className={`block ${TEXT_3}`}>{challenge.key}</span>
          {streak > 0 && <span className="block text-accent-soft">🔥 {streak} ngày</span>}
        </span>
      </div>
      <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
        {challenge.mutators.map((id) => {
          const m = MUTATOR_BY_ID[id]
          return (
            <div key={id} className={`flex items-start gap-2 px-2.5 py-2 ${ROW}`}>
              <span aria-hidden className="text-lg leading-none">
                {m.emoji}
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold text-fg">{m.name}</span>
                <span className={`block text-[11px] leading-snug ${TEXT_2}`}>{m.desc}</span>
              </span>
            </div>
          )
        })}
      </div>
      {record && (
        <div className={`mt-2 font-mono text-[10px] ${TEXT_2}`}>
          {record.tries} lượt thử{record.bestMs !== null ? ` · thắng nhanh nhất ${(record.bestMs / 1000).toFixed(1)}s` : ''}
        </div>
      )}
    </button>
  )
}
