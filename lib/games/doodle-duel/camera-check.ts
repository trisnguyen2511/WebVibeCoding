// "Kiểm tra camera" (lobby): pure helpers behind the camera check & calibration
// sheet — how far the hand is, whether the room is bright enough, and the
// gesture checklist the player ticks by doing ☝️ / ✊ / ✌️. No React, DOM or
// MediaPipe imports, so it is unit-testable; the sheet feeds it the tracker's
// numbers and the game's own debounced pose (AirPen).

import { depthFromPalm } from './hand-model'
import type { PoseOrNone } from './air-pen'

// ── Distance ────────────────────────────────────────────────

/** Comfortable range on the game's 0 (far) … 1 (close) depth scale — roughly 40–60 cm from the phone. */
export const GOOD_DEPTH: { min: number; max: number } = { min: 0.22, max: 0.78 }

/** Palm-size → depth scale factor per lens (a 0.5× ultra-wide sees the same hand smaller). Same as the duel. */
export const LENS_SCALE: Record<'normal' | 'ultra', number> = { normal: 1, ultra: 0.55 }

export type DistanceLevel = 'none' | 'far' | 'good' | 'near'

export interface DistanceHint {
  level: DistanceLevel
  /** 0 = far … 1 = close (for the range bar). */
  depth: number
  text: string
}

/** From the tracker's palm size (0 = no hand): too far / just right / too close. */
export function distanceHint(palmSize: number, lens: 'normal' | 'ultra' = 'normal'): DistanceHint {
  if (!(palmSize > 0)) return { level: 'none', depth: 0, text: 'Giơ tay trước camera, cách khoảng 40–60 cm' }
  const depth = depthFromPalm(palmSize, LENS_SCALE[lens])
  if (depth < GOOD_DEPTH.min) return { level: 'far', depth, text: 'Đưa tay lại gần hơn một chút' }
  if (depth > GOOD_DEPTH.max) return { level: 'near', depth, text: 'Đưa tay ra xa hơn một chút' }
  return { level: 'good', depth, text: 'Khoảng cách vừa đẹp ✓' }
}

// ── Lighting ────────────────────────────────────────────────

/** Mean luma (0..255) below this → too dark for steady tracking. */
export const DARK_LUMA = 55
/** Mean luma above this → washed out (pointing at a lamp / window). */
export const GLARE_LUMA = 235

/** Average brightness (Rec. 601 luma, 0..255) of RGBA pixels, e.g. a small getImageData() sample. */
export function frameBrightness(rgba: ArrayLike<number>): number {
  const n = Math.floor(rgba.length / 4)
  if (n === 0) return 0
  let sum = 0
  for (let i = 0; i < n; i++) {
    const o = i * 4
    sum += 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]
  }
  return sum / n
}

export type LightLevel = 'dark' | 'ok' | 'glare'

export interface LightingHint {
  level: LightLevel
  /** null when the light is fine. */
  text: string | null
}

export function lightingHint(luma: number): LightingHint {
  if (luma < DARK_LUMA) return { level: 'dark', text: '💡 Hơi tối — bật thêm đèn hoặc quay về phía có ánh sáng' }
  if (luma > GLARE_LUMA) return { level: 'glare', text: '☀️ Quá chói — đừng để đèn hay cửa sổ ngay sau bàn tay' }
  return { level: 'ok', text: null }
}

// ── Gesture checklist ───────────────────────────────────────

export type CheckGesture = 'point' | 'grab' | 'peace'

export interface CheckGestureInfo {
  pose: CheckGesture
  emoji: string
  label: string
  /** What it does in a match. */
  action: string
}

export const CHECK_GESTURES: CheckGestureInfo[] = [
  { pose: 'point', emoji: '☝️', label: 'Chỉ', action: 'vẽ' },
  { pose: 'grab', emoji: '✊', label: 'Nắm', action: 'xong' },
  { pose: 'peace', emoji: '✌️', label: 'Chữ V', action: 'xoá' },
]

/** After the game's own debounce, a pose must stay this long (ms) to tick — a passing flicker doesn't count. */
export const CHECK_HOLD_MS = 350

export interface ChecklistState {
  done: CheckGesture[]
  /** The pose being held right now (debounced) and since when. */
  pose: PoseOrNone
  since: number
}

export const emptyChecklist = (): ChecklistState => ({ done: [], pose: 'none', since: 0 })

const isCheckGesture = (p: PoseOrNone): p is CheckGesture => p === 'point' || p === 'grab' || p === 'peace'

/** Feed the debounced pose at time `t` (ms); returns the next state (same object when nothing changed). */
export function updateChecklist(state: ChecklistState, pose: PoseOrNone, t: number): ChecklistState {
  if (pose !== state.pose) return { ...state, pose, since: t }
  if (isCheckGesture(pose) && !state.done.includes(pose) && t - state.since >= CHECK_HOLD_MS) {
    return { ...state, done: [...state.done, pose] }
  }
  return state
}

/** 0..1 hold progress of a gesture that is being made but not ticked yet (for the ring around its tile). */
export function checklistProgress(state: ChecklistState, gesture: CheckGesture, t: number): number {
  if (state.done.includes(gesture)) return 1
  if (state.pose !== gesture) return 0
  return Math.max(0, Math.min(1, (t - state.since) / CHECK_HOLD_MS))
}

export const checklistComplete = (state: ChecklistState): boolean => CHECK_GESTURES.every((g) => state.done.includes(g.pose))

// ── Status line ─────────────────────────────────────────────

/** "Thấy tay ✓" while a hand is tracked, otherwise what to do. */
export function handStatusText(seen: boolean, trackerReady: boolean): string {
  if (!trackerReady) return 'Đang tải AI nhận tay…'
  return seen ? 'Thấy tay ✓' : 'Chưa thấy tay'
}

/** One-line verdict under the checklist. */
export function readinessText(state: ChecklistState, everGood: boolean): string {
  const left = CHECK_GESTURES.length - state.done.length
  if (left === 0 && everGood) return 'Camera sẵn sàng — vào trận thôi! 🎉'
  if (left === 0) return 'Đủ 3 cử chỉ — thử đưa tay vào vùng khoảng cách tốt nữa nhé.'
  return `Làm thêm ${left} cử chỉ để kiểm tra`
}
