'use client'
// Leo Tháp screens shown between floors: pick a perk, and the end of a climb.

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { PERK_BY_ID, PerkId, TOWER_BEST_KEY, TOWER_FLOORS, TowerRun, readBest } from '@/lib/games/doodle-duel/tower'
import {
  FLOOR_HEAL_HINT,
  PERK_GROUP_LABEL,
  TOWER_RECORD_KEY,
  TowerRecordMemo,
  buildSummary,
  floorLadder,
  floorOpponent,
  noteTowerScreen,
  parseRecordMemo,
  perkCounts,
  perkGroup,
  perkPreview,
  perkStackTag,
  recordGain,
} from '@/lib/games/doodle-duel/tower-ux'
import { FOCUS, Pill, TEXT_2, TEXT_3 } from './ui'

const TOTAL = TOWER_FLOORS.length

/** Remembers the record a climb started from, so the end screen can say "Kỷ lục mới". */
function useRecordMemo(seed: number, savedBest: number | null): TowerRecordMemo | null {
  const [memo, setMemo] = useState<TowerRecordMemo | null>(null)
  useEffect(() => {
    try {
      const best = savedBest ?? readBest(localStorage.getItem(TOWER_BEST_KEY))
      const next = noteTowerScreen(parseRecordMemo(localStorage.getItem(TOWER_RECORD_KEY)), seed, best)
      localStorage.setItem(TOWER_RECORD_KEY, JSON.stringify(next))
      setMemo(next)
    } catch {
      /* storage off: no record badge */
    }
  }, [seed, savedBest])
  return memo
}

