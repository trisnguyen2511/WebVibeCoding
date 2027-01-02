'use client'
// Xây Nhà Quanh Mình — the buttons of a night watch: where to throw light, how the fire is doing, how the night ended.
import { useRef, type RefObject } from 'react'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { FLAMES, FOES } from '@/lib/games/ar/watch'
import { Crosshair, cx, HoldButton } from './camera'

export const ARROWS = 5
export interface Vigil { night: number; hp: number; left: number; felled: number; over: 'won' | 'lost' | null; /** What it has opened. */ gift: string | null }

/** Keeps the arrows at the edge of the screen pointing to whoever is out of sight. */
export function pointAt(arrows: (HTMLDivElement | null)[], list: readonly { angle: number; danger: boolean }[]) {
  const [w, h] = [window.innerWidth / 2 - 34, window.innerHeight / 2 - 120]
  arrows.forEach((a, i) => {
    if (!a) return
    const p = list[i]
    a.style.display = p ? '' : 'none'
    if (!p) return
    const k = Math.min(w / Math.abs(Math.cos(p.angle) || 1e-6), h / Math.abs(Math.sin(p.angle) || 1e-6))
    a.style.transform = `translate(${Math.cos(p.angle) * k}px, ${Math.sin(p.angle) * k}px) rotate(${p.angle}rad)`
    a.style.color = p.danger ? '#FF5A5A' : '#FFFFFF'
  })
}

export function WatchPanel({ vigil, arrows, boss, waits, onShoot, onStop, onAgain, onBuild }: {
  vigil: Vigil
  arrows: RefObject<(HTMLDivElement | null)[]>
  /** Not a guest in somebody else's house: decides when it starts and ends. */
  boss: boolean
  /** The host is not looking: nothing moves until then. */
  waits: boolean
  /** At a spot on the screen, or null for the middle. */
  onShoot: (at: [number, number] | null) => void
  onStop: () => void
  /** The next night, or this one once more. */
  onAgain: () => void
  onBuild: () => void
}) {
  const { night, hp, left, felled, over, gift } = vigil
  const field = useRef<HTMLDivElement>(null)
  if (over) return (
    <div className="absolute inset-0 z-[3] flex items-center justify-center bg-black/35 p-6">
      <div role="dialog" aria-label={over === 'won' ? 'Trời sáng rồi' : 'Lửa tắt rồi'} className="w-full max-w-sm rounded-3xl bg-black/80 p-6 text-center">
        <p aria-hidden className="text-5xl">{over === 'won' ? '🌅' : '🌑'}</p>
        <p className="mt-2 font-display text-2xl font-bold" data-testid="night-over">{over === 'won' ? `Qua được đêm ${night}!` : 'Lửa tắt mất rồi'}</p>
        <p className="mt-1 text-sm text-white/85">Bạn xua được <span className="font-mono font-bold">{felled}</span> con. {over === 'won' ? 'Đêm sau chúng kéo tới đông hơn.' : 'Bịt bớt lối vào, xây tường đá hay gạch quanh đống lửa, thắp thêm đèn ngoài tường.'}{over === 'lost' && night >= FOES.doi.from && ' Dơi thì phải có mái trên lửa, Đồ sẵn có Mái che.'}</p>
        {gift && <p className="mt-3 rounded-2xl bg-accent/40 px-4 py-2 text-sm font-semibold">🎁 Mở khối mới: {gift}</p>}
        {!boss && <p className="mt-4 text-sm font-medium">Chờ chủ phòng chọn đêm kế hay xây tiếp.</p>}
        <div className={cx('mt-5 flex justify-center gap-2', !boss && 'hidden')}>
          <button type="button" onClick={onBuild} className={over === 'won' ? SECONDARY : PRIMARY}>Xây thêm</button>
          <button type="button" onClick={onAgain} className={over === 'won' ? PRIMARY : SECONDARY}>{over === 'won' ? `Canh đêm ${night + 1}` : 'Canh lại'}</button>
        </div>
      </div>
    </div>
  )
  return (
    <>
      <div
        ref={field}
        data-testid="dark"
        className="absolute inset-0"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          onShoot([((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2])
        }}
      />
      <Crosshair on />
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
        {Array.from({ length: ARROWS }, (_, i) => (
          <div key={i} ref={(el) => { if (arrows.current) arrows.current[i] = el }} className="absolute -ml-4 -mt-4 h-8 w-8" style={{ display: 'none' }}>
            <svg viewBox="0 0 32 32" className="h-8 w-8 drop-shadow"><path d="M9 4 L25 16 L9 28 L14 16 Z" fill="currentColor" stroke="rgba(0,0,0,0.6)" strokeWidth="2" strokeLinejoin="round" /></svg>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-[max(5rem,11%)] flex justify-center [@media(max-height:500px)]:top-[4.25rem]">
        <div role="group" aria-label={`Đêm ${night}, lửa còn ${hp} trên ${FLAMES}, còn ${left} con`} className="flex items-center gap-3 rounded-2xl bg-black/65 px-4 py-1.5">
          <span className="text-sm font-semibold">Đêm {night}</span>
          <span aria-hidden className="text-lg tracking-tight">{Array.from({ length: FLAMES }, (_, i) => <span key={i} className={i < hp ? '' : 'opacity-30 grayscale'}>🔥</span>)}</span>
          <span className="font-mono text-sm font-bold tabular-nums" data-testid="foes">👾 {left}</span>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-gradient-to-t from-black/70 to-transparent px-6 pt-8 text-center [&_button]:pointer-events-auto" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        {waits ? <p role="status" className="rounded-full bg-black/70 px-4 py-2 text-sm font-medium">Đêm tạm dừng, chờ chủ phòng quay lại</p> : felled === 0 && <p className="text-sm font-medium" style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>{night === FOES.doi.from ? 'Dơi bay qua được tường: ngước lên mà ném, hoặc lợp mái trên đống lửa (Đồ sẵn có Mái che)' : 'Chạm thẳng vào chúng, hoặc ngắm rồi giữ nút Ném'}</p>}
        <div className="flex items-center gap-5">
          {!boss ? <span aria-hidden className="w-16" /> : <button type="button" onClick={onStop} className={cx('h-16 w-16 rounded-full border border-white/25 bg-black/60 text-xs font-semibold', FOCUS)}>Thôi canh</button>}
          <HoldButton label="Ném sáng" disabled={false} every={310} onAct={() => onShoot(null)} className="h-20 w-20 bg-accent text-lg">Ném</HoldButton>
          <span aria-hidden className="w-16" />
        </div>
      </div>
    </>
  )
}
