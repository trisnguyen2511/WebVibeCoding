// Arenas (đấu trường): where the duel happens. Looks only — every arena plays
// exactly the same. Pure data; components/games/doodle-duel/scene/arena*.tsx draws them.

export type ArenaId = 'rooftop' | 'night-market' | 'beach' | 'pine-hill' | 'noel' | 'school' | 'tet' | 'trung-thu'
export type ArenaChoice = ArenaId | 'random'

export interface ArenaSpec {
  id: ArenaId
  name: string
  emoji: string
  blurb: string
  /** Sky gradient (top → horizon) and the glow around the sun / moon. */
  sky: { top: string; mid: string; low: string; glow: string }
  /** Direction of the sun / moon disc (roughly towards -z = behind the opponent). */
  sunDir: [number, number, number]
  disc: { color: [number, number, number]; size: number }
  stars: boolean
  /** Distance fog — also dims the far props so the duel lane stays the brightest area. */
  fog: { color: string; near: number; far: number }
  /**
   * Silhouette edge colour for the opponent, picked to contrast with this
   * arena's backdrop (bright edge on dark arenas, dark edge on bright ones).
   * See arena-readability.ts.
   */
  rim: string
  light: { sky: string; ground: string; hemi: number; sun: string; sunIntensity: number }
  floor: 'tiles' | 'asphalt' | 'sand' | 'planks' | 'snow' | 'court'
  /** Ring the fighters stand in. */
  rune: [number, number, number]
}

