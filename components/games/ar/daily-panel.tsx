'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Panel } from '@/components/tool-ui'
import { DAY_STARS, today, type Today } from '@/lib/games/ar/daily'
import { arGames } from '@/lib/games/ar/registry'

/** Three little jobs a day, each opening its game. */
export function DailyPanel() {
  const [now, setNow] = useState<Today | null>(null)
  useEffect(() => {
    const look = () => setNow(today())
    look()
    // Left open overnight, or back from a game.
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  return (
    <div className="mb-4">
      <Panel title="Nhiệm vụ hôm nay" aside={<span className="font-mono text-sm text-fg">{now ? now.row ? `🔥 ${now.row} ngày` : `${now.done}/${now.jobs.length}` : ''}</span>}>
        <ul className="space-y-2">
          {(now?.jobs ?? [null, null, null]).map((j, i) => {
            if (!j) return <li key={i} className="h-[60px] animate-pulse rounded-xl bg-background motion-reduce:animate-none" />
            const game = arGames.find((g) => g.slug === j.slug)
            const done = j.got >= j.need
            return (
              <li key={j.id}>
                <Link href={`/tools/games/ar/${j.slug}`} className="flex min-h-[60px] items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <span aria-hidden className="text-2xl">{done ? '✅' : game?.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-medium ${done ? 'text-fg/70 line-through' : 'text-fg'}`}>{j.text}</span>
                    <span className="block truncate text-xs text-fg/75">{game?.name}</span>
                  </span>
                  <span className="shrink-0 font-mono text-sm text-fg/80"><span className="sr-only">Được </span>{j.got}/{j.need}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-sm text-fg/80">{now && now.done === now.jobs.length ? `Xong hết rồi, được ${DAY_STARS} sao. Mai có ba nhiệm vụ mới.` : `Xong cả ba được ${DAY_STARS} sao, dùng để mở mũ cho thú giấy.`}</p>
      </Panel>
    </div>
  )
}
