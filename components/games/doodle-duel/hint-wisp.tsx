'use client'
// 💬 Hướng dẫn as a puff of magic smoke: a soft violet cloud billows up a little
// below the top-right corner, a hint glows inside it, wisps curl off its top,
// then it drifts up and thins away. One hint at a time (lib/.../hint-queue.ts);
// ⏸ menu → "💬 Hướng dẫn" turns it off.
//
// Built from layered radial gradients (no blur filters, no SVG filters) so it
// stays cheap on phones and Safari; reduced motion → a plain fade.

import { useEffect, useRef, useState } from 'react'

/** Exit animation length (ms) — keep in step with the CSS below. */
const OUT_MS = 650

interface Shown {
  id: number
  text: string
  leaving: boolean
}

interface HintWispProps {
  /** The hint to show (null = none). A new id = a new puff. */
  hint: { id: number; text: string } | null
  /** Distance from the top of the screen (CSS length). */
  top: string
}

// Cloud lobes: position and size within the box, and their own slow drift.
const LOBES = [
  { l: '-10%', t: '6%', w: '58%', h: '96%', a: 0.5, dur: 5.2, delay: 0 },
  { l: '20%', t: '-14%', w: '60%', h: '86%', a: 0.42, dur: 6.1, delay: 0.4 },
  { l: '48%', t: '2%', w: '62%', h: '100%', a: 0.48, dur: 5.6, delay: 0.8 },
  { l: '8%', t: '34%', w: '70%', h: '80%', a: 0.38, dur: 6.8, delay: 0.2 },
  { l: '40%', t: '30%', w: '68%', h: '84%', a: 0.4, dur: 5.9, delay: 1.1 },
] as const

// Wisps that curl off the top and fade (left %, size px, delay s).
const WISPS = [
  { l: '22%', s: 26, delay: 0 },
  { l: '56%', s: 20, delay: 0.9 },
  { l: '74%', s: 16, delay: 1.7 },
] as const

const SPARKS = [
  { l: '6%', t: '18%', delay: 0.2 },
  { l: '92%', t: '30%', delay: 1.1 },
  { l: '84%', t: '86%', delay: 0.6 },
] as const

const CSS = `
@keyframes dd-wisp-in { 0% { opacity: 0; transform: translateY(22px) scale(.55); } 60% { opacity: 1; } 100% { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes dd-wisp-out { 0% { opacity: 1; transform: translateY(0) scale(1); } 100% { opacity: 0; transform: translateY(-20px) scale(1.18); } }
@keyframes dd-wisp-lobe { 0%,100% { transform: translate(0,0) scale(1); } 33% { transform: translate(3px,-3px) scale(1.06); } 66% { transform: translate(-3px,2px) scale(.96); } }
@keyframes dd-wisp-rise { 0% { opacity: 0; transform: translate(-50%,0) scale(.6); } 25% { opacity: .55; } 100% { opacity: 0; transform: translate(calc(-50% + 8px),-34px) scale(1.5); } }
@keyframes dd-wisp-spark { 0%,100% { opacity: 0; transform: scale(.4); } 50% { opacity: 1; transform: scale(1); } }
@keyframes dd-wisp-text { 0% { opacity: 0; letter-spacing: .06em; filter: blur(2px); } 100% { opacity: 1; letter-spacing: 0; filter: blur(0); } }
.dd-wisp { animation: dd-wisp-in .7s cubic-bezier(.2,.8,.2,1) both; transform-origin: 70% 100%; }
.dd-wisp[data-leaving='true'] { animation: dd-wisp-out ${OUT_MS}ms ease-in both; }
.dd-wisp-lobe { animation: dd-wisp-lobe var(--dur) ease-in-out var(--delay) infinite; }
.dd-wisp-rise { animation: dd-wisp-rise 2.6s ease-out var(--delay) infinite; }
.dd-wisp-spark { animation: dd-wisp-spark 2.2s ease-in-out var(--delay) infinite; }
.dd-wisp-text { animation: dd-wisp-text .55s ease-out .18s both; }
@media (prefers-reduced-motion: reduce) {
  .dd-wisp { animation: dd-wisp-fade .3s ease-out both; }
  .dd-wisp[data-leaving='true'] { animation: dd-wisp-fade .3s ease-in reverse both; }
  .dd-wisp-lobe, .dd-wisp-rise, .dd-wisp-spark { animation: none; }
  .dd-wisp-rise { opacity: 0; }
  .dd-wisp-text { animation: none; }
  @keyframes dd-wisp-fade { from { opacity: 0; } to { opacity: 1; } }
}
`

