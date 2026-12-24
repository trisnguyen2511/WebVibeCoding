'use client'
// 👁️ The "I'm watching you" sign landed: an eye opens in the middle of the
// screen inside a violet ripple, then fades as the view swings back to the
// opponent. Pure CSS, ~0.9s; reduced motion → a short plain fade.

const CSS = `
@keyframes dd-eye-pop { 0% { opacity: 0; transform: scale(.4); } 25% { opacity: 1; transform: scale(1.08); } 60% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(1.25); } }
@keyframes dd-eye-ring { 0% { opacity: .9; transform: scale(.3); } 100% { opacity: 0; transform: scale(2.4); } }
.dd-eye { animation: dd-eye-pop .9s cubic-bezier(.2,.8,.2,1) both; }
.dd-eye-ring { animation: dd-eye-ring .8s ease-out both; }
@media (prefers-reduced-motion: reduce) {
  .dd-eye { animation: dd-eye-fade .6s ease-out both; }
  .dd-eye-ring { display: none; }
  @keyframes dd-eye-fade { 0% { opacity: 0; } 30% { opacity: 1; } 100% { opacity: 0; } }
}
`

export function WatchFlash() {
  return (
    <div className="pointer-events-none absolute inset-0 z-[16] flex items-center justify-center" aria-hidden>
      <style>{CSS}</style>
      <span className="dd-eye-ring absolute h-28 w-28 rounded-full border-2 border-accent-soft/80 shadow-[0_0_30px_rgba(124,58,237,0.8)]" />
      <span className="dd-eye text-6xl drop-shadow-[0_0_18px_rgba(167,139,250,0.95)]">👁️</span>
    </div>
  )
}
