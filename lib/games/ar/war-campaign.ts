// Chiến Tranh Trên Bàn — the campaign: sixteen battles against the machine, each with a twist of its own, in four
// chapters. Winning opens the next one; two more stars are for winning well.
import { AGES, Battle, FIGHTERS, seeded, SPEC, type Age, type Fighter, type Mode, type Setup, type Side } from './war'
import { SKILLS, type Level, type Skill } from './war-bot'
import { LANDS, MAPS } from './war-maps'
import type { Snap } from './war-room'

/** What a star is for, besides winning. */
export type Goal =
  | { k: 'time'; most: number }
  | { k: 'wall'; least: number }
  | { k: 'lost'; most: number }
  | { k: 'mines'; least: number }
  | { k: 'spent'; most: number }
  | { k: 'waves'; least: number }

export interface Mission {
  id: string
  icon: string
  name: string
  /** What is special, in a line or two. */
  text: string
  level: Level
  setup: Partial<Setup>
  habits?: Partial<Skill>
  goals: [Goal, Goal]
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
export function goalText(g: Goal): string {
  if (g.k === 'time') return `Thắng trước ${clock(g.most)}`
  if (g.k === 'wall') return `Thành còn từ ${g.least * 100}%`
  if (g.k === 'lost') return `Mất không quá ${g.most} lính`
  if (g.k === 'waves') return `Trụ được tới đợt ${g.least}`
  if (g.k === 'spent') return `Dùng không quá ${g.most} vàng`
  return `Giữ ${g.least} mỏ vàng lúc thắng`
}
export function met(g: Goal, s: Snap, m: Mission, side: Side = 0): boolean {
  const mine = s.camps[side]
  if (g.k === 'spent') return (m.setup.gold?.[side] ?? 0) - mine.gold <= g.most
  if (g.k === 'waves') return s.wave >= g.least
  if (g.k === 'time') return s.time <= g.most
  if (g.k === 'wall') return mine.hp >= g.least
  if (g.k === 'lost') return mine.tally.lost <= g.most
  return s.mines.filter((m) => m.owner === side).length >= g.least
}
/** 0..3 for a battle that is over. */
export const starsFor = (m: Mission, s: Snap): number => (won(m, s) ? 1 + m.goals.filter((g) => met(g, s, m)).length : 0)
/** Nobody wins against waves without end: there, lasting for a while is enough. */
const ENOUGH = 6
export const won = (m: Mission, s: Snap, side: Side = 0) => (m.setup.endless ? s.wave >= ENOUGH : s.winner === side)
export const aimOf = (m: Mission) => (m.setup.endless ? goalText({ k: 'waves', least: ENOUGH }) : AIM[m.setup.mode ?? 'thanh'])

/** What it takes to win, in a few words. */
export const AIM: Record<Mode, string> = { thanh: 'Phá sập thành địch', mo: 'Giữ mỏ để được 200 điểm trước', tru: 'Giữ thành tới hết giờ', quan: 'Hạ hết quân địch' }

/** Attackers who turn up at the enemy's gate every so often, more of them each time. */
const waves = (from: number, every: number, until: number, kinds: readonly (readonly ['kiem' | 'cung' | 'giao' | 'lon' | 'ngua' | 'xe', number])[], age: 0 | 1 | 2) => {
  const out: { wild: true; side: Side; kind: 'kiem' | 'cung' | 'giao' | 'lon' | 'ngua' | 'xe'; x: number; z: number; age: 0 | 1 | 2; at: number }[] = []
  for (let at = from, n = 0; at < until; at += every, n++) {
    const [kind, count] = kinds[n % kinds.length]
    const all = count + Math.floor(n / kinds.length)
    for (let i = 0; i < all; i++) out.push({ side: 1, kind, x: 12.5, z: (i - (all - 1) / 2) * 0.8, age, at, wild: true })
  }
  return out
}

export const MISSIONS: readonly Mission[] = [
  { id: '1', icon: '🌱', name: 'Bãi cỏ đầu tiên', text: 'Thành địch còn yếu, địch chỉ biết dùng chuỳ và lao. Tập mua lính rồi tiến lên', level: 'de', setup: { walls: [1, 0.45], top: [0, 0], only: [null, ['kiem', 'cung']] }, goals: [{ k: 'wall', least: 0.8 }, { k: 'time', most: 180 }] },
  { id: '2', icon: '⛏️', name: 'Mỏ vàng giữa đồng', text: 'Bạn nhiều vàng, nhưng hãy chiếm mỏ trước khi địch giàu lên', level: 'de', setup: { walls: [1, 0.7], top: [0, 0], gold: [220, 150] }, habits: { greed: 0.5 }, goals: [{ k: 'mines', least: 3 }, { k: 'time', most: 150 }] },
  { id: '3', icon: '🌊', name: 'Hai bờ hồ', text: 'Hồ nước chắn giữa sân. Ai giữ được hai lối qua hồ thì thắng', level: 'de', setup: { map: 'ho', mode: 'mo', top: [1, 1] }, habits: { greed: 0.22 }, goals: [{ k: 'lost', most: 6 }, { k: 'time', most: 125 }] },
  { id: '4', icon: '🐘', name: 'Ma mút chúa', text: 'Con ma mút khổng lồ đang tiến về thành bạn. Giáo khắc nó nhất', level: 'de', setup: { top: [1, 0], gold: [350, 150], walls: [1, 0.65], troops: [{ side: 1, kind: 'lon', x: 11, z: 0, boss: true, wild: true, at: 35 }] }, goals: [{ k: 'wall', least: 0.6 }, { k: 'time', most: 240 }] },

  { id: '5', icon: '🌙', name: 'Đêm thủ thành', text: 'Từng đợt quân kéo tới. Không cần thắng, chỉ cần đứng vững 3 phút', level: 'de', setup: { mode: 'tru', last: 180, age: [1, 1], top: [1, 1], gold: [350, 0], pay: [1.1, 0.25], troops: waves(15, 21, 175, [['kiem', 3], ['cung', 3], ['ngua', 2], ['giao', 4], ['lon', 1]], 1) }, goals: [{ k: 'wall', least: 0.5 }, { k: 'wall', least: 0.9 }] },
  { id: '6', icon: '🐎', name: 'Vó ngựa thảo nguyên', text: 'Địch chỉ có kỵ binh và cung. Đừng để cung của bạn đứng một mình', level: 'vua', setup: { age: [1, 1], top: [2, 1], only: [null, ['ngua', 'cung']] }, goals: [{ k: 'lost', most: 18 }, { k: 'time', most: 195 }] },
  { id: '7', icon: '🌲', name: 'Phục kích trong rừng', text: 'Trong rừng tên khó trúng. Địch đã nấp sẵn ở đó', level: 'vua', setup: { map: 'rung', age: [1, 1], top: [2, 2], gold: [300, 120], troops: [{ side: 1, kind: 'kiem', x: 3.3, z: 1.2, stays: true }, { side: 1, kind: 'kiem', x: 3.6, z: 2, stays: true }, { side: 1, kind: 'giao', x: 3.6, z: -1.8, stays: true }, { side: 1, kind: 'cung', x: 4.4, z: 1.4, stays: true }] }, goals: [{ k: 'wall', least: 0.7 }, { k: 'mines', least: 3 }] },
  { id: '8', icon: '👹', name: 'Vua khổng lồ', text: 'Kẻ giữ đèo đá to gấp đôi khổng lồ thường. Dụ nó vào tầm nỏ rồi đánh', level: 'vua', setup: { map: 'da', age: [1, 1], top: [2, 1], gold: [520, 150], walls: [1, 0.8], troops: [{ side: 1, kind: 'lon', x: 9, z: 1.5, boss: true, stays: true }, { side: 1, kind: 'giao', x: 6.5, z: 2, stays: true }, { side: 1, kind: 'cung', x: 7, z: -1.2, stays: true }] }, goals: [{ k: 'lost', most: 30 }, { k: 'time', most: 270 }] },

  { id: '9', icon: '🏁', name: 'Cuộc đua giành mỏ', text: 'Mỏ cho điểm từng giây. Chạy nhanh, giữ chắc, đừng để địch gom đủ 200 điểm', level: 'vua', setup: { map: 'da', mode: 'mo', age: [1, 1], top: [2, 2] }, habits: { greed: 0.6 }, goals: [{ k: 'lost', most: 10 }, { k: 'time', most: 120 }] },
  { id: '10', icon: '✈️', name: 'Mưa bom', text: 'Máy bay địch tới liên tục. Thấy vùng đỏ thì kéo lính ra ngay', level: 'vua', setup: { age: [2, 2], gold: [350, 150], merit: [1.3, 2.6] }, habits: { crowd: 2 }, goals: [{ k: 'lost', most: 45 }, { k: 'wall', least: 0.6 }] },
  { id: '11', icon: '🛡️', name: 'Vòng vây sắt', text: 'Mô-tô, xe tăng, rô-bốt kéo tới từng đợt. Đứng vững 4 phút', level: 'vua', setup: { mode: 'tru', last: 240, age: [2, 2], gold: [450, 0], pay: [1.25, 0.25], troops: waves(15, 21, 235, [['kiem', 4], ['ngua', 3], ['giao', 5], ['xe', 1], ['cung', 5], ['lon', 2]], 2) }, goals: [{ k: 'wall', least: 0.5 }, { k: 'wall', least: 0.9 }] },
  { id: '12', icon: '🤖', name: 'Rô-bốt thống soái', text: 'Trận cuối. Cỗ máy khổng lồ bảo vệ thành địch, và nó không đứng yên', level: 'kho', setup: { map: 'ho', age: [1, 1], gold: [520, 150], merit: [1.3, 1], walls: [1.2, 1.05], troops: [{ side: 1, kind: 'lon', x: 11, z: 0, age: 2, boss: true, wild: true, at: 95 }] }, goals: [{ k: 'wall', least: 0.5 }, { k: 'time', most: 330 }] },

  { id: '13', icon: '❄️', name: 'Băng qua rừng thông', text: 'Cung địch nấp trong rừng tuyết, tên của bạn khó chạm tới. Cho quân áp sát thật nhanh', level: 'vua', setup: { map: 'tuyet', age: [1, 1], top: [2, 2], gold: [320, 120], troops: [{ side: 1, kind: 'cung', x: 2.2, z: 0.5, stays: true }, { side: 1, kind: 'cung', x: 2.9, z: -0.2, stays: true }, { side: 1, kind: 'kiem', x: 1.6, z: -0.3, stays: true }, { side: 1, kind: 'kiem', x: 1.7, z: 0.8, stays: true }] }, goals: [{ k: 'wall', least: 0.7 }, { k: 'time', most: 240 }] },
  { id: '14', icon: '🏺', name: 'Kho báu sa mạc', text: 'Hai lính thám hiểm của bạn đã tới mỏ giữa. Mỏ xa thì có giáo địch gác, vòng qua phế tích mà đánh', level: 'vua', setup: { map: 'cat', mode: 'mo', age: [1, 1], top: [2, 2], gold: [200, 200], troops: [{ side: 0, kind: 'kiem', x: -0.5, z: 2.2, stays: true }, { side: 0, kind: 'giao', x: -0.5, z: -2.2, stays: true }, { side: 1, kind: 'giao', x: 6, z: 1.9, stays: true }, { side: 1, kind: 'giao', x: 6, z: 2.5, stays: true }] }, habits: { greed: 0.45 }, goals: [{ k: 'lost', most: 7 }, { k: 'time', most: 90 }] },
  { id: '15', icon: '🌨️', name: 'Đêm bão tuyết', text: 'Địch kéo tới từng đợt, giữa đêm có con khổng lồ băng đi cùng. Đứng vững 4 phút', level: 'vua', setup: { map: 'tuyet', mode: 'tru', last: 240, age: [1, 1], top: [2, 2], gold: [460, 0], pay: [1.25, 0.25], troops: [...waves(15, 21, 235, [['ngua', 3], ['giao', 4], ['cung', 4], ['kiem', 5], ['lon', 1]], 1), { side: 1, kind: 'lon', age: 1, x: 12.5, z: 0, at: 150, boss: true, wild: true }] }, goals: [{ k: 'wall', least: 0.5 }, { k: 'wall', least: 0.9 }] },
  { id: '16', icon: '🗿', name: 'Hai pho tượng thức giấc', text: 'Một con giữ cửa phế tích, con kia đi tìm thành của bạn. Đừng chia quân quá mỏng', level: 'vua', setup: { map: 'cat', age: [1, 1], gold: [620, 150], merit: [1.3, 1], walls: [1.2, 1], troops: [{ side: 1, kind: 'lon', age: 1, x: 7.5, z: -1, boss: true, stays: true }, { side: 1, kind: 'lon', age: 2, x: 11, z: 0, boss: true, wild: true, at: 120 }] }, goals: [{ k: 'wall', least: 0.5 }, { k: 'time', most: 360 }] },
]
export const CHAPTERS = [...AGES, 'Vùng đất mới'].map((name, i) => ({ name, missions: MISSIONS.slice(i * 4, i * 4 + 4) }))

// ── Puzzles: their army stands there already, and there is only so much gold for one's own ───

type Row = readonly [kind: Fighter, age: Age, x: number, ...zs: number[]]
const line = (...rows: Row[]) => rows.flatMap(([kind, age, x, ...zs]) => zs.map((z) => ({ side: 1 as const, kind, age, x, z })))
const puzzle = (gold: number, top: Age, more: Partial<Setup>): Partial<Setup> => ({ mode: 'quan', gold: [gold, 0], top: [top, 2], ...more })
/** The gold for two and three stars comes from a search for the cheapest army that wins (see docs/games/ar.md). */
export const PUZZLES: readonly Mission[] = [
  { id: 'q1', icon: '🔱', name: 'Hàng giáo', text: 'Một hàng giáo dài. Ai bắn được từ xa thì giáo chịu thua', level: 'vua', setup: puzzle(400, 0, { troops: line(['giao', 0, 3, -2, -1, 0, 1, 2]) }), goals: [{ k: 'spent', most: 300 }, { k: 'spent', most: 240 }] },
  { id: 'q2', icon: '🦣', name: 'Ba con ma mút', text: 'To, khoẻ, nhưng có một loại quân chúng rất sợ', level: 'vua', setup: puzzle(450, 0, { troops: line(['lon', 0, 4, -2, 0, 2]) }), goals: [{ k: 'spent', most: 300 }, { k: 'spent', most: 240 }] },
  { id: 'q3', icon: '🏹', name: 'Sau lưng lá chắn', text: 'Hai lính cận chiến che cho cả hàng cung. Cung bắn rất đau, phải tới gần thật nhanh', level: 'vua', setup: puzzle(420, 1, { troops: line(['kiem', 0, 3, -0.8, 0.8], ['cung', 0, 6, -2, -1, 0, 1, 2]) }), goals: [{ k: 'spent', most: 330 }, { k: 'spent', most: 270 }] },
  { id: 'q4', icon: '🐎', name: 'Vó ngựa', text: 'Sáu kỵ binh lao thẳng vào. Cú húc đầu tiên mạnh gấp ba', level: 'vua', setup: puzzle(750, 1, { troops: line(['ngua', 1, 7, -2.4, -1.4, -0.5, 0.5, 1.4, 2.4]) }), goals: [{ k: 'spent', most: 670 }, { k: 'spent', most: 630 }] },
  { id: 'q5', icon: '🌲', name: 'Trong bóng cây', text: 'Ở rừng thì tên khó trúng, của cả hai bên. Bạn chỉ có lính cận chiến và cung', level: 'vua', setup: puzzle(700, 1, { map: 'rung', only: [['kiem', 'cung'], null], troops: line(['giao', 1, 3.4, 1.2, 2], ['kiem', 1, 3, -1.5, 0], ['cung', 1, 5.5, -1, 0, 1.4]) }), goals: [{ k: 'spent', most: 560 }, { k: 'spent', most: 460 }] },
  { id: 'q6', icon: '👑', name: 'Vua khổng lồ', text: 'Một mình nó bằng cả đạo quân. Đừng đứng chụm lại cho nó đập', level: 'vua', setup: puzzle(1050, 1, { map: 'da', troops: [{ side: 1, kind: 'lon', age: 1, x: 5, z: 0, boss: true }, ...line(['kiem', 1, 3.4, -1.6, 1.6])] }), goals: [{ k: 'spent', most: 920 }, { k: 'spent', most: 820 }] },
  { id: 'q7', icon: '⏳', name: 'Người xưa đánh xe tăng', text: 'Quân bạn ở thời đồ đá, quân địch thì không. Lấy số đông bù lại', level: 'vua', setup: puzzle(1050, 0, { troops: line(['xe', 2, 7, -1, 1], ['kiem', 2, 3, -1.5, 0, 1.5]) }), goals: [{ k: 'spent', most: 960 }, { k: 'spent', most: 880 }] },
  { id: 'q8', icon: '🤖', name: 'Thống soái và cận vệ', text: 'Đủ loại quân, một cỗ máy khổng lồ và một quân y theo sau. Trận cuối', level: 'vua', setup: puzzle(2400, 2, { map: 'ho', troops: [{ side: 1, kind: 'lon', age: 2, x: 6, z: 2, boss: true }, ...line(['giao', 2, 4, -2, -1.2], ['ngua', 2, 6.5, -2.4, 2.8], ['cung', 2, 7.5, -1, 0, 1], ['y', 2, 8.5, 0.5])] }), goals: [{ k: 'spent', most: 2150 }, { k: 'spent', most: 1950 }] },
]
export const PUZZLE_SETS = [{ name: 'Khởi động', missions: PUZZLES.slice(0, 4) }, { name: 'Bậc thầy', missions: PUZZLES.slice(4) }]

/** Waves without end. */
export const SURVIVAL: Mission = { id: 'sinh-ton', icon: '🏰', name: 'Thành trì cuối cùng', text: 'Từng đợt quân kéo tới, đợt sau đông hơn đợt trước, cứ bảy đợt lại có trùm. Cứ hai đợt được chọn một thẻ thưởng. Trụ được bao lâu?', level: 'de', setup: { mode: 'tru', last: 1e6, endless: true, gold: [350, 0], pay: [1.1, 0], merit: [1, 0], walls: [1, 1000] }, goals: [{ k: 'waves', least: 14 }, { k: 'waves', least: 22 }] }

// ── One puzzle a day, the same for everybody ──────────────────

/** The puzzles of days gone by stay what they were: later maps are not for them. */
const PUZZLE_MAPS = MAPS.slice(0, 4)

const DAILY = 'ngay-'
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const NUMBERS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
export function dailyOf(day: string): Mission {
  const rnd = seeded(Array.from(day).reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7))
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]
  const [gold, top, map] = [pick([700, 900, 1200, 1500]), pick([0, 1, 1, 2, 2] as const), pick(PUZZLE_MAPS)]
  // Their army is one the machine would set up; mine has to do without one kind of soldier.
  const b = new Battle(rnd, { mode: 'quan', map, gold: [0, gold], top: [top, top] })
  b.command(1, { c: 'auto' })
  const without = pick(['kiem', 'cung', 'giao', 'lon'] as const)
  const mine = Math.round((gold * 1.05) / 10) * 10
  const part = (share: number) => Math.round((gold * share) / 10) * 10
  return {
    id: DAILY + day,
    icon: '📅',
    name: `${NUMBERS[new Date(`${day}T12:00:00`).getDay()]}, ${Number(day.slice(8))}/${Number(day.slice(5, 7))}`,
    text: `Mỗi ngày một câu, ai cũng gặp đúng đội quân này. Hôm nay bạn không có ${SPEC[0][without].name}`,
    level: 'vua',
    setup: puzzle(mine, top, { map, only: [FIGHTERS.filter((k) => k !== without), null], troops: b.units.map(({ kind, age, x, z }) => ({ side: 1 as const, kind, age, x, z })) }),
    goals: [{ k: 'spent', most: part(0.95) }, { k: 'spent', most: part(0.85) }],
  }
}

