// Pure helpers for the online room screen (no React / DOM): room-code input
// cleanup + validation, and the "where are we in connecting?" state machine
// shown to the player, with Vietnamese labels.

import { LinkRole, LinkStatus, normalizeRoomCode } from '../p2p'

/** Length of the codes we hand out (normalizeRoomCode also accepts 4–8). */
export const ROOM_CODE_LEN = 5
export const ROOM_CODE_MIN = 4
export const ROOM_CODE_MAX = 8

/** Guest: after this long without any answer from a host, say "room not found" (still listening). */
export const JOIN_TIMEOUT_MS = 15000
/** Signalling server: if the room channel can't be joined in this long, call it a server error. */
export const SIGNAL_TIMEOUT_MS = 12000

// ── room-code input ───────────────────────────────────────────

/**
 * What to show in the join box for whatever the player typed or pasted:
 * a full invite link (`…?room=ABCDE`) is reduced to its code; everything else
 * is upper-cased with spaces, dashes and other junk dropped.
 */
export function cleanRoomInput(raw: string): string {
  const fromLink = /[?&#]room=([A-Za-z0-9]+)/.exec(raw)
  const s = fromLink ? fromLink[1] : raw
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_MAX)
}

export type CodeCheckState = 'empty' | 'short' | 'bad' | 'ok'

export interface CodeCheck {
  state: CodeCheckState
  /** The code to join with (only when state is 'ok'). */
  code: string | null
  /** One short line under the input. */
  message: string
}

export function checkRoomCode(draft: string): CodeCheck {
  const s = cleanRoomInput(draft)
  if (!s) return { state: 'empty', code: null, message: `Mã phòng gồm ${ROOM_CODE_LEN} ký tự chữ và số.` }
  if (s.length < ROOM_CODE_MIN) {
    const left = ROOM_CODE_LEN - s.length
    return { state: 'short', code: null, message: `Còn thiếu ${left} ký tự.` }
  }
  const code = normalizeRoomCode(s)
  if (!code) return { state: 'bad', code: null, message: 'Mã này không hợp lệ — kiểm tra lại từng ký tự nhé.' }
  return { state: 'ok', code, message: code === s ? 'Mã hợp lệ — bấm Vào phòng.' : `Sẽ vào phòng ${code} (đã sửa ký tự dễ nhầm).` }
}

// ── connection state machine ──────────────────────────────────

export type SignalState = 'pending' | 'ready' | 'failed'

/** Everything the screen knows about the room, flattened. */
export interface RoomSnapshot {
  role: LinkRole
  status: LinkStatus
  signal: SignalState
  /** Guest: something answered on this room's channel (an offer, "room full"…). */
  peerSeen: boolean
  hasRival: boolean
  /** A rival was here at some point since the room was (re)opened. */
  hadRival: boolean
  rivalReady: boolean
  /** Guest: I already pressed "ready". */
  meReady: boolean
  versionMismatch: boolean
  /** Since the room was (re)opened. */
  elapsedMs: number
}

export type RoomPhase =
  | 'creating'
  | 'waiting'
  | 'searching'
  | 'not-found'
  | 'connecting'
  | 'connected'
  | 'ready'
  | 'unstable'
  | 'full'
  | 'left'
  | 'signal-error'
  | 'version'

export function roomPhase(r: RoomSnapshot): RoomPhase {
  if (r.versionMismatch) return 'version'
  if (r.signal === 'failed' || (r.signal === 'pending' && r.elapsedMs >= SIGNAL_TIMEOUT_MS)) return 'signal-error'
  if (r.status === 'closed') return r.role === 'guest' && r.peerSeen && !r.hadRival ? 'full' : 'left'
  if (r.status === 'lost') return 'unstable'
  if (r.signal === 'pending') return r.role === 'host' ? 'creating' : 'searching'
  if (r.status === 'open' || r.status === 'relay') {
    if (!r.hasRival) return 'connecting'
    return (r.role === 'host' ? r.rivalReady : r.meReady) ? 'ready' : 'connected'
  }
  if (r.status === 'waiting') return 'waiting'
  // status 'connecting'
  if (r.role === 'guest' && !r.peerSeen) return r.elapsedMs >= JOIN_TIMEOUT_MS ? 'not-found' : 'searching'
  return 'connecting'
}

export type PhaseTone = 'busy' | 'idle' | 'ok' | 'warn' | 'error'
/** What the retry button does in this phase (null = no retry button). */
export type PhaseRetry = 'reopen' | 'rejoin' | null

export interface PhaseInfo {
  title: string
  hint: string
  tone: PhaseTone
  /** Index into roomSteps(role) of the step we're on. */
  step: number
  /** Every step done (both players ready). */
  complete: boolean
  retry: PhaseRetry
  retryLabel: string
}

