'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Portal } from '@/components/portal'
import { cardById, cardImage } from '@/lib/meme-party/cards'
import { RUSH_MS, TWISTS } from '@/lib/meme-party/twists'
import type { EntryView, MemberView, ScoreRow, Situation, Twist } from '@/lib/meme-party/types'
import type { Reaction } from './use-room'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'plain' | 'quiet' }

export function Btn({ tone = 'plain', className, type = 'button', ...props }: BtnProps) {
  return (
    <button
      type={type}
      {...props}
      className={cx(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40',
        tone === 'primary' && 'bg-accent text-white shadow-lg shadow-accent/30 hover:brightness-110',
        tone === 'plain' && 'border border-border bg-surface text-fg hover:border-accent/50',
        tone === 'quiet' && 'min-h-11 px-3 text-sm text-fg/70 hover:text-fg',
        className,
      )}
    />
  )
}

/**
 * One meme card: white like a real card in both themes, picture on top, its line below.
 * `fill` stretches it to the parent (full-screen show, TV grid) instead of taking its natural height.
 */
export function MemeCard({ card, className, fill, size = 'sm', footer, low, lazy, plain: noLine, text }: { card: string; className?: string; fill?: boolean; size?: 'sm' | 'md' | 'lg'; footer?: React.ReactNode; low?: boolean; lazy?: boolean; plain?: boolean; text?: string | null }) {
  const info = cardById(card)
  const plain = noLine && !text
  return (
    <figure className={cx('flex flex-col overflow-hidden rounded-2xl bg-white text-[#08080E] shadow-xl shadow-black/30', fill && 'h-full w-full', plain && 'relative', className)}>
      {/* Without its line the picture takes that room too; the card keeps its size. */}
      <div className={cx('w-full bg-white', !plain && 'relative', fill ? 'min-h-0 flex-1' : low ? 'aspect-[5/4]' : 'aspect-square')}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading={lazy ? 'lazy' : undefined} src={cardImage(card)} alt={info?.text ?? 'meme'} draggable={false} className="absolute inset-0 h-full w-full object-contain p-1.5" />
      </div>
      <figcaption
        aria-hidden={plain}
        className={cx(
          plain && 'invisible',
          'flex items-center justify-center px-2 text-center font-display font-bold leading-tight [text-wrap:balance]',
          size === 'sm' && 'min-h-[3.1rem] pb-2 pt-1 text-sm',
          size === 'md' && 'min-h-16 px-4 pb-4 pt-2 text-xl',
          size === 'lg' && 'px-4 pb-4 pt-2 text-[clamp(1.6rem,6.5vmin,4rem)]',
        )}
      >
        <span className="min-w-0 [overflow-wrap:anywhere]">{text || (info?.text ?? '…')}</span>
      </figcaption>
      {footer}
    </figure>
  )
}

export function CardBack({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div className={cx('flex aspect-[4/5] items-center justify-center rounded-2xl border-2 border-accent-soft/60 bg-gradient-to-br from-accent to-[#1A1A2E] text-white shadow-xl shadow-black/30', className)}>
      {children ?? <span className="font-display text-4xl font-bold">?!</span>}
    </div>
  )
}

export function SituationBox({ situation, index, total, twist, big, compact }: { situation: Situation; index: number; total: number; twist?: Twist | null; big?: boolean; compact?: boolean }) {
  return (
    <div className={cx('rounded-3xl border border-accent/40 bg-accent/10', big ? 'px-[3vw] py-[3vh]' : compact ? 'px-4 py-3' : 'px-5 py-5')}>
      <p className={cx('flex flex-wrap items-center justify-between gap-x-3 font-medium text-fg/70', big ? 'text-[clamp(1rem,2.2vh,1.75rem)]' : 'text-xs')}>
        <span>{situation.label}</span>
        <span className="font-mono">Ván {index + 1}/{total}</span>
      </p>
      {twist && <p className={cx('mt-1 font-semibold text-accent-soft', big ? 'text-[clamp(1rem,2.6vh,2rem)]' : 'text-xs')}>{TWISTS[twist].icon} {TWISTS[twist].name}{twist === 'reverse' && ': chọn lá không liên quan nhất'}{twist === 'final' && ': 2 cúp cho người thắng'}</p>}
      <p className={cx('mt-2 font-display font-bold text-fg [text-wrap:pretty]', big ? 'text-[clamp(1.5rem,5.4vh,4.5rem)] leading-[1.18]' : compact ? 'text-base leading-snug' : 'text-xl leading-snug')}>{situation.text}</p>
    </div>
  )
}

