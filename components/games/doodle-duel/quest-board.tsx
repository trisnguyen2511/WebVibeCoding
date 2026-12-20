'use client'
import { useState } from 'react'
import type { MatchMode } from '@/lib/games/doodle-duel/achievements'
import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'
import { MatchRecord, QuestState, historyStats, isQuestDone, questText, questsForDay } from '@/lib/games/doodle-duel/quests'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { fraction, itemState } from '@/lib/games/doodle-duel/panel-ui'
import { FOCUS, PANEL, PanelHeader, Pill, ProgressBar, ROW, Stars, StateDot, TAP, TEXT_2, TEXT_3 } from './ui'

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
  const result = r.mode === 'practice' ? 'TẬP' : r.won ? 'THẮNG' : 'THUA'
  return (
    <li className={`flex items-center gap-2 px-2 py-1.5 ${ROW}`}>
      <span
        className={`w-12 shrink-0 rounded-md py-1 text-center font-mono text-[10px] font-bold ${
          r.mode === 'practice' ? 'bg-overlay/[0.06] text-fg/50' : r.won ? 'bg-accent text-white' : 'border border-fg/20 text-fg/70'
        }`}
      >
        {result}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] text-fg">
          {MODE_LABEL[r.mode]} <span className={TEXT_3}>· {r.top.map((id) => getWeapon(id).emoji).join('')}</span>
          {r.fusions > 0 && <span className="text-accent-soft"> · ⚗️{r.fusions}</span>}
        </span>
        <span className={`block font-mono text-[10px] ${TEXT_2}`}>
          {secs(r.durationMs)} · ❤️ {r.hpLeft}/{r.maxHp} · 💥 {r.damage} · ✨ {r.perfects}
        </span>
      </span>
      <span className={`shrink-0 font-mono text-[10px] ${TEXT_3}`}>{r.day.slice(5).split('-').reverse().join('/')}</span>
    </li>
  )
}

/** Lobby card: today's three quests, the streak, and the last matches. */
export function QuestBoard({ state }: { state: QuestState }) {
  const [showHistory, setShowHistory] = useState(false)
  const quests = questsForDay(state.day)
  const doneToday = quests.filter((q) => isQuestDone(state, q)).length
  const stats = historyStats(state.history)
  const gloveLeft = Math.max(0, GLOVE_GOAL - state.done)
  return (
    <section className={PANEL}>
      <PanelHeader
        icon="📜"
        title="Nhiệm vụ hôm nay"
        counter={`${doneToday}/${quests.length}`}
        counterLabel={`Đã xong ${doneToday} trên ${quests.length} nhiệm vụ`}
        right={state.streak > 0 ? <Pill tone="outline">🔥 {state.streak} ngày</Pill> : undefined}
      />
      <ul className="mt-2.5 grid gap-1.5">
        {quests.map((q) => {
          const raw = state.progress[q.id] ?? 0
          const cur = Math.min(q.target, raw)
          const st = itemState(cur >= q.target, cur)
          const done = st === 'done'
          return (
            <li key={q.id} className={`rounded-xl border px-2.5 py-2 ${done ? 'border-accent/50 bg-accent/10' : 'border-border bg-background/60'}`}>
              <div className="flex items-center gap-2">
                <StateDot state={st} />
                <span aria-hidden className="text-lg leading-none">
                  {q.emoji}
                </span>
                <span className={`min-w-0 flex-1 text-xs leading-snug ${done ? 'text-fg/60' : 'text-fg'}`}>{questText(q)}</span>
                <Stars n={q.tier} className="shrink-0 text-[10px]" />
              </div>
              <div className="mt-1.5 flex items-center gap-2 pl-7">
                <ProgressBar value={fraction(cur, q.target)} done={done} label={`Tiến độ: ${cur} trên ${q.target}`} className="flex-1" />
                <span className={`w-12 shrink-0 text-right font-mono text-[10px] font-semibold ${done ? 'text-accent-soft' : 'text-fg/80'}`}>
                  {done ? 'XONG' : `${cur}/${q.target}`}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      <div className={`mt-2.5 px-2.5 py-2 ${ROW}`}>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="min-w-0 truncate text-fg/80">🖌️ Găng Mực Tàu</span>
          <span className="shrink-0 font-mono text-[10px] text-accent-soft">{gloveLeft > 0 ? `${state.done}/${GLOVE_GOAL}` : 'ĐÃ MỞ'}</span>
        </div>
        <ProgressBar value={fraction(state.done, GLOVE_GOAL)} done={gloveLeft === 0} label={`Nhiệm vụ đã xong: ${state.done} trên ${GLOVE_GOAL}`} className="mt-1.5" />
        <p className={`mt-1 text-[10px] ${TEXT_3}`}>
          {gloveLeft > 0 ? `Còn ${gloveLeft} nhiệm vụ để mở găng` : `Đã xong ${state.done} nhiệm vụ`} · nhiệm vụ mới mỗi ngày
        </p>
      </div>
      {state.history.length > 0 && (
        <div className="mt-2.5 border-t border-border pt-1">
          <button
            onClick={() => setShowHistory((v) => !v)}
            className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl text-left ${FOCUS} ${TAP}`}
            aria-expanded={showHistory}
            aria-controls="dd-quest-history"
          >
            <span className="text-xs font-semibold text-fg">🕘 Lịch sử {state.history.length} trận gần đây</span>
            <span className={`flex shrink-0 items-center gap-1.5 font-mono text-[10px] ${TEXT_2}`}>
              {stats.played > 0 && `${stats.wins}/${stats.played} thắng · ${Math.round(stats.winRate * 100)}%`}
              <span aria-hidden className="text-accent-soft">
                {showHistory ? '▲' : '▼'}
              </span>
            </span>
          </button>
          {showHistory && (
            <ul id="dd-quest-history" className="mt-1 grid gap-1">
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
