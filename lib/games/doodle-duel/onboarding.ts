// First-time / loading / camera UX helpers for the duel screen. Pure: no React,
// DOM or browser APIs — the battle screen feeds in what it knows (elapsed ms,
// error names, tutorial steps) and renders what comes back.

import type { GamePhase } from './engine'
import type { GlyphId, GlyphPoint } from './glyphs'
import { TUTORIAL_STEPS, TutorialStepId, stepIndex } from './tutorial'

// ── Tip of the day (loading screen) ─────────────────────────

export const LOADING_TIPS: readonly string[] = [
  'Bắt đầu nét vẽ từ chấm trắng trên lá bài — đúng hướng thì dễ ra “Hoàn hảo” hơn.',
  'Vẽ to và chậm vừa phải: hình càng rõ, máy càng nhận ra nhanh.',
  'Thấy đối thủ “Đang vẽ…” ở trên cùng? Chuẩn bị vẽ khiên 🔺 để đỡ!',
  'Khiên đỡ đúng lúc quả cầu chạm tới sẽ phản đòn ngược lại.',
  'Máu thấp thì vẽ Bánh Mì | rồi kéo xuống mép dưới để ăn.',
  'Đang cầm món đồ mà muốn đổi? Bấm “Bỏ ✋” rồi vẽ món khác.',
  'Kéo vút nhanh rồi thả tay — ném càng mạnh, bay càng xa.',
  'Chơi bằng camera: giơ 1 ngón ☝️ để vẽ, nắm tay ✊ để chốt.',
  'Camera mất dấu tay? Đưa tay vào giữa khung hình, cách máy khoảng 40–60 cm.',
  'Chỗ sáng, phông nền gọn giúp AI nhận tay chính xác hơn.',
  'Bấm ⏸ ở góc trên để tạm dừng bất cứ lúc nào (trừ trận online).',
  'Vẽ hỏng cũng không sao — máy sẽ gợi ý hình gần giống nhất.',
  'Hai nút ➜ ở mép màn hình: nghiêng người rồi né sang bên. Né đúng lúc chiêu bay ra, đừng né sớm quá!',
]

/** Day number since the Unix epoch in local time, used to rotate the tip. */
export function dayNumber(date: Date): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000)
}

/** The tip for a given day; `offset` steps through the list ("Mẹo khác"). */
export function tipOfTheDay(day: number, offset = 0): string {
  const n = LOADING_TIPS.length
  return LOADING_TIPS[(((day + offset) % n) + n) % n]
}

// ── Loading progress ────────────────────────────────────────

export interface LoadingInput {
  /** The 3D scene's code has arrived. */
  codeReady: boolean
  /** The scene has drawn its first frame (the match clock is running). */
  sceneReady: boolean
  /** Ms since the battle screen opened. */
  elapsedMs: number
}

/** Each stage creeps towards its cap so the bar never looks frozen, but never claims to be done early. */
export const LOAD_STAGE_CAP = { code: 0.55, scene: 0.95 } as const
/** Time constant of the creep (ms): after this long a stage is ~63% of the way to its cap. */
export const LOAD_CREEP_MS = 2200
/** After this long the loading screen reassures the player (and offers a way out). */
export const LOAD_SLOW_MS = 9000

export function loadingProgress({ codeReady, sceneReady, elapsedMs }: LoadingInput): number {
  if (sceneReady) return 1
  const t = Math.max(0, elapsedMs)
  const creep = 1 - Math.exp(-t / LOAD_CREEP_MS)
  if (!codeReady) return 0.05 + (LOAD_STAGE_CAP.code - 0.05) * creep
  return LOAD_STAGE_CAP.code + (LOAD_STAGE_CAP.scene - LOAD_STAGE_CAP.code) * creep
}

export type LoadItemState = 'done' | 'active' | 'todo'

export interface LoadItem {
  id: 'code' | 'scene' | 'hand'
  label: string
  state: LoadItemState
}

/** The checklist under the bar. `hand` is null when the camera is not in use. */
export function loadingChecklist(input: { codeReady: boolean; sceneReady: boolean; hand: 'loading' | 'ready' | 'error' | null }): LoadItem[] {
  const items: LoadItem[] = [
    { id: 'code', label: 'Tải trận đấu', state: input.codeReady ? 'done' : 'active' },
    { id: 'scene', label: 'Dựng sân đấu 3D', state: input.sceneReady ? 'done' : input.codeReady ? 'active' : 'todo' },
  ]
  if (input.hand) {
    items.push({
      id: 'hand',
      label: input.hand === 'error' ? 'AI nhận tay lỗi — sẽ dùng cảm ứng' : 'Khởi động AI nhận diện tay',
      state: input.hand === 'loading' ? 'active' : 'done',
    })
  }
  return items
}

