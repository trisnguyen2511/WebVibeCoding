// Cài đặt nhanh: the few lobby settings that can change mid-match from the ⏸ menu.
// Pure helpers; the battle screen applies them and the lobby persists them.

import { parseHandScale } from './hand-size'
import { GraphicsChoice, parseGraphics } from './renderer-choice'

/** The lobby's saved settings (shared with app/tools/games/doodle-duel/page.tsx). */
export const SETTINGS_KEY = 'doodle-duel-settings-v2'

export type QuickSensitivity = 'low' | 'mid' | 'high'

export const SENSITIVITY_OPTIONS: { id: QuickSensitivity; label: string }[] = [
  { id: 'low', label: 'Thấp' },
  { id: 'mid', label: 'Vừa' },
  { id: 'high', label: 'Cao' },
]

export interface QuickSettings {
  sound: boolean
  /** 0..1 */
  sfxVolume: number
  music: boolean
  sensitivity: QuickSensitivity
  leftHanded: boolean
  /** Rung. */
  haptics: boolean
  /** Cỡ bàn tay (on-screen glove size, see hand-size.ts). */
  handScale: number
  /** 👀 Online: see what the opponents draw, live (each player chooses; default on). */
  inkLive: boolean
  /** 🎨 Đồ hoạ: Mới (PlayCanvas) / Cũ (three.js). Switches the 3D view at once. */
  graphics: GraphicsChoice
  /** 📊 Bảng FPS: frame-rate panel under the top HUD (default off). */
  showFps: boolean
  /** 💬 Hướng dẫn: how-to hints in a puff of magic smoke, top right (default on). */
  hints: boolean
}

export interface QuickSettingsSource {
  sound: boolean
  sfxVolume?: number
  music: boolean
  sensitivity: QuickSensitivity
  leftHanded?: boolean
  haptics?: boolean
  handScale?: number
  inkLive?: boolean
  graphics?: unknown
  showFps?: boolean
  hints?: boolean
}

const clampVolume = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1)

/** The quick settings a match starts with (missing fields in old saves → defaults). */
export function quickFrom(s: QuickSettingsSource): QuickSettings {
  return {
    sound: s.sound,
    sfxVolume: clampVolume(s.sfxVolume),
    music: s.music !== false,
    sensitivity: s.sensitivity,
    leftHanded: !!s.leftHanded,
    haptics: s.haptics !== false,
    handScale: parseHandScale(s.handScale),
    inkLive: s.inkLive !== false,
    graphics: parseGraphics(s.graphics),
    showFps: s.showFps === true,
    hints: s.hints !== false,
  }
}

/** Apply a change the way the lobby does: turning music on also turns sound on. */
export function applyQuick(cur: QuickSettings, patch: Partial<QuickSettings>): QuickSettings {
  const next = { ...cur, ...patch }
  if (patch.sfxVolume !== undefined) next.sfxVolume = clampVolume(patch.sfxVolume)
  if (patch.handScale !== undefined) next.handScale = parseHandScale(patch.handScale)
  if (patch.graphics !== undefined) next.graphics = parseGraphics(patch.graphics)
  if (patch.music === true) next.sound = true
  return next
}

/** The changed fields only (what to hand to the lobby / storage). */
export function quickDiff(prev: QuickSettings, next: QuickSettings): Partial<QuickSettings> {
  const out: Partial<QuickSettings> = {}
  for (const k of Object.keys(next) as (keyof QuickSettings)[]) {
    if (prev[k] !== next[k]) Object.assign(out, { [k]: next[k] })
  }
  return out
}

/** Merge a change into the saved settings JSON, keeping every other field (bad JSON → just the change). */
export function mergeStoredSettings(raw: string | null, patch: Partial<QuickSettings>): string {
  let base: Record<string, unknown> = {}
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) base = parsed as Record<string, unknown>
    } catch {
      /* broken save: start over from the change */
    }
  }
  return JSON.stringify({ ...base, ...patch })
}

/** "0%".."100%" */
export function percentLabel(v: number): string {
  return `${Math.round(clampVolume(v) * 100)}%`
}
