// Chiến Tranh Trên Bàn — pictures and short words for everything that can be bought, for the buttons and the book of soldiers.
import { BEATS, FIGHTERS, type Age, type Buy, type Fighter, type Upgrade } from '@/lib/games/ar/war'

const ICONS: Record<Fighter, readonly [string, string, string]> = {
  kiem: ['🪓', '🗡️', '🛡️'],
  cung: ['🎯', '🏹', '🔫'],
  giao: ['🔱', '🔱', '🚀'],
  lon: ['🐘', '👹', '🤖'],
  ngua: ['🐎', '🐎', '🏍️'],
  xe: ['💣', '💣', '🚙'],
  y: ['⛑️', '⛑️', '⛑️'],
}
export const iconOf = (b: Buy, age: Age) => (b === 'mo' ? '⛏️' : ICONS[b][age])
export const AGE_ICON = ['🦴', '🏰', '🛰️'] as const
export const POWER_ICON = ['☄️', '🏹', '✈️'] as const

export const ROLE: Record<Fighter, [name: string, what: string]> = {
  kiem: ['Cận chiến', 'Rẻ, chắc, đứng trước che tên cho đồng đội'],
  cung: ['Bắn xa', 'Yếu máu, cần có người đứng trước'],
  giao: ['Giáo', 'Chặn kỵ binh, hạ quân to'],
  lon: ['Khổng lồ', 'Trâu, mỗi cú đánh trúng nhiều người, phá thành tốt'],
  ngua: ['Kỵ binh', 'Chạy nhanh, cú đầu sau khi lấy đà mạnh gấp đôi, tự tìm quân bắn xa'],
  xe: ['Công thành', 'Bắn rất xa, phá thành mạnh nhất, tối đa 3'],
  y: ['Quân y', 'Không đánh, chữa cho đồng đội ở gần, tối đa 2'],
}
export const losesTo = (k: Fighter) => FIGHTERS.filter((o) => BEATS[o].includes(k))

export const UPGRADE: Record<Upgrade, [icon: string, name: string]> = { arms: ['⚔️', 'Vũ khí'], armour: ['🦺', 'Giáp'], bow: ['🎯', 'Nỏ'] }