// ── Camera failures ─────────────────────────────────────────

export type CameraFailureKind = 'declined' | 'denied' | 'missing' | 'busy' | 'insecure' | 'unsupported' | 'unknown'

export interface CameraFailure {
  kind: CameraFailureKind
  title: string
  body: string
  /** What to do next, in order. */
  steps: string[]
}

/** Map a getUserMedia error name (DOMException.name) to what the player should do. */
export function classifyCameraError(name: string, ctx: { secure: boolean; hasMediaDevices: boolean }): CameraFailureKind {
  if (!ctx.secure) return 'insecure'
  if (!ctx.hasMediaDevices) return 'unsupported'
  switch (name) {
    case 'Declined':
      return 'declined'
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'missing'
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'busy'
    case 'TypeError':
      return 'unsupported'
    default:
      return 'unknown'
  }
}

export function cameraFailureInfo(kind: CameraFailureKind): CameraFailure {
  switch (kind) {
    case 'declined':
      return {
        kind,
        title: 'Đang chơi bằng cảm ứng',
        body: 'Bạn chọn không dùng camera — không sao cả, vẽ bằng ngón tay trên màn hình cũng vui y như vậy.',
        steps: ['Muốn thử vẽ trên không? Vào sảnh → Điều khiển → chọn Camera.'],
      }
    case 'denied':
      return {
        kind,
        title: 'Camera đang bị chặn',
        body: 'Trình duyệt chưa cho trang dùng camera nên trận này chuyển sang cảm ứng.',
        steps: [
          'Bấm biểu tượng 🔒 / “aA” cạnh thanh địa chỉ.',
          'Mở Quyền (Cài đặt trang web) → Camera → Cho phép.',
          'Tải lại trang rồi bấm VÀO TRẬN.',
        ],
      }
    case 'missing':
      return {
        kind,
        title: 'Không tìm thấy camera',
        body: 'Máy này không có camera dùng được (hoặc camera đã chọn bị rút ra).',
        steps: ['Cắm/bật camera rồi thử lại, hoặc ở sảnh bấm “Chọn camera”.', 'Tạm thời cứ chơi bằng cảm ứng nhé.'],
      }
    case 'busy':
      return {
        kind,
        title: 'Camera đang bận',
        body: 'Một ứng dụng hoặc tab khác đang dùng camera.',
        steps: ['Tắt app gọi video / tab đang mở camera.', 'Quay lại sảnh và bấm VÀO TRẬN lần nữa.'],
      }
    case 'insecure':
      return {
        kind,
        title: 'Cần kết nối an toàn (https)',
        body: 'Trình duyệt chỉ mở camera trên trang https.',
        steps: ['Mở game bằng đường dẫn bắt đầu bằng https://.'],
      }
    case 'unsupported':
      return {
        kind,
        title: 'Trình duyệt không hỗ trợ camera',
        body: 'Trình duyệt này (hoặc chế độ xem trong app) không cho web dùng camera.',
        steps: ['Mở bằng Chrome hoặc Safari mới nhất.', 'Tạm thời cứ chơi bằng cảm ứng nhé.'],
      }
    default:
      return {
        kind,
        title: 'Không mở được camera',
        body: 'Có lỗi lạ khi mở camera nên trận này dùng cảm ứng.',
        steps: ['Tải lại trang rồi thử lại.', 'Nếu vẫn lỗi, chơi bằng cảm ứng nhé.'],
      }
  }
}

// ── Hand tracking indicator ─────────────────────────────────

/** Hand gone this long (ms) before the "lost" hint shows — short dropouts don't nag. */
export const HAND_LOST_WARN_MS = 900

export type HandTrackState = 'off' | 'searching' | 'tracking' | 'lost'

/** `seenAt` is the last time a hand was in frame (null = never). */
export function handTrackState(input: { active: boolean; seenAt: number | null; now: number }): HandTrackState {
  if (!input.active) return 'off'
  if (input.seenAt === null) return 'searching'
  return input.now - input.seenAt > HAND_LOST_WARN_MS ? 'lost' : 'tracking'
}

// ── Tutorial presentation ───────────────────────────────────

export interface TutorialChip {
  id: TutorialStepId
  emoji: string
  label: string
  state: LoadItemState
}

const CHIP_LABEL: Record<TutorialStepId, string> = { draw: 'Vẽ', throw: 'Ném', shield: 'Đỡ', eat: 'Ăn', done: 'Xong' }

