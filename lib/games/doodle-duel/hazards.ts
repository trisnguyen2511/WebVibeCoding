// Weather & distractions — random arena events that make drawing harder.
// Visual effects live in the renderer / HUD; here is only what the engine
// and the bot need to know about them.

export type HazardId = 'rain' | 'wind' | 'fog' | 'night' | 'quake' | 'mosquito' | 'popup-ad' | 'mom-call' | 'lion-dance' | 'sky-lanterns' | 'frost-glass'

/** How the lobby's "Tuỳ chỉnh…" sheet groups hazards. */
export type HazardGroup = 'weather' | 'distraction' | 'event'

export interface Hazard {
  id: HazardId
  name: string
  emoji: string
  group: HazardGroup
  /** One line: what it does to you. */
  desc: string
  /** One line: how to beat it. */
  counter: string
  /** Shown in the banner when it starts. */
  warning: string
  durationMs: number
  /** Multiplies the bot's think time (it suffers too, to be fair). */
  botSlowdown: number
  /** Extra chance the bot botches its drawing. */
  botMisdraw: number
}

export const HAZARDS: Record<HazardId, Hazard> = {
  rain: {
    id: 'rain', group: 'weather',
    desc: 'Màn mưa che bớt tầm nhìn, đòn bay tới khó thấy hơn',
    counter: 'Nhìn vòng đỏ báo đòn mà đỡ',
    name: 'Mưa Rào', emoji: '🌧️', warning: 'Mưa rào! Khó nhìn rõ…',
    durationMs: 9000, botSlowdown: 1.15, botMisdraw: 0.05,
  },
  wind: {
    id: 'wind', group: 'weather',
    desc: 'Gió đẩy lệch nét vẽ và đồ đang bay sang một bên',
    counter: 'Vẽ ngược chiều gió một chút, ném bù hướng',
    name: 'Gió Lốc', emoji: '💨', warning: 'Gió thổi lệch nét vẽ!',
    durationMs: 8000, botSlowdown: 1.25, botMisdraw: 0.1,
  },
  fog: {
    id: 'fog', group: 'weather',
    desc: 'Sương dày, đòn của đối thủ chỉ hiện khi tới gần',
    counter: 'Canh vòng đỏ — nó vẫn hiện rõ trong sương',
    name: 'Sương Mù', emoji: '🌫️', warning: 'Sương mù — đòn đánh tới khó thấy!',
    durationMs: 9000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  night: {
    id: 'night', group: 'weather',
    desc: 'Tối om, chỉ thấy một vùng sáng quanh ngón tay',
    counter: 'Rê tay soi lá bài trước khi vẽ',
    name: 'Cúp Điện', emoji: '🌚', warning: 'Cúp điện! Chỉ thấy quanh ngón tay',
    durationMs: 8000, botSlowdown: 1.2, botMisdraw: 0.05,
  },
  quake: {
    id: 'quake', group: 'weather',
    desc: 'Rung lắc, bài trên tay bị xáo lại liên tục',
    counter: 'Đọc lại lá bài trước khi vẽ',
    name: 'Động Đất', emoji: '🫨', warning: 'Động đất! Bài bị xáo trộn',
    durationMs: 6000, botSlowdown: 1.2, botMisdraw: 0.08,
  },
  mosquito: {
    id: 'mosquito', group: 'distraction',
    desc: 'Muỗi bay vo ve khắp màn hình che chỗ vẽ',
    counter: 'Chạm / đập muỗi cho chúng biến',
    name: 'Bầy Muỗi', emoji: '🦟', warning: 'Muỗi bay đầy màn hình — đập đi!',
    durationMs: 10000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  'popup-ad': {
    id: 'popup-ad', group: 'distraction',
    desc: 'Quảng cáo giả nhảy ra che giữa màn hình',
    counter: 'Tìm nút ✕ nhỏ ở một góc mà tắt — đừng bấm "Nhận ngay"',
    name: 'Quảng Cáo Lừa Đảo', emoji: '📢', warning: 'Quảng cáo nhảy ra! Tắt nhanh!',
    durationMs: 7000, botSlowdown: 1.05, botMisdraw: 0,
  },
  'mom-call': {
    id: 'mom-call', group: 'distraction',
    desc: 'Cuộc gọi của mẹ hiện lên che phía trên màn hình',
    counter: 'Bấm Từ chối (hoặc chờ vài giây là hết)',
    name: 'Mẹ Gọi', emoji: '📞', warning: 'Mẹ gọi về ăn cơm!!',
    durationMs: 5000, botSlowdown: 1.0, botMisdraw: 0,
  },
  'lion-dance': {
    id: 'lion-dance', group: 'event',
    desc: 'Đoàn lân nhảy qua sân che tầm nhìn',
    counter: 'Chạm lân để lì xì, lân sẽ đi',
    name: 'Múa Lân', emoji: '🦁', warning: 'Đoàn lân vào sân! Chạm lân để lì xì cho lân đi',
    durationMs: 8000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  'sky-lanterns': {
    id: 'sky-lanterns', group: 'event',
    desc: 'Đèn trời bay lên che mắt',
    counter: 'Chạm từng chiếc đèn để thả đi',
    name: 'Thả Đèn Trời', emoji: '🏮', warning: 'Đèn trời bay lên che mắt! Chạm đèn để thả đi',
    durationMs: 9000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  'frost-glass': {
    id: 'frost-glass', group: 'event',
    desc: 'Kính đóng băng mờ dần, khó thấy đối thủ',
    counter: 'Lấy tay lau kính cho sạch',
    name: 'Kính Đóng Băng', emoji: '❄️', warning: 'Kính đóng băng! Lấy tay lau cho sạch',
    durationMs: 9000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
}

export const HAZARD_IDS = Object.keys(HAZARDS) as HazardId[]

/** Gap between the end of one hazard and the start of the next. */
export const HAZARD_GAP_MS: [number, number] = [9000, 16000]

/** Lobby sheet order: label + emoji per group. */
export const HAZARD_GROUPS: { id: HazardGroup; label: string; emoji: string }[] = [
  { id: 'weather', label: 'Thời tiết', emoji: '🌦️' },
  { id: 'distraction', label: 'Phân tâm', emoji: '🎭' },
  { id: 'event', label: 'Sự kiện', emoji: '🎉' },
]

export function isHazardId(v: unknown): v is HazardId {
  return typeof v === 'string' && (HAZARD_IDS as string[]).includes(v)
}

/** Saved "turned off" list → only known ids, no repeats (bad / old saves become []). */
export function parseHazardsOff(v: unknown): HazardId[] {
  if (!Array.isArray(v)) return []
  return HAZARD_IDS.filter((id) => v.includes(id))
}

/**
 * The hazards that can actually happen, given what the mode asks for and what the
 * player switched off. A mode's own pool (event / daily challenge) is its identity:
 * switched-off hazards are dropped from it, but if that would leave nothing the mode
 * keeps its whole pool. Without a mode pool it is every hazard that is still on
 * (may be [] = nothing happens).
 */
export function resolveHazardPool(modePool: readonly HazardId[] | null | undefined, off: readonly HazardId[]): HazardId[] {
  const base = modePool ?? HAZARD_IDS
  const left = base.filter((id) => !off.includes(id))
  return modePool && left.length === 0 ? [...modePool] : left
}

/** Modes whose only hazard is `id` — that hazard stays on in them whatever the lobby says. */
export function modesRequiring(id: HazardId, modes: readonly { name: string; pool: readonly HazardId[] | null | undefined }[]): string[] {
  return modes.filter((m) => m.pool && m.pool.length === 1 && m.pool[0] === id).map((m) => m.name)
}

/** Lobby switches: the master "Thời tiết & phân tâm" + the ones switched off one by one. */
export interface HazardSwitches {
  hazards: boolean
  hazardsOff: HazardId[]
}

/** Hazards that can happen in an ordinary match with these switches (none while the master is off). */
export function enabledHazards(sw: HazardSwitches): HazardId[] {
  return sw.hazards ? HAZARD_IDS.filter((id) => !sw.hazardsOff.includes(id)) : []
}

/** Flip one hazard. Turning one on while the master is off turns on just that one. */
export function toggleHazard(sw: HazardSwitches, id: HazardId): HazardSwitches {
  if (!sw.hazards) return { hazards: true, hazardsOff: HAZARD_IDS.filter((h) => h !== id) }
  const off = sw.hazardsOff.includes(id) ? sw.hazardsOff.filter((h) => h !== id) : [...sw.hazardsOff, id]
  return { hazards: true, hazardsOff: HAZARD_IDS.filter((h) => off.includes(h)) }
}

/** The master switch. Turning it on with every hazard off brings them all back (else it would do nothing). */
export function setHazardsMaster(sw: HazardSwitches, on: boolean): HazardSwitches {
  if (on && HAZARD_IDS.every((id) => sw.hazardsOff.includes(id))) return { hazards: true, hazardsOff: [] }
  return { hazards: on, hazardsOff: sw.hazardsOff }
}
