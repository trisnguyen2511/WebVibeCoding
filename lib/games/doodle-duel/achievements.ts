// Player profile + achievements, kept on the phone (localStorage). Pure: the
// UI passes a match summary in and gets the new profile and what unlocked.

import { BOSSES } from './boss'
import { FUSIONS, WEAPONS } from './weapons'

export type MatchMode = 'easy' | 'normal' | 'hard' | 'nightmare' | 'practice' | 'online' | 'tower' | 'daily' | 'boss'

/** What happened in one finished match, from the player's side. */
export interface MatchSummary {
  mode: MatchMode
  won: boolean
  durationMs: number
  hpLeft: number
  maxHp: number
  casts: number
  perfects: number
  bestCombo: number
  reflects: number
  blocks: number
  damageDealt: number
  /** Weapon ids drawn this match (with repeats). */
  weapons: string[]
  eats: number
  /** Leo Tháp: the whole tower was cleared with this win. */
  towerCleared?: boolean
  /** Đại Chiến Trùm: the last boss of a run fell with this win. */
  rushCleared?: boolean
  /** Ladder points after this match (ranked matches only). */
  rankPoints?: number
  /** Đấu Trùm: which boss this was. */
  bossId?: string
  /** 😈 Ác Mộng version of the boss. */
  bossNightmare?: boolean
  /** Hợp Thể: weapons fused this match. */
  fusions?: number
  /** Nhiệm vụ: quests finished ever, after this match. */
  questsDone?: number
  /** Where it was fought. */
  arena?: string
  /** 🎁 Gifts grabbed this match. */
  gifts?: number
  /** Distractions dealt with this match (frost wiped, all sky lanterns released, lion given lì xì). */
  cleared?: number
  /** Tập Đỡ Đòn / Tập Bắn Bia: stars earned (0-3). */
  drillStars?: number
  aimStars?: number
}

export interface Profile {
  v: 1
  matches: number
  wins: number
  perfects: number
  reflects: number
  blocks: number
  eats: number
  damage: number
  bestCombo: number
  /** Times each weapon was drawn. */
  weapons: Record<string, number>
  /** Wins per mode. */
  winsBy: Partial<Record<MatchMode, number>>
  unlocked: string[]
  fastestWinMs: number | null
  /** Highest ladder points ever reached. */
  bestRank: number
  /** Bosses beaten at least once (Đấu Trùm). */
  bossesBeaten: string[]
  /** Hợp Thể done (ever). */
  fusions: number
  /** Daily quests finished (ever). */
  questsDone: number
  /** 🎁 Gifts grabbed (ever). */
  gifts: number
  /** Best stars in Tập Đỡ Đòn / Tập Bắn Bia. */
  drillStars: number
  aimStars: number
  /** Bosses beaten in 😈 Ác Mộng. */
  nightmareBosses: string[]
  /** Distractions dealt with (ever). */
  cleared: number
  /** Longest daily login streak (Chuỗi ngày). */
  bestStreak: number
}

export function emptyProfile(): Profile {
  return { v: 1, matches: 0, wins: 0, perfects: 0, reflects: 0, blocks: 0, eats: 0, damage: 0, bestCombo: 0, weapons: {}, winsBy: {}, unlocked: [], fastestWinMs: null, bestRank: 0, bossesBeaten: [], fusions: 0, questsDone: 0, gifts: 0, drillStars: 0, aimStars: 0, nightmareBosses: [], cleared: 0, bestStreak: 0 }
}

export const PROFILE_KEY = 'doodle-duel-profile-v1'

export function parseProfile(raw: string | null): Profile {
  if (!raw) return emptyProfile()
  try {
    const p = JSON.parse(raw) as Partial<Profile>
    if (p.v !== 1) return emptyProfile()
    return { ...emptyProfile(), ...p, weapons: { ...(p.weapons ?? {}) }, winsBy: { ...(p.winsBy ?? {}) }, unlocked: [...(p.unlocked ?? [])], bossesBeaten: [...(p.bossesBeaten ?? [])], nightmareBosses: [...(p.nightmareBosses ?? [])] }
  } catch {
    return emptyProfile()
  }
}

export interface Achievement {
  id: string
  name: string
  emoji: string
  desc: string
  /** [current, target] — unlocked when current ≥ target. */
  progress: (p: Profile, m: MatchSummary | null) => [number, number]
}