/** The four step chips (not the closing screen), marked done / current / to-do. */
export function tutorialChips(current: TutorialStepId): TutorialChip[] {
  const at = stepIndex(current)
  return TUTORIAL_STEPS.filter((s) => s.id !== 'done').map((s, i) => ({
    id: s.id,
    emoji: s.emoji,
    label: CHIP_LABEL[s.id],
    state: i < at ? 'done' : i === at ? 'active' : 'todo',
  }))
}

const PRAISE: Record<Exclude<TutorialStepId, 'done'>, string> = {
  draw: 'Vẽ chuẩn! Quả Cầu Lửa đã trong tay',
  throw: 'Trúng rồi! Ném đẹp lắm',
  shield: 'Đỡ gọn! Khiên chặn được đòn',
  eat: 'Ngon! Đã hồi máu',
}

export type TutorialFeedback = { kind: 'success'; text: string } | { kind: 'retry'; text: string }

/** What to flash when the tutorial moves from `prev` to `next` (null = nothing changed). */
export function tutorialFeedback(prev: TutorialStepId, next: TutorialStepId): TutorialFeedback | null {
  if (prev === next || prev === 'done') return null
  if (stepIndex(next) < stepIndex(prev)) return { kind: 'retry', text: 'Trượt mất rồi — vẽ quả cầu mới và thử lại nhé!' }
  return { kind: 'success', text: PRAISE[prev] }
}

/** A short "do this now" line under the step text, based on what you hold. */
export function tutorialNudge(step: TutorialStepId, holding: string | null, camera: boolean): string | null {
  switch (step) {
    case 'draw':
      return 'Vẽ theo nét mờ giữa màn hình, bắt đầu từ chấm trắng.'
    case 'throw':
      return holding === 'fireball' ? (camera ? 'Đang cầm 🔥 — vung tay thật nhanh!' : 'Đang cầm 🔥 — chạm, kéo vút lên rồi thả!') : null
    case 'shield':
      return holding === 'star-shield' ? (camera ? 'Khiên đã lên — giơ tay chắn quả cầu!' : 'Khiên đã lên — giữ ngón tay ở giữa để chắn!') : 'Vẽ tam giác theo nét mờ.'
    case 'eat':
      return holding === 'banh-mi' ? (camera ? 'Đưa tay xuống mép dưới để ăn.' : 'Giữ và kéo xuống vùng xanh ở dưới.') : 'Vẽ một nét sổ dọc từ trên xuống.'
    default:
      return null
  }
}

// ── "How to draw" ghost trace ───────────────────────────────

/** How long one pass of the ghost finger takes (ms). */
export const GHOST_TRACE_MS = 2200
/** In a normal match, show the ghost if you haven't drawn anything this long into the fight. */
export const FIRST_DRAW_HINT_DELAY_MS = 4000
/** localStorage key set once the player has cast a spell in a real match. */
export const FIRST_CAST_KEY = 'doodle-duel-first-cast-v1'

/** SVG path data for a glyph's points (unit box). */
export function glyphPathD(points: GlyphPoint[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' ')
}

/** Point a fraction `t` (0–1) of the way along the stroke, by length. */
export function pointAlong(points: GlyphPoint[], t: number): GlyphPoint {
  if (points.length === 0) return { x: 0.5, y: 0.5 }
  if (points.length === 1) return points[0]
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
    seg.push(d)
    total += d
  }
  let want = Math.max(0, Math.min(1, t)) * total
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const k = seg[i] === 0 ? 0 : Math.min(1, want / seg[i])
      return { x: points[i].x + (points[i + 1].x - points[i].x) * k, y: points[i].y + (points[i + 1].y - points[i].y) * k }
    }
    want -= seg[i]
  }
  return points[points.length - 1]
}

export interface DrawHintInput {
  tutorialStep: TutorialStepId | null
  /** The glyph the tutorial step wants (when not already held). */
  tutorialGlyph: GlyphId | null
  phase: GamePhase
  /** Player has a weapon in hand. */
  holding: boolean
  /** A stroke is in progress. */
  drawing: boolean
  /** Ms of fight so far. */
  fightMs: number
  /** Has ever cast in a real match. */
  castBefore: boolean
  /** Cast anything this match. */
  castThisMatch: boolean
  /** Glyph of the first ready card (normal match). */
  firstReadyGlyph: GlyphId | null
}

/** Which glyph to ghost-trace on screen, or null for none. */
export function drawHintGlyph(i: DrawHintInput): GlyphId | null {
  if (i.phase !== 'fight' || i.drawing || i.holding) return null
  if (i.tutorialStep) return i.tutorialGlyph
  if (i.castBefore || i.castThisMatch || i.fightMs < FIRST_DRAW_HINT_DELAY_MS) return null
  return i.firstReadyGlyph
}
