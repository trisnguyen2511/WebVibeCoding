'use client'
// Your HP, lying on the ground at your feet in front of the four stones: a dark
// rune-carved slab seen in perspective, with the HP glowing violet in its groove
// (red and pulsing when low) and a soft light pool spilling onto the floor
// under it. The number and any status icons float just above, upright.
// The lost chunk lingers white, then drains, so a big hit reads at a glance.

import { StatusFlags, hpTone, statusIcons } from '@/lib/games/doodle-duel/hud-format'

interface FloorHpBarProps {
  f: StatusFlags & { hp: number; maxHp: number }
  /** Đồ hoạ Mới: keep the space and the accessible label, but draw nothing — the 3D scene draws it behind your hand. */
  ghost?: boolean
}

export function FloorHpBar({ f, ghost = false }: FloorHpBarProps) {
  const pct = Math.max(0, Math.min(100, (f.hp / f.maxHp) * 100))
  const low = hpTone(f.hp, f.maxHp) === 'low'
  const statuses = statusIcons(f)
  const glow = low ? '248,113,113' : '167,139,250'
  return (
    <div className={`relative mx-auto mt-1 w-[96%] [@media(max-height:500px)]:mt-0.5 ${ghost ? 'pointer-events-none opacity-0' : ''}`} role="group" aria-label={`Máu của bạn: ${Math.ceil(f.hp)} trên ${f.maxHp}`} data-floor-hp>
      {/* Upright tag: HP number and status icons, above the slab's far edge. */}
      <div className="relative z-[1] mb-[-6px] flex items-center justify-center gap-1.5">
        <span className="flex items-baseline gap-0.5 rounded-full border border-white/10 bg-black/65 px-2 py-px font-mono text-[11px] font-semibold tabular-nums leading-4 backdrop-blur-sm">
          <span aria-hidden className={low ? 'text-red-300' : 'text-accent-soft'}>♥</span>
          <span className={low ? 'text-red-300' : 'text-white'}>{Math.ceil(f.hp)}</span>
          <span className="font-normal text-white/55">/{f.maxHp}</span>
        </span>
        {statuses.length > 0 && (
          <span className="flex items-center gap-0.5 rounded-full bg-black/55 px-1.5 text-xs leading-4">
            {statuses.map((st) => (
              <span key={st.icon} role="img" aria-label={st.label} title={st.label}>
                {st.icon}
              </span>
            ))}
          </span>
        )}
      </div>
      {/* The slab, laid flat on the ground (tilted away from you). */}
      <div className="relative [perspective:220px]">
        {/* light spilling onto the floor */}
        <span
          aria-hidden
          className="absolute inset-x-[4%] -bottom-2 h-6 rounded-[50%]"
          style={{ background: `radial-gradient(ellipse at 50% 40%, rgba(${glow},0.38) 0%, rgba(${glow},0.12) 45%, rgba(${glow},0) 72%)` }}
        />
        <div
          className="relative h-7 rounded-[10px] border px-2 py-[7px] [transform-origin:50%_100%] [@media(max-height:500px)]:h-6"
          style={{
            transform: 'rotateX(52deg)',
            background: 'linear-gradient(180deg, #221a3d 0%, #120d24 55%, #0a0716 100%)',
            borderColor: `rgba(${glow},0.45)`,
            boxShadow: `0 0 14px rgba(${glow},0.35), inset 0 1px 0 rgba(255,255,255,0.08)`,
          }}
        >
          {/* rune notches carved along the rim */}
          {[8, 20, 32, 44, 56, 68, 80, 92].map((x) => (
            <span key={x} aria-hidden className="absolute top-[2px] h-[3px] w-[3px] rotate-45 bg-white/20" style={{ left: `${x}%` }} />
          ))}
          {/* the groove */}
          <div className="relative h-full overflow-hidden rounded-full bg-black/70 shadow-[inset_0_2px_4px_rgba(0,0,0,0.9)]">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/45 transition-[width] delay-300 duration-700 ease-out" style={{ width: `${pct}%` }} />
            <div
              className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-150 ${low ? 'motion-safe:animate-pulse' : ''}`}
              style={{
                width: `${pct}%`,
                background: low ? 'linear-gradient(90deg,#DC2626,#F87171)' : 'linear-gradient(90deg,#5B21B6,#7C3AED 45%,#C4B5FD)',
                boxShadow: `0 0 10px rgba(${glow},0.9)`,
              }}
            />
            {[25, 50, 75].map((m) => (
              <span key={m} aria-hidden className="absolute inset-y-0 w-[2px] bg-black/55" style={{ left: `${m}%` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
