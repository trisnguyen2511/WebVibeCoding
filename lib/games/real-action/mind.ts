// Real Action, Tâm Đầu Ý Hợp — four things, one on each side, and everybody tilts their phone to the one they would take.
// No word about it. All the same: hearts. Not the same: once more, with only those that somebody took.
import { dice } from './birds'
import type { Crew, CrewSays, Hand, Stars } from './crew'
import type { Size } from './games'

export interface Thing { icon: string; name: string }
export interface Ask { ask: string; /** The one most people think of comes first. */ of: readonly Thing[] }
const q = (ask: string, ...of: string[]): Ask => ({ ask, of: of.map((s) => { const i = s.indexOf(' '); return { icon: s.slice(0, i), name: s.slice(i + 1) } }) })
/** By size: one thing everybody thinks of, two that could be it, and none at all. */
export const ASKS: readonly (readonly Ask[])[] = [
  [
    q('Trời nóng thì ăn gì?', '🍦 Kem', '🍲 Lẩu', '🍠 Khoai nướng', '🍵 Trà nóng'), q('Con gì kêu meo meo?', '🐱 Mèo', '🐶 Chó', '🐔 Gà', '🦆 Vịt'),
    q('Tết thì phải có gì?', '🧧 Lì xì', '🎃 Bí ngô', '🎄 Cây thông', '🥮 Bánh nướng'), q('Trời mưa thì cầm gì?', '☂️ Ô', '🕶️ Kính râm', '🎈 Bóng bay', '🏓 Vợt'),
    q('Sinh nhật thì ăn gì?', '🎂 Bánh kem', '🥖 Bánh mì', '🍚 Cơm trắng', '🥬 Rau luộc'), q('Con gì to nhất?', '🐘 Voi', '🐭 Chuột', '🐸 Ếch', '🐝 Ong'),
    q('Đi biển thì chơi gì?', '🏖️ Xây lâu đài cát', '⛄ Đắp người tuyết', '🎳 Ném bóng ki', '♟️ Đánh cờ'), q('Món nào là của Việt Nam?', '🍜 Phở', '🍣 Sushi', '🍕 Pizza', '🌮 Taco'),
    q('Ai kể chuyện trước giờ ngủ?', '👵 Bà', '🤖 Người máy', '🐟 Con cá', '🗿 Tượng đá'), q('Đêm nhìn lên trời thấy gì?', '🌙 Mặt trăng', '🌈 Cầu vồng', '🌻 Hoa', '🐳 Cá voi'),
  ],
  [
    q('Sáng nay ăn gì?', '🍜 Phở', '🥖 Bánh mì', '🍚 Xôi', '🥣 Cháo'), q('Cuối tuần cả nhà đi đâu?', '🏖️ Biển', '⛰️ Núi', '🛍️ Siêu thị', '🏡 Ở nhà'),
    q('Nuôi con nào?', '🐶 Chó', '🐱 Mèo', '🐰 Thỏ', '🐠 Cá'), q('Uống gì bây giờ?', '🍹 Trà sữa', '🥤 Nước mía', '🥥 Nước dừa', '🥛 Sữa'),
    q('Có một điều ước, ước gì?', '💰 Nhiều tiền', '🕊️ Biết bay', '⏰ Ngược thời gian', '👻 Tàng hình'), q('Trái cây nào ngon nhất?', '🥭 Xoài', '🍉 Dưa hấu', '🍓 Dâu', '🍌 Chuối'),
    q('Ăn lẩu thì gắp gì trước?', '🥩 Thịt bò', '🦐 Tôm', '🍄 Nấm', '🥬 Rau'), q('Chơi gì ở công viên?', '🎢 Tàu lượn', '🎡 Đu quay', '🎠 Ngựa gỗ', '🚗 Xe đụng'),
    q('Tối nay ai rửa chén?', '👨 Ba', '👩 Mẹ', '🧒 Con', '🤖 Máy rửa'), q('Đi chơi xa bằng gì?', '✈️ Máy bay', '🚗 Ô tô', '🚂 Tàu hoả', '🏍️ Xe máy'),
    q('Nhạc cụ nào oai nhất?', '🎸 Đàn ghi ta', '🥁 Trống', '🎹 Đàn piano', '🎺 Kèn'), q('Siêu anh hùng thì cần gì?', '🧣 Áo choàng', '🎭 Mặt nạ', '🥾 Giày bay', '🛡️ Khiên'),
  ],
  [
    q('Chọn một số', '7️⃣ Bảy', '3️⃣ Ba', '5️⃣ Năm', '8️⃣ Tám'), q('Chọn một mùa', '🌸 Xuân', '🍂 Thu', '☀️ Hạ', '❄️ Đông'),
    q('Chọn một màu', '❤️ Đỏ', '💙 Xanh dương', '💚 Xanh lá', '💛 Vàng'), q('Mochi trốn ở đâu?', '🚪 Sau cửa', '🛏️ Gầm giường', '📦 Trong thùng', '🌳 Sau cây'),
    q('Chọn một hướng', '⬆️ Bắc', '➡️ Đông', '⬇️ Nam', '⬅️ Tây'), q('Chọn một lá bài', '♥️ Cơ', '♠️ Bích', '♦️ Rô', '♣️ Chuồn'),
    q('Tiếng nào vui nhất?', '😆 Ha ha', '🤭 Hi hi', '😄 Hô hô', '😝 Hê hê'), q('Mochi tên gì nào?', '🍡 Bông', '🍪 Bánh', '🥜 Đậu', '🌰 Hạt'),
    q('Chọn một giờ', '🕛 Mười hai giờ', '🕕 Sáu giờ', '🕒 Ba giờ', '🕘 Chín giờ'), q('Chọn một hành tinh', '🌍 Trái Đất', '💫 Sao Thổ', '🔴 Sao Hoả', '⭐ Sao Mộc'),
    q('Rương nào có kho báu?', '📕 Rương đỏ', '📘 Rương xanh', '📒 Rương vàng', '📦 Rương gỗ'), q('Chọn một nốt nhạc', '🎵 Đồ', '🎶 Rê', '🎼 Mi', '🎹 Son'),
  ],
]
const LEVELS: readonly { pick: number; three: number; two: number }[] = [
  { pick: 7500, three: 12, two: 8 },
  { pick: 6500, three: 9, two: 5 },
  { pick: 5500, three: 8, two: 4.5 },
]
export const ASKS_EACH = 8
/** The more heads, the harder it is; alone one can see what the Mochi looks at. */
const HEADS = [1, 1.2, 1, 0.8, 0.7] as const
/** Nobody there any more: no new question after this. */
const LIMIT_MS = 105000
/** All at once, and at the second go. */
const FIRST = 2
const SECOND = 1
/** To read it: what the phones were still held at from the last one does not count yet. */
export const READ_MS = 2000
const AGAIN_READ_MS = 1000
/** Everybody has held still at theirs for so long: no need to wait for the clock. */
const HOLD_MS = 1200
const SHOW_MS = 2800
const FIRST_MS = 900
/** So far over counts. */
const LEAN = 0.5
/** Up, right, down, left. */
export const WAYS = 4
export const wayOf = (x: number, y: number) => (Math.max(Math.abs(x), Math.abs(y)) < LEAN ? -1 : Math.abs(y) > Math.abs(x) ? (y < 0 ? 0 : 2) : x > 0 ? 1 : 3)
/** The lean for a way, as a finger on that card gives it. */
export const leanTo = (way: number) => ({ x: [0, 1, 0, -1][way] ?? 0, y: [-1, 0, 1, 0][way] ?? 0 })

