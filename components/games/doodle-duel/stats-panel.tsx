'use client'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Profile } from '@/lib/games/doodle-duel/achievements'
import type { MatchRecord } from '@/lib/games/doodle-duel/quests'
import type { RankState } from '@/lib/games/doodle-duel/rank'
import { PlayerStats, buildStats, pct } from '@/lib/games/doodle-duel/stats'
import { GlyphPreview } from './glyph-preview'
import { BACKDROP_IN, FOCUS, ProgressBar, ROW, SHEET_IN, TAP, TEXT_2, TEXT_3 } from './ui'
import { UI_SFX_AREA, useSheetSfx } from './use-ui-sfx'

const num = (n: number) => n.toLocaleString('vi-VN')

/** Section box inside the sheet: a readable label, then content. */
function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`mt-3 p-3 ${ROW}`}>
      <h3 id={id} className="flex items-baseline justify-between gap-2 font-display text-[13px] font-semibold text-fg">
        <span>{title}</span>
        {note && <span className={`font-sans text-[10px] font-normal ${TEXT_3}`}>{note}</span>}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className={`flex min-h-[72px] flex-col justify-center px-2 py-2 text-center ${ROW}`}>
      <span className="font-mono text-lg font-bold leading-tight text-fg">{value}</span>
      <span className={`mt-0.5 text-[10px] leading-tight ${TEXT_2}`}>{label}</span>
      {sub && <span className={`mt-0.5 font-mono text-[9px] leading-tight ${TEXT_3}`}>{sub}</span>}
    </div>
  )
}

function Headline({ s }: { s: PlayerStats }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-1.5" role="list" aria-label="Chỉ số chính">
      <div role="listitem">
        <Tile label="Trận" value={num(s.matches)} sub={`${num(s.wins)} thắng`} />
      </div>
      <div role="listitem">
        <Tile label="Tỉ lệ thắng" value={`${pct(s.winRate)}%`} />
      </div>
      <div role="listitem">
        <Tile label="Chuỗi thắng" value={s.longestStreak === null ? '—' : String(s.longestStreak)} sub={s.recentPlayed ? `dài nhất/${s.recentPlayed} trận` : undefined} />
      </div>
      <div role="listitem">
        <Tile label="Combo cao nhất" value={`x${s.bestCombo}`} />
      </div>
      <div role="listitem">
        <Tile label="Nét hoàn hảo" value={num(s.perfects)} />
      </div>
      <div role="listitem">
        <Tile label="Sát thương" value={num(s.damage)} />
      </div>
    </div>
  )
}

