// Chiến Tranh Trên Bàn — what one picks up on the way in a survival: every other wave three cards, one of them to keep.
// The same card again makes it stronger. Only numbers and words here; the battle does what they say.
import type { Fighter } from './war'

export const CARDS = ['luoi', 'ten', 'to', 'khien', 'mau', 'trong', 'tan', 'mach', 'tui', 'tuong', 'no', 'troi', 'thu', 'tay'] as const
export type Card = (typeof CARDS)[number]
export type Hand = Partial<Record<Card, number>>

/** The same one can be kept this many times. */
export const DEEP = 3
/** Cards come with the first wave and then every so many. */
export const DEAL = { every: 2, show: 3 }

/** What one of each is worth. */
export const GIFT = {
  /** Harder blows, by who gives them. */
  hit: { luoi: 0.25, ten: 0.28, to: 0.25 },
  khien: 0.13,
  /** Of the harm done by blade, given back to who did it. */
  mau: 0.16,
  trong: 0.4,
  tan: 1,
  mach: 0.18,
  tui: { gold: 220, wave: 22 },
  tuong: { now: 0.25, wave: 0.03 },
  no: 0.35,
  troi: 0.35,
  thu: { hit: 22, splash: 1.15 },
  tay: { hit: 0.35, rest: 0.25 },
} as const
export const WHO: Record<keyof typeof GIFT.hit, readonly Fighter[]> = { luoi: ['kiem', 'giao', 'ngua'], ten: ['cung'], to: ['lon', 'xe'] }

const part = (v: number) => `${Math.round(v * 100)}%`
export const CARD: Record<Card, { icon: string; name: string; text: string }> = {
  luoi: { icon: '⚔️', name: 'Lưỡi bén', text: `Lính cầm vũ khí đánh gần mạnh thêm ${part(GIFT.hit.luoi)}` },
  ten: { icon: '🏹', name: 'Mắt đại bàng', text: `Lính bắn xa mạnh thêm ${part(GIFT.hit.ten)}` },
  to: { icon: '🐘', name: 'Chân voi', text: `Lính to xác và cỗ máy mạnh thêm ${part(GIFT.hit.to)}` },
  khien: { icon: '🛡️', name: 'Khiên dày', text: `Cả đội quân chịu đòn thêm ${part(GIFT.khien)}` },
  mau: { icon: '❤️', name: 'Càng đánh càng khoẻ', text: `Đánh gần thì hồi máu bằng ${part(GIFT.mau)} đòn vừa đánh` },
  trong: { icon: '🥁', name: 'Trống trận', text: `Lính ra lò nhanh thêm ${part(GIFT.trong)}` },
  tan: { icon: '🎁', name: 'Tân binh', text: 'Mỗi đợt có thêm một lính đến giúp, không mất vàng' },
  mach: { icon: '⛏️', name: 'Mạch vàng', text: `Vàng về mỗi giây tăng ${part(GIFT.mach)}` },
  tui: { icon: '💰', name: 'Túi vàng', text: 'Nhận ngay một túi vàng, càng về sau càng nặng' },
  tuong: { icon: '🧱', name: 'Thợ xây', text: `Vá thành ${part(GIFT.tuong.now)} ngay, rồi ${part(GIFT.tuong.wave)} mỗi đợt` },
  no: { icon: '🎯', name: 'Nỏ nhanh', text: `Nỏ nạp nhanh thêm ${part(GIFT.no)}` },
  troi: { icon: '🌩️', name: 'Trời giúp', text: `Tuyệt chiêu rơi nhiều hơn ${part(GIFT.troi)}` },
  thu: { icon: '☄️', name: 'Báo thù', text: 'Lính của bạn ngã ở đâu, một tảng đá rơi xuống chỗ đó' },
  tay: { icon: '🎮', name: 'Tướng quân', text: `Lính bạn tự cầm mạnh thêm ${part(GIFT.tay.hit)}, ra đòn sớm hơn` },
}

/** Three different ones, none that is as strong as it gets. */
export function deal(hand: Hand, rnd: () => number): Card[] {
  const left = CARDS.filter((c) => (hand[c] ?? 0) < DEEP)
  const out: Card[] = []
  while (out.length < DEAL.show && left.length) out.push(...left.splice(Math.floor(rnd() * left.length), 1))
  return out
}
/** Two in one castle take turns: 0 is the host. */
export const turnOf = (hand: Hand): 0 | 1 => (CARDS.reduce((n, c) => n + (hand[c] ?? 0), 0) % 2 ? 1 : 0)
export const dealsAt = (wave: number) => (wave - 1) % DEAL.every === 0
/** How much harder his blows are with these cards. */
export const harder = (hand: Hand, kind: Fighter) => (Object.keys(WHO) as (keyof typeof WHO)[]).reduce((n, c) => n + (WHO[c].includes(kind) ? GIFT.hit[c] * (hand[c] ?? 0) : 0), 1)
