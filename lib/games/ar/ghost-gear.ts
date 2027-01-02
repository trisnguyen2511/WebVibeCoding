// Săn Ma Quanh Phòng — what one picks up on the way in the night without end: every few waves three things float before
// the hunters, and the one sucked in is kept by all of them. The same again makes it stronger. Only numbers and words
// here; the hunt does what they say.

export const GEARS = ['manh', 'loa', 'quat', 'ao', 'tim', 'set', 'keo', 'nhay', 'vang'] as const
export type Gear = (typeof GEARS)[number]
export type Bag = Partial<Record<Gear, number>>

/** The same one can be kept this many times. The coat only once: two a wave, and nothing would ever hurt. */
export const DEEP = 3
export const mostOf = (g: Gear) => (g === 'ao' ? 1 : DEEP)
/** Things come after every so many waves, this many at once, and leave when nobody wants them. */
export const DEAL = { every: 3, show: 3, stays: 25, far: 1.35, apart: 0.5, hold: 0.7, size: 0.2 }

/** What one of each is worth. */
export const GIFT = { manh: 0.25, loa: 0.3, quat: 0.4, ao: 1, set: 0.45, keo: 0.2, nhay: 0.24, vang: 0.3 } as const
/** How near a caught ghost the others have to be to be struck as well. */
export const SPARK = 1.6

const part = (v: number) => `${Math.round(v * 100)}%`
export const GEAR: Record<Gear, { icon: string; name: string; text: string }> = {
  manh: { icon: '🌀', name: 'Động cơ khoẻ', text: `Hút nhanh hơn ${part(GIFT.manh)}` },
  loa: { icon: '📣', name: 'Loa to', text: `Vòng hút rộng hơn ${part(GIFT.loa)}` },
  quat: { icon: '🧊', name: 'Quạt tản nhiệt', text: `Máy lâu nóng hơn ${part(GIFT.quat)}` },
  ao: { icon: '🧥', name: 'Áo mưa', text: 'Mỗi đợt chặn giúp một cục nhầy' },
  tim: { icon: '❤️', name: 'Bình tim', text: 'Cả nhóm thêm một tim, ai gục thì đứng dậy' },
  set: { icon: '⚡', name: 'Tia lan', text: 'Bắt được một con thì mấy con gần đó cũng yếu đi' },
  keo: { icon: '🍯', name: 'Keo dính', text: `Ma bay chậm hơn ${part(GIFT.keo)}` },
  nhay: { icon: '🐌', name: 'Nhầy loãng', text: `Cục nhầy bay chậm hơn ${part(GIFT.nhay)}` },
  vang: { icon: '🪙', name: 'Hũ vàng', text: `Điểm nhiều hơn ${part(GIFT.vang)}` },
}

/** Three different ones, none that is as strong as it gets; hearts only for who misses one. */
export function deal(bag: Bag, hurt: boolean, rnd: () => number): Gear[] {
  const left = GEARS.filter((g) => (g === 'tim' ? hurt : (bag[g] ?? 0) < mostOf(g)))
  const out: Gear[] = []
  while (out.length < DEAL.show && left.length) out.push(...left.splice(Math.floor(rnd() * left.length), 1))
  return out
}