const realWin = (m: MatchSummary | null) => !!m && m.won && m.mode !== 'practice'
const distinctWeapons = (p: Profile) => Object.keys(p.weapons).filter((id) => WEAPONS.some((w) => w.id === id)).length
/** How many different Hợp Thể recipes you've drawn (counted from casts). */
export const distinctFusions = (p: Profile) => Object.keys(p.weapons).filter((id) => FUSIONS.some((w) => w.id === id)).length

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-win', name: 'Phát Pháo Đầu Tiên', emoji: '🥇', desc: 'Thắng 1 trận', progress: (p) => [p.wins, 1] },
  { id: 'win-10', name: 'Chiến Binh Khu Phố', emoji: '🏅', desc: 'Thắng 10 trận', progress: (p) => [p.wins, 10] },
  { id: 'win-50', name: 'Huyền Thoại Hẻm', emoji: '🎖️', desc: 'Thắng 50 trận', progress: (p) => [p.wins, 50] },
  { id: 'beat-hard', name: 'Hạ Trùm Khu Phố', emoji: '👹', desc: 'Thắng máy Khó', progress: (p) => [p.winsBy.hard ?? 0, 1] },
  { id: 'beat-nightmare', name: 'Sống Sót Mùa Thi', emoji: '💀', desc: 'Thắng máy Ác Mộng → mở Găng Long Ngọc', progress: (p) => [p.winsBy.nightmare ?? 0, 1] },
  { id: 'flawless', name: 'Không Xây Xước', emoji: '💎', desc: 'Thắng mà không mất giọt máu nào', progress: (_, m) => [realWin(m) && m && m.hpLeft >= m.maxHp ? 1 : 0, 1] },
  { id: 'speedrun', name: 'Tốc Chiến', emoji: '⚡', desc: 'Thắng trong dưới 40 giây', progress: (p) => [p.fastestWinMs !== null && p.fastestWinMs < 40000 ? 1 : 0, 1] },
  { id: 'perfect-3', name: 'Nét Chữ Nết Người', emoji: '✨', desc: '3 nét Hoàn hảo trong 1 trận', progress: (_, m) => [m?.perfects ?? 0, 3] },
  { id: 'perfects-50', name: 'Thư Pháp Gia', emoji: '🖋️', desc: '50 nét Hoàn hảo → mở Găng Thiên Hà', progress: (p) => [p.perfects, 50] },
  { id: 'combo-5', name: 'Lửa Combo', emoji: '🔥', desc: 'Đạt combo x5', progress: (p) => [p.bestCombo, 5] },
  { id: 'reflect-1', name: 'Chảo Thần', emoji: '🍳', desc: 'Phản đòn lần đầu', progress: (p) => [p.reflects, 1] },
  { id: 'reflect-25', name: 'Gương Soi Đời', emoji: '🪞', desc: 'Phản đòn 25 lần', progress: (p) => [p.reflects, 25] },
  { id: 'block-50', name: 'Bức Tường Thành', emoji: '🧱', desc: 'Đỡ 50 đòn', progress: (p) => [p.blocks, 50] },
  { id: 'eat-20', name: 'Thánh Ăn Hàng', emoji: '🥢', desc: 'Ăn uống 20 lần', progress: (p) => [p.eats, 20] },
  { id: 'chicken-10', name: 'Thánh Gà', emoji: '🐔', desc: 'Vẽ Con Gà 10 lần', progress: (p) => [p.weapons.chicken ?? 0, 10] },
  { id: 'arsenal', name: 'Nhà Sưu Tầm', emoji: '🧰', desc: `Vẽ đủ cả ${WEAPONS.length} món`, progress: (p) => [distinctWeapons(p), WEAPONS.length] },
  { id: 'online-win', name: 'Bạn Bè Là Để Hạ', emoji: '👥', desc: 'Thắng 1 trận online', progress: (p) => [p.winsBy.online ?? 0, 1] },
  { id: 'daily-1', name: 'Điểm Danh', emoji: '📅', desc: 'Thắng 1 Thử Thách Hôm Nay', progress: (p) => [p.winsBy.daily ?? 0, 1] },
  { id: 'daily-7', name: 'Chuyên Cần', emoji: '🗓️', desc: 'Thắng 7 Thử Thách Hôm Nay', progress: (p) => [p.winsBy.daily ?? 0, 7] },
  { id: 'tower-clear', name: 'Chinh Phục Tháp', emoji: '🗼', desc: 'Leo hết Leo Tháp → mở Găng Neon', progress: (_, m) => [m?.towerCleared ? 1 : 0, 1] },
  { id: 'rank-gold', name: 'Ánh Vàng', emoji: '🥇', desc: 'Lên hạng Vàng', progress: (p) => [Math.min(p.bestRank, 250), 250] },
  { id: 'rank-diamond', name: 'Kim Cương Bất Hoại', emoji: '💎', desc: 'Lên hạng Kim Cương', progress: (p) => [Math.min(p.bestRank, 700), 700] },
  { id: 'rank-legend', name: 'Huyền Thoại Sống', emoji: '👑', desc: 'Lên hạng Huyền Thoại → mở Găng Vương Miện', progress: (p) => [Math.min(p.bestRank, 1000), 1000] },
  { id: 'boss-1', name: 'Trùm Cũng Phải Gục', emoji: '👊', desc: 'Hạ 1 trùm trong Đấu Trùm', progress: (p) => [Math.min(p.bossesBeaten.length, 1), 1] },
  { id: 'boss-all', name: 'Dẹp Loạn Khu Phố', emoji: '🏮', desc: 'Hạ 3 trùm khác nhau', progress: (p) => [Math.min(p.bossesBeaten.length, 3), 3] },
  { id: 'fuse-1', name: 'Giả Kim Tập Sự', emoji: '⚗️', desc: 'Hợp thể lần đầu', progress: (p) => [Math.min(p.fusions, 1), 1] },
  { id: 'gift-10', name: 'Thợ Săn Quà', emoji: '🎁', desc: 'Giật 10 hộp quà bí ẩn', progress: (p) => [Math.min(p.gifts, 10), 10] },
  { id: 'fuse-all', name: 'Bậc Thầy Hợp Thể', emoji: '📖', desc: `Hợp thể đủ cả ${FUSIONS.length} công thức`, progress: (p) => [distinctFusions(p), FUSIONS.length] },
  { id: 'fuse-25', name: 'Đại Giả Kim', emoji: '🧪', desc: 'Hợp thể 25 lần', progress: (p) => [Math.min(p.fusions, 25), 25] },
  { id: 'quests-15', name: 'Chăm Chỉ Mỗi Ngày', emoji: '📜', desc: 'Xong 15 nhiệm vụ hằng ngày → mở Găng Mực Tàu', progress: (p) => [Math.min(p.questsDone, 15), 15] },
  { id: 'rush-clear', name: 'Bá Chủ Đấu Trường', emoji: '👑', desc: 'Hạ liền 5 trùm trong Đại Chiến Trùm', progress: (_, m) => [m?.rushCleared ? 1 : 0, 1] },
  { id: 'boss-tao', name: 'Tiễn Ông Táo', emoji: '🏮', desc: 'Hạ Táo Quân → mở Găng Cá Chép', progress: (p) => [p.bossesBeaten.includes('tao-quan') ? 1 : 0, 1] },
  { id: 'boss-hang', name: 'Chị Hằng Về Cung', emoji: '🌕', desc: 'Hạ Chị Hằng → mở Găng Cung Trăng', progress: (p) => [p.bossesBeaten.includes('chi-hang') ? 1 : 0, 1] },
  { id: 'boss-snowqueen', name: 'Xuân Về', emoji: '🌸', desc: 'Hạ Nữ Hoàng Tuyết → mở Găng Hoa Xuân', progress: (p) => [p.bossesBeaten.includes('snow-queen') ? 1 : 0, 1] },
  { id: 'boss-alchemist', name: 'Nổ Phòng Thí Nghiệm', emoji: '💥', desc: 'Hạ Lão Giả Kim', progress: (p) => [p.bossesBeaten.includes('alchemist') ? 1 : 0, 1] },
  { id: 'noel-win', name: 'Giáng Sinh An Lành', emoji: '🎄', desc: 'Thắng 1 trận ở Đêm Noel → mở Găng Băng Giá', progress: (_, m) => [realWin(m) && m?.arena === 'noel' ? 1 : 0, 1] },
  { id: 'santa-10', name: 'Ông Già Noel Bất Đắc Dĩ', emoji: '🎅', desc: 'Vẽ Ông Già Noel 10 lần', progress: (p) => [p.weapons['ong-gia-noel'] ?? 0, 10] },
  { id: 'candy-20', name: 'Nghiện Kẹo Gậy', emoji: '🍭', desc: 'Vẽ Kẹo Gậy 20 lần → mở Găng Kẹo Gậy', progress: (p) => [p.weapons['keo-gay'] ?? 0, 20] },
  { id: 'clear-10', name: 'Tâm Bất Biến', emoji: '🧘', desc: 'Xử lý 10 phân tâm: lau kính đóng băng, thả hết đèn trời, lì xì cho lân', progress: (p) => [Math.min(p.cleared, 10), 10] },
  { id: 'drill-3', name: 'Thành Đồng Vách Sắt', emoji: '🛡️', desc: 'Đạt ⭐⭐⭐ ở Tập Đỡ Đòn', progress: (p) => [p.drillStars, 3] },
  { id: 'aim-3', name: 'Bách Phát Bách Trúng', emoji: '🎯', desc: 'Đạt ⭐⭐⭐ ở Tập Bắn Bia', progress: (p) => [p.aimStars, 3] },
  { id: 'boss-nm-1', name: 'Ác Mộng Của Trùm', emoji: '😈', desc: 'Hạ 1 trùm ở chế độ Ác Mộng', progress: (p) => [Math.min(p.nightmareBosses.length, 1), 1] },
  { id: 'boss-nm-all', name: 'Không Ai Cản Nổi', emoji: '🌋', desc: `Hạ cả ${BOSSES.length} trùm ở chế độ Ác Mộng`, progress: (p) => [p.nightmareBosses.filter((id) => BOSSES.some((b) => b.id === id)).length, BOSSES.length] },
  { id: 'streak-3', name: 'Ba Ngày Liền', emoji: '🔥', desc: 'Nhận quà Chuỗi ngày 3 ngày liền', progress: (p) => [Math.min(p.bestStreak, 3), 3] },
  { id: 'streak-7', name: 'Tròn Một Tuần', emoji: '🌟', desc: 'Nhận quà Chuỗi ngày 7 ngày liền', progress: (p) => [Math.min(p.bestStreak, 7), 7] },
  { id: 'damage-5k', name: 'Máy Xay Sát Thương', emoji: '💥', desc: 'Gây tổng 5.000 sát thương', progress: (p) => [p.damage, 5000] },
]

