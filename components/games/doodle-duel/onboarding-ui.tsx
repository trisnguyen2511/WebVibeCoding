'use client'
// Duel-screen overlays for the first minute of play: the loading screen,
// the "camera didn't open" card, the hand-tracking hint and the tutorial's
// step chips / success flash. Logic lives in lib/games/doodle-duel/onboarding.

import { useEffect, useRef } from 'react'
import {
  CameraFailure,
  HandTrackState,
  LOAD_SLOW_MS,
  LoadItem,
  TutorialChip,
  TutorialFeedback,
} from '@/lib/games/doodle-duel/onboarding'
import { HUD_CARD } from './hud-styles'

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F1A]'

function ItemMark({ state }: { state: LoadItem['state'] }) {
  if (state === 'done')
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold" aria-hidden>
        ✓
      </span>
    )
  if (state === 'active')
    return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-accent-soft/30 border-t-accent-soft motion-safe:animate-spin" aria-hidden />
  return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-white/15" aria-hidden />
}

export interface LoadingScreenProps {
  /** 0–1. */
  progress: number
  items: LoadItem[]
  elapsedMs: number
  tip: string
  onNextTip: () => void
  me: { name: string; avatar: string } | null
  opp: { name: string; avatar: string } | null
  /** Small line above the matchup, e.g. "Hướng dẫn · 4 bước". */
  kicker: string
  leaving: boolean
  onExit: () => void
}

