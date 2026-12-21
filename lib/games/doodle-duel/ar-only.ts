// "📷 Chỉ vẽ bằng cam AR" — an online room rule (pure, no DOM).
//
// The host can forbid drawing on the screen for BOTH players: only the hand
// the camera tracks may draw glyphs, swing, throw, aim, block or eat. On-screen
// buttons (⏸, emotes, drop, dodge…) still work — they aren't "drawing".
//
// The rule travels in the room messages (`rules`, `start.arOnly`); a peer on an
// older build simply doesn't announce the 'ar-only' capability, and the host is
// told to ask them to reload (or switch the rule off) instead of anything breaking.

import { ALL_NET_CAPS, type NetCap } from './netcode'

export const AR_ONLY_LABEL = '📷 Chỉ vẽ bằng cam AR'
export const AR_ONLY_BADGE = '📷 Chỉ cam AR'
export const AR_ONLY_DESC = 'Cả hai chỉ vẽ bùa, ném, đỡ bằng tay trước camera sau — không vẽ hay vuốt trên màn hình.'

/** Room rules as read from a message from the other phone (anything odd = off). */
export function readArOnly(v: unknown): boolean {
  return v === true
}

/** The capabilities a `hello` announced (an older build sends none). */
export function readCaps(v: unknown): NetCap[] {
  return Array.isArray(v) ? v.filter((c): c is NetCap => (ALL_NET_CAPS as readonly unknown[]).includes(c)) : []
}

export type InputSource = 'camera' | 'touch'

/**
 * May this input drive the hand (draw a glyph, swing / flick / pull / aim a
 * weapon, hold a shield, eat)? In an AR-only room only the camera may.
 */
export function inputAllowed(arOnly: boolean, source: InputSource): boolean {
  return !arOnly || source === 'camera'
}

// ── lobby ─────────────────────────────────────────────────────

export type ArOnlyPlayerStatus = 'off' | 'camera' | 'switch-to-camera' | 'camera-failed'

/**
 * This player's side of the rule in the room: fine, will be switched to the
 * camera when the match starts, or can't play this way (camera refused / missing).
 */
export function arOnlyPlayerStatus(p: { arOnly: boolean; input: InputSource; cameraFailed: boolean }): { status: ArOnlyPlayerStatus; message: string | null } {
  if (!p.arOnly) return { status: 'off', message: null }
  if (p.cameraFailed)
    return {
      status: 'camera-failed',
      message:
        'Không mở được camera nên bạn chưa vào trận được ở chế độ Chỉ cam AR. Cấp quyền camera cho trang rồi thử lại, hoặc nhờ chủ phòng tắt tuỳ chọn này.',
    }
  if (p.input === 'touch')
    return {
      status: 'switch-to-camera',
      message: 'Bạn đang chọn Cảm ứng — phòng này sẽ mở camera sau để bắt tay khi vào trận (máy sẽ hỏi quyền camera).',
    }
  return { status: 'camera', message: null }
}

export interface ArOnlyStartCheck {
  ok: boolean
  /** Why the host can't start yet (Vietnamese, one line), null when ok. */
  reason: string | null
}

/**
 * Host: can the match start with these rules? `rivalCaps` null = no hello yet;
 * `rivalCam` false = the guest told us their camera wouldn't open.
 */
export function arOnlyStartCheck(p: { arOnly: boolean; rivalName: string; rivalCaps: NetCap[] | null; rivalCam: boolean | null }): ArOnlyStartCheck {
  if (!p.arOnly) return { ok: true, reason: null }
  if (p.rivalCaps && !p.rivalCaps.includes('ar-only'))
    return { ok: false, reason: `Máy ${p.rivalName} đang chạy bản game cũ, chưa hỗ trợ Chỉ cam AR — nhờ bạn ấy tải lại trang, hoặc tắt tuỳ chọn.` }
  if (p.rivalCam === false) return { ok: false, reason: `${p.rivalName} không mở được camera — tắt Chỉ cam AR để cả hai chơi bằng cảm ứng.` }
  return { ok: true, reason: null }
}

/** Battle: what to say when the room is AR-only but this phone's camera hand can't be used. */
export function arOnlyBattleNotice(p: { arOnly: boolean; cameraUsable: boolean }): string | null {
  if (!p.arOnly || p.cameraUsable) return null
  return '📷 Phòng chỉ cho vẽ bằng cam AR — camera / AI tay không chạy nên bạn không vẽ được. Rời trận rồi mở lại camera, hoặc nhờ chủ phòng tắt tuỳ chọn.'
}

/** Toast when a finger touches the arena in an AR-only room. */
export const AR_ONLY_TOUCH_TOAST = '📷 Phòng chỉ cam AR — vẽ bằng tay trước camera, không chạm màn hình'