export const ACHIEVEMENT_BY_ID: Record<string, Achievement> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]))

/** Add a finished match to the profile. Returns the new profile and the achievements unlocked by it. */
export function recordMatch(prev: Profile, m: MatchSummary): { profile: Profile; unlocked: Achievement[] } {
  const p: Profile = { ...prev, weapons: { ...prev.weapons }, winsBy: { ...prev.winsBy }, unlocked: [...prev.unlocked], bossesBeaten: [...prev.bossesBeaten], nightmareBosses: [...prev.nightmareBosses] }
  p.matches++
  const counts = m.mode !== 'practice'
  if (m.won && counts) {
    p.wins++
    p.winsBy[m.mode] = (p.winsBy[m.mode] ?? 0) + 1
    p.fastestWinMs = p.fastestWinMs === null ? m.durationMs : Math.min(p.fastestWinMs, m.durationMs)
  }
  p.perfects += m.perfects
  p.reflects += m.reflects
  p.blocks += m.blocks
  p.eats += m.eats
  p.damage += m.damageDealt
  p.bestCombo = Math.max(p.bestCombo, m.bestCombo)
  if (m.rankPoints !== undefined) p.bestRank = Math.max(p.bestRank, m.rankPoints)
  if (m.won && m.bossId && !p.bossesBeaten.includes(m.bossId)) p.bossesBeaten.push(m.bossId)
  if (m.won && m.bossId && m.bossNightmare && !p.nightmareBosses.includes(m.bossId)) p.nightmareBosses.push(m.bossId)
  p.fusions += m.fusions ?? 0
  p.gifts += m.gifts ?? 0
  p.cleared += m.cleared ?? 0
  p.drillStars = Math.max(p.drillStars, m.drillStars ?? 0)
  p.aimStars = Math.max(p.aimStars, m.aimStars ?? 0)
  if (m.questsDone !== undefined) p.questsDone = Math.max(p.questsDone, m.questsDone)
  for (const w of m.weapons) p.weapons[w] = (p.weapons[w] ?? 0) + 1
  const unlocked: Achievement[] = []
  for (const a of ACHIEVEMENTS) {
    if (p.unlocked.includes(a.id)) continue
    const [cur, target] = a.progress(p, m)
    if (cur >= target) {
      p.unlocked.push(a.id)
      unlocked.push(a)
    }
  }
  return { profile: p, unlocked }
}

/** Progress shown on the lobby board (current is capped at the target). */
export function achievementProgress(p: Profile, a: Achievement): { done: boolean; cur: number; target: number } {
  const done = p.unlocked.includes(a.id)
  const [cur, target] = a.progress(p, null)
  return { done, cur: done ? target : Math.min(cur, target), target }
}
