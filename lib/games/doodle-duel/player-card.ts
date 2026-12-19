// Thẻ Chiến Binh — a shareable summary of the player's profile. Pure: the
// lobby draws it onto a canvas (components/games/doodle-duel/player-card.tsx).

import { ACHIEVEMENTS, ACHIEVEMENT_BY_ID, Achievement, Profile } from './achievements'
import { BOSSES } from './boss'
import { RankState, RankTier, tierFor } from './rank'
import { FUSIONS, WEAPONS, Weapon } from './weapons'

export interface PlayerCard {
  /** Nickname from how you play. */
  title: string
  tier: RankTier
  points: number
  stats: { label: string; value: string }[]
  favorite: { weapon: Weapon; count: number } | null
  /** Up to 6 unlocked achievements, most recently unlocked first. */
  badges: Achievement[]
  achievements: { done: number; total: number }
  bosses: { beaten: number; total: number }
}

const ALL = [...WEAPONS, ...FUSIONS]

/** The weapon you have drawn the most (ties: catalogue order). */
export function favoriteWeapon(p: Profile): { weapon: Weapon; count: number } | null {
  let best: { weapon: Weapon; count: number } | null = null
  for (const w of ALL) {
    const n = p.weapons[w.id] ?? 0
    if (n > 0 && (!best || n > best.count)) best = { weapon: w, count: n }
  }
  return best
}

/** A playful title from your habits — checked in this order, first match wins. */
export function playstyleTitle(p: Profile): string {
  if (p.matches < 3) return '🐣 Tân Binh Cầm Bút'
  if (p.reflects >= 10 && p.reflects * 3 >= p.blocks) return '🍳 Thánh Phản Đòn'
  if (p.fusions >= 10) return '⚗️ Nhà Giả Kim'
  if (p.perfects >= 30) return '🖋️ Thư Pháp Gia'
  if (p.blocks >= 40) return '🧱 Bức Tường Thép'
  if (p.eats >= 15) return '🥢 Chiến Thần Ăn Uống'
  const fav = favoriteWeapon(p)
  switch (fav?.weapon.category) {
    case 'summon':
      return '🐉 Người Thuần Thú'
    case 'defense':
      return '🛡️ Hộ Vệ Khu Phố'
    case 'support':
      return '🧋 Đầu Bếp Chiến Trường'
    default:
      return '🔥 Pháo Thủ Khu Phố'
  }
}

export function buildPlayerCard(p: Profile, rank: RankState): PlayerCard {
  const done = ACHIEVEMENTS.filter((a) => p.unlocked.includes(a.id))
  const winRate = p.matches ? Math.round((p.wins / p.matches) * 100) : 0
  return {
    title: playstyleTitle(p),
    tier: tierFor(rank.best),
    points: rank.points,
    stats: [
      { label: 'Trận', value: String(p.matches) },
      { label: 'Thắng', value: `${p.wins} · ${winRate}%` },
      { label: 'Combo max', value: `x${p.bestCombo}` },
      { label: 'Nét hoàn hảo', value: String(p.perfects) },
      { label: 'Đỡ / phản', value: `${p.blocks} / ${p.reflects}` },
      { label: 'Sát thương', value: p.damage.toLocaleString('vi-VN') },
    ],
    favorite: favoriteWeapon(p),
    badges: [...p.unlocked].reverse().flatMap((id) => (ACHIEVEMENT_BY_ID[id] ? [ACHIEVEMENT_BY_ID[id]] : [])).slice(0, 6),
    achievements: { done: done.length, total: ACHIEVEMENTS.length },
    bosses: { beaten: BOSSES.filter((b) => p.bossesBeaten.includes(b.id)).length, total: BOSSES.length },
  }
}