/** What a phone is told: never what the others take, before it is over. */
export interface MindSays { n: number; ask: string; things: Thing[]; left: number[]; again: boolean; shown: boolean; same: boolean }
export interface Question { n: number; ask: string; /** By way. */ things: readonly Thing[]; /** Which way is the one most think of. */ fame: readonly number[]; left: number[]; again: boolean; at: number; ends: number }

export class Mind implements Crew {
  now: Question | null = null
  picks = new Map<string, number>()
  hearts = 0
  /** How often they were of one mind. */
  same = 0
  shown: { at: number; won: number; /** Everybody, more than half, or not. */ how: 'all' | 'most' | 'no' } | null = null
  over = false
  /** Somebody is alone: a Mochi plays along, and looks at what it wants for a moment. */
  guest = false
  private heads = 1
  private held = 0
  private deck: Ask[]
  private rnd: () => number
  constructor(private seed: number, readonly size: Size) {
    this.rnd = dice(seed * 733 + size * 29 + 5)
    this.deck = this.mix(ASKS[size]).slice(0, ASKS_EACH)
  }
  get cost() { return -this.hearts }
  get stars(): Stars { const { three, two } = LEVELS[this.size], k = HEADS[this.heads] ?? 1; return this.hearts >= three * k ? 3 : this.hearts >= two * k ? 2 : 1 }
  private mix<T>(all: readonly T[]): T[] { return all.map((v) => ({ v, at: this.rnd() })).sort((a, b) => a.at - b.at).map((e) => e.v) }