export const ARENAS: ArenaSpec[] = [
  {
    id: 'rooftop',
    name: 'Sân Thượng Hoàng Hôn',
    emoji: '🌇',
    blurb: 'Gạch đỏ, dây phơi đồ, lồng đèn và cả thành phố lên đèn',
    sky: { top: '#170d38', mid: '#73296b', low: '#ff7347', glow: '#ff8c4d' },
    sunDir: [0.25, 0.05, -1],
    disc: { color: [2.2, 1.1, 0.55], size: 9 },
    stars: true,
    fog: { color: '#3b1f4a', near: 12, far: 50 },
    rim: '#67e8f9',
    light: { sky: '#c4a1ff', ground: '#4a2a1a', hemi: 1.1, sun: '#ffb27a', sunIntensity: 2.2 },
    floor: 'tiles',
    rune: [1.1, 0.6, 2.4],
  },
  {
    id: 'night-market',
    name: 'Chợ Đêm',
    emoji: '🏮',
    blurb: 'Giữa hàng quán, đèn lồng và bảng hiệu neon',
    sky: { top: '#03030d', mid: '#0b1030', low: '#2a1a4a', glow: '#9fb4ff' },
    sunDir: [-0.35, 0.32, -1],
    disc: { color: [1.6, 1.6, 1.9], size: 4.5 },
    stars: true,
    fog: { color: '#120d26', near: 12, far: 48 },
    rim: '#fcd34d',
    light: { sky: '#8b9cff', ground: '#2a1520', hemi: 0.75, sun: '#b9c6ff', sunIntensity: 0.9 },
    floor: 'asphalt',
    rune: [2.2, 0.7, 0.5],
  },
  {
    id: 'beach',
    name: 'Bãi Biển Vũng Tàu',
    emoji: '🏖️',
    blurb: 'Cát vàng, dừa xanh, dù che nắng và biển xa tít',
    sky: { top: '#1f5fae', mid: '#6fb7ec', low: '#ffe3b8', glow: '#fff1c9' },
    sunDir: [0.4, 0.45, -1],
    disc: { color: [2.4, 2.2, 1.6], size: 6 },
    stars: false,
    fog: { color: '#b9dcf2', near: 24, far: 115 },
    rim: '#1c1530',
    light: { sky: '#dff1ff', ground: '#c9a46a', hemi: 1.35, sun: '#fff3d6', sunIntensity: 2.4 },
    floor: 'sand',
    rune: [0.4, 1.4, 2.4],
  },
  {
    id: 'pine-hill',
    name: 'Đồi Thông Đà Lạt',
    emoji: '🌲',
    blurb: 'Sàn gỗ giữa rừng thông, sương sớm giăng mờ',
    sky: { top: '#55698f', mid: '#aab6cc', low: '#f2d3c2', glow: '#ffd6c0' },
    sunDir: [-0.3, 0.12, -1],
    disc: { color: [2.0, 1.5, 1.2], size: 7 },
    stars: false,
    fog: { color: '#a9b3c4', near: 9, far: 52 },
    rim: '#1f1a2e',
    light: { sky: '#dfe6f5', ground: '#3d4a33', hemi: 1.2, sun: '#ffd9c2', sunIntensity: 1.6 },
    floor: 'planks',
    rune: [0.6, 1.8, 1.2],
  },
  {
    id: 'noel',
    name: 'Đêm Noel',
    emoji: '🎄',
    blurb: 'Tuyết rơi, cây thông khổng lồ đầy đèn, quà và người tuyết',
    sky: { top: '#020617', mid: '#0c1a3a', low: '#1e3a5f', glow: '#bfdbfe' },
    sunDir: [0.3, 0.35, -1],
    disc: { color: [1.8, 1.8, 2.1], size: 5 },
    stars: true,
    fog: { color: '#1e2a44', near: 12, far: 50 },
    rim: '#fde68a',
    light: { sky: '#bcd4ff', ground: '#e2e8f0', hemi: 1.0, sun: '#dbeafe', sunIntensity: 1.1 },
    floor: 'snow',
    rune: [0.5, 2.2, 1.0],
  },
  {
    id: 'school',
    name: 'Sân Trường Giờ Ra Chơi',
    emoji: '🏫',
    blurb: 'Dãy lớp vàng mái ngói đỏ, cây phượng nở rộ, trống trường và bảng đen',
    sky: { top: '#2f6db5', mid: '#8fc7ef', low: '#fde9c4', glow: '#fff4d6' },
    sunDir: [-0.45, 0.5, -1],
    disc: { color: [2.4, 2.2, 1.7], size: 6 },
    stars: false,
    fog: { color: '#cfe3f2', near: 22, far: 100 },
    rim: '#1e1b2e',
    light: { sky: '#e6f3ff', ground: '#8a8178', hemi: 1.3, sun: '#fff1d6', sunIntensity: 2.2 },
    floor: 'court',
    rune: [2.2, 1.4, 0.3],
  },
  {
    id: 'tet',
    name: 'Phố Hoa Ngày Tết',
    emoji: '🧨',
    blurb: 'Phố cổ treo đèn lồng, mai vàng, câu đối đỏ, bánh chưng và pháo hoa đêm giao thừa',
    sky: { top: '#0b0420', mid: '#3b0f3a', low: '#9a3412', glow: '#fdba74' },
    sunDir: [0.4, 0.3, -1],
    disc: { color: [2.2, 1.9, 1.2], size: 4 },
    stars: true,
    fog: { color: '#2a1022', near: 12, far: 48 },
    rim: '#5eead4',
    light: { sky: '#ffd7a8', ground: '#7c2d12', hemi: 1.1, sun: '#ffcf99', sunIntensity: 1.3 },
    floor: 'tiles',
    rune: [2.4, 1.6, 0.3],
  },
  {
    id: 'trung-thu',
    name: 'Đêm Rằm Trung Thu',
    emoji: '🌕',
    blurb: 'Sân đình dưới trăng rằm: cây đa chú Cuội, đèn ông sao, mâm cỗ và đoàn rước đèn',
    sky: { top: '#020617', mid: '#111036', low: '#2e2a7a', glow: '#4f46e5' },
    sunDir: [0.12, 0.26, -1],
    disc: { color: [2.6, 2.4, 1.8], size: 5 },
    stars: true,
    fog: { color: '#100e2e', near: 12, far: 52 },
    rim: '#fde68a',
    light: { sky: '#c7d2fe', ground: '#312e81', hemi: 1.05, sun: '#fef3c7', sunIntensity: 1.25 },
    floor: 'tiles',
    rune: [2.2, 1.8, 0.6],
  },
]

export const ARENA_BY_ID = Object.fromEntries(ARENAS.map((a) => [a.id, a])) as Record<ArenaId, ArenaSpec>

export function isArenaChoice(v: unknown): v is ArenaChoice {
  return v === 'random' || ARENAS.some((a) => a.id === v)
}

/** Same seed → same arena (online: both phones; daily: everyone that day). */
export function arenaForSeed(seed: number): ArenaId {
  return ARENAS[Math.abs(Math.floor(seed)) % ARENAS.length].id
}

/** Resolve the lobby choice; `roll` in [0, 1) picks the random one. */
export function resolveArena(choice: ArenaChoice, roll: number): ArenaId {
  if (choice !== 'random') return choice
  return ARENAS[Math.min(ARENAS.length - 1, Math.floor(roll * ARENAS.length))].id
}
