'use client'
// Leo Tháp screens shown between floors: pick a perk, and the end of a climb.

import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'
import { PERK_BY_ID, PerkId, TOWER_FLOORS, TowerRun } from '@/lib/games/doodle-duel/tower'
import { FOCUS, ProgressBar, TEXT_2 } from './ui'

function Climb({ run }: { run: TowerRun }) {
  return (
    <div className="flex items-end justify-center gap-1.5" role="img" aria-label={`Tháp: đã qua ${run.floor}/${TOWER_FLOORS.length} tầng`}>
      {TOWER_FLOORS.map((f, i) => {
        const done = i < run.floor
        const here = i === run.floor
        return (
          <div key={i} className="flex flex-col items-center gap-1">
            <span aria-hidden className={`text-lg ${here ? 'animate-bounce motion-reduce:animate-none' : ''}`}>{here ? '🧙' : done ? '✅' : DIFFICULTIES[f.difficulty].avatar}</span>
            <div
              className={`w-7 rounded-md border ${done ? 'border-accent bg-accent/40' : here ? 'border-accent-soft bg-accent/20' : 'border-border bg-surface'}`}
              style={{ height: 14 + i * 7 }}
            />
          </div>
        )
      })}
    </div>
  )
}

function Hp({ run }: { run: TowerRun }) {
  return (
    <div className="mt-3">
      <div className={`flex justify-between text-[11px] ${TEXT_2}`}>
        <span>❤️ Máu mang theo</span>
        <span className="font-mono font-semibold text-fg">
          {run.hp}/{run.maxHp}
        </span>
      </div>
      <ProgressBar value={run.hp / run.maxHp} size="md" label={`Máu mang theo: ${run.hp} trên ${run.maxHp}`} className="mt-1" />
      {run.perks.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {run.perks.map((p, i) => (
            <span key={i} className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[11px] text-fg" title={PERK_BY_ID[p].desc}>
              {PERK_BY_ID[p].emoji} {PERK_BY_ID[p].name}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export function PerkPick({ run, choices, onPick, onQuit }: { run: TowerRun; choices: PerkId[]; onPick: (p: PerkId) => void; onQuit: () => void }) {
  const next = TOWER_FLOORS[run.floor]
  return (
    <div className="mx-auto max-w-md space-y-4 pb-10">
      <section className="rounded-3xl border border-accent/40 bg-surface p-5 text-center">
        <div className="text-4xl">🗼</div>
        <h2 className="mt-1 font-display text-xl font-bold text-fg">Qua tầng {run.floor}!</h2>
        <p className={`text-xs ${TEXT_2}`}>Kế tiếp: {next.title} — {DIFFICULTIES[next.difficulty].avatar} {DIFFICULTIES[next.difficulty].botName}</p>
        <div className="mt-4">
          <Climb run={run} />
        </div>
        <Hp run={run} />
      </section>
      <section>
        <h3 className="mb-2 text-center font-display text-sm font-semibold text-fg">Chọn 1 lá bùa</h3>
        <div className="grid gap-2">
          {choices.map((id) => {
            const p = PERK_BY_ID[id]
            return (
              <button
                key={id}
                onClick={() => onPick(id)}
                className={`flex min-h-[64px] items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-left transition hover:border-accent hover:bg-accent/10 active:scale-[0.98] motion-reduce:active:scale-100 ${FOCUS}`}
              >
                <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-3xl">
                  {p.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-sm font-bold text-fg">{p.name}</span>
                  <span className={`block text-xs leading-snug ${TEXT_2}`}>{p.desc}</span>
                </span>
                <span aria-hidden className="rounded-full border border-accent/50 px-2.5 py-1 text-[11px] font-semibold text-accent-soft">
                  Chọn
                </span>
              </button>
            )
          })}
        </div>
      </section>
      <button onClick={onQuit} className={`min-h-[44px] w-full rounded-xl border border-border py-2 text-xs ${TEXT_2} hover:text-fg ${FOCUS}`}>
        Bỏ cuộc, về sảnh
      </button>
    </div>
  )
}

export function TowerEnd({ run, won, best, onAgain, onLobby }: { run: TowerRun; won: boolean; best: number; onAgain: () => void; onLobby: () => void }) {
  const cleared = run.floor
  return (
    <div className="mx-auto max-w-md space-y-4 pb-10">
      <section className="rounded-3xl border border-accent/40 bg-surface p-6 text-center">
        <div className="text-6xl">{won ? '🏆' : '🪦'}</div>
        <h2 className="mt-2 font-display text-2xl font-bold text-fg">{won ? 'CHINH PHỤC THÁP!' : `Dừng ở tầng ${cleared + 1}`}</h2>
        <p className={`mt-1 text-sm ${TEXT_2}`}>
          {won ? 'Bạn đã hạ cả Trùm Cuối. Huyền thoại khu phố!' : `Đã qua ${cleared}/${TOWER_FLOORS.length} tầng.`}{' '}
          Kỷ lục: <b className="font-mono text-fg">{best}/{TOWER_FLOORS.length}</b>
        </p>
        <div className="mt-4">
          <Climb run={run} />
        </div>
        <Hp run={run} />
      </section>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={onLobby} className={`min-h-[44px] rounded-xl border border-border py-2.5 text-sm font-semibold text-fg ${FOCUS}`}>
          Về sảnh
        </button>
        <button onClick={onAgain} className={`min-h-[44px] rounded-xl bg-accent py-2.5 text-sm font-bold text-white ${FOCUS}`}>
          Leo lại 🗼
        </button>
      </div>
    </div>
  )
}