/** Announces a round with a bent rule, while people look at their cards. */
export function TwistCard({ twist, note, big }: { twist: Twist; note?: string; big?: boolean }) {
  const t = TWISTS[twist]
  return (
    <div className={cx('mk-twist flex items-center rounded-3xl border border-accent bg-accent/15 text-left', big ? 'gap-[2.5vw] px-[3vw] py-[3vh]' : 'gap-3 px-4 py-3')}>
      <span className={cx('shrink-0 leading-none', big ? 'text-[13vh]' : 'text-4xl')}>{t.icon}</span>
      <span className="min-w-0">
        <span className={cx('block font-display font-bold text-fg', big ? 'text-[clamp(1.8rem,7vh,5rem)] leading-tight' : 'text-lg leading-tight')}>Ván {t.name.toLowerCase()}!</span>
        <span className={cx('block text-fg/80', big ? 'text-[clamp(1.1rem,3.2vh,2.2rem)]' : 'mt-0.5 text-sm leading-snug')}>{t.text}{note && ` ${note}`}</span>
      </span>
    </div>
  )
}

/** The time that is left to choose, as a bar that runs out. */
export function RushBar({ start, big }: { start: number; big?: boolean }) {
  const left = Math.max(0, RUSH_MS - useElapsed(start, RUSH_MS))
  return (
    <div className="flex items-center gap-3" role="timer" aria-label={`Còn ${Math.ceil(left / 1000)} giây`}>
      <div className={cx('min-w-0 flex-1 overflow-hidden rounded-full bg-fg/15', big ? 'h-[2.4vh]' : 'h-2.5')}><div className="h-full rounded-full bg-accent transition-[width] duration-100 ease-linear" style={{ width: `${(left / RUSH_MS) * 100}%` }} /></div>
      <span className={cx('shrink-0 text-right font-mono font-bold text-fg', big ? 'w-[2.2em] text-[clamp(2rem,8vh,6rem)] leading-none' : 'w-7 text-lg', left < 6000 && 'mk-wiggle')}>{Math.ceil(left / 1000)}</span>
    </div>
  )
}

/** Everyone at the table, with a tick for those who are done with this phase. */
export function People({ members, big, only, onNudge, rung }: { members: MemberView[]; big?: boolean; only?: 'playing'; onNudge?: (id: string) => void; rung?: string | null }) {
  const list = only ? members.filter((m) => m.playing) : members
  return (
    <ul className={cx('flex flex-wrap justify-center', big ? 'gap-[1.2vw]' : 'gap-2')}>
      {list.map((m) => (
        <li
          key={m.id}
          className={cx(
            'flex items-center rounded-full border transition-colors',
            big ? 'gap-3 px-5 py-2 text-[clamp(1rem,2.6vh,1.9rem)]' : 'gap-1.5 px-3 py-1.5 text-sm',
            m.done ? 'border-accent bg-accent/20 text-fg' : 'border-border bg-surface text-fg/70',
            !m.online && 'border-dashed',
          )}
        >
          <span className={m.online ? undefined : 'grayscale'}>{m.avatar}</span>
          <span className="max-w-[9rem] truncate font-medium">{m.name}</span>
          {m.crowns > 0 && <span aria-label={`vô địch ${m.crowns} trận`} className="font-mono text-[0.85em]">👑{m.crowns > 1 && m.crowns}</span>}
          {!m.online ? <span className="text-xs text-fg/60">mất mạng</span> : m.done ? <span aria-label="xong">✓</span>
            : onNudge && <button type="button" aria-label={`Hối ${m.name}`} disabled={!!rung} onClick={() => onNudge(m.id)} className={cx('-my-2.5 -mr-2.5 flex h-11 w-9 items-center justify-center text-base disabled:opacity-60', rung === m.id && 'mk-wiggle')}>🔔</button>}
        </li>
      ))}
    </ul>
  )
}

