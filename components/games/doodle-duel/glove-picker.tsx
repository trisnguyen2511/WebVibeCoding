'use client'
// Lobby "Chọn găng tay": tap any glove (even a locked one) to try it on in 3D,
// see exactly how to unlock it, and equip it with an explicit button.

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState } from 'react'
import { PROFILE_KEY, Profile, parseProfile } from '@/lib/games/doodle-duel/achievements'
import { GLOVES, GloveId, GloveSpec, getGlove } from '@/lib/games/doodle-duel/gloves'
import {
  GLOVES_SEEN_KEY,
  gloveSwatch,
  isGloveUnlocked,
  isLegendary,
  markSeen,
  nearestLocked,
  newGloveIds,
  parseSeen,
  seedSeen,
  sortGloves,
  swatchGradient,
  unlockCount,
  unlockInfo,
} from '@/lib/games/doodle-duel/glove-picker'
import type { PreviewPose } from './glove-preview'
import { FOCUS, Pill, ProgressBar, ROW, TAP, TEXT_2, TEXT_3 } from './ui'

const GlovePreview = dynamic(() => import('./glove-preview').then((m) => m.GlovePreview), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-xs text-muted">Đang may găng…</div>,
})

const POSES: { id: PreviewPose; icon: string; label: string }[] = [
  { id: 'auto', icon: '🔄', label: 'Tự động' },
  { id: 'open', icon: '🖐️', label: 'Xoè' },
  { id: 'grab', icon: '✊', label: 'Nắm' },
  { id: 'point', icon: '☝️', label: 'Chỉ' },
]

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return reduced
}

function saveSeen(ids: GloveId[]) {
  try {
    localStorage.setItem(GLOVES_SEEN_KEY, JSON.stringify(ids))
  } catch {
    /* storage off */
  }
}

