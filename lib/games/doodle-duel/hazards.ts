// Weather & distractions — random arena events that make drawing harder.
// Visual effects live in the renderer / HUD; here is only what the engine
// and the bot need to know about them.

export type HazardId = 'rain' | 'wind' | 'fog' | 'night' | 'quake' | 'mosquito' | 'popup-ad' | 'mom-call' | 'lion-dance' | 'sky-lanterns' | 'frost-glass'

export interface Hazard {
  id: HazardId
  name: string
  emoji: string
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
    id: 'rain', name: 'Mưa Rào', emoji: '🌧️', warning: 'Mưa rào! Khó nhìn rõ…',
    durationMs: 9000, botSlowdown: 1.15, botMisdraw: 0.05,
  },
  wind: {
    id: 'wind', name: 'Gió Lốc', emoji: '💨', warning: 'Gió thổi lệch nét vẽ!',
    durationMs: 8000, botSlowdown: 1.25, botMisdraw: 0.1,
  },
  fog: {
    id: 'fog', name: 'Sương Mù', emoji: '🌫️', warning: 'Sương mù — đòn đánh tới khó thấy!',
    durationMs: 9000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  night: {
    id: 'night', name: 'Cúp Điện', emoji: '🌚', warning: 'Cúp điện! Chỉ thấy quanh ngón tay',
    durationMs: 8000, botSlowdown: 1.2, botMisdraw: 0.05,
  },
  quake: {
    id: 'quake', name: 'Động Đất', emoji: '🫨', warning: 'Động đất! Bài bị xáo trộn',
    durationMs: 6000, botSlowdown: 1.2, botMisdraw: 0.08,
  },
  mosquito: {
    id: 'mosquito', name: 'Bầy Muỗi', emoji: '🦟', warning: 'Muỗi bay đầy màn hình — đập đi!',
    durationMs: 10000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  'popup-ad': {
    id: 'popup-ad', name: 'Quảng Cáo Lừa Đảo', emoji: '📢', warning: 'Quảng cáo nhảy ra! Tắt nhanh!',
    durationMs: 7000, botSlowdown: 1.05, botMisdraw: 0,
  },
  'mom-call': {
    id: 'mom-call', name: 'Mẹ Gọi', emoji: '📞', warning: 'Mẹ gọi về ăn cơm!!',
    durationMs: 5000, botSlowdown: 1.0, botMisdraw: 0,
  },
  'lion-dance': {
    id: 'lion-dance', name: 'Múa Lân', emoji: '🦁', warning: 'Đoàn lân vào sân! Chạm lân để lì xì cho lân đi',
    durationMs: 8000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  'sky-lanterns': {
    id: 'sky-lanterns', name: 'Thả Đèn Trời', emoji: '🏮', warning: 'Đèn trời bay lên che mắt! Chạm đèn để thả đi',
    durationMs: 9000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
  'frost-glass': {
    id: 'frost-glass', name: 'Kính Đóng Băng', emoji: '❄️', warning: 'Kính đóng băng! Lấy tay lau cho sạch',
    durationMs: 9000, botSlowdown: 1.1, botMisdraw: 0.03,
  },
}

export const HAZARD_IDS = Object.keys(HAZARDS) as HazardId[]

/** Gap between the end of one hazard and the start of the next. */
export const HAZARD_GAP_MS: [number, number] = [9000, 16000]