  private deal(n: number, ms: number) {
    const { ask, of } = this.deck[n], ways = this.mix([0, 1, 2, 3]), things: Thing[] = []
    of.forEach((thing, i) => { things[ways[i]] = thing })
    this.now = { n, ask, things, fame: ways, left: [0, 1, 2, 3], again: false, at: ms, ends: ms + READ_MS + LEVELS[this.size].pick }
    this.open(ms)
  }
  private open(ms: number) { this.picks.clear(); this.shown = null; this.held = ms }
  get readMs() { return this.now?.again ? AGAIN_READ_MS : READ_MS }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    if (!this.now) { if (ms >= FIRST_MS) this.deal(0, ms); return }
    const { now } = this, here = hands.filter((h) => h.here)
    this.guest = here.length < 2
    this.heads = Math.max(this.heads, here.length)
    if (this.shown) {
      if (ms < this.shown.at + SHOW_MS) return
      if (this.shown.how === 'no' && !now.again) {
        const took = Array.from(new Set(Array.from(this.picks.values()))).sort()
        this.now = { ...now, again: true, left: took.length > 1 ? took : now.left, at: ms, ends: ms + AGAIN_READ_MS + LEVELS[this.size].pick }
        return this.open(ms)
      }
      if (now.n + 1 >= this.deck.length || ms >= LIMIT_MS) { this.over = true; return }
      return this.deal(now.n + 1, ms)
    }
    if (ms < now.at + this.readMs) { this.held = ms; return }
    const all = here.map((h) => ({ id: h.id, way: wayOf(h.x, h.y ?? 0) }))
    if (this.guest) { const { x, y } = this.bot(GUEST, 1, ms); all.push({ id: GUEST, way: wayOf(x, y) }) }
    for (const { id, way } of all) {
      const to = now.left.includes(way) ? way : undefined
      if (to === this.picks.get(id)) continue
      this.held = ms
      if (to === undefined) this.picks.delete(id); else this.picks.set(id, to)
    }
    for (const id of Array.from(this.picks.keys())) if (!all.some((a) => a.id === id)) this.picks.delete(id)
    if (ms >= now.ends || (all.length > 1 && this.picks.size === all.length && ms - this.held >= HOLD_MS)) this.end(ms, all.length)
  }
  private end(ms: number, n: number) {
    const took = Array.from(this.picks.values()), most = Math.max(0, ...[0, 1, 2, 3].map((w) => took.filter((t) => t === w).length)), again = !!this.now?.again
    const how = n > 1 && most === n ? 'all' : again && n > 3 && most > n / 2 ? 'most' : 'no', won = how === 'all' ? (again && n < 3 ? SECOND : FIRST) : how === 'most' ? SECOND : 0
    this.hearts += won
    if (how === 'all') this.same++
    this.shown = { at: ms, won, how }
  }

  says(): CrewSays {
    const { now, shown } = this
    return { mine: [], act: null, got: this.hearts, bad: 0, mind: now && { n: now.n, ask: now.ask, things: now.things.map((t) => ({ ...t })), left: now.left, again: now.again, shown: !!shown, same: shown?.how === 'all' } }
  }

  /** Where a player without a phone wants to go: mostly what most would take. */
  wants(id: string): number {
    const { now } = this
    if (!now) return -1
    const luck = dice(this.seed + now.n * 71 + (now.again ? 37 : 0) + id.charCodeAt(id.length - 1) * 977), known = now.fame.filter((w) => now.left.includes(w)), r = luck()
    return known[r < 0.57 ? 0 : Math.floor(luck() * known.length)]
  }
  /** Looks there, for a moment, before anybody has to choose: whoever watches the TV knows it. */
  peeks(ms: number) { const at = this.now ? ms - this.now.at : 0, from = this.now?.again ? 250 : 900; return !!this.now && !this.shown && at > from && at < from + 700 }
  bot(id: string, _skill: number, ms: number) {
    const { now } = this, late = 300 + ((id.charCodeAt(id.length - 1) * 131 + (now?.n ?? 0) * 57) % 900)
    return { ...(now && !this.shown && ms > now.at + this.readMs + late ? leanTo(this.wants(id)) : { x: 0, y: 0 }), swing: false }
  }
}
export const GUEST = 'khach'