export function Scores({ rows, meId, big, gained, duel }: { rows: ScoreRow[]; meId?: string; big?: boolean; gained?: EntryView[]; duel?: boolean }) {
  const change = (id: string) => gained?.find((e) => e.playerId === id)?.cups ?? 0
  return (
    <ol className={cx('w-full', big ? 'space-y-[1vh]' : 'space-y-2')}>
      {rows.map((r) => (
        <li
          key={r.id}
          className={cx(
            'flex items-center gap-3 rounded-2xl border bg-surface',
            big ? 'px-5 py-[1vh] text-[clamp(1rem,2.6vh,1.8rem)]' : 'px-4 py-2.5 text-base',
            r.id === meId ? 'border-accent' : 'border-border',
          )}
        >
          <span className="w-7 shrink-0 text-center font-mono text-fg/70">{r.rank === 1 && r.wins > 0 ? '👑' : r.rank}</span>
          <span className="shrink-0">{r.avatar}</span>
          <span className="min-w-0 flex-1 truncate font-medium text-fg">{r.name}</span>
          {change(r.id) !== 0 && <span className={cx('shrink-0 rounded-full px-2 py-0.5 font-mono text-xs font-bold', change(r.id) > 0 ? 'bg-accent text-white' : 'bg-fg/15 text-fg')}>{change(r.id) > 0 ? '+' : '−'}{Math.abs(change(r.id))}</span>}
          <span className="shrink-0 font-mono text-sm text-fg/70">{r.votes} {duel ? 'điểm' : 'phiếu'}</span>
          <span className="shrink-0 font-mono text-lg font-bold text-fg">{r.wins}<span className="ml-1 text-xs font-medium text-fg/70">cúp</span></span>
        </li>
      ))}
    </ol>
  )
}

/** Re-renders while the clock matters, and tells how long ago the phase began. */
export function useElapsed(start: number, untilMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  const over = now - start >= untilMs
  useEffect(() => { setNow(Date.now()) }, [start])
  useEffect(() => {
    if (over) return
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [over, start])
  return Math.max(0, now - start)
}

/** The size of an element, kept up to date. */
export function useBox() {
  const [box, ref] = useState<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    if (!box) return
    const measure = () => setSize({ w: box.clientWidth, h: box.clientHeight })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    return () => watch.disconnect()
  }, [box])
  return { ref, ...size }
}

/** Fetches the table's pictures while the countdown runs, so nothing pops in late. */
export function usePreload(entries: { card: string }[]) {
  const cards = entries.map((e) => e.card).join()
  useEffect(() => {
    for (const id of cards ? cards.split(',') : []) new Image().src = cardImage(id)
  }, [cards])
}

/** Tells the hand below how much room the situation takes, see .mk-fan-card. */
export const topRoom = (h: number) => (h ? ({ '--mk-top': `${Math.round(h)}px` } as React.CSSProperties) : undefined)

export const COUNTDOWN_MS = 3000
export function Countdown({ elapsed, masked }: { elapsed: number; masked?: boolean }) {
  const n = Math.max(1, 3 - Math.floor(elapsed / 1000))
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-[6vh] bg-accent text-center text-white">
      <p className="font-display text-[clamp(1.25rem,5vmin,3rem)] font-semibold">{masked ? '🎭 Đừng giơ máy, đừng khai nha...' : 'Chuẩn bị giơ bài...'}</p>
      <p key={n} className="mk-count font-mono text-[clamp(9rem,45vmin,30rem)] font-bold leading-[1.1]">{n}</p>
    </div>
  )
}