export function HintWisp({ hint, top }: HintWispProps) {
  const [shown, setShown] = useState<Shown | null>(null)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current)
    if (hint && (!shown || shown.id !== hint.id || shown.leaving)) {
      // A new hint while one is up: the old one drifts off first, then the new one billows in.
      if (shown && !shown.leaving && shown.id !== hint.id) {
        setShown({ ...shown, leaving: true })
        timer.current = window.setTimeout(() => setShown({ id: hint.id, text: hint.text, leaving: false }), OUT_MS * 0.6)
      } else setShown({ id: hint.id, text: hint.text, leaving: false })
    } else if (!hint && shown && !shown.leaving) {
      setShown({ ...shown, leaving: true })
      timer.current = window.setTimeout(() => setShown(null), OUT_MS)
    }
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
    // `shown` is read to decide the transition; re-running on it would restart the exit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint?.id, hint?.text])

  return (
    <div
      className="pointer-events-none absolute z-[18] flex justify-end"
      style={{ top, right: 'max(10px, env(safe-area-inset-right))', left: 'max(64px, env(safe-area-inset-left))' }}
      role="status"
      aria-live="polite"
      data-hint-wisp
    >
      <style>{CSS}</style>
      {shown && (
        <div key={shown.id} className="dd-wisp relative max-w-[min(250px,66vw)] px-6 py-4" data-leaving={shown.leaving}>
          {/* Smoke: a dark core for contrast on bright floors, violet lobes around it. */}
          <span aria-hidden className="absolute inset-[-6%] rounded-[50%]" style={{ background: 'radial-gradient(ellipse at 50% 55%, rgba(14,9,32,0.82) 0%, rgba(14,9,32,0.62) 42%, rgba(14,9,32,0) 72%)' }} />
          {LOBES.map((b, i) => (
            <span
              key={i}
              aria-hidden
              className="dd-wisp-lobe absolute rounded-[50%]"
              style={
                {
                  left: b.l,
                  top: b.t,
                  width: b.w,
                  height: b.h,
                  background: `radial-gradient(ellipse at 50% 50%, rgba(167,139,250,${b.a}) 0%, rgba(124,58,237,${b.a * 0.55}) 38%, rgba(76,29,149,0) 70%)`,
                  mixBlendMode: 'screen',
                  '--dur': `${b.dur}s`,
                  '--delay': `${b.delay}s`,
                } as React.CSSProperties
              }
            />
          ))}
          {WISPS.map((w, i) => (
            <span
              key={`w${i}`}
              aria-hidden
              className="dd-wisp-rise absolute top-0 rounded-full"
              style={
                {
                  left: w.l,
                  width: w.s,
                  height: w.s,
                  background: 'radial-gradient(circle, rgba(196,181,253,0.55) 0%, rgba(124,58,237,0.25) 45%, rgba(124,58,237,0) 70%)',
                  '--delay': `${w.delay}s`,
                } as React.CSSProperties
              }
            />
          ))}
          {SPARKS.map((s, i) => (
            <span
              key={`s${i}`}
              aria-hidden
              className="dd-wisp-spark absolute h-1 w-1 rounded-full bg-[#EDE9FE] shadow-[0_0_6px_2px_rgba(167,139,250,0.9)]"
              style={{ left: s.l, top: s.t, '--delay': `${s.delay}s` } as React.CSSProperties}
            />
          ))}
          <p className="dd-wisp-text relative text-center text-[12.5px] font-semibold leading-snug text-[#F5F3FF] [text-shadow:0_0_8px_rgba(167,139,250,0.85),0_1px_2px_rgba(0,0,0,0.9)]">
            {shown.text}
          </p>
        </div>
      )}
    </div>
  )
}
