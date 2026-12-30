'use client'
import { useMemo, useState } from 'react'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { FOCUS, PRIMARY, SECONDARY, Switch } from '@/components/tool-ui'
import { makeTeams, teamSizes, teamsText, type TeamPlan } from '@/lib/lucky-wheel'
import { randomInt } from '@/lib/password'

const STEP = `h-11 w-11 shrink-0 rounded-xl border border-border bg-background text-lg text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-30 ${FOCUS}`

/** "3, 3, 2" → "2 đội 3 người, 1 đội 2 người" */
function describeSizes(sizes: number[]): string {
  const groups = new Map<number, number>()
  sizes.forEach((s) => groups.set(s, (groups.get(s) ?? 0) + 1))
  return Array.from(groups.entries()).map(([size, teams]) => `${teams} đội ${size} người`).join(', ')
}

/** Splits the wheel's list into teams. Every line is one person; weights do not count here. */
export function Teams({ names, colors }: { names: string[]; colors: readonly string[] }) {
  const [by, setBy] = useState<TeamPlan['by']>('teams')
  const [count, setCount] = useState({ teams: 2, size: 2 })
  const [split, setSplit] = useState<{ teams: string[][]; of: string; round: number } | null>(null)
  const { copied, copy } = useCopyToClipboard()

  const people = names.length
  const max = Math.max(1, by === 'teams' ? people : people - 1)
  const min = by === 'teams' ? Math.min(2, max) : 1
  const asked = Math.max(min, Math.min(count[by], max))
  const plan: TeamPlan = { by, count: asked }
  const sizes = useMemo(() => teamSizes(people, { by, count: asked }), [people, by, asked])
  const listKey = names.join('\n')
  const stale = split !== null && split.of !== listKey

  const step = (d: number) => setCount((c) => ({ ...c, [by]: Math.min(max, Math.max(min, Math.min(c[by], max) + d)) }))
  const divide = () => setSplit((s) => ({ teams: makeTeams(names, plan, randomInt), of: listKey, round: (s?.round ?? 0) + 1 }))

  return (
    <div className="flex w-full flex-col gap-4">
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="mb-3.5 font-display text-base font-semibold text-fg">Chia đội</h2>
        <Switch label="Chia theo" value={by} options={[['teams', 'Theo số đội'], ['size', 'Theo số người']]} onChange={setBy} />

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-sm text-fg/80">{by === 'teams' ? 'Số đội' : 'Mỗi đội tối đa'}</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => step(-1)} disabled={asked <= min} aria-label="Giảm" className={STEP}>−</button>
            <span aria-live="polite" className="w-10 text-center font-mono text-xl font-semibold text-fg">{asked}</span>
            <button type="button" onClick={() => step(1)} disabled={asked >= max} aria-label="Tăng" className={STEP}>+</button>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-fg/70">
          {people < 2
            ? 'Cần ít nhất 2 người trong danh sách.'
            : <><span className="font-mono text-fg">{people}</span> người → <span className="font-mono text-fg">{sizes.length}</span> đội: {describeSizes(sizes)}.</>}
        </p>

        <button type="button" onClick={divide} disabled={people < 2} className={`mt-4 w-full ${PRIMARY}`}>
          {split ? '🔀 Chia lại' : '🎲 Chia đội'}
        </button>
      </section>

      {split && (
        <section aria-label="Kết quả chia đội" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          {stale && (
            <p role="status" className="mb-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-400 [[data-theme=light]_&]:text-amber-700">
              Danh sách đã đổi sau lần chia này. Bấm “Chia lại” để cập nhật.
            </p>
          )}
          <ol key={split.round} role="list" className="grid gap-2.5 sm:grid-cols-2">
            {split.teams.map((team, i) => (
              <li key={i} className="min-w-0 rounded-xl border border-border bg-background p-3 motion-safe:animate-pop-in" style={{ animationDelay: `${Math.min(i, 12) * 40}ms`, animationFillMode: 'backwards' }}>
                <p className="mb-1.5 flex items-center gap-2">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[i % colors.length] }} />
                  <span className="font-display text-sm font-semibold text-fg">Đội {i + 1}</span>
                  <span className="ml-auto font-mono text-xs text-fg/60">{team.length} người</span>
                </p>
                <ul role="list" className="space-y-0.5">
                  {team.map((name, j) => <li key={j} className="break-words text-sm text-fg/90">{name}</li>)}
                </ul>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => copy(teamsText(split.teams))} className={`mt-3 w-full ${SECONDARY}`}>
            {copied ? '✓ Đã copy' : 'Copy kết quả để gửi vào nhóm chat'}
          </button>
        </section>
      )}
    </div>
  )
}
