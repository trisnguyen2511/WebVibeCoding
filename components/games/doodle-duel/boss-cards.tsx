'use client'
import { BOSSES, BOSS_BY_ID, BOSS_NIGHTMARE, BossId, BossRecords, nightmareUnlocked } from '@/lib/games/doodle-duel/boss'

interface Props {
  records: BossRecords
  picked: BossId | null
  onPick: (id: BossId) => void
  /** 😈 Ác Mộng picked (only offered for a boss you've beaten). */
  nightmare: boolean
  onNightmare: (on: boolean) => void
}

/** Đấu Trùm on the lobby: one card per boss with its stars, phases and your record. */
export function BossCards({ records, picked, onPick, nightmare, onNightmare }: Props) {
  const canNm = picked !== null && nightmareUnlocked(records, picked)
  return (
    <div className="mt-2 rounded-2xl border border-border bg-surface p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-xs font-semibold text-fg">👑 Đấu Trùm</span>
        <span className="font-mono text-[10px] text-muted">
          {BOSSES.filter((b) => (records[b.id]?.wins ?? 0) > 0).length}/{BOSSES.length} đã hạ
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-muted">Mỗi trùm 3 giai đoạn — càng thấp máu càng đổi chiêu, càng hung.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {BOSSES.map((b) => {
          const r = records[b.id]
          const active = picked === b.id
          return (
            <button
              key={b.id}
              onClick={() => onPick(b.id)}
              className={`rounded-xl border p-2.5 text-left transition-all ${
                active ? 'border-accent bg-accent/15 shadow-[0_0_24px_rgba(124,58,237,0.3)]' : 'border-border bg-background/60 hover:border-accent/40'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-3xl leading-none">{b.avatar}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-fg">{b.name}</span>
                  <span className="block font-mono text-[10px] text-accent-soft">
                    {'★'.repeat(b.stars)}
                    <span className="text-muted">{'★'.repeat(3 - b.stars)}</span> · {b.maxHp} máu
                  </span>
                </span>
                {r && r.wins > 0 && <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">✓ ĐÃ HẠ</span>}
                {r && r.nmWins > 0 && <span className="rounded-full border border-accent px-1.5 py-0.5 font-mono text-[9px] font-bold text-accent-soft">😈×{r.nmWins}</span>}
              </div>
              <p className={`mt-1 text-[10px] leading-snug ${active ? 'text-accent-soft' : 'text-muted'}`}>{b.blurb}</p>
              <div className="mt-1.5 flex gap-1">
                {b.phases.map((p, i) => (
                  <span
                    key={p.title}
                    title={p.title}
                    className={`h-1 flex-1 rounded-full ${r && (r.wins > 0 || r.bestPhase >= i) ? 'bg-accent' : 'bg-border'}`}
                  />
                ))}
              </div>
              {r && (
                <div className="mt-1 font-mono text-[9px] text-muted">
                  {r.tries} lượt{r.bestMs !== null ? ` · nhanh nhất ${(r.bestMs / 1000).toFixed(1)}s` : ` · tới giai đoạn ${r.bestPhase + 1}`}
                </div>
              )}
            </button>
          )
        })}
      </div>
      {picked && (
        // The whole row is the switch — the little pill alone is too small to hit on a phone.
        <button
          type="button"
          role="switch"
          aria-checked={canNm && nightmare}
          disabled={!canNm}
          onClick={() => onNightmare(!nightmare)}
          className="mt-2 flex min-h-[48px] w-full items-center gap-2 rounded-xl border border-border bg-background/60 p-2.5 text-left transition hover:border-accent/40 disabled:cursor-not-allowed disabled:hover:border-border"
        >
          <span className={`text-2xl ${canNm ? '' : 'opacity-40 grayscale'}`}>😈</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-fg">Chế độ Ác Mộng</span>
            <span className="block text-[10px] leading-snug text-muted">
              {canNm
                ? `${BOSS_BY_ID[picked].name} khôn hơn một bậc ở mọi giai đoạn · +${Math.round((BOSS_NIGHTMARE.hp - 1) * 100)}% máu`
                : `Hạ ${BOSS_BY_ID[picked].name} một lần để mở`}
            </span>
          </span>
          <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition ${canNm ? '' : 'opacity-40'} ${canNm && nightmare ? 'bg-accent' : 'bg-border'}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${canNm && nightmare ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </button>
      )}
    </div>
  )
}
