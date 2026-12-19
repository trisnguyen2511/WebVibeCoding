'use client'
// Leo Tháp screens shown between floors: pick a perk, and the end of a climb.

import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'
import { PERK_BY_ID, PerkId, TOWER_FLOORS, TowerRun } from '@/lib/games/doodle-duel/tower'

function Climb({ run }: { run: TowerRun }) {
  return (
    <div className="flex items-end justify-center gap-1.5">
      {TOWER_FLOORS.map((f, i) => {
        const done = i < run.floor
        const here = i === run.floor
        return (
          <div key={i} className="flex flex-col items-center gap-1">
            <span className={`text-lg ${here ? 'animate-bounce' : ''}`}>{here ? '🧙' : done ? '✅' : DIFFICULTIES[f.difficulty].avatar}</span>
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
      <div className="flex justify-between text-[11px] text-muted">
        <span>Máu mang theo</span>
        <span className="font-mono text-fg">
          {run.hp}/{run.maxHp}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full bg-accent" style={{ width: `${(run.hp / run.maxHp) * 100}%` }} />
      </div>
      {run.perks.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {run.perks.map((p, i) => (
            <span key={i} className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] text-fg" title={PERK_BY_ID[p].desc}>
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
        <p className="text-xs text-muted">Kế tiếp: {next.title} — {DIFFICULTIES[next.difficulty].avatar} {DIFFICULTIES[next.difficulty].botName}</p>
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
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-left transition hover:border-accent hover:bg-accent/10 active:scale-[0.98]"
              >
                <span className="text-3xl">{p.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-sm font-bold text-fg">{p.name}</span>
                  <span className="block text-xs text-muted">{p.desc}</span>
                </span>
                <span className="text-accent-soft">➜</span>
              </button>
            )
          })}
        </div>
      </section>
      <button onClick={onQuit} className="w-full rounded-xl border border-border py-2 text-xs text-muted">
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
        <p className="mt-1 text-sm text-muted">
          {won ? 'Bạn đã hạ cả Trùm Cuối. Huyền thoại khu phố!' : `Đã qua ${cleared}/${TOWER_FLOORS.length} tầng.`}{' '}
          Kỷ lục: <b className="font-mono text-fg">{best}/{TOWER_FLOORS.length}</b>
        </p>
        <div className="mt-4">
          <Climb run={run} />
        </div>
        <Hp run={run} />
      </section>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={onLobby} className="rounded-xl border border-border py-2.5 text-sm font-semibold text-fg">
          Về sảnh
        </button>
        <button onClick={onAgain} className="rounded-xl bg-accent py-2.5 text-sm font-bold text-white">
          Leo lại 🗼
        </button>
      </div>
    </div>
  )
}
