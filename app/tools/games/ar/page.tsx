'use client'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { DailyPanel, NewPanel } from '@/components/games/ar/daily-panel'
import { PaperPanel } from '@/components/games/ar/lobby'
import { PaperScreen } from '@/components/games/ar/paper'
import { Clay } from '@/components/games/ar/clay'
import { ToolShell } from '@/components/tool-shell'
import type { Progress } from '@/lib/games/ar/progress'
import { arGames } from '@/lib/games/ar/registry'

export default function ArGamesPage() {
  const [known, setKnown] = useState<Record<string, Progress | null>>({})
  /** Opened by scanning the code for "show the sheet on another device". */
  const [paper, setPaper] = useState(false)
  useEffect(() => {
    let here = true
    setPaper(new URLSearchParams(window.location.search).has('giay'))
    // The rules of the games are only needed to read what is stored, so the page does not wait for them.
    void import('@/lib/games/ar/progress').then(({ progressOf }) => { if (here) setKnown(Object.fromEntries(arGames.map((g) => [g.slug, progressOf(g.slug)]))) })
    return () => { here = false }
  }, [])
  return (
    <Clay>
      <ToolShell name="AR" icon="📱" description="Game chơi ngay trong phòng bạn, nhìn qua camera điện thoại">
        <NewPanel />
        <DailyPanel />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {arGames.map((game, i) => {
            const p = known[game.slug]
            return (
              <Link key={game.slug} href={`/tools/games/ar/${game.slug}`} className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <span className="relative m-2.5 mb-0 block aspect-[16/9] overflow-hidden rounded-2xl bg-background">
                  <Image src={`/games/ar/${game.slug}.webp`} alt="" fill priority={i < 2} sizes="(min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" />
                </span>
                <span className="flex flex-1 flex-col p-4">
                  <span className="font-display text-lg font-semibold text-fg"><span aria-hidden className="mr-2">{game.icon}</span>{game.name}</span>
                  <span className="mt-1 text-sm text-fg/80">{game.description}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5 text-xs text-fg/80">{[`1–${game.players} người`, game.room === 'cả phòng' ? 'Quanh cả phòng' : `Trên ${game.room}`].map((t) => <span key={t} className="rounded-full border border-border px-2.5 py-1">{t}</span>)}</span>
                  {p && (
                    <span className="mt-3 block text-sm">
                      <span className="flex flex-wrap justify-between gap-x-3 font-medium text-fg"><span>{p.text}</span>{p.next && <span className="text-accent dark:text-accent-soft">{p.next}</span>}</span>
                      {p.of && <span aria-hidden className="mt-1.5 block h-3 overflow-hidden rounded-full bg-border p-0.5"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(3, (p.have / p.of) * 100)}%` }} /></span>}
                    </span>
                  )}
                </span>
              </Link>
            )
          })}
        </div>
        <div className="mt-4"><PaperPanel title="Một tờ giấy cho cả bảy game" text="In một lần ở khổ A4, tỉ lệ 100%, rồi dùng chung cho mọi game ở đây." /></div>
        {paper && <PaperScreen close={() => { setPaper(false); window.history.replaceState(null, '', window.location.pathname) }} />}
      </ToolShell>
    </Clay>
  )
}