export function GlovePicker({ equipped, profile, onEquip }: { equipped: GloveId; profile: Profile; onEquip: (id: GloveId) => void }) {
  const [previewId, setPreviewId] = useState<GloveId>(equipped)
  const [posePick, setPosePick] = useState<PreviewPose | null>(null)
  const [seen, setSeen] = useState<GloveId[] | null>(null)
  const reduced = useReducedMotion()
  const pose: PreviewPose = posePick ?? (reduced ? 'open' : 'auto')

  // Saved settings arrive after mount, and equipping elsewhere should show here too.
  useEffect(() => setPreviewId(equipped), [equipped])

  // "Mới mở" tracking. First run: whatever you already own counts as seen.
  useEffect(() => {
    try {
      const parsed = parseSeen(localStorage.getItem(GLOVES_SEEN_KEY))
      if (parsed) {
        setSeen(parsed)
        return
      }
      const seeded = seedSeen(null, parseProfile(localStorage.getItem(PROFILE_KEY)))
      saveSeen(seeded)
      setSeen(seeded)
    } catch {
      /* storage off: no badges */
    }
  }, [])

  const fresh = useMemo(() => new Set(newGloveIds(seen, profile)), [seen, profile])
  const ordered = useMemo(() => sortGloves(GLOVES, profile), [profile])
  const count = unlockCount(profile)
  const nearest = nearestLocked(profile)

  const glove = getGlove(previewId)
  const unlocked = isGloveUnlocked(glove, profile)
  const info = unlockInfo(glove, profile)
  const worn = previewId === equipped
  const wornGlove = getGlove(equipped)

  const look = (g: GloveSpec) => {
    setPreviewId(g.id)
    if (seen && fresh.has(g.id)) {
      const next = markSeen(seen, g.id)
      saveSeen(next)
      setSeen(next)
    }
  }

  return (
    <div id="dd-gloves-list" className="mt-2 rounded-3xl border border-border bg-surface">
      {/* Preview + action stay pinned under the lobby bars while you scroll the collection. */}
      <div className="sticky top-[110px] z-[5] rounded-t-3xl border-b border-border bg-surface shadow-[0_10px_18px_-14px_rgba(0,0,0,0.7)]">
        {/* 3D stage */}
        <div className="relative h-48 overflow-hidden rounded-t-3xl bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.35),transparent_70%)]">
          <GlovePreview gloveId={previewId} pose={pose} spin={!reduced} draggable />
          <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-2">
            {worn ? (
              <span className="rounded-full bg-accent px-2 py-1 text-[10px] font-bold text-white">Đang đeo ✓</span>
            ) : unlocked ? (
              <span className="rounded-full border border-accent-soft/60 bg-surface/85 px-2 py-1 text-[10px] font-bold text-accent-soft">👀 Đang xem thử</span>
            ) : (
              <span className="rounded-full border border-border bg-surface/90 px-2 py-1 text-[10px] font-bold text-fg">🔒 Chưa mở</span>
            )}
            <span className={`rounded-full bg-surface/85 px-2 py-1 text-[10px] font-bold ${isLegendary(glove) ? 'text-accent-soft' : TEXT_2}`}>
              {isLegendary(glove) ? '👑 Huyền thoại' : 'Cơ bản'}
            </span>
          </div>
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
            <div role="radiogroup" aria-label="Tư thế bàn tay" className="flex rounded-full border border-border bg-surface/85 p-0.5 backdrop-blur-sm">
              {POSES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={pose === p.id}
                  aria-label={p.label}
                  title={p.label}
                  onClick={() => setPosePick(p.id)}
                  className={`flex h-9 min-w-[44px] items-center justify-center gap-1 rounded-full px-2 text-[11px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${TAP} ${
                    pose === p.id ? 'bg-accent text-white' : TEXT_2
                  }`}
                >
                  <span aria-hidden>{p.icon}</span>
                  {pose === p.id && <span>{p.label}</span>}
                </button>
              ))}
            </div>
            <span aria-hidden className={`pointer-events-none rounded-full bg-surface/70 px-1.5 py-0.5 text-[10px] ${TEXT_2}`}>
              ↔ kéo xoay
            </span>
          </div>
        </div>

        {/* Details + action */}
        <div className="px-3 pb-3 pt-2">
          <div className="flex min-h-[28px] items-center gap-2">
            <h4 className="min-w-0 flex-1 truncate font-display text-sm font-bold text-fg">
              {glove.emoji} {glove.name}
            </h4>
            <span role="img" aria-label={`Màu găng: ${gloveSwatch(glove).map((p) => p.label).join(', ')}, mực vẽ`} className="flex shrink-0 items-center gap-1">
              {gloveSwatch(glove).map((p) => (
                <span key={p.label} title={p.label} className="h-3.5 w-3.5 rounded-full border border-overlay/25" style={{ background: p.color }} />
              ))}
              <span title="Mực vẽ" className="ml-0.5 h-1 w-4 rounded-full" style={{ background: glove.ink, boxShadow: `0 0 6px ${glove.ink}` }} />
            </span>
            {!worn && (
              <button
                type="button"
                onClick={() => setPreviewId(equipped)}
                aria-label={`Xem lại găng đang đeo: ${wornGlove.name}`}
                title="Xem lại găng đang đeo"
                className={`group -my-2 flex min-h-[44px] shrink-0 items-center rounded-full ${FOCUS} ${TAP}`}
              >
                <span aria-hidden className="flex items-center gap-1 rounded-full border border-accent-soft/50 px-2 py-1 text-[11px] font-semibold text-accent-soft group-hover:bg-accent/15">
                  ↩ {wornGlove.emoji}
                </span>
              </button>
            )}
          </div>
          <p className={`line-clamp-2 text-[11px] leading-snug ${TEXT_2}`}>{glove.blurb}</p>

          <div aria-live="polite" className="mt-2">
            {info ? (
              <div className={`${ROW} px-2.5 py-2`}>
                <div className="flex items-center gap-2">
                  <span aria-hidden className="text-lg leading-none">
                    {info.achievementEmoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold leading-tight text-fg">🔒 Cách mở: {info.how}</div>
                    <div className={`truncate text-[10px] ${TEXT_3}`}>Thành tựu “{info.achievementName}”</div>
                  </div>
                  {info.progressText ? (
                    <span className="shrink-0 font-mono text-xs font-bold text-accent-soft">{info.progressText}</span>
                  ) : (
                    <Pill tone="quiet">Chưa xong</Pill>
                  )}
                </div>
                {info.progressText && <ProgressBar className="mt-1.5" value={info.ratio} label={`Tiến độ mở ${glove.name}`} />}
              </div>
            ) : worn ? (
              <button type="button" disabled className="min-h-[44px] w-full rounded-xl border border-accent-soft/60 text-sm font-bold text-accent-soft">
                Đang đeo ✓
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEquip(previewId)}
                data-sfx="equip"
                className={`min-h-[44px] w-full rounded-xl bg-accent text-sm font-bold text-white shadow-[0_0_20px_rgba(124,58,237,0.35)] transition hover:brightness-110 motion-reduce:transition-none ${FOCUS} ${TAP}`}
              >
                🧤 Đeo găng này
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Collection */}
      <div className="p-2.5">
        <div className="flex items-center gap-2 px-0.5">
          <span className="text-xs font-semibold text-fg">Bộ sưu tập</span>
          <span className="ml-auto font-mono text-[11px] font-bold text-accent-soft" aria-label={`Đã mở ${count.open} trên ${count.total} găng`}>
            {count.open}/{count.total}
          </span>
          <span className={`text-[11px] ${TEXT_2}`}>đã mở</span>
        </div>
        <ProgressBar className="mx-0.5 mt-1.5" value={count.open / count.total} label="Găng đã mở" done={count.open === count.total} />
        {nearest && (
          <button
            type="button"
            onClick={() => look(nearest.glove)}
            className={`mt-2 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2 text-left text-[11px] ${TEXT_2} hover:bg-overlay/[0.05] ${FOCUS} ${TAP}`}
          >
            <span aria-hidden>🎯</span>
            <span className="min-w-0 flex-1 truncate">
              Sắp mở: {nearest.glove.emoji} <span className="font-semibold text-fg">{nearest.glove.name}</span>
            </span>
            <span className="shrink-0 font-mono font-bold text-accent-soft">{nearest.info.progressText}</span>
          </button>
        )}
        <div role="group" aria-label="Các găng tay" className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
          {ordered.map((g) => {
            const open = isGloveUnlocked(g, profile)
            const gi = open ? null : unlockInfo(g, profile)
            const isNew = fresh.has(g.id)
            const on = previewId === g.id
            const wearing = equipped === g.id
            const state = [wearing ? 'đang đeo' : null, open ? null : `chưa mở${gi?.progressText ? ` ${gi.progressText}` : ''}`, isNew ? 'mới mở' : null, isLegendary(g) ? 'huyền thoại' : null].filter(Boolean).join(', ')
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={on}
                aria-label={state ? `${g.name} — ${state}` : g.name}
                onClick={() => look(g)}
                className={`relative flex min-h-[76px] scroll-mb-28 scroll-mt-[440px] flex-col items-center justify-start gap-1 rounded-xl border px-1 pb-1.5 pt-2 transition-colors motion-reduce:transition-none ${FOCUS} ${TAP} ${
                  on ? 'border-accent bg-accent/15 shadow-[0_0_14px_rgba(124,58,237,0.3)]' : 'border-border bg-background/40 hover:border-accent/40'
                }`}
              >
                {wearing && (
                  <span aria-hidden className="absolute left-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-accent text-[9px] font-bold text-white">
                    ✓
                  </span>
                )}
                {isNew ? (
                  <Pill tone="solid" className="absolute -right-1 -top-1.5">
                    MỚI
                  </Pill>
                ) : (
                  g.unlock && (
                    <span aria-hidden className="absolute right-1 top-0.5 text-[10px]">
                      {open ? '👑' : '🔒'}
                    </span>
                  )
                )}
                <span
                  aria-hidden
                  className={`grid h-8 w-8 place-items-center rounded-full border border-overlay/25 text-sm ${open ? '' : 'opacity-45 grayscale-[60%]'}`}
                  style={{ background: swatchGradient(g), boxShadow: open ? `0 0 10px ${g.rim}` : undefined }}
                >
                  <span className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">{g.emoji}</span>
                </span>
                <span className={`line-clamp-2 text-center text-[10px] font-semibold leading-tight ${open ? 'text-fg' : TEXT_3}`}>{g.name}</span>
                {gi?.progressText && (
                  <span aria-hidden className="mt-auto block w-10">
                    <ProgressBar size="xs" value={gi.ratio} label={gi.progressText} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
