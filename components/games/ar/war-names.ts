// Chiến Tranh Trên Bàn — pictures and short words for everything that can be bought, for the buttons and the book of soldiers.
import type { MapId } from '@/lib/games/ar/war-maps'
import { BEATS, FIGHTERS, type Age, type Buy, type Fighter, type Mode, type Upgrade } from '@/lib/games/ar/war'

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
export const MODE: Record<Mode, [name: string, what: string]> = {
  thanh: ['Phá thành', 'Ai làm sập thành của bên kia thì thắng'],
  mo: ['Giữ mỏ', 'Mỗi mỏ cho 1 điểm mỗi giây. Ai được 200 điểm trước thì thắng, trận nhanh khoảng 2 phút'],
  tru: ['Thủ thành', 'Đứng vững tới hết giờ'],
  quan: ['Xếp quân', 'Hai bên cùng số vàng, tự xếp đội hình rồi xem hai đạo quân lao vào nhau'],
}
export const MAP_ICON: Record<MapId, string> = { dong: '🌾', ho: '🌊', da: '⛰️', rung: '🌲', tuyet: '❄️', cat: '🏜️' }
export const losesTo = (k: Fighter) => FIGHTERS.filter((o) => BEATS[o].includes(k))

export const UPGRADE: Record<Upgrade, [icon: string, name: string]> = { arms: ['⚔️', 'Vũ khí'], armour: ['🦺', 'Giáp'], bow: ['🎯', 'Nỏ'] }
