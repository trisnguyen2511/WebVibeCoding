'use client'
import { rankOf } from '@/lib/meme-party/rank'
import { cx } from './ui'

/** The player's standing on this phone. `gain`: points the match just played brought in. */
export function RankCard({ points, gain = 0 }: { points: number; gain?: number }) {
  const { rank, next, part } = rankOf(points)
  const up = gain > 0 && rankOf(points - gain).rank !== rank
  return (
    <section aria-label="Cấp độ duyên" className={cx('flex items-center gap-3 rounded-3xl border p-4 text-left', up ? 'border-accent bg-accent/15' : 'border-border bg-surface')}>
      <span className={cx('shrink-0 text-4xl leading-none', up && 'mk-twist')}>{rank.icon}</span>
      <div className="min-w-0 flex-1">
        {up && <p className="text-xs font-semibold text-accent-soft">Lên cấp rồi!</p>}
        <p className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate font-display font-bold text-fg">{rank.name}</span>
          <span className="shrink-0 text-sm text-fg/80">{gain > 0 && <b className="mr-1.5 font-mono text-accent-soft">+{gain}</b>}<span className="font-mono">{points}</span> duyên</span>
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/15"><div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${Math.round(part * 100)}%` }} /></div>
        <p className="mt-1 truncate text-xs text-fg/70">{next ? <>Còn <span className="font-mono">{next.from - points}</span> nữa là tới {next.icon} {next.name}</> : 'Hết cấp rồi. Giờ đi dạy lại người khác đi'}</p>
      </div>
    </section>
  )
}