/** Covers the screen from "VÀO TRẬN" until the 3D scene draws its first frame. */
export function LoadingScreen({ progress, items, elapsedMs, tip, onNextTip, me, opp, kicker, leaving, onExit }: LoadingScreenProps) {
  const pct = Math.round(progress * 100)
  const slow = elapsedMs > LOAD_SLOW_MS && !leaving
  return (
    <div
      className={`absolute inset-0 z-[45] flex flex-col items-center justify-center bg-[#08080E] px-5 transition-opacity duration-300 ${leaving ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      role="status"
      aria-live="polite"
      aria-busy={!leaving}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgba(124,58,237,0.22),transparent_60%)]" aria-hidden />
      <div className="relative w-full max-w-sm">
        <p className="text-center font-display text-[11px] font-bold uppercase tracking-[0.3em] text-accent-soft">{kicker}</p>

        {/* Matchup skeleton: who you're about to fight. */}
        <div className="mt-4 flex items-center justify-between gap-2">
          {[me, null, opp].map((f, i) =>
            i === 1 ? (
              <span key="vs" className="mb-7 shrink-0 rounded-full border border-accent-soft/50 bg-accent px-2.5 py-1 font-display text-xs font-black shadow-[0_0_20px_rgba(124,58,237,0.6)]">
                VS
              </span>
            ) : (
              <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#1A1A2E] bg-[#0F0F1A] text-4xl shadow-[0_0_24px_rgba(124,58,237,0.25)]">
                  {f ? f.avatar : <span className="h-10 w-10 rounded-full bg-white/10 motion-safe:animate-pulse" />}
                </div>
                {f ? (
                  <span className="max-w-full truncate font-display text-sm font-bold">{f.name}</span>
                ) : (
                  <span className="h-5 w-20 rounded bg-white/10 motion-safe:animate-pulse" />
                )}
              </div>
            )
          )}
        </div>

        {/* Progress */}
        <div className="mt-7">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-white/85">{progress >= 1 ? 'Sẵn sàng!' : 'Đang chuẩn bị trận đấu…'}</span>
            <span className="font-mono text-accent-soft">{pct}%</span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-[#1A1A2E]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label="Tiến độ tải trận"
          >
            <div className="h-full rounded-full bg-gradient-to-r from-accent to-accent-soft transition-[width] duration-200 ease-out" style={{ width: `${pct}%` }} />
          </div>
          <ul className="mt-3 space-y-1.5">
            {items.map((it) => (
              <li key={it.id} className={`flex items-center gap-2 text-xs ${it.state === 'todo' ? 'text-white/45' : 'text-white/85'}`}>
                <ItemMark state={it.state} />
                {it.label}
              </li>
            ))}
          </ul>
        </div>

        {/* Tip of the day */}
        <div className="mt-6 rounded-2xl border border-[#1A1A2E] bg-[#0F0F1A] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent-soft">💡 Mẹo hôm nay</span>
            <button onClick={onNextTip} className={`-my-2 -mr-2 min-h-11 rounded-lg px-2 text-[11px] font-semibold text-white/70 underline underline-offset-2 ${FOCUS_RING}`}>
              Mẹo khác
            </button>
          </div>
          <p key={tip} className="mt-1 text-sm leading-relaxed text-white/90 motion-safe:animate-msg-in">
            {tip}
          </p>
        </div>

        {slow && (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/75">
            <span className="flex-1">Lần đầu dựng đồ hoạ 3D có thể hơi lâu trên máy yếu — chờ chút nhé.</span>
            <button onClick={onExit} className={`min-h-11 shrink-0 rounded-lg border border-white/15 px-3 font-semibold text-white/85 ${FOCUS_RING}`}>
              Về sảnh
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Shown when "Camera" was picked but the camera didn't open: why, what to do, and play on with touch. */
export function CameraFailureCard({ info, onTouch, onExit }: { info: CameraFailure; onTouch: () => void; onExit: () => void }) {
  const playRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    playRef.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm sm:items-center" onPointerDown={(e) => e.stopPropagation()}>
      <div
        className="w-full max-w-sm motion-safe:animate-panel-in rounded-3xl border border-[#1A1A2E] bg-[#0F0F1A] p-5 shadow-[0_0_40px_rgba(124,58,237,0.3)]"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dd-camfail-title"
        aria-describedby="dd-camfail-body"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-center gap-3">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-2xl" aria-hidden>
            📷
            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#08080E] text-xs">🚫</span>
          </span>
          <div className="min-w-0">
            <h2 id="dd-camfail-title" className="font-display text-base font-bold">
              {info.title}
            </h2>
            <p className="text-[11px] font-semibold text-accent-soft">Trận này chơi bằng cảm ứng ✍️</p>
          </div>
        </div>
        <p id="dd-camfail-body" className="mt-3 text-sm leading-relaxed text-white/80">
          {info.body}
        </p>
        <ol className="mt-3 space-y-1.5">
          {info.steps.map((s, i) => (
            <li key={i} className="flex gap-2 text-xs leading-relaxed text-white/80">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/30 font-mono text-[10px] font-bold text-accent-soft">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <div className="mt-5 grid gap-2">
          <button ref={playRef} onClick={onTouch} className={`min-h-12 rounded-xl bg-accent text-sm font-bold shadow-[0_0_20px_rgba(124,58,237,0.55)] active:scale-[0.98] ${FOCUS_RING}`}>
            Chơi bằng cảm ứng
          </button>
          <button onClick={onExit} className={`min-h-11 rounded-xl border border-[#1A1A2E] bg-white/5 text-sm font-semibold text-white/85 active:scale-[0.98] ${FOCUS_RING}`}>
            Về sảnh để thử lại camera
          </button>
        </div>
      </div>
    </div>
  )
}

export function handTrackText(state: Exclude<HandTrackState, 'off' | 'tracking'>): string {
  return state === 'lost' ? 'Mất dấu tay — đưa tay vào giữa khung camera' : 'Giơ tay ra trước camera sau để bắt đầu'
}

/** Non-blocking "where's your hand?" viewfinder, high on the screen. `showText` false: the words go elsewhere (the 💬 smoke hint). */
export function HandTrackHint({ state, top, compact = false, showText = true }: { state: Exclude<HandTrackState, 'off' | 'tracking'>; top: string; compact?: boolean; showText?: boolean }) {
  const lost = state === 'lost'
  return (
    <>
      {lost && (
        <div
          className="pointer-events-none absolute inset-0 z-10 shadow-[inset_0_0_0_3px_rgba(167,139,250,0.75),inset_0_0_90px_rgba(124,58,237,0.6)] motion-safe:animate-pulse"
          aria-hidden
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center" style={{ top }} role="status" aria-live="polite">
        {!compact && (
        <div className="relative flex h-24 w-32 items-center justify-center rounded-xl bg-black/25" aria-hidden>
          {['left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-xl', 'right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-xl', 'bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-xl', 'bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-xl'].map((c) => (
            <span key={c} className={`absolute h-6 w-6 border-[#FAFAFA] drop-shadow-[0_0_6px_rgba(124,58,237,0.9)] ${c}`} />
          ))}
          <span className={`text-4xl drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)] ${lost ? 'opacity-70' : ''} motion-safe:animate-pulse`}>✋</span>
          {lost && <span className="absolute right-2 top-1.5 font-display text-lg font-black text-accent-soft">?</span>}
        </div>
        )}
        {showText && (
          <span className="mx-3 mt-2 rounded-2xl border border-accent-soft/50 bg-black/70 px-3 py-1.5 text-center text-xs font-semibold backdrop-blur-md">
            {compact && '✋ '}
            {handTrackText(state)}
          </span>
        )}
      </div>
    </>
  )
}

/** The four steps as labelled chips: ✓ done, highlighted now, dim later. */
export function TutorialChips({ chips }: { chips: TutorialChip[] }) {
  return (
    <ol className="flex flex-1 gap-1" aria-label="Các bước hướng dẫn">
      {chips.map((c) => (
        <li
          key={c.id}
          aria-current={c.state === 'active' ? 'step' : undefined}
          className={`flex min-h-6 min-w-0 flex-1 items-center justify-center gap-1 rounded-full border px-1 py-0.5 text-[11px] font-semibold leading-tight ${
            c.state === 'done'
              ? 'border-accent-soft/40 bg-accent/25 text-accent-soft'
              : c.state === 'active'
                ? 'border-accent-soft bg-accent text-white shadow-[0_0_12px_rgba(124,58,237,0.6)]'
                : 'border-white/10 bg-white/5 text-white/45'
          }`}
        >
          <span aria-hidden>{c.state === 'done' ? '✓' : c.emoji}</span>
          <span className="truncate">{c.label}</span>
        </li>
      ))}
    </ol>
  )
}

/** Big "✓ Tuyệt!" (or "try again") pop in the middle after a tutorial step. */
export function TutorialFlash({ feedback }: { feedback: TutorialFeedback }) {
  const ok = feedback.kind === 'success'
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[40%] z-30 flex justify-center px-6" role="status" aria-live="assertive">
      <div className={`flex motion-safe:animate-pop-in flex-col items-center gap-2 px-5 py-4 text-center ${HUD_CARD}`}>
        <span className={`flex h-12 w-12 items-center justify-center rounded-full text-2xl font-black ${ok ? 'bg-accent text-white' : 'bg-white/10'}`} aria-hidden>
          {ok ? '✓' : '↺'}
        </span>
        <span className="font-display text-base font-bold">{ok ? 'Tuyệt!' : 'Thử lại nào'}</span>
        <span className="max-w-[16rem] text-xs leading-relaxed text-white/80">{feedback.text}</span>
      </div>
    </div>
  )
}