// ── One battle a day with a rule of its own ───────────────────

const BATTLE = 'tran-'
/** What the machine earns at this level has to be said here: `pay` of a mission takes the place of it. */
const ITS = SKILLS.vua.pay
/** The same rule for both sides. `long`: how many seconds such a battle takes somebody who knows the game; `lost`: and how many fall. */
interface Twist { icon: string; name: string; text: string; setup: Partial<Setup>; long: number; lost: number }
const pair = (kind: Fighter, age: Age, x: number, z: number, more: Partial<Setup['troops'][number]> = {}): Setup['troops'] => [{ side: 0, kind, age, x: -x, z: -z, ...more }, { side: 1, kind, age, x, z, ...more }]
export const TWISTS: readonly Twist[] = [
  { icon: '💰', name: 'Ngày hội vàng', text: 'Vàng về gấp đôi cho cả hai bên. Mua mạnh tay vào', setup: { pay: [2, 2 * ITS], gold: [300, 300] }, long: 155, lost: 25 },
  { icon: '🚫', name: 'Cấm cung', text: 'Hôm nay không ai được mua lính bắn xa. Nỏ của bạn quý hơn mọi khi, và bạn được thêm ít vàng', setup: { gold: [260, 150], only: [FIGHTERS.filter((k) => k !== 'cung'), FIGHTERS.filter((k) => k !== 'cung')] }, long: 270, lost: 18 },
  { icon: '🦣', name: 'Khổng lồ đại chiến', text: 'Chỉ có khổng lồ và lính giáo, và vàng nhiều hơn mọi khi', setup: { only: [['lon', 'giao'], ['lon', 'giao']], pay: [1.5, 1.4 * ITS], gold: [400, 250] }, long: 240, lost: 28 },
  { icon: '⚡', name: 'Lên đời thần tốc', text: 'Chiến công nhân ba. Chớp mắt đã tới thời hiện đại', setup: { merit: [3, 3] }, long: 260, lost: 23 },
  { icon: '🏚️', name: 'Thành đất sét', text: 'Thành hai bên chỉ còn một nửa sức. Một lần sơ hở là hết trận', setup: { walls: [0.5, 0.5] }, long: 200, lost: 17 },
  { icon: '🚁', name: 'Thẳng vào hiện đại', text: 'Trận đánh bắt đầu ngay ở thời hiện đại', setup: { age: [2, 2], gold: [300, 300] }, long: 185, lost: 16 },
  { icon: '👹', name: 'Hai vị tướng', text: 'Mỗi bên có một con ma mút chúa giữ cửa. Tướng đứng yên một chỗ, nhớ để lính đứng cùng', setup: { troops: pair('lon', 0, 9, 0, { boss: true, stays: true }) }, long: 210, lost: 29 },
  { icon: '🐎', name: 'Ngày của vó ngựa', text: 'Chỉ có kỵ binh, cung và cận chiến. Sân rộng mà chạy', setup: { age: [1, 1], only: [['ngua', 'cung', 'kiem'], ['ngua', 'cung', 'kiem']] }, long: 160, lost: 18 },
  { icon: '🪨', name: 'Mãi mãi đồ đá', text: 'Không ai lên đời được. Để dành chiến công cho mưa thiên thạch', setup: { top: [0, 0] }, long: 250, lost: 35 },
  { icon: '📯', name: 'Viện binh', text: 'Cứ 40 giây mỗi bên lại có thêm ba lính tới giúp', setup: { troops: Array.from({ length: 9 }, (_, n) => (['kiem', 'cung', 'giao'] as const).flatMap((kind, i) => pair(kind, n > 4 ? 1 : 0, 12, (i - 1) * 1.1, { at: 40 * (n + 1) }))).flat() }, long: 195, lost: 28 },
]
export function battleOf(day: string): Mission {
  const rnd = seeded(Array.from(day).reduce((n, c) => (n * 37 + c.charCodeAt(0)) | 0, 19))
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]
  // No rule comes twice within ten days.
  const number = Math.round(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8))) / 864e5)
  const order = seeded(Math.floor(number / TWISTS.length))
  const list = [...TWISTS]
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(order() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] }
  const t = list[number % TWISTS.length]
  const goals: Goal[] = [{ k: 'time', most: t.long }, { k: 'lost', most: t.lost }, { k: 'wall', least: 0.9 }, { k: 'mines', least: 4 }]
  const first = pick(goals)
  return { id: BATTLE + day, icon: t.icon, name: t.name, text: t.text, level: 'vua', setup: { map: pick(MAPS), ...t.setup }, goals: [first, pick(goals.filter((g) => g !== first))] }
}