/** Floor map: cleared ✓, the floor you're on, the boss at the top, and your record flag. */
function Ladder({ run, phase, record }: { run: TowerRun; phase: 'between' | 'lost' | 'won'; record: number | null }) {
  const steps = floorLadder(run, phase)
  const here = steps.find((s) => s.state === 'next' || s.state === 'failed')
  const label =
    phase === 'won'
      ? `Bản đồ tháp: đã qua cả ${TOTAL} tầng`
      : `Bản đồ tháp: đã qua ${run.floor} trên ${TOTAL} tầng${here ? `, ${phase === 'lost' ? 'gục ở' : 'sắp leo'} tầng ${here.n}` : ''}`
  return (
    <ol aria-label={label} className="grid grid-cols-7 items-end gap-1">
      {steps.map((s) => {
        const cur = s.state === 'next'
        const tile =
          s.state === 'cleared'
            ? 'border-accent bg-accent text-white'
            : cur
              ? 'border-accent-soft bg-accent/20 text-fg ring-2 ring-accent-soft/60'
              : s.state === 'failed'
                ? 'border-fg/40 border-dashed bg-overlay/[0.06] text-fg/70'
                : 'border-border bg-surface text-fg/50'
        const isRecord = record !== null && record > 0 && s.n === record
        return (
          <li key={s.n} className="flex flex-col items-center gap-1" aria-hidden>
            <span className={`text-sm leading-none ${cur ? 'animate-bounce motion-reduce:animate-none' : ''}`}>
              {cur ? '🧙' : s.state === 'failed' ? '💥' : s.boss ? '👑' : s.avatar}
            </span>
            <span className={`relative grid w-full place-items-center rounded-lg border font-mono text-xs font-bold ${tile}`} style={{ height: 24 + (s.n - 1) * 3 }}>
              {s.state === 'cleared' ? '✓' : s.state === 'failed' ? '✖' : s.n}
              {isRecord && (
                <span className="absolute -right-1 -top-2 text-[11px]" title="Kỷ lục">
                  🚩
                </span>
              )}
            </span>
            <span className={`font-mono text-[10px] leading-none ${cur ? 'font-bold text-accent-soft' : TEXT_3}`}>{s.boss ? 'TRÙM' : `T${s.n}`}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** Current health, with an optional preview of a perk's change (ghost segment). */
function HpBar({ run, preview }: { run: TowerRun; preview?: { to: number; maxTo: number } | null }) {
  const to = preview?.to ?? run.hp
  const max = preview?.maxTo ?? run.maxHp
  const changed = !!preview && (to !== run.hp || max !== run.maxHp)
  return (
    <div>
      <div className={`flex items-baseline justify-between gap-2 text-[11px] ${TEXT_2}`}>
        <span className="min-w-0 truncate">
          ❤️ Máu tầng sau <span className={TEXT_3}>(đã {FLOOR_HEAL_HINT})</span>
        </span>
        <span className="shrink-0 whitespace-nowrap font-mono text-sm font-semibold text-fg">
          {changed ? (
            <>
              <span className={TEXT_3}>{run.hp}</span> → <span className="text-accent-soft">{to}</span>/{max}
            </>
          ) : (
            <>
              {run.hp}/{run.maxHp}
            </>
          )}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`Máu mang theo: ${to} trên ${max}`}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={to}
        className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-overlay/10"
      >
        {changed && <div className="absolute inset-y-0 left-0 rounded-full bg-accent-soft/60" style={{ width: `${(to / max) * 100}%` }} />}
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${(run.hp / max) * 100}%` }}
        />
      </div>
    </div>
  )
}

/** Owned perks as chips with counts + what they add up to. */
function Build({ perks, title = 'Bùa đang có' }: { perks: PerkId[]; title?: string }) {
  const counts = perkCounts(perks)
  const lines = buildSummary(perks)
  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xs font-semibold text-fg">{title}</h3>
        <span className="font-mono text-[11px] text-accent-soft" aria-label={`${perks.length} lá bùa`}>
          {perks.length} lá
        </span>
      </div>
      {counts.length === 0 ? (
        <p className={`mt-1 text-[11px] ${TEXT_3}`}>Chưa có lá nào — chọn lá đầu tiên bên dưới.</p>
      ) : (
        <>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {counts.map(({ id, count }) => (
              <li
                key={id}
                className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 py-0.5 pl-1.5 pr-2 text-[11px] text-fg"
                title={PERK_BY_ID[id].desc}
              >
                <span aria-hidden>{PERK_BY_ID[id].emoji}</span>
                {PERK_BY_ID[id].name}
                {count > 1 && <span className="font-mono font-bold text-accent-soft">×{count}</span>}
              </li>
            ))}
          </ul>
          {lines.length > 0 && <p className={`mt-1.5 text-[11px] leading-snug ${TEXT_2}`}>{lines.join(' · ')}</p>}
        </>
      )}
    </div>
  )
}

/** Who waits on the next floor. */
function NextFoe({ floor }: { floor: number }) {
  const o = floorOpponent(floor)
  if (!o) return null
  return (
    <div className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${o.boss ? 'border-accent-soft/70 bg-accent/10' : 'border-border bg-surface'}`}>
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-overlay/[0.06] text-2xl">
        {o.avatar}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className={`text-[10px] font-semibold uppercase tracking-wide ${TEXT_3}`}>Tầng kế</span>
          <span className="font-mono text-[11px] font-bold text-accent-soft">
            {o.n}/{TOTAL}
          </span>
          {o.boss && <Pill tone="solid">👑 TRÙM CUỐI</Pill>}
        </div>
        <p className="truncate font-display text-sm font-bold text-fg">
          {o.botName} <span className={`font-sans text-xs font-normal ${TEXT_2}`}>· {o.name}</span>
        </p>
        <p className={`truncate text-[11px] ${TEXT_2}`}>
          {o.level} · {o.style}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <div className={`text-[10px] ${TEXT_3}`}>Máu địch</div>
        <div className="font-mono text-sm font-bold text-fg">{o.hp}</div>
      </div>
    </div>
  )
}

export function PerkPick({ run, choices, onPick, onQuit }: { run: TowerRun; choices: PerkId[]; onPick: (p: PerkId) => void; onQuit: () => void }) {
  const [sel, setSel] = useState<number | null>(null)
  const [confirmQuit, setConfirmQuit] = useState(false)
  const cards = useRef<(HTMLButtonElement | null)[]>([])
  const stayRef = useRef<HTMLButtonElement | null>(null)
  const memo = useRecordMemo(run.seed, null)
  const picked = sel !== null ? choices[sel] : null
  const preview = picked ? perkPreview(run, picked).hp : null
  const nextN = run.floor + 1

  const choose = (i: number) => {
    setSel(i)
    cards.current[i]?.focus()
  }
  const confirm = () => {
    if (picked) onPick(picked)
  }

  // Keyboard: 1/2/3 picks a card, Enter climbs, Esc backs out of "Bỏ cuộc".
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'Escape' && confirmQuit) {
        setConfirmQuit(false)
        return
      }
      if (confirmQuit) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= choices.length) {
        e.preventDefault()
        setSel(n - 1)
        cards.current[n - 1]?.focus()
      } else if (e.key === 'Enter' && picked && !(e.target instanceof HTMLButtonElement && !e.target.dataset.perk)) {
        e.preventDefault()
        onPick(picked)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [choices.length, confirmQuit, picked, onPick])

  useEffect(() => {
    if (confirmQuit) stayRef.current?.focus()
  }, [confirmQuit])

  const onArrow = (e: ReactKeyboardEvent, i: number) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      choose((i + 1) % choices.length)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      choose((i - 1 + choices.length) % choices.length)
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-3">
      <section className="space-y-3 rounded-3xl border border-accent/40 bg-surface p-3.5">
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="text-3xl leading-none">
            🗼
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold leading-tight text-fg">Qua tầng {run.floor}!</h2>
            <p className={`text-[11px] ${TEXT_2}`}>
              Còn <span className="font-mono font-semibold text-fg">{TOTAL - run.floor}</span> tầng tới đỉnh
              {memo && memo.startBest > 0 && (
                <>
                  {' '}
                  · 🚩 Kỷ lục{' '}
                  <span className="font-mono font-semibold text-fg">
                    {memo.startBest}/{TOTAL}
                  </span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmQuit(true)}
            aria-haspopup="dialog"
            className={`min-h-[44px] shrink-0 rounded-xl border border-border px-3 text-xs font-semibold ${TEXT_2} hover:text-fg ${FOCUS}`}
          >
            Bỏ cuộc
          </button>
        </div>
        <Ladder run={run} phase="between" record={memo?.startBest ?? null} />
        <HpBar run={run} preview={preview} />
        <div className="border-t border-border pt-3">
          <Build perks={run.perks} />
        </div>
      </section>

      <NextFoe floor={run.floor} />

      <section aria-labelledby="perk-title">
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h3 id="perk-title" className="font-display text-sm font-semibold text-fg">
            Chọn 1 trong <span className="font-mono">{choices.length}</span> lá bùa
          </h3>
          <span className={`hidden text-[10px] sm:inline ${TEXT_3}`}>
            Phím <kbd className="font-mono">1</kbd>–<kbd className="font-mono">{choices.length}</kbd> để chọn
          </span>
        </div>
        <div role="radiogroup" aria-labelledby="perk-title" className="grid gap-2">
          {choices.map((id, i) => {
            const p = PERK_BY_ID[id]
            const pv = perkPreview(run, id)
            const on = sel === i
            return (
              <button
                key={id}
                ref={(el) => {
                  cards.current[i] = el
                }}
                type="button"
                role="radio"
                aria-checked={on}
                data-perk={id}
                tabIndex={sel === null ? (i === 0 ? 0 : -1) : on ? 0 : -1}
                onClick={() => setSel(i)}
                onDoubleClick={() => onPick(id)}
                onKeyDown={(e) => onArrow(e, i)}
                className={`relative flex min-h-[72px] w-full items-start gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                  on ? 'border-accent bg-accent/15' : 'border-border bg-surface hover:border-accent/60'
                } ${FOCUS}`}
              >
                <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-3xl">
                  {p.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1">
                    <span className="font-display text-base font-bold text-fg">{p.name}</span>
                    <Pill tone="quiet">{PERK_GROUP_LABEL[perkGroup(id)]}</Pill>
                    <Pill tone={p.stacks ? 'outline' : 'solid'}>{perkStackTag(id, pv.owned)}</Pill>
                  </span>
                  <span className={`mt-0.5 block text-xs leading-snug ${TEXT_2}`}>{pv.effect}</span>
                  {pv.stack && <span className="mt-1 block font-mono text-[11px] leading-snug text-accent-soft">{pv.stack}</span>}
                  {pv.hp && (
                    <span className="mt-1 block text-[11px] leading-snug text-accent-soft">
                      Máu{' '}
                      <span className="font-mono">
                        {pv.hp.from}/{pv.hp.maxFrom} → {pv.hp.to}/{pv.hp.maxTo}
                      </span>
                      {pv.hp.wasted > 0 && (
                        <span className={TEXT_3}>
                          {' '}
                          (phí <span className="font-mono">{pv.hp.wasted}</span> vì đầy)
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border font-mono text-[11px] font-bold ${on ? 'border-accent bg-accent text-white' : 'border-fg/25 text-fg/50'}`}
                >
                  {on ? '✓' : i + 1}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <div className="sticky bottom-0 z-10 -mx-4 bg-gradient-to-t from-background via-background/95 to-background/0 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-5">
        {confirmQuit ? (
          <div role="alertdialog" aria-labelledby="quit-title" aria-describedby="quit-desc" className="rounded-2xl border border-border bg-surface p-3">
            <p id="quit-title" className="font-display text-sm font-bold text-fg">
              Bỏ cuộc lượt leo này?
            </p>
            <p id="quit-desc" className={`mt-0.5 text-[11px] leading-snug ${TEXT_2}`}>
              Mất <span className="font-mono">{run.perks.length}</span> lá bùa và tiến độ{' '}
              <span className="font-mono">
                {run.floor}/{TOTAL}
              </span>{' '}
              tầng. Kỷ lục vẫn được giữ.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                ref={stayRef}
                type="button"
                onClick={() => setConfirmQuit(false)}
                className={`min-h-[44px] rounded-xl bg-accent text-sm font-bold text-white ${FOCUS}`}
              >
                Leo tiếp
              </button>
              <button type="button" onClick={onQuit} className={`min-h-[44px] rounded-xl border border-border text-sm font-semibold text-fg ${FOCUS}`}>
                Bỏ cuộc
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={confirm}
            disabled={!picked}
            className={`min-h-[56px] w-full rounded-2xl px-4 text-base font-bold transition motion-reduce:transition-none ${
              picked
                ? 'bg-accent text-white shadow-lg shadow-accent/30 active:scale-[0.98] motion-reduce:active:scale-100'
                : 'cursor-not-allowed border border-border bg-surface text-fg/50'
            } ${FOCUS}`}
          >
            {picked ? (
              <>
                {PERK_BY_ID[picked].emoji} Lấy {PERK_BY_ID[picked].name} · Leo tầng <span className="font-mono">{nextN}</span>
              </>
            ) : (
              'Chạm 1 lá bùa để chọn'
            )}
          </button>
        )}
      </div>
    </div>
  )
}

export function TowerEnd({ run, won, best, onAgain, onLobby }: { run: TowerRun; won: boolean; best: number; onAgain: () => void; onLobby: () => void }) {
  const cleared = run.floor
  const memo = useRecordMemo(run.seed, best)
  const gain = recordGain(memo, run.seed, cleared, best)
  const foe = won ? null : floorOpponent(run.floor)
  const againRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => againRef.current?.focus({ preventScroll: true }), [])

  return (
    <div className="mx-auto max-w-md space-y-3 pb-8">
      <section className={`rounded-3xl border bg-surface p-5 text-center ${gain > 0 || won ? 'border-accent' : 'border-accent/40'}`}>
        <div aria-hidden className="text-6xl">
          {won ? '🏆' : gain > 0 ? '🏅' : '🪦'}
        </div>
        {gain > 0 && (
          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs font-bold text-white" role="status">
            KỶ LỤC MỚI! <span className="font-mono">+{gain}</span> tầng
          </p>
        )}
        <h2 className="mt-2 font-display text-2xl font-bold text-fg">{won ? 'CHINH PHỤC THÁP!' : `Dừng ở tầng ${cleared + 1}`}</h2>
        <p className={`mt-1 text-sm ${TEXT_2}`}>
          {won ? 'Bạn đã hạ cả Trùm Cuối. Huyền thoại khu phố!' : foe ? `${foe.avatar} ${foe.botName} chặn bạn ở “${foe.name}”.` : ''}
        </p>

        <dl className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-overlay/[0.05] p-2">
            <dt className={`text-[10px] ${TEXT_3}`}>Đã qua</dt>
            <dd className="font-mono text-lg font-bold text-fg">
              {cleared}
              <span className={`text-xs ${TEXT_3}`}>/{TOTAL}</span>
            </dd>
          </div>
          <div className={`rounded-xl p-2 ${gain > 0 ? 'bg-accent/20 ring-1 ring-accent' : 'bg-overlay/[0.05]'}`}>
            <dt className={`text-[10px] ${gain > 0 ? 'text-accent-soft' : TEXT_3}`}>Kỷ lục</dt>
            <dd className="font-mono text-lg font-bold text-fg">
              {best}
              <span className={`text-xs ${TEXT_3}`}>/{TOTAL}</span>
            </dd>
          </div>
          <div className="rounded-xl bg-overlay/[0.05] p-2">
            <dt className={`text-[10px] ${TEXT_3}`}>Bùa</dt>
            <dd className="font-mono text-lg font-bold text-fg">{run.perks.length}</dd>
          </div>
        </dl>

        <div className="mt-4">
          <Ladder run={run} phase={won ? 'won' : 'lost'} record={null} />
        </div>
        {!won && best > cleared && (
          <p className={`mt-3 text-[11px] ${TEXT_2}`}>
            Thêm <span className="font-mono font-semibold text-fg">{best - cleared}</span> tầng nữa là bằng kỷ lục.
          </p>
        )}
      </section>

      {run.perks.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-3.5">
          <Build perks={run.perks} title="Bộ bùa lượt này" />
        </section>
      )}

      <div className="space-y-2 pt-1">
        <button
          ref={againRef}
          type="button"
          onClick={onAgain}
          className={`min-h-[56px] w-full rounded-2xl bg-accent text-base font-bold text-white shadow-lg shadow-accent/30 active:scale-[0.98] motion-reduce:active:scale-100 ${FOCUS}`}
        >
          🗼 Leo lại
        </button>
        <button type="button" onClick={onLobby} className={`min-h-[44px] w-full rounded-xl border border-border text-sm font-semibold text-fg ${FOCUS}`}>
          Về sảnh
        </button>
      </div>
    </div>
  )
}
