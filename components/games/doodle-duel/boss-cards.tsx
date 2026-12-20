'use client'
import { BOSSES, BOSS_BY_ID, BOSS_NIGHTMARE, BossId, BossRecords, nightmareUnlocked } from '@/lib/games/doodle-duel/boss'
import { PhaseState, bossPhaseStates, bossProgressLabel } from '@/lib/games/doodle-duel/panel-ui'
import { FOCUS, PANEL, PanelHeader, Pill, Stars, TAP, TEXT_2, TEXT_3 } from './ui'

interface Props {
  records: BossRecords
  picked: BossId | null
  onPick: (id: BossId) => void
  /** 😈 Ác Mộng picked (only offered for a boss you've beaten). */
  nightmare: boolean
  onNightmare: (on: boolean) => void
}

const PHASE_STYLE: Record<PhaseState, string> = {
  cleared: 'border-accent bg-accent text-white',
  reached: 'border-accent-soft bg-accent/15 text-accent-soft',
  locked: 'border-dashed border-fg/20 text-fg/55',
}
const PHASE_WORD: Record<PhaseState, string> = { cleared: 'đã phá', reached: 'gục ở đây', locked: 'chưa tới' }

/** Đấu Trùm on the lobby: one card per boss with its stars, phases and your record. */
export function BossCards({ records, picked, onPick, nightmare, onNightmare }: Props) {
  const canNm = picked !== null && nightmareUnlocked(records, picked)
  const beaten = BOSSES.filter((b) => (records[b.id]?.wins ?? 0) > 0).length
  return (
    <div className={`mt-2 ${PANEL}`}>
      <PanelHeader
        icon="👑"
        title="Đấu Trùm"
        counter={`${beaten}/${BOSSES.length}`}
        counterLabel={`Đã hạ ${beaten} trên ${BOSSES.length} trùm`}
        sub="Mỗi trùm 3 giai đoạn — càng thấp máu càng đổi chiêu, càng hung."
      />
      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        {BOSSES.map((b) => {
          const r = records[b.id]
          const active = picked === b.id
          const phases = bossPhaseStates(r, b.phases.length)
          return (
            <button
              key={b.id}
              onClick={() => onPick(b.id)}
              aria-pressed={active}
              className={`rounded-xl border p-2.5 text-left transition-all ${FOCUS} ${TAP} ${
                active ? 'border-accent bg-accent/15 shadow-[0_0_24px_rgba(124,58,237,0.3)]' : 'border-border bg-background/60 hover:border-accent/40'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span aria-hidden className="text-3xl leading-none">
                  {b.avatar}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-fg">{b.name}</span>
                  <span className={`flex items-center gap-1.5 font-mono text-[10px] ${TEXT_2}`}>
                    <Stars n={b.stars} className="text-[11px]" />
                    <span aria-hidden>·</span>
                    <span>{b.maxHp} máu</span>
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {r && r.wins > 0 && <Pill tone="solid">✓ ĐÃ HẠ</Pill>}
                  {r && r.nmWins > 0 && <Pill tone="outline">😈×{r.nmWins}</Pill>}
                </span>
              </div>
              <p className={`mt-1.5 line-clamp-2 text-[11px] leading-snug ${active ? 'text-accent-soft' : TEXT_2}`}>{b.blurb}</p>
              <ol className="mt-2 grid grid-cols-3 gap-1" aria-label={`${b.name}: ${bossProgressLabel(r, b.phases.length)}`}>
                {b.phases.map((p, i) => (
                  <li
                    key={p.title}
                    title={`Giai đoạn ${i + 1}: ${p.title} — ${PHASE_WORD[phases[i]]}`}
                    className={`flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-1 ${PHASE_STYLE[phases[i]]}`}
                  >
                    <span className="shrink-0 font-mono text-[9px] font-bold">{phases[i] === 'cleared' ? '✓' : i + 1}</span>
                    <span className="line-clamp-2 min-w-0 break-words text-[9px] leading-tight">{p.title}</span>
                  </li>
                ))}
              </ol>
              <div className={`mt-1.5 flex items-center justify-between gap-2 font-mono text-[10px] ${TEXT_3}`}>
                <span>{bossProgressLabel(r, b.phases.length)}</span>
                {r && r.tries > 0 && (
                  <span className="shrink-0">
                    {r.tries} lượt{r.bestMs !== null ? ` · ⏱ ${(r.bestMs / 1000).toFixed(1)}s` : ''}
                  </span>
                )}
              </div>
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
          className={`mt-2 flex min-h-[48px] w-full items-center gap-2 rounded-xl border border-border bg-background/60 p-2.5 text-left transition hover:border-accent/40 disabled:cursor-not-allowed disabled:hover:border-border ${FOCUS} ${TAP}`}
        >
          <span aria-hidden className={`text-2xl ${canNm ? '' : 'opacity-40 grayscale'}`}>
            😈
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-fg">Chế độ Ác Mộng</span>
            <span className={`block text-[11px] leading-snug ${TEXT_2}`}>
              {canNm
                ? `${BOSS_BY_ID[picked].name} khôn hơn một bậc ở mọi giai đoạn · +${Math.round((BOSS_NIGHTMARE.hp - 1) * 100)}% máu`
                : `🔒 Hạ ${BOSS_BY_ID[picked].name} một lần để mở`}
            </span>
          </span>
          <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition ${canNm ? '' : 'opacity-40'} ${canNm && nightmare ? 'bg-accent' : 'bg-overlay/15'}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${canNm && nightmare ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </button>
      )}
    </div>
  )
}