/** Days in a row with the puzzle of the day solved (or the battle won), today or up to yesterday. */
export function streakOf(stars: Stars, today = new Date(), what: 'cau-do' | 'tran' = 'cau-do'): number {
  const at = (back: number) => stars[(what === 'tran' ? BATTLE : DAILY) + dayOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back, 12))] ?? 0
  let n = 0
  for (let back = at(0) ? 0 : 1; at(back); back++) n++
  return n
}

const LISTS = [MISSIONS, PUZZLES]
const listOf = (id: string): readonly Mission[] => LISTS.find((l) => l.some((m) => m.id === id)) ?? []
/** What to call it: a number in its list, or a name of its own. */
export const callOf = (m: Mission) => (m === SURVIVAL ? 'Sinh tồn' : m.id.startsWith(DAILY) ? 'Câu đố hôm nay' : m.id.startsWith(BATTLE) ? 'Trận hôm nay' : `${m.setup.mode === 'quan' ? 'Câu đố' : 'Màn'} ${numberOf(m)}`)
export const missionOf = (id: string | null | undefined) => LISTS.flat().find((m) => m.id === id) ?? null
export const nextOf = (id: string): Mission | null => {
  const list = listOf(id)
  return list[list.findIndex((m) => m.id === id) + 1] ?? null
}
/** Its number in its own list. */
export const numberOf = (m: Mission) => listOf(m.id).indexOf(m) + 1
export const landOf = (m: Mission) => LANDS[m.setup.map ?? 'dong'].name

