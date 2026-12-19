'use client'
import { useState } from 'react'
import { ACHIEVEMENTS, Profile, achievementProgress } from '@/lib/games/doodle-duel/achievements'

const COLLAPSED = 6

/** Lobby "Hồ sơ & thành tựu": a few totals and every achievement with its progress. */
export function AchievementBoard({ profile }: { profile: Profile }) {
  const [all, setAll] = useState(false)
  const rows = ACHIEVEMENTS.map((a) => ({ a, ...achievementProgress(profile, a) }))
  // Unlocked first is boring; show the ones closest to done first, finished ones last.
  const sorted = [...rows].sort((x, y) => Number(x.done) - Number(y.done) || y.cur / y.target - x.cur / x.target)
  const shown = all ? sorted : sorted.slice(0, COLLAPSED)
  const done = rows.filter((r) => r.done).length
  const winRate = profile.matches ? Math.round((profile.wins / profile.matches) * 100) : 0

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-2">
        <span className="text-lg">🏆</span>
        <h3 className="flex-1 font-display text-sm font-semibold text-fg">Hồ sơ & thành tựu</h3>
        <span className="font-mono text-[11px] text-accent-soft">
          {done}/{rows.length}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
        {[
          { label: 'Trận', value: profile.matches },
          { label: 'Thắng', value: profile.wins },
          { label: 'Tỉ lệ', value: `${winRate}%` },
          { label: 'Combo max', value: profile.bestCombo },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-background/60 px-1 py-2">
            <div className="font-mono text-sm font-bold text-fg">{s.value}</div>
            <div className="text-[10px] text-muted">{s.label}</div>
          </div>
        ))}
      </div>
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {shown.map(({ a, done: ok, cur, target }) => (
          <li key={a.id} className={`flex items-center gap-2 rounded-xl border p-2 ${ok ? 'border-accent/50 bg-accent/10' : 'border-border bg-background/60'}`}>
            <span className={`text-xl ${ok ? '' : 'opacity-40 grayscale'}`}>{a.emoji}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`truncate text-xs font-semibold ${ok ? 'text-fg' : 'text-fg opacity-70'}`}>{a.name}</span>
                <span className="shrink-0 font-mono text-[10px] text-muted">{ok ? '✓' : `${cur}/${target}`}</span>
              </div>
              <div className="truncate text-[10px] text-muted">{a.desc}</div>
              {!ok && target > 1 && (
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full bg-accent-soft" style={{ width: `${(cur / target) * 100}%` }} />
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > COLLAPSED && (
        <button onClick={() => setAll((v) => !v)} className="mt-2 w-full rounded-xl border border-border py-1.5 text-[11px] font-semibold text-muted hover:text-fg">
          {all ? 'Thu gọn ▲' : `Xem tất cả ${rows.length} thành tựu ▼`}
        </button>
      )}
    </section>
  )
}
