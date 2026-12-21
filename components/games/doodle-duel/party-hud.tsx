'use client'
// Party match overlays (2–6 players): the opponents strip, a name tag over each
// player (or pinned to the screen edge with an arrow when they're off screen)
// carrying their live drawing, the "face the middle" calibration card, the
// spectator bar and the results table.
//
// The tags move every frame: the battle's tick calls the updater this component
// puts in `updater` (DOM writes through refs — no React state at 60 fps).

import { useEffect, useRef } from 'react'
import { worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { getFighter, isAlive } from '@/lib/games/doodle-duel/engine'
import { InkBoard, inkPolylines } from '@/lib/games/doodle-duel/ink'
import { NET_ME } from '@/lib/games/doodle-duel/netcode'
import { bearingOf } from '@/lib/games/doodle-duel/party'
import { ResultRow, StripEntry, inkFit, placeLabel, tagPlacement } from '@/lib/games/doodle-duel/party-view'
import { HUD_CARD, HUD_CHIP, HUD_CHIP_NEUTRAL, TAP_PAD } from './hud-styles'
import type { Runtime } from './scene/runtime'

const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080E]'

/** Team colours in the match (FX colours — sky = my team / A, amber = B). */
const FRIEND = '#38BDF8'
const FOE = '#F87171'

