'use client'
import Link from 'next/link'
import { ToolShell } from '@/components/tool-shell'
import { arGames } from '@/lib/games/ar/registry'

const CARD = 'flex items-start gap-3 rounded-xl border border-border bg-surface p-5'

export default function ArGamesPage() {
  return (
    <ToolShell name="AR" icon="📱" description="Game chơi ngay trong phòng bạn, nhìn qua camera điện thoại">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {arGames.map((game) => {
          const body = (
            <>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-lg">{game.icon}</span>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-fg group-hover:text-accent-soft">{game.name}</h2>
                <p className="mt-1 text-xs text-fg/70">{game.description}</p>
                {game.soon && <p className="mt-2 text-xs text-fg/70">Sắp có</p>}
              </div>
            </>
          )
          return game.soon ? (
            <div key={game.slug} className={`${CARD} border-dashed`}>{body}</div>
          ) : (
            <Link key={game.slug} href={`/tools/games/ar/${game.slug}`} className={`group ${CARD} transition-colors hover:border-accent/40 hover:bg-accent/5`}>{body}</Link>
          )
        })}
      </div>
    </ToolShell>
  )
}
