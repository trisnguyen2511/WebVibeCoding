'use client'
import { useCallback, useEffect, useState } from 'react'
import { ACHIEVEMENT_BY_ID, PROFILE_KEY, Profile, parseProfile } from '@/lib/games/doodle-duel/achievements'
import {
  DotState,
  STREAK_CYCLE,
  STREAK_KEY,
  STREAK_MILESTONES,
  StreakState,
  StreakView,
  applyStreakToProfile,
  claimStreak,
  parseStreak,
  streakDay,
  streakReward,
  streakView,
} from '@/lib/games/doodle-duel/streak'
import { FOCUS, PANEL, Pill, ROW, TAP, TEXT_2, TEXT_3 } from './ui'

interface Props {
  profile: Profile
  /** The claim may unlock a streak achievement: hand the saved profile back. */
  onProfile: (p: Profile) => void
}

/** Emoji of the achievement a calendar day unlocks (day 3, day 7), if any. */
const MILESTONE_EMOJI: Record<number, string> = Object.fromEntries(
  STREAK_MILESTONES.filter((m) => m.streak <= STREAK_CYCLE).map((m) => [m.streak, ACHIEVEMENT_BY_ID[m.achievement].emoji]),
)

function message(v: StreakView): string {
  switch (v.status) {
    case 'new':
      return 'Ghé mỗi ngày để nhận quà. Ngày đầu tiên đang chờ bạn!'
    case 'available':
      return `Giữ lửa nào — hôm nay là ngày thứ ${v.todayStreak}.`
    case 'frozen':
      return '❄️ Hôm qua bạn vắng, chuỗi được đóng băng (1 lần mỗi vòng 7 ngày).'
    case 'broken':
      return `Chuỗi ${v.lost} ngày đã tắt. Bắt đầu lại nào!`
    case 'claimed':
      return `Đã nhận quà hôm nay. Mai quay lại để lên ${v.streak + 1} ngày nhé!`
  }
}

const DOT_LABEL: Record<DotState, string> = { claimed: 'đã nhận', today: 'hôm nay', future: 'chưa tới' }

function Dot({ day, state, isToday }: { day: number; state: DotState; isToday: boolean }) {
  const ring =
    state === 'claimed'
      ? 'bg-accent text-white'
      : state === 'today'
        ? 'border-2 border-accent-soft bg-accent/15 text-fg motion-safe:animate-pulse'
        : 'border border-dashed border-fg/25 text-fg/40'
  return (
    <li className="flex flex-col items-center gap-1" aria-label={`Ngày ${day}: ${DOT_LABEL[state]}${isToday && state === 'claimed' ? ' (hôm nay)' : ''}`}>
      <span
        aria-hidden
        className={`grid h-8 w-8 place-items-center rounded-full font-mono text-[12px] font-bold ${ring} ${isToday ? 'ring-2 ring-accent-soft/50 ring-offset-2 ring-offset-surface' : ''}`}
      >
        {state === 'claimed' ? '✓' : day}
      </span>
      <span aria-hidden className={`h-3 whitespace-nowrap text-[10px] leading-none ${isToday ? 'font-semibold text-accent-soft' : TEXT_3}`}>
        {isToday ? 'hôm nay' : (MILESTONE_EMOJI[day] ?? '')}
      </span>
    </li>
  )
}

/** Lobby card: 🔥 Chuỗi ngày — the 7-day calendar and today's claim. */
export function StreakCard({ profile, onProfile }: Props) {
  const [state, setState] = useState<StreakState | null>(null)
  const [today, setToday] = useState<string | null>(null)
  const [justGot, setJustGot] = useState<string | null>(null)

  const load = useCallback(() => {
    setToday(streakDay(new Date()))
    try {
      setState(parseStreak(localStorage.getItem(STREAK_KEY)))
    } catch {
      setState(parseStreak(null))
    }
  }, [])

  // Read on mount, and again when the tab comes back (the day may have rolled over).
  useEffect(() => {
    load()
    const onVis = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [load])

  if (!state || !today) return null
  const v = streakView(state, today)
  // Before the claim: today's gift. After it: tomorrow's, so there's a reason to come back.
  const reward = streakReward(v.canClaim ? v.todayStreak : v.streak + 1, profile)

  const claim = () => {
    let saved = state
    try {
      saved = parseStreak(localStorage.getItem(STREAK_KEY))
    } catch {
      /* storage off: claim in memory */
    }
    const r = claimStreak(saved, today)
    setState(r.state)
    if (!r.claimed) return
    let base = profile
    try {
      localStorage.setItem(STREAK_KEY, JSON.stringify(r.state))
      base = parseProfile(localStorage.getItem(PROFILE_KEY))
    } catch {
      /* storage off */
    }
    const { profile: next, unlocked } = applyStreakToProfile(base, r.state.best)
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
    } catch {
      /* storage off */
    }
    onProfile(next)
    setJustGot(unlocked.length ? `🎉 Mở huy hiệu ${unlocked.map((a) => `${a.emoji} ${a.name}`).join(', ')}!` : `🔥 Chuỗi ${r.state.streak} ngày — giữ lửa nhé!`)
  }

  return (
    <section className={PANEL} aria-labelledby="streak-title">
      <div className="flex min-h-[28px] items-center gap-2">
        <span aria-hidden className="text-lg leading-none">
          🔥
        </span>
        <h3 id="streak-title" className="min-w-0 flex-1 truncate font-display text-sm font-semibold text-fg">
          Chuỗi ngày: <span className="font-mono text-accent-soft">{v.streak}</span>
        </h3>
        {state.best > 0 && <span className={`shrink-0 font-mono text-[10px] ${TEXT_3}`}>kỷ lục {state.best}</span>}
        {v.canClaim ? <Pill tone="outline">🎁 CÓ QUÀ</Pill> : <Pill tone="solid">✓ ĐÃ NHẬN</Pill>}
      </div>
      <p className={`mt-1 text-[11px] leading-snug ${v.status === 'broken' ? 'text-fg' : TEXT_2}`}>{message(v)}</p>

      <ol className="mt-2.5 grid grid-cols-7 gap-1" aria-label={`Lịch ${STREAK_CYCLE} ngày`}>
        {v.dots.map((d, i) => (
          <Dot key={i} day={i + 1} state={d} isToday={i + 1 === v.todayDay} />
        ))}
      </ol>

      <div className={`mt-2.5 flex items-center gap-2 px-2.5 py-2 ${ROW}`}>
        <span aria-hidden className="text-lg leading-none">
          {reward.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[10px] ${TEXT_3}`}>{v.canClaim ? 'Quà hôm nay' : 'Quà ngày mai'}</span>
          <span className="block text-[12px] font-semibold leading-snug text-fg">{reward.text}</span>
        </span>
      </div>

      {v.canClaim ? (
        <button
          type="button"
          data-sfx="claim"
          onClick={claim}
          className={`mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-3 text-sm font-bold text-white transition ${FOCUS} ${TAP}`}
        >
          <span aria-hidden>🎁</span> Nhận quà hôm nay
        </button>
      ) : (
        justGot && (
          <p role="status" className="mt-2.5 rounded-xl bg-accent/15 px-3 py-2 text-center text-[12px] font-semibold text-accent-soft motion-safe:animate-pop-in">
            {justGot}
          </p>
        )
      )}
    </section>
  )
}
