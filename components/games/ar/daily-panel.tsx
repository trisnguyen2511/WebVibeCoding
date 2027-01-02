'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Panel, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { DAY_STARS, today, type Today } from '@/lib/games/ar/daily'
import { arGames } from '@/lib/games/ar/registry'
import type { New } from '@/lib/games/ar/today'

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

/** What is new today in every game: a strip to push sideways, each opening right there. */
export function NewPanel() {
  const [list, setList] = useState<New[] | null>(null)
  const { copied, copy } = useCopyToClipboard()
  useEffect(() => {
    let here = true
    // Reading it needs the rules of five games, so the page does not wait for it.
    const look = () => void import('@/lib/games/ar/today').then(({ newToday }) => { if (here) setList(newToday()) })
    look()
    document.addEventListener('visibilitychange', look)
    return () => { here = false; document.removeEventListener('visibilitychange', look) }
  }, [])
  const done = list?.filter((n) => n.done).length ?? 0
  const boast = async () => {
    if (!list) return
    const text = (await import('@/lib/games/ar/today')).boastOf(list)
    const url = `${window.location.origin}/tools/games/ar`
    if (navigator.share) await navigator.share({ title: 'AR hôm nay', text, url }).catch(() => undefined)
    else copy(`${text}\n${url}`)
  }
  return (
    <div className="mb-4">
      <Panel title="Mới hôm nay" aside={<span className="font-mono text-sm text-fg">{list ? `${done}/${list.length}` : ''}</span>}>
        <ul className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-6 [scrollbar-width:none]">
          {(list ?? [null, null, null]).map((n, i) => (
            <li key={n?.id ?? i} className="w-36 shrink-0 snap-start scroll-ml-4">
              {!n ? <div className="h-[132px] animate-pulse rounded-xl bg-background motion-reduce:animate-none" /> : (
                <Link href={`/tools/games/ar/${n.href}`} className="flex h-full min-h-[132px] flex-col rounded-xl border border-border bg-background p-3 transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <span aria-hidden className="text-2xl">{n.icon}</span>
                  <span className="mt-1 block text-sm font-semibold text-fg">{n.name}</span>
                  <span className="block text-xs text-fg/75">{n.game}</span>
                  <span className={`mt-auto pt-1.5 text-xs ${n.done ? 'font-mono font-bold text-fg' : 'font-medium text-accent dark:text-accent-soft'}`}>{n.done ? <><span aria-hidden>✓ </span><span className="sr-only">Xong: </span>{n.done}</> : 'Chơi ngay'}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
        <p className="-mt-1 text-sm text-fg/80">Ai cũng gặp đúng những bài này. Mai có bài khác.</p>
        {done > 0 && <button type="button" onClick={() => void boast()} className={`${SECONDARY} mt-3 w-full`}>{copied ? 'Đã chép, dán gửi bạn bè' : 'Khoe kết quả hôm nay'}</button>}
      </Panel>
    </div>
  )
}