// ── What has been won on this phone ───────────────────────────

const KEY = 'wv-ar-chien-dich'
export type Stars = Readonly<Record<string, number>>
export function loadStars(): Stars {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!raw || typeof raw !== 'object') return {}
    const known = new Set([...LISTS.flat(), SURVIVAL].map((m) => m.id))
    return Object.fromEntries(Object.entries(raw).flatMap(([id, n]: [string, unknown]) => ((known.has(id) || id.startsWith(DAILY) || id.startsWith(BATTLE)) && typeof n === 'number' && n >= 1 && n <= 3 ? [[id, Math.floor(n)]] : [])))
  } catch { return {} }
}
/** Keeps the best. */
export function saveStars(id: string, n: number): Stars {
  const all = { ...loadStars() }
  if (n > (all[id] ?? 0)) all[id] = n
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* private mode */ }
  return all
}
/** The first one is always open, the others once the one before has been won. */
export const isOpen = (id: string, stars: Stars) => {
  const list = listOf(id)
  const i = list.findIndex((m) => m.id === id)
  // What belongs to no list waits for nobody.
  return !list.length || i === 0 || (i > 0 && (stars[list[i - 1].id] ?? 0) > 0)
}

const BEST = 'wv-ar-sinh-ton'
/** The furthest wave on this phone. */
/** `duo`: two in one castle have a record of their own. */
export function loadBest(duo = false): number {
  try {
    const n = Number(localStorage.getItem(duo ? `${BEST}-doi` : BEST))
    return Number.isInteger(n) && n > 0 ? n : 0
  } catch { return 0 }
}
/** True for a new record. */
export function saveBest(wave: number, duo = false): boolean {
  if (wave <= loadBest(duo)) return false
  try { localStorage.setItem(duo ? `${BEST}-doi` : BEST, String(wave)) } catch { /* private mode */ }
  return true
}