const CONFETTI = ['😂', '🎉', '💜', '⭐', '🤣', '✨']
export function Confetti({ n = 26 }: { n?: number }) {
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({
    left: (i * 37 + 11) % 100, delay: ((i * 53) % 100) / 60, time: 2.6 + ((i * 29) % 20) / 10, icon: CONFETTI[i % CONFETTI.length], size: 18 + ((i * 7) % 4) * 6,
  })), [n])
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {bits.map((b, i) => (
        <span key={i} className="mk-fall absolute top-0" style={{ left: `${b.left}%`, fontSize: b.size, animationDelay: `${b.delay}s`, animationDuration: `${b.time}s`, transform: 'translateY(-12vh)' }}>{b.icon}</span>
      ))}
    </div>
  )
}

export function FlyingReactions({ list, big }: { list: Reaction[]; big?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {list.map((r) => r.from ? (
        <span key={r.id} className={cx('mk-say absolute bottom-24 flex items-center whitespace-nowrap rounded-3xl rounded-bl-md bg-accent font-display font-bold text-white shadow-xl', big ? 'gap-4 px-7 py-3 text-[4.4vh]' : 'gap-2 px-4 py-2 text-base')} style={{ left: `${5 + ((r.id * 23) % 38)}%` }}><span className="text-[1.3em] leading-none">{r.from}</span>{r.emoji}</span>
      ) : (
        <span key={r.id} className="mk-fly absolute bottom-16" style={{ left: `${8 + ((r.id * 37) % 84)}%`, fontSize: big ? 88 : 46 }}>{r.emoji}</span>
      ))}
    </div>
  )
}

/** Bottom sheet on phones, centred box on wider screens. */
export function Sheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: React.ReactNode; tall?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    const key = (e: KeyboardEvent) => {
      // Sheets can sit on top of each other: Escape closes only the top one.
      if (e.key === 'Escape' && Array.from(document.querySelectorAll('[role="dialog"]')).pop() === box.current) close.current()
    }
    document.addEventListener('keydown', key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', key)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])
  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/70 sm:items-center sm:p-6" onClick={onClose}>
        <div
          ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          className={cx('flex w-full max-w-lg animate-sheet-up flex-col overflow-hidden rounded-t-3xl border border-border bg-background outline-none sm:rounded-3xl', tall ? 'h-[92dvh] sm:h-[86dvh]' : 'max-h-[88dvh]')}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-4">
            <h2 className="min-w-0 truncate font-display text-lg font-bold text-fg">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Đóng" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl text-fg/70 hover:text-fg">✕</button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
        </div>
      </div>
    </Portal>
  )
}

/** Looks at one card up close, with the neighbours one swipe away. */
export function CardViewer({ cards, index, onIndex, onClose, title, action, look }: {
  cards: string[]
  look?: (i: number) => { plain?: boolean; text?: string | null }
  index: number
  onIndex: (i: number) => void
  onClose: () => void
  title: string
  action: React.ReactNode
}) {
  const startX = useRef<number | null>(null)
  const step = (d: number) => onIndex((index + d + cards.length) % cards.length)
  return (
    <Sheet title={title} onClose={onClose} tall>
      <div className="flex h-full flex-col gap-4">
        <div
          className="min-h-0 flex-1 touch-pan-y"
          onTouchStart={(e) => { startX.current = e.touches[0].clientX }}
          onTouchEnd={(e) => {
            const dx = startX.current === null ? 0 : e.changedTouches[0].clientX - startX.current
            startX.current = null
            if (cards.length > 1 && Math.abs(dx) > 45) step(dx < 0 ? 1 : -1)
          }}
        >
          <MemeCard key={cards[index]} card={cards[index]} fill size="md" className="mk-drop" {...look?.(index)} />
        </div>
        {cards.length > 1 && (
          <div className="flex shrink-0 items-center justify-between">
            <Btn tone="quiet" onClick={() => step(-1)} aria-label="Lá trước">← Trước</Btn>
            <span className="font-mono text-sm text-fg/70">{index + 1}/{cards.length}</span>
            <Btn tone="quiet" onClick={() => step(1)} aria-label="Lá sau">Sau →</Btn>
          </div>
        )}
        <div className="shrink-0">{action}</div>
      </div>
    </Sheet>
  )
}

/** The bar at the bottom of a phone screen where the next step always is. */
export function ActionBar({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="h-40" aria-hidden />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl flex-col gap-2">{children}</div>
      </div>
    </>
  )
}