function RankBlock({ s }: { s: PlayerStats }) {
  const r = s.rank
  return (
    <Section id="dd-stats-rank" title="Hạng" note={r.played ? `${r.won}/${r.played} trận xếp hạng thắng` : 'chưa đấu xếp hạng'}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-2xl leading-none">
          {r.tier.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-display text-sm font-bold text-fg">{r.tier.name}</span>
            <span className="font-mono text-[11px] font-semibold text-fg">{num(r.points)} điểm</span>
          </div>
          <ProgressBar value={r.frac} size="md" label={r.next ? `Tiến độ lên hạng ${r.next.name}: ${pct(r.frac)}%` : 'Đã ở hạng cao nhất'} className="mt-1.5" />
          <p className={`mt-1 font-mono text-[10px] ${TEXT_2}`}>
            {r.next ? `còn ${num(r.toNext)} điểm lên ${r.next.emoji} ${r.next.name}` : 'Đỉnh cao rồi!'}
            {r.best > r.points ? ` · cao nhất ${num(r.best)}` : ''}
          </p>
        </div>
      </div>
    </Section>
  )
}

function FormStrip({ s }: { s: PlayerStats }) {
  const wins = s.form.filter((f) => f.won).length
  return (
    <Section id="dd-stats-form" title="Phong độ" note={s.form.length ? `${s.form.length} trận gần nhất` : undefined}>
      {s.form.length === 0 ? (
        <p className={`text-[11px] ${TEXT_2}`}>Chưa có trận nào được ghi lại gần đây.</p>
      ) : (
        <>
          <ol className="flex gap-1" aria-label={`${s.form.length} trận gần nhất, cũ đến mới: ${wins} thắng, ${s.form.length - wins} thua`}>
            {s.form.map((f, i) => (
              <li
                key={i}
                aria-label={`${f.won ? 'Thắng' : 'Thua'}${i === s.form.length - 1 ? ' (mới nhất)' : ''}`}
                className={`grid h-7 min-w-0 max-w-[32px] flex-1 place-items-center rounded-lg font-mono text-xs font-bold ${
                  f.won ? 'bg-accent text-white' : 'border border-fg/25 text-fg/70'
                } ${i === s.form.length - 1 ? 'ring-2 ring-accent-soft/60 ring-offset-1 ring-offset-background' : ''}`}
              >
                <span aria-hidden>{f.won ? '✓' : '✗'}</span>
              </li>
            ))}
          </ol>
          <p className={`mt-1.5 flex justify-between font-mono text-[10px] ${TEXT_3}`} aria-hidden>
            <span>← cũ</span>
            <span>
              ✓ {wins} · ✗ {s.form.length - wins}
              {s.currentStreak >= 2 ? ` · 🔥 ${s.currentStreak} liền` : ''}
            </span>
            <span>mới →</span>
          </p>
        </>
      )}
    </Section>
  )
}

function ModeBars({ s }: { s: PlayerStats }) {
  return (
    <Section id="dd-stats-modes" title="Thắng theo đối thủ" note={s.recentPlayed ? `${s.recentPlayed} trận gần` : undefined}>
      {s.byMode.length === 0 ? (
        <p className={`text-[11px] ${TEXT_2}`}>Chưa có trận tính thắng thua gần đây.</p>
      ) : (
        <ul className="space-y-2">
          {s.byMode.map((m) => (
            <li key={m.mode}>
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span className="min-w-0 truncate text-fg">
                  <span aria-hidden className="mr-1">
                    {m.emoji}
                  </span>
                  {m.label}
                </span>
                <span className={`shrink-0 font-mono ${TEXT_2}`}>
                  {m.wins}/{m.played} · <span className="font-semibold text-fg">{pct(m.rate)}%</span>
                </span>
              </div>
              <ProgressBar value={m.rate} size="sm" label={`${m.label}: thắng ${m.wins} trên ${m.played} trận, ${pct(m.rate)}%`} className="mt-1" />
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

function WeaponList({ s }: { s: PlayerStats }) {
  return (
    <Section id="dd-stats-weapons" title="Món dùng nhiều nhất" note="tính cả trận luyện">
      {s.topWeapons.length === 0 ? (
        <p className={`text-[11px] ${TEXT_2}`}>Chưa vẽ món nào.</p>
      ) : (
        <ol className="space-y-2">
          {s.topWeapons.map((u, i) => (
            <li key={u.weapon.id} className="flex items-center gap-2">
              <span className={`w-3 shrink-0 text-right font-mono text-[10px] ${TEXT_3}`} aria-hidden>
                {i + 1}
              </span>
              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-overlay/[0.06] text-lg leading-none">
                {u.weapon.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="min-w-0 truncate text-fg">{u.weapon.name}</span>
                  <span className="shrink-0 font-mono font-semibold text-fg">×{num(u.count)}</span>
                </div>
                <ProgressBar value={u.share} size="xs" label={`${u.weapon.name}: vẽ ${u.count} lần`} className="mt-1" />
              </div>
              <span aria-hidden className="h-7 w-7 shrink-0 opacity-80">
                <GlyphPreview glyph={u.weapon.glyph} className="h-7 w-7" />
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

/**
 * 📊 Thống kê — bottom sheet opened from the lobby's profile area. Reads only
 * what the game already stores (profile, recent history, ladder).
 */
export function StatsPanel({ profile, rank, history, onClose }: { profile: Profile; rank: RankState; history: MatchRecord[]; onClose: () => void }) {
  const s = useMemo(() => buildStats(profile, history, rank), [profile, history, rank])
  const panelRef = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useSheetSfx()

  // Lock the page behind, focus the close button, close on Escape, keep Tab inside.
  useEffect(() => {
    const panel = panelRef.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled])'))
      if (items.length === 0) return
      const head = items[0]
      const tail = items[items.length - 1]
      if (e.shiftKey && document.activeElement === head) {
        e.preventDefault()
        tail.focus()
      } else if (!e.shiftKey && document.activeElement === tail) {
        e.preventDefault()
        head.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div {...UI_SFX_AREA} className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label="Đóng thống kê" tabIndex={-1} onClick={onClose} className={`absolute inset-0 bg-black/60 backdrop-blur-[2px] ${BACKDROP_IN}`} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dd-stats-title"
        className={`relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-b-0 border-border bg-surface px-4 pt-2 shadow-[0_-10px_40px_rgba(0,0,0,0.45)] ${SHEET_IN}`}
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-border" />
        <div className="flex items-center justify-between gap-2">
          <h2 id="dd-stats-title" className="font-display text-base font-bold text-fg">
            <span aria-hidden>📊 </span>Thống kê
          </h2>
          <button
            ref={closeBtn}
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className={`flex h-11 w-11 items-center justify-center rounded-full border border-border text-fg/70 transition hover:text-fg ${FOCUS} ${TAP}`}
          >
            ✕
          </button>
        </div>

        {s.empty ? (
          <div className={`mt-3 px-4 py-8 text-center ${ROW}`}>
            <div aria-hidden className="text-4xl">
              📊
            </div>
            <p className="mt-2 font-display text-sm font-semibold text-fg">Đánh vài trận để xem thống kê</p>
            <p className={`mx-auto mt-1 max-w-[260px] text-[11px] leading-snug ${TEXT_2}`}>
              Tỉ lệ thắng, combo, món tủ, phong độ và tiến độ hạng sẽ hiện ở đây sau trận đầu tiên.
            </p>
          </div>
        ) : (
          <>
            <Headline s={s} />
            <RankBlock s={s} />
            <FormStrip s={s} />
            <ModeBars s={s} />
            <WeaponList s={s} />
          </>
        )}

        <button type="button" onClick={onClose} className={`mt-4 min-h-[48px] w-full rounded-2xl bg-accent py-2.5 text-sm font-bold text-white ${FOCUS} ${TAP}`}>
          {s.empty ? 'Đi đánh thôi' : 'Xong'}
        </button>
      </div>
    </div>,
    document.body,
  )
}
