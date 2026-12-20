'use client'
import { useState } from 'react'
import { ACHIEVEMENTS, Profile, achievementProgress } from '@/lib/games/doodle-duel/achievements'
import { fraction, itemState, splitReward } from '@/lib/games/doodle-duel/panel-ui'
import { FOCUS, PANEL, Pill, ProgressBar, ROW, StateDot, TAP, TEXT_2 } from './ui'

const COLLAPSED = 6

/**
 * Lobby "Hồ sơ & thành tựu": a few totals and every achievement with its progress.
 * With `onToggle` the header folds the achievement list away (totals stay visible).
 */
export function AchievementBoard({ profile, open = true, onToggle }: { profile: Profile; open?: boolean; onToggle?: () => void }) {
  const [all, setAll] = useState(false)
  const rows = ACHIEVEMENTS.map((a) => ({ a, ...achievementProgress(profile, a) }))
  // Unlocked first is boring; show the ones closest to done first, finished ones last.
  const sorted = [...rows].sort((x, y) => Number(x.done) - Number(y.done) || y.cur / y.target - x.cur / x.target)
  const shown = all ? sorted : sorted.slice(0, COLLAPSED)
  const done = rows.filter((r) => r.done).length
  const winRate = profile.matches ? Math.round((profile.wins / profile.matches) * 100) : 0

  const title = (
    <>
      <span aria-hidden className="text-lg leading-none">
        🏆
      </span>
      <h3 className="min-w-0 flex-1 truncate font-display text-sm font-semibold text-fg">Hồ sơ & thành tựu</h3>
      <span className="shrink-0 rounded-full bg-overlay/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-soft">
        {done}/{rows.length}
      </span>
    </>
  )

  return (
    <section className={PANEL}>
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="dd-achievement-list"
          className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl text-left ${FOCUS} ${TAP}`}
        >
          {title}
          <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-accent-soft">{open ? 'Thu gọn ▲' : 'Mở ▼'}</span>
        </button>
      ) : (
        <div className="flex min-h-[28px] items-center gap-2">{title}</div>
      )}
      <ProgressBar value={fraction(done, rows.length)} label={`Thành tựu đã mở: ${done} trên ${rows.length}`} className="mt-2" />
      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
        {[
          { label: 'Trận', value: profile.matches },
          { label: 'Thắng', value: profile.wins },
          { label: 'Tỉ lệ', value: `${winRate}%` },
          { label: 'Combo max', value: profile.bestCombo },
        ].map((s) => (
          <div key={s.label} className={`px-1 py-2 ${ROW}`}>
            <div className="font-mono text-sm font-bold text-fg">{s.value}</div>
            <div className={`text-[10px] ${TEXT_2}`}>{s.label}</div>
          </div>
        ))}
      </div>
      {open && (
        <div id="dd-achievement-list">
          {/* minmax(0,1fr): a long description must wrap, not widen the grid past the card. */}
          <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-1.5 sm:grid-cols-2">
            {shown.map(({ a, done: ok, cur, target }) => {
              const st = itemState(ok, cur)
              const { text, reward } = splitReward(a.desc)
              return (
                <li
                  key={a.id}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${
                    ok ? 'border-accent/50 bg-accent/10' : st === 'progress' ? 'border-border bg-background/60' : 'border-dashed border-fg/15 bg-transparent'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xl ${ok ? 'bg-accent/20' : 'bg-overlay/[0.05]'} ${
                      st === 'locked' ? 'opacity-50 grayscale' : ''
                    }`}
                  >
                    {a.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`min-w-0 truncate text-xs font-semibold ${ok ? 'text-fg' : 'text-fg/85'}`}>{a.name}</span>
                      {ok ? <StateDot state="done" /> : <span className="shrink-0 font-mono text-[10px] font-semibold text-fg/80">{`${cur}/${target}`}</span>}
                    </div>
                    <div className={`line-clamp-2 text-[11px] leading-snug ${TEXT_2}`}>{text}</div>
                    {reward && (
                      <Pill tone={ok ? 'solid' : 'outline'} className="mt-1">
                        🧤 {reward}
                      </Pill>
                    )}
                    {!ok && target > 1 && <ProgressBar value={fraction(cur, target)} size="xs" label={`${a.name}: ${cur} trên ${target}`} className="mt-1.5" />}
                  </div>
                </li>
              )
            })}
          </ul>
          {rows.length > COLLAPSED && (
            <button
              onClick={() => setAll((v) => !v)}
              aria-expanded={all}
              className={`mt-2 min-h-[44px] w-full rounded-xl border border-border py-1.5 text-[11px] font-semibold text-fg/80 hover:border-accent/40 hover:text-fg ${FOCUS} ${TAP}`}
            >
              {all ? `Chỉ xem ${COLLAPSED} cái gần xong ▲` : `Xem tất cả ${rows.length} thành tựu ▼`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
