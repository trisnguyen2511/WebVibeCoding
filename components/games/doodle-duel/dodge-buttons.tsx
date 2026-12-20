'use client'
// Nghiêng & né: two round buttons on the edge under the hand that doesn't
// draw (top = step right, bottom = step left). They fire on touch-down (no
// click delay), never start a drawing stroke, and show the cooldown as a ring.

import { DODGE_BUTTONS, dodgeCooldownShare } from '@/lib/games/doodle-duel/dodge-ui'

const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080E]'

/** Ring geometry (viewBox 48). */
const R = 21
const CIRC = 2 * Math.PI * R

interface DodgeButtonsProps {
  side: 'left' | 'right'
  /** Cooldown ms left (0 = ready). */
  cooldownLeft: number
  canLeft: boolean
  canRight: boolean
  /** Not fighting / stunned / knocked out: both off. */
  disabled: boolean
  onDodge: (dir: 1 | -1) => void
}

export function DodgeButtons({ side, cooldownLeft, canLeft, canRight, disabled, onDodge }: DodgeButtonsProps) {
  const share = dodgeCooldownShare(cooldownLeft)
  const cooling = share > 0
  return (
    <div
      className="pointer-events-auto absolute top-[42%] z-20 flex -translate-y-1/2 flex-col gap-3 [@media(max-height:500px)]:top-[51%] [@media(max-height:500px)]:gap-1.5"
      style={side === 'left' ? { left: 'max(10px, env(safe-area-inset-left))' } : { right: 'max(10px, env(safe-area-inset-right))' }}
      // Taps here are never the start of a drawing (the battle screen draws on pointer-down).
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      role="group"
      aria-label="Nghiêng người né chiêu"
      data-dodge-side={side}
    >
      {DODGE_BUTTONS.map((b) => {
        const off = disabled || cooling || !(b.dir === 1 ? canRight : canLeft)
        return (
          <button
            key={b.dir}
            type="button"
            aria-label={b.label}
            aria-disabled={off}
            title={`${b.label} (${b.dir === 1 ? 'D / →' : 'A / ←'})`}
            className={`relative flex h-12 w-12 touch-none items-center justify-center rounded-full border bg-black/60 backdrop-blur-md transition active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100 ${FOCUS_RING} ${
              off ? 'border-white/10 text-white/45' : 'border-accent-soft/60 text-white shadow-[0_0_14px_rgba(124,58,237,0.45)]'
            }`}
            onPointerDown={(e) => {
              e.stopPropagation()
              e.preventDefault()
              if (!off) onDodge(b.dir)
            }}
            // Keyboard / switch access (a pointer press already dodged on the way down).
            onClick={(e) => {
              if (e.detail === 0 && !off) onDodge(b.dir)
            }}
          >
            <svg viewBox="0 0 48 48" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" aria-hidden>
              {cooling && (
                <circle
                  cx="24"
                  cy="24"
                  r={R}
                  fill="none"
                  stroke="#A78BFA"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={CIRC}
                  strokeDashoffset={CIRC * (1 - share)}
                  opacity="0.85"
                />
              )}
            </svg>
            <svg viewBox="0 0 24 24" className="relative h-6 w-6" aria-hidden>
              <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" transform={b.dir === -1 ? 'translate(24 0) scale(-1 1)' : undefined}>
                <path d="M5 12h12" />
                <path d="M13 7l5 5-5 5" />
              </g>
            </svg>
          </button>
        )
      })}
    </div>
  )
}
