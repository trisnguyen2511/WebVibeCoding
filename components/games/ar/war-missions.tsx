'use client'
// Chiến Tranh Trên Bàn — the campaign on the waiting page: battles or puzzles in sets, what each is about, and the stars.
import { FOCUS, PRIMARY } from '@/components/tool-ui'
import { aimOf, callOf, goalText, isOpen, landOf, numberOf, type Mission, type Stars } from '@/lib/games/ar/war-campaign'
import { cx } from './camera'

export const StarRow = ({ n, className }: { n: number; className?: string }) => (
  <span role="img" aria-label={`${n} trên 3 sao`} className={cx('tracking-tight', className)}>
    {[1, 2, 3].map((i) => <span key={i} className={i <= n ? 'text-accent-soft' : 'opacity-30'}>★</span>)}
  </span>
)

/** Where to go on: the first one open and not won yet, or else the first without all its stars. */
export const upNext = (list: readonly Mission[], stars: Stars): Mission => list.find((m) => isOpen(m.id, stars) && !stars[m.id]) ?? list.find((m) => (stars[m.id] ?? 0) < 3) ?? list[0]

export interface MissionSet { name: string; missions: readonly Mission[]; /** One that stands alone: what to say about it on its row. */ aside?: string }

export function Missions({ sets, intro, stars, chosen, onChoose, onStart }: { sets: readonly MissionSet[]; intro: string; stars: Stars; chosen: Mission; onChoose: (m: Mission) => void; onStart: () => void }) {
  const list = sets.flatMap((s) => (s.aside === undefined ? s.missions : []))
  const all = list.reduce((n, m) => n + (stars[m.id] ?? 0), 0)
  return (
    <div className="space-y-4">
      <p className="flex items-baseline justify-between text-sm text-fg/80"><span>{intro}</span><span className="shrink-0 pl-3 font-mono">★ {all}/{list.length * 3}</span></p>
      {sets.map((c) => c.aside !== undefined ? c.missions.map((m) => (
        <button key={m.id} type="button" aria-pressed={m.id === chosen.id} onClick={() => onChoose(m)} className={cx('flex min-h-[64px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors', FOCUS, m.id === chosen.id ? 'border-accent bg-accent/15' : 'border-border bg-background')}>
          <span aria-hidden className="text-3xl">{m.icon}</span>
          <span className="min-w-0 flex-1"><b className="block text-sm">{c.name}</b><span className="block text-xs text-fg/70">{c.aside}</span></span>
          <StarRow n={stars[m.id] ?? 0} className="text-base" />
        </button>
      )) : (
        <section key={c.name} aria-label={c.name}>
          <h3 className="mb-1.5 text-sm font-semibold text-fg/80">{c.name}</h3>
          <div className="grid grid-cols-4 gap-1.5">
            {c.missions.map((m) => {
              const open = isOpen(m.id, stars)
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!open}
                  aria-pressed={m.id === chosen.id}
                  aria-label={`${callOf(m)}: ${m.name}${open ? `, ${stars[m.id] ?? 0} sao` : ', chưa mở'}`}
                  onClick={() => onChoose(m)}
                  className={cx('min-h-[76px] rounded-xl border px-1 py-2 text-center transition-colors', FOCUS, m.id === chosen.id ? 'border-accent bg-accent/15' : 'border-border bg-background', !open && 'opacity-45')}
                >
                  <span aria-hidden className="block text-2xl leading-8">{open ? m.icon : '🔒'}</span>
                  {open ? <StarRow n={stars[m.id] ?? 0} className="text-sm" /> : <span className="font-mono text-xs text-fg/70">{numberOf(m)}</span>}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <div className="rounded-2xl border border-border bg-background p-4" data-testid="mission">
        <p className="font-display text-lg font-semibold">{callOf(chosen)}: {chosen.name}</p>
        <p className="mt-1 text-sm text-fg/80">{chosen.text}</p>
        <ul className="mt-3 space-y-1 text-sm">
          <li><span aria-hidden className="mr-1.5 text-accent-soft">★</span>{aimOf(chosen)}</li>
          {chosen.goals.map((g) => <li key={goalText(g)}><span aria-hidden className="mr-1.5 text-accent-soft">★</span>{goalText(g)}</li>)}
        </ul>
        <p className="mt-3 text-xs text-fg/60">Bản đồ: {landOf(chosen)}{chosen.setup.mode === 'quan' && `. Bạn có ${chosen.setup.gold?.[0]} vàng`}</p>
        <button type="button" onClick={onStart} className={`${PRIMARY} mt-4 min-h-[52px] w-full text-base`}>Vào {callOf(chosen).toLowerCase()}</button>
      </div>
    </div>
  )
}
