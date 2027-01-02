// Real Action — a little phone that shows how to move the real one. Stands still for whoever wants no motion.

export type How = 'run' | 'flat' | 'strike' | 'wind' | 'pour' | 'lean' | 'tug' | 'swing' | 'jump' | 'pump'

/** Around which point of the 200 × 150 picture, the movement, its length, and what it is for those who cannot see it. */
const MOVES: Record<How, { at: string; frames: string; time: string; still: string; path: string }> = {
  run: { at: '100px 150px', frames: '0%,100%{transform:rotate(-24deg)}50%{transform:rotate(24deg)}', time: '0.7s ease-in-out', still: 'rotate(-14deg)', path: 'M42 40C60 18 140 18 158 40' },
  flat: { at: '100px 90px', frames: '0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}', time: '0.6s ease-in-out', still: 'none', path: 'M10 94h24M166 94h24' },
  strike: { at: '100px 140px', frames: '0%,45%{transform:rotate(58deg)}56%,80%{transform:rotate(-12deg)}100%{transform:rotate(58deg)}', time: '1.6s ease-in', still: 'rotate(20deg)', path: 'M172 78C168 44 146 22 118 16M128 8l-12 8 11 9' },
  wind: { at: '100px 75px', frames: '0%{transform:rotate(0) translateX(22px) rotate(0)}100%{transform:rotate(360deg) translateX(22px) rotate(-360deg)}', time: '0.9s linear', still: 'translateX(16px)', path: 'M158 42A66 62 0 1 1 42 42M34 54l8-13 12 8' },
  pour: { at: '100px 80px', frames: '0%,20%{transform:rotate(0)}45%,65%{transform:rotate(78deg)}85%,100%{transform:rotate(0)}', time: '2.6s ease-in-out', still: 'rotate(50deg)', path: 'M118 10C150 14 172 38 176 70M167 60l9 11 9-11' },
  lean: { at: '100px 80px', frames: '0%,100%{transform:rotate(-26deg)}50%{transform:rotate(26deg)}', time: '1.9s ease-in-out', still: 'rotate(18deg)', path: 'M34 44c-10 16-12 38-6 56M20 90l8 11 10-9M166 44c10 16 12 38 6 56M180 90l-8 11-10-9' },
  tug: { at: '100px 80px', frames: '0%,55%{transform:translateX(30px)}64%,85%{transform:translateX(-26px) rotate(-10deg)}100%{transform:translateX(30px)}', time: '1.3s ease-out', still: 'translateX(-10px)', path: 'M150 14H50M62 4L50 14l12 10' },
  jump: { at: '100px 75px', frames: '0%,45%,100%{transform:translateY(16px)}68%,76%{transform:translateY(-24px)}', time: '1.1s ease-in-out', still: 'translateY(-8px)', path: 'M36 96V46M24 58l12-13 12 13M164 96V46M152 58l12-13 12 13M50 146h100' },
  pump: { at: '100px 75px', frames: '0%,100%{transform:translateY(-20px)}50%{transform:translateY(20px)}', time: '0.45s ease-in-out', still: 'translateY(8px)', path: 'M36 50V100M26 60l10-12 10 12M26 90l10 12 10-12M164 50V100M154 60l10-12 10 12M154 90l10 12 10-12' },
  swing: { at: '100px 150px', frames: '0%,50%{transform:rotate(-38deg)}60%,80%{transform:rotate(56deg)}100%{transform:rotate(-38deg)}', time: '1.5s ease-in', still: 'rotate(20deg)', path: 'M70 10c50-10 92 14 102 62M162 62l11 12 9-13' },
}

export function Gesture({ how }: { how: How }) {
  const { at, frames, time, still, path } = MOVES[how], name = `ra-${how}`
  return (
    <svg viewBox="0 0 200 150" width="180" height="135" aria-hidden className="overflow-visible">
      <style>{`@keyframes ${name}{${frames}}.${name}{transform-origin:${at};transform:${still}}@media (prefers-reduced-motion:no-preference){.${name}{animation:${name} ${time} infinite}}`}</style>
      <path d={path} fill="none" stroke="#FF8F7C" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <g className={name} stroke="#1F1A20" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        {how === 'flat' ? (
          <>
            {/* Lying on the palm, seen from the front. */}
            <path d="M58 92c4 26 26 36 42 36s38-10 42-36z" fill="#FFE2CF" />
            <path d="M62 62h76l16 26H46z" fill="#CDEBFA" />
            <path d="M46 88h108v8a5 5 0 0 1-5 5H51a5 5 0 0 1-5-5z" fill="#FFFFFF" />
            <path d="M84 73v2M116 73v2M93 79c4 4 10 4 14 0" fill="none" />
          </>
        ) : (
          <>
            <rect x="72" y="28" width="56" height="96" rx="12" fill="#FFFFFF" />
            <rect x="80" y="38" width="40" height="68" rx="5" fill="#CDEBFA" strokeWidth="3.5" />
            <path d="M92 62v3M108 62v3M95 75c3 4 7 4 10 0" fill="none" />
            {/* The hand around it. */}
            <path d="M66 92c0-9 12-9 14-1M66 92c-6 22 4 40 34 40 28 0 40-16 35-40" fill="#FFE2CF" />
            <path d="M135 92c0-8-13-8-14 0M134 104c-1-8-13-7-13 1" fill="#FFE2CF" />
          </>
        )}
      </g>
    </svg>
  )
}
