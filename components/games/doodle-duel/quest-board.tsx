'use client'
import { useState } from 'react'
import type { MatchMode } from '@/lib/games/doodle-duel/achievements'
import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'
import { MatchRecord, QuestState, historyStats, isQuestDone, questText, questsForDay } from '@/lib/games/doodle-duel/quests'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const MODE_LABEL: Record<MatchMode, string> = {
  easy: `${DIFFICULTIES.easy.avatar} ${DIFFICULTIES.easy.label}`,
  normal: `${DIFFICULTIES.normal.avatar} ${DIFFICULTIES.normal.label}`,
  hard: `${DIFFICULTIES.hard.avatar} ${DIFFICULTIES.hard.label}`,
  nightmare: `${DIFFICULTIES.nightmare.avatar} ${DIFFICULTIES.nightmare.label}`,
  practice: '🎃 Luyện tập',
  online: '👥 Online',
  tower: '🗼 Leo Tháp',
  daily: '📅 Thử thách',
  boss: '👑 Đấu Trùm',
}

/** Quests needed for the Găng Mực Tàu glove (achievement quests-15). */
const GLOVE_GOAL = 15

const secs = (ms: number) => `${Math.round(ms / 1000)}s`

function HistoryRow({ r }: { r: MatchRecord }) {
  return (
    <li className="flex items-center gap-2 rounded-xl border border-border bg-background px-2 py-1.5">
      <span
        className={`w-9 shrink-0 rounded-md py-0.5 text-center font-mono text-[10px] font-bold ${
          r.mode === 'practice' ? 'bg-white/5 text-muted' : r.won ? 'bg-accent/30 text-fg' : 'bg-white/5 text-muted'
        }`}
      >
        {r.mode === 'practice' ? '—' : r.won ? 'THẮNG' : 'THUA'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] text-fg">
          {MODE_LABEL[r.mode]} <span className="text-muted">· {r.top.map((id) => getWeapon(id).emoji).join('')}</span>
          {r.fusions > 0 && <span className="text-accent-soft"> · ⚗️{r.fusions}</span>}
        </span>
        <span className="block font-mono text-[10px] text-muted">
          {secs(r.durationMs)} · ❤️ {r.hpLeft}/{r.maxHp} · 💥 {r.damage} · ✨ {r.perfects}
        </span>
      </span>
      <span className="shrink-0 font-mono text-[9px] text-muted">{r.day.slice(5).split('-').reverse().join('/')}</span>
    </li>
  )
}

/** Lobby card: today's three quests, the streak, and the last matches. */
export function QuestBoard({ state }: { state: QuestState }) {
  const [showHistory, setShowHistory] = useState(false)
  const quests = questsForDay(state.day)
  const doneToday = quests.filter((q) => isQuestDone(state, q)).length
  const stats = historyStats(state.history)
  return (
    <section className="rounded-2xl border border-border bg-surface p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-fg">📜 Nhiệm vụ hôm nay</h3>
        <span className="font-mono text-[10px] text-muted">
          {doneToday}/3{state.streak > 0 ? ` · 🔥 ${state.streak} ngày` : ''}
        </span>
      </div>
      <ul className="mt-2 grid gap-1.5">
        {quests.map((q) => {
          const cur = Math.min(q.target, state.progress[q.id] ?? 0)
          const done = cur >= q.target
          return (
            <li key={q.id} className={`rounded-xl border px-2.5 py-2 ${done ? 'border-accent/50 bg-accent/10' : 'border-border bg-background'}`}>
              <div className="flex items-center gap-2">
                <span className="text-lg leading-none">{q.emoji}</span>
                <span className={`min-w-0 flex-1 text-xs ${done ? 'text-accent-soft line-through decoration-accent-soft/50' : 'text-fg'}`}>{questText(q)}</span>
                <span className="shrink-0 font-mono text-[10px] text-muted">{'★'.repeat(q.tier)}</span>
                <span className="w-12 shrink-0 text-right font-mono text-[10px] text-accent-soft">{done ? '✓' : `${cur}/${q.target}`}</span>
              </div>
              {!done && (
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${(cur / q.target) * 100}%` }} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-2 font-mono text-[10px] text-muted">
        Đã xong {state.done} nhiệm vụ
        {state.done < GLOVE_GOAL ? ` · còn ${GLOVE_GOAL - state.done} để mở 🖌️ Găng Mực Tàu` : ' · 🖌️ Găng Mực Tàu đã mở'} · nhiệm vụ mới mỗi ngày
      </p>
      {state.history.length > 0 && (
        <div className="mt-2 border-t border-border pt-2">
          <button onClick={() => setShowHistory((v) => !v)} className="flex min-h-[40px] w-full items-center justify-between text-left" aria-expanded={showHistory}>
            <span className="text-xs font-semibold text-fg">🕘 Lịch sử {state.history.length} trận gần đây</span>
            <span className="font-mono text-[10px] text-muted">
              {stats.played > 0 && `${stats.wins}/${stats.played} thắng · ${Math.round(stats.winRate * 100)}% `}
              {showHistory ? '▲' : '▼'}
            </span>
          </button>
          {showHistory && (
            <ul className="mt-2 grid gap-1">
              {state.history.map((r, i) => (
                <HistoryRow key={i} r={r} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