export function PartyStrip({ entries, teams, onPick }: { entries: StripEntry[]; teams: boolean; onPick: (id: string) => void }) {
  // One opponent: the top bar already shows them.
  if (entries.length < 2) return null
  return (
    <div className="mt-1.5 flex gap-1" data-party-strip role="group" aria-label="Người chơi — chạm để chọn mục tiêu">
      {entries.map((e) => {
        const canPick = e.alive && !e.friend
        return (
          <button
            key={e.id}
            type="button"
            data-strip-id={e.id}
            aria-pressed={e.selected}
            disabled={!canPick}
            aria-label={`${e.name}${e.friend ? ' (đồng đội)' : ''}${e.alive ? `, máu ${Math.round(e.hpShare * 100)}%` : `, đã bị hạ${e.place ? ` — hạng ${e.place}` : ''}`}${canPick ? ', chạm để chọn mục tiêu' : ''}`}
            onClick={() => canPick && onPick(e.id)}
            onPointerDown={(ev) => ev.stopPropagation()}
            className={`pointer-events-auto relative min-h-[44px] min-w-0 flex-1 rounded-xl border px-1 py-1 text-left backdrop-blur-md transition ${FOCUS_RING} ${
              e.selected ? 'border-accent-soft bg-accent/40 shadow-[0_0_14px_rgba(124,58,237,0.6)]' : e.friend ? 'border-sky-400/60 bg-black/60' : 'border-white/15 bg-black/60'
            } ${e.alive ? '' : 'opacity-45 grayscale'}`}
          >
            <span className="flex items-center gap-0.5">
              <span aria-hidden className="text-sm leading-none">
                {e.selected ? '🎯' : e.alive ? e.avatar : '💀'}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold leading-tight text-white">{e.name}</span>
            </span>
            <span className="mt-0.5 flex items-center gap-1">
              <span aria-hidden className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/20">
                <span className="block h-full" style={{ width: `${Math.round(e.hpShare * 100)}%`, background: e.friend ? FRIEND : e.hpShare < 0.3 ? '#F87171' : '#A78BFA' }} />
              </span>
              {!e.alive && e.place && <span className="font-mono text-[10px] text-white/80">{placeLabel(e.place)}</span>}
              {teams && e.friend && e.alive && <span className="text-[9px] font-bold text-sky-300">ĐỒNG ĐỘI</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

const CARD_PX = 84

interface TagRefs {
  root: HTMLDivElement | null
  hp: HTMLSpanElement | null
  arrow: HTMLSpanElement | null
  card: HTMLCanvasElement | null
  cardShown: boolean
}

/**
 * Name tags over every other player, each with its live-ink card (when `inkOn`).
 * `ids` / `names`: the other fighters in the view. `boards`: live ink per fighter id.
 */
export function PartyTags({
  rt,
  ids,
  teams,
  boards,
  inkOn,
  updater,
}: {
  rt: React.MutableRefObject<Runtime>
  ids: string[]
  teams: boolean
  boards: React.MutableRefObject<Record<string, InkBoard>>
  inkOn: boolean
  updater: React.MutableRefObject<((now: number) => void) | null>
}) {
  const refs = useRef<Record<string, TagRefs>>({})
  const inkOnRef = useRef(inkOn)
  inkOnRef.current = inkOn
  useEffect(() => {
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
    for (const id of ids) {
      const c = refs.current[id]?.card
      if (c && c.width !== CARD_PX * dpr) {
        c.width = CARD_PX * dpr
        c.height = CARD_PX * dpr
        c.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
    }
    updater.current = (now: number) => {
      const r = rt.current
      const { state, cam } = r
      const me = getFighter(state, NET_ME)
      for (const id of ids) {
        const t = refs.current[id]
        const f = getFighter(state, id)
        if (!t?.root || !f) continue
        const head = worldToScreen(cam, { x: f.body.x, y: f.body.y + 1.55, z: f.body.z })
        const bearing = (bearingOf(state, id) ?? 0) - (cam.yaw ?? 0)
        const place = tagPlacement(head, cam.width, cam.height, bearing)
        // Over the head: ink card above the name. Pinned to an edge: name at the edge, card beside it
        // towards the middle (so it never covers the strip at the top).
        const edge = place.edge ?? ''
        if (t.root.dataset.edge !== edge) {
          t.root.dataset.edge = edge
          t.root.style.flexDirection = edge === 'left' ? 'row-reverse' : edge === 'right' ? 'row' : 'column'
          t.root.style.gap = edge ? '4px' : '0px'
        }
        const shift = edge === 'left' ? 'translate(-40px, -50%)' : edge === 'right' ? 'translate(calc(-100% + 40px), -50%)' : 'translate(-50%, -100%)'
        t.root.style.transform = `translate3d(${Math.round(place.x)}px, ${Math.round(place.y)}px, 0) ${shift}`
        if (t.hp) t.hp.style.width = `${Math.round(Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp))) * 100)}%`
        if (t.arrow) {
          t.arrow.style.display = place.edge ? 'inline' : 'none'
          t.arrow.textContent = place.edge === 'left' ? '◀' : '▶'
        }
        t.root.style.opacity = isAlive(f) ? '1' : '0.45'
        // Live ink card.
        const board = boards.current[id]
        const lines = inkOnRef.current && board && board.strokes.length ? inkPolylines(board, now) : []
        const show = lines.length > 0
        if (t.card) {
          if (show !== t.cardShown) {
            t.card.style.display = show ? 'block' : 'none'
            t.cardShown = show
          }
          if (show) drawCard(t.card, lines, me ? f.team === me.team : false)
        }
      }
    }
    return () => {
      updater.current = null
    }
  }, [ids, rt, boards, updater])

  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden" aria-hidden data-party-tags>
      {ids.map((id) => {
        const f = getFighter(rt.current.state, id)
        const friend = teams && !!f && f.team === getFighter(rt.current.state, NET_ME)?.team
        return (
          <div
            key={id}
            data-tag-id={id}
            ref={(el) => {
              refs.current[id] = { ...(refs.current[id] ?? { hp: null, arrow: null, card: null, cardShown: false }), root: el }
            }}
            className="absolute left-0 top-0 flex flex-col items-center will-change-transform"
          >
            <canvas
              ref={(el) => {
                const cur = refs.current[id] ?? { root: null, hp: null, arrow: null, card: null, cardShown: false }
                refs.current[id] = { ...cur, card: el }
              }}
              style={{ width: CARD_PX, height: CARD_PX, display: 'none' }}
              className="mb-1 rounded-xl border border-accent-soft/60 bg-[#0F0F1A]/80 shadow-[0_0_16px_rgba(167,139,250,0.55)]"
              data-ink-card={id}
            />
            <div className="flex flex-col items-center">
            <div className={`flex max-w-[7.5rem] items-center gap-1 rounded-full border bg-black/65 px-2 py-0.5 backdrop-blur-sm ${friend ? 'border-sky-400/70' : 'border-white/20'}`}>
              <span
                ref={(el) => {
                  const cur = refs.current[id] ?? { root: null, hp: null, arrow: null, card: null, cardShown: false }
                  refs.current[id] = { ...cur, arrow: el }
                }}
                className="hidden text-[10px] text-accent-soft"
              />
              <span className="text-xs leading-none">{f?.avatar}</span>
              <span className="min-w-0 truncate text-[10px] font-semibold text-white">{friend ? `🤝 ${f?.name ?? ''}` : f?.name}</span>
            </div>
            <span className="mt-0.5 h-1 w-12 overflow-hidden rounded-full bg-white/20">
              <span
                ref={(el) => {
                  const cur = refs.current[id] ?? { root: null, hp: null, arrow: null, card: null, cardShown: false }
                  refs.current[id] = { ...cur, hp: el }
                }}
                className="block h-full"
                style={{ background: friend ? FRIEND : FOE }}
              />
            </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function drawCard(c: HTMLCanvasElement, lines: { points: [number, number][]; alpha: number }[], friend: boolean) {
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, CARD_PX, CARD_PX)
  const map = inkFit(lines, CARD_PX, 9)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const l of lines) {
    if (l.points.length < 1) continue
    ctx.globalAlpha = l.alpha
    for (const [w, col] of [
      [6, friend ? FRIEND : '#A78BFA'],
      [2.2, '#FAFAFA'],
    ] as [number, string][]) {
      ctx.strokeStyle = col
      ctx.lineWidth = w
      ctx.beginPath()
      const [x0, y0] = map(l.points[0])
      ctx.moveTo(x0, y0)
      if (l.points.length === 1) ctx.lineTo(x0 + 0.1, y0)
      for (let i = 1; i < l.points.length; i++) {
        const [x, y] = map(l.points[i])
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
}

/** Before the fight: face the middle of the circle, then confirm (re-centres the gyro aim). */
export function CalibrateCard({ gyro, onDone, n }: { gyro: boolean; onDone: () => void; n: number }) {
  return (
    <div className={`${HUD_CARD} pointer-events-auto mx-auto w-full max-w-xs px-4 py-3 text-center`} role="dialog" aria-label="Hiệu chỉnh hướng nhìn" data-calibrate onPointerDown={(e) => e.stopPropagation()}>
      <p className="font-display text-sm font-bold text-white">🧭 {n > 2 ? 'Nhìn vào giữa vòng tròn' : 'Nhìn thẳng vào đối thủ'}</p>
      <p className="mt-1 text-[12px] leading-snug text-white/80">
        {gyro
          ? 'Cầm máy thẳng, hướng camera sau vào giữa vòng rồi bấm nút. Trong trận xoay máy về phía ai thì đánh người đó.'
          : 'Máy này chưa có cảm biến xoay — chạm tên đối thủ ở trên để chọn mục tiêu, màn hình sẽ tự quay về phía họ.'}
      </p>
      <button type="button" onClick={onDone} className={`mt-2 min-h-[44px] w-full rounded-xl bg-accent px-3 text-sm font-bold text-white ${FOCUS_RING}`}>
        ✓ Đã nhìn vào giữa
      </button>
    </div>
  )
}

/** I'm out: keep watching, or leave. */
export function SpectateBar({ place, onLeave }: { place: number | null; onLeave: () => void }) {
  return (
    <div className="pointer-events-auto flex items-center justify-center gap-2" data-spectate onPointerDown={(e) => e.stopPropagation()}>
      <span className={`${HUD_CHIP} ${HUD_CHIP_NEUTRAL}`}>👀 Bạn đã bị hạ{place ? ` — hạng ${place}` : ''} · đang xem tiếp</span>
      <button type="button" onClick={onLeave} className={`${HUD_CHIP} border-red-400/50 bg-black/60 text-red-200 ${TAP_PAD} ${FOCUS_RING}`}>
        🚪 Rời
      </button>
    </div>
  )
}

export function PartyResultsTable({ rows, teams }: { rows: ResultRow[]; teams: boolean }) {
  return (
    <ol className="mt-3 grid gap-1 text-left" aria-label="Thứ hạng" data-party-results>
      {rows.map((r) => (
        <li
          key={r.id}
          className={`flex min-h-[36px] items-center gap-2 rounded-xl border px-2.5 py-1 ${r.you ? 'border-accent-soft/70 bg-accent/25' : 'border-white/10 bg-black/30'}`}
        >
          <span className={`w-7 font-mono text-sm font-bold ${r.place === 1 ? 'text-amber-300' : 'text-white/70'}`}>{placeLabel(r.place)}</span>
          <span aria-hidden>{r.avatar}</span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
            {r.name}
            {r.you && <span className="ml-1 text-[11px] text-accent-soft">(bạn)</span>}
          </span>
          {teams && <span className={`text-[10px] font-bold ${r.friend ? 'text-sky-300' : 'text-red-300'}`}>{r.friend ? 'Đội bạn' : 'Đội kia'}</span>}
        </li>
      ))}
    </ol>
  )
}
