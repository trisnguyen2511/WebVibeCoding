'use client'
import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'
import { DailyChallenge, DailyRecord, MUTATOR_BY_ID } from '@/lib/games/doodle-duel/daily'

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
      className={`mt-2 w-full rounded-2xl border p-3 text-left transition-all ${
        active ? 'border-accent bg-accent/15 shadow-[0_0_24px_rgba(124,58,237,0.3)]' : 'border-border bg-surface hover:border-accent/40'
      }`}
    >
      <div className="flex items-center gap-3">
        <span className="text-3xl">📅</span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-fg">
            Thử Thách Hôm Nay <span className="font-mono text-[10px] text-muted">{challenge.key}</span>
          </span>
          <span className={`block text-[11px] ${active ? 'text-accent-soft' : 'text-muted'}`}>
            {bot.avatar} {bot.botName} · {bot.label}
          </span>
        </span>
        <span className="shrink-0 text-right">
          {record?.won ? (
            <span className="block rounded-full bg-accent px-2 py-0.5 font-mono text-[9px] font-bold text-white">✓ ĐÃ THẮNG</span>
          ) : (
            <span className="block rounded-full border border-accent/50 px-2 py-0.5 font-mono text-[9px] font-bold text-accent-soft">MỚI MỖI NGÀY</span>
          )}
          {streak > 0 && <span className="mt-1 block font-mono text-[10px] text-accent-soft">🔥 chuỗi {streak} ngày</span>}
        </span>
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {challenge.mutators.map((id) => {
          const m = MUTATOR_BY_ID[id]
          return (
            <div key={id} className="flex items-start gap-2 rounded-xl border border-border bg-background/60 px-2 py-1.5">
              <span className="text-lg leading-none">{m.emoji}</span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold text-fg">{m.name}</span>
                <span className="block text-[10px] leading-snug text-muted">{m.desc}</span>
              </span>
            </div>
          )
        })}
      </div>
      {record && (
        <div className="mt-1.5 font-mono text-[10px] text-muted">
          {record.tries} lượt thử{record.bestMs !== null ? ` · thắng nhanh nhất ${(record.bestMs / 1000).toFixed(1)}s` : ''}
        </div>
      )}
    </button>
  )
}