export function roomSteps(role: LinkRole): string[] {
  return role === 'host' ? ['Tạo phòng', 'Chờ bạn', 'Kết nối', 'Sẵn sàng'] : ['Tìm phòng', 'Kết nối', 'Sẵn sàng']
}

export function phaseInfo(phase: RoomPhase, role: LinkRole, rivalName = 'Bạn kia'): PhaseInfo {
  const host = role === 'host'
  const connectStep = host ? 2 : 1
  const readyStep = host ? 3 : 2
  const retry: PhaseRetry = host ? 'reopen' : 'rejoin'
  const retryLabel = host ? '🔄 Mở lại phòng' : '🔄 Thử vào lại'
  const base = { complete: false, retry: null, retryLabel }
  switch (phase) {
    case 'creating':
      return { ...base, title: 'Đang tạo phòng…', hint: 'Đang mở kết nối tới máy chủ phòng chơi.', tone: 'busy', step: 0 }
    case 'waiting':
      return { ...base, title: 'Chờ bạn vào phòng', hint: 'Gửi mã / link mời hoặc cho bạn quét QR. Giữ màn hình này mở nhé.', tone: 'idle', step: 1 }
    case 'searching':
      return { ...base, title: 'Đang tìm phòng…', hint: 'Chủ phòng cần đang mở màn hình phòng chơi.', tone: 'busy', step: 0 }
    case 'not-found':
      return {
        ...base,
        title: 'Chưa thấy phòng này',
        hint: 'Kiểm tra lại mã, hoặc nhờ chủ phòng tạo phòng rồi thử lại. Máy vẫn đang tiếp tục tìm.',
        tone: 'warn',
        step: 0,
        retry,
      }
    case 'connecting':
      return { ...base, title: 'Đang kết nối hai máy…', hint: 'Thường chỉ vài giây. Nếu mạng chặn kết nối trực tiếp, game tự đi qua máy chủ.', tone: 'busy', step: connectStep }
    case 'connected':
      return {
        ...base,
        title: 'Đã kết nối!',
        hint: host ? `Chờ ${rivalName} bấm SẴN SÀNG.` : 'Bấm ✋ SẴN SÀNG ở dưới khi bạn chuẩn bị xong.',
        tone: 'ok',
        step: readyStep,
      }
    case 'ready':
      return {
        ...base,
        title: host ? 'Cả hai đã sẵn sàng!' : 'Bạn đã sẵn sàng!',
        hint: host ? 'Bấm ⚔️ BẮT ĐẦU ở dưới để vào trận.' : 'Chờ chủ phòng bấm Bắt đầu…',
        tone: 'ok',
        step: readyStep,
        complete: true,
      }
    case 'unstable':
      return { ...base, title: 'Mạng chập chờn…', hint: 'Đang chờ tín hiệu từ máy bên kia — đừng tắt màn hình.', tone: 'warn', step: connectStep }
    case 'full':
      return { ...base, title: 'Phòng đã đủ 2 người', hint: 'Xin bạn mã phòng khác, hoặc tự tạo phòng mới.', tone: 'error', step: 0, retry, retryLabel }
    case 'left':
      return {
        ...base,
        title: host ? `${rivalName} đã rời phòng` : 'Mất kết nối với chủ phòng',
        hint: host ? 'Mở lại phòng để bạn vào lại bằng cùng mã.' : 'Chủ phòng đã rời hoặc tắt màn hình. Thử vào lại nhé.',
        tone: 'error',
        step: host ? 1 : 0,
        retry,
      }
    case 'signal-error':
      return {
        ...base,
        title: 'Không kết nối được máy chủ',
        hint: 'Kiểm tra mạng (Wi-Fi / 4G) rồi thử lại.',
        tone: 'error',
        step: 0,
        retry,
        retryLabel: '🔄 Thử lại',
      }
    case 'version':
      return { ...base, title: 'Hai máy khác phiên bản game', hint: 'Tải lại trang trên cả hai máy rồi vào lại phòng nhé.', tone: 'error', step: connectStep }
  }
}

/** Phases where the clock is worth showing (something is in progress). */
export function phaseIsBusy(phase: RoomPhase): boolean {
  return phase === 'creating' || phase === 'searching' || phase === 'connecting' || phase === 'not-found' || phase === 'unstable'
}

/** "0:07" */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "P2P · 42ms" / "Qua máy chủ" — the connection badge (null when not connected). */
export function linkBadge(status: LinkStatus, rttMs: number | null): string | null {
  if (status !== 'open' && status !== 'relay') return null
  const kind = status === 'open' ? 'Trực tiếp' : 'Qua máy chủ'
  return rttMs === null ? kind : `${kind} · ${rttMs}ms`
}

/** Text that goes with the invite link when sharing. */
export function inviteText(code: string): string {
  return `Vào đấu phép Doodle Duel với mình! Mã phòng: ${code}`
}
