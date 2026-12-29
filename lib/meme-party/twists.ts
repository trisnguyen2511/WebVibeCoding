// Rounds that break the routine: every other round one of the surprises, and a final worth twice as much.
import type { Twist } from './types'

export const TWISTS: Record<Twist, { icon: string; name: string; text: string }> = {
  pass: { icon: '🔄', name: 'Chuyền bài', text: 'Cả bàn vừa đưa hết bài cho người kế bên.' },
  rush: { icon: '⏱️', name: 'Chớp nhoáng', text: 'Chỉ có 20 giây để chọn. Hết giờ thì lá đang ở giữa tự ra bàn.' },
  reverse: { icon: '🙃', name: 'Trật lất', text: 'Ngược đời: lá càng không liên quan càng tốt.' },
  mask: { icon: '🎭', name: 'Giấu mặt', text: 'Đừng giơ máy, đừng khai. Vote xong mới biết lá nào của ai.' },
  mix: { icon: '🧔', name: 'Râu ông nọ', text: 'Hình của bạn, chữ của người khác. Giơ bài lên mới biết ra cái gì.' },
  final: { icon: '🏆', name: 'Chung kết', text: 'Thắng ván này được 2 cúp. Lật kèo vẫn còn kịp.' },
}

/** Time to choose in a "rush" round. */
export const RUSH_MS = 20_000
/** Cups for winning a round. */
export const cupsFor = (twist?: Twist | null) => (twist === 'final' ? 2 : 1)

/** All in: a win counts double, anything else costs a cup. */
export const cupsWithBet = (twist: Twist | null | undefined, bet: boolean, won: boolean) => (won ? cupsFor(twist) * (bet ? 2 : 1) : bet ? -1 : 0)

const SURPRISES: Twist[] = ['pass', 'rush', 'reverse', 'mask', 'mix']

/** Which rule bends in this round, if any. `used`: twists of the rounds before; `fresh`: hands were just dealt, so passing them on would change nothing. Hiding who played what takes three people. */
export function twistFor(p: { index: number; total: number; used: (Twist | undefined)[]; fresh: boolean; players: number; rng: () => number }): Twist | undefined {
  if (p.total < 3) return undefined
  if (p.index === p.total - 1) return 'final'
  if (p.index === 0 || p.index % 2) return undefined
  const times = (t: Twist) => p.used.filter((u) => u === t).length
  const last = p.used.filter(Boolean).pop()
  const options = SURPRISES.filter((t) => t !== last && (t !== 'pass' || !p.fresh) && (t !== 'mask' || p.players > 2))
  const least = Math.min(...options.map(times))
  const rare = options.filter((t) => times(t) === least)
  return rare[Math.min(rare.length - 1, Math.floor(p.rng() * rare.length))]
}
