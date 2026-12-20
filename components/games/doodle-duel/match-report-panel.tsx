'use client'
// Result screen: HP over time (you vs the opponent) and damage per weapon.

import { useState } from 'react'
import { MatchReport, topDamage } from '@/lib/games/doodle-duel/match-report'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const W = 300
const H = 92
const PAD = { l: 26, r: 34, t: 8, b: 16 }
const ME = '#A78BFA'
const OPP = '#A1A1AA'

function HpChart({ report, oppName }: { report: MatchReport; oppName: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const pts = report.hp
  if (pts.length < 2) return null
  const tMax = Math.max(1, pts[pts.length - 1].t)
  const hpMax = Math.max(1, ...pts.map((p) => Math.max(p.me, p.opp)))
  const x = (t: number) => PAD.l + (t / tMax) * (W - PAD.l - PAD.r)
  const y = (hp: number) => PAD.t + (1 - hp / hpMax) * (H - PAD.t - PAD.b)
  const path = (k: 'me' | 'opp') => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}`).join('')
  const last = pts[pts.length - 1]
  // Keep the two end labels apart.
  let ly = { me: y(last.me) + 3, opp: y(last.opp) + 3 }
  if (Math.abs(ly.me - ly.opp) < 10) ly = ly.me <= ly.opp ? { me: ly.me - 5, opp: ly.opp + 5 } : { me: ly.me + 5, opp: ly.opp - 5 }
  const h = hover === null ? null : pts[hover]
  const pick = (clientX: number, rect: DOMRect) => {
    const t = ((clientX - rect.left) / rect.width * W - PAD.l) / (W - PAD.l - PAD.r) * tMax
    let best = 0
    pts.forEach((p, i) => {
      if (Math.abs(p.t - t) < Math.abs(pts[best].t - t)) best = i
    })
    setHover(best)
  }
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`Máu theo thời gian: bạn còn ${Math.round(last.me)}, ${oppName} còn ${Math.round(last.opp)} sau ${Math.round(tMax)} giây`}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setHover(null)}
      >
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hpMax * k)} y2={y(hpMax * k)} stroke="#1A1A2E" strokeWidth={1} />
            <text x={PAD.l - 4} y={y(hpMax * k) + 3} textAnchor="end" fill="#FAFAFA" fillOpacity={0.55} className="font-mono text-[9px]">
              {Math.round(hpMax * k)}
            </text>
          </g>
        ))}
        <text x={PAD.l} y={H - 3} fill="#FAFAFA" fillOpacity={0.55} className="font-mono text-[9px]">0s</text>
        <text x={W - PAD.r} y={H - 3} textAnchor="end" fill="#FAFAFA" fillOpacity={0.55} className="font-mono text-[9px]">{Math.round(tMax)}s</text>
        <path d={path('opp')} fill="none" stroke={OPP} strokeWidth={2} strokeDasharray="4 3" strokeLinejoin="round" />
        <path d={path('me')} fill="none" stroke={ME} strokeWidth={2} strokeLinejoin="round" />
        <text x={W - PAD.r + 4} y={ly.me} className="fill-[#FAFAFA] text-[9px] font-semibold">Bạn</text>
        <text x={W - PAD.r + 4} y={ly.opp} className="fill-[#FAFAFA] text-[9px]" fillOpacity={0.8}>Địch</text>
        {h && (
          <g>
            <line x1={x(h.t)} x2={x(h.t)} y1={PAD.t} y2={H - PAD.b} stroke="#FAFAFA" strokeOpacity={0.35} strokeWidth={1} />
            <circle cx={x(h.t)} cy={y(h.opp)} r={4} fill={OPP} stroke="#0F0F1A" strokeWidth={2} />
            <circle cx={x(h.t)} cy={y(h.me)} r={4} fill={ME} stroke="#0F0F1A" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 rounded-lg border border-white/15 bg-[#08080E]/95 px-2 py-1 text-left font-mono text-[10px] leading-tight"
          style={{ left: `${(x(h.t) / W) * 100}%`, transform: `translateX(${x(h.t) > W / 2 ? '-105%' : '5%'})` }}
        >
          <div className="text-white/70">{h.t.toFixed(0)}s</div>
          <div>Bạn {Math.round(h.me)}</div>
          <div>{oppName} {Math.round(h.opp)}</div>
        </div>
      )}
    </div>
  )
}

function DamageBars({ book }: { book: Record<string, number> }) {
  const rows = topDamage(book, 5)
  if (!rows.length) return <p className="text-xs text-white/65">Chưa có sát thương nào.</p>
  const max = rows[0].damage || 1
  return (
    <ul className="grid gap-1.5">
      {rows.map((r) => {
        const w = getWeapon(r.weaponId)
        return (
          <li key={r.weaponId} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2 text-xs" title={`${w.name}: ${r.damage} (${Math.round(r.share * 100)}%)`}>
            <span className="truncate">{w.emoji} {w.name}</span>
            <span className="h-2 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-accent-soft" style={{ width: `${Math.max(4, (r.damage / max) * 100)}%` }} />
            </span>
            <span className="font-mono text-[11px] tabular-nums text-white/90">{r.damage}</span>
          </li>
        )
      })}
    </ul>
  )
}

export function MatchReportPanel({ report, oppName }: { report: MatchReport; oppName: string }) {
  const [tab, setTab] = useState<'dealt' | 'taken'>('dealt')
  const big = report.biggest ? getWeapon(report.biggest.weaponId) : null
  return (
    <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left">
      <p className="text-[11px] font-bold uppercase tracking-wider text-accent-soft">📈 Diễn biến máu</p>
      <div className="mt-1 flex items-center gap-3 text-[11px] text-white/75">
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded bg-[#A78BFA]" /> Bạn</span>
        <span className="flex min-w-0 items-center gap-1"><span className="inline-block h-0 w-4 shrink-0 border-t-2 border-dashed border-[#A1A1AA]" /> <span className="truncate">{oppName}</span></span>
      </div>
      <HpChart report={report} oppName={oppName} />
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-accent-soft">📊 Sát thương</p>
        <div className="flex shrink-0 rounded-full border border-white/10 p-0.5 text-[11px]" role="group" aria-label="Xem sát thương">
          {(['dealt', 'taken'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              aria-pressed={tab === k}
              className={`min-h-9 rounded-full px-3 font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-accent-soft ${tab === k ? 'bg-accent text-white' : 'text-white/70 hover:text-white'}`}
            >
              {k === 'dealt' ? 'Bạn gây ra' : 'Bạn nhận'}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1.5">
        <DamageBars book={tab === 'dealt' ? report.dealt : report.taken} />
      </div>
      {big && report.biggest && (
        <p className="mt-2 text-xs text-white/80">
          💥 Đòn mạnh nhất: {big.emoji} {big.name} <span className="font-mono text-white">−{report.biggest.damage}</span>
        </p>
      )}
    </div>
  )
}
