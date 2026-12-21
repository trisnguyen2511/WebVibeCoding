// Lobby navigation: the sticky "jump to section" bar and the remembered
// open/closed state of the long lobby lists. Pure data — no DOM here.

export type LobbySectionId = 'play' | 'quests' | 'bosses' | 'gloves' | 'arenas' | 'codex' | 'achievements' | 'settings'

export interface LobbySection {
  id: LobbySectionId
  /** DOM id of the anchor element. */
  anchor: string
  emoji: string
  label: string
}

/** Chips in the jump bar, in the order the player reads them. */
export const LOBBY_SECTIONS: LobbySection[] = [
  { id: 'play', anchor: 'dd-play', emoji: '⚔️', label: 'Chơi ngay' },
  { id: 'quests', anchor: 'dd-quests', emoji: '📜', label: 'Nhiệm vụ' },
  { id: 'bosses', anchor: 'dd-bosses', emoji: '👑', label: 'Trùm' },
  { id: 'gloves', anchor: 'dd-gloves', emoji: '🧤', label: 'Găng' },
  { id: 'arenas', anchor: 'dd-arenas', emoji: '🏙️', label: 'Sân' },
  { id: 'codex', anchor: 'dd-codex', emoji: '📖', label: 'Kho đồ' },
  { id: 'achievements', anchor: 'dd-achievements', emoji: '🏆', label: 'Thành tựu' },
  { id: 'settings', anchor: 'dd-settings', emoji: '⚙️', label: 'Cài đặt' },
]

export const sectionAnchor = (id: LobbySectionId): string => LOBBY_SECTIONS.find((s) => s.id === id)?.anchor ?? `dd-${id}`

export interface SectionBox {
  id: LobbySectionId
  /** Top / bottom relative to the viewport (getBoundingClientRect). */
  top: number
  bottom: number
}

/**
 * Which chip to highlight: the innermost section that spans the reading line
 * (`line` px from the top of the viewport). Nested sections (Trùm inside Chơi
 * ngay) win over their parent. If no section spans the line, the last one that
 * has already scrolled past it; before the first one, nothing. Pass `end` when
 * the page is scrolled to the bottom.
 */
export function activeSection(boxes: SectionBox[], line: number, end?: { viewportH: number }): LobbySectionId | null {
  let best: SectionBox | null = null
  // Scrolled to the very bottom: the last sections can never reach the reading
  // line, so light the lowest one that is on screen instead.
  if (end) {
    for (const b of boxes) {
      if (b.top < end.viewportH && b.bottom > 0 && (!best || b.top > best.top)) best = b
    }
    if (best) return best.id
  }
  for (const b of boxes) {
    if (b.top <= line && b.bottom > line && (!best || b.top > best.top)) best = b
  }
  if (best) return best.id
  for (const b of boxes) {
    if (b.top <= line && (!best || b.top > best.top)) best = b
  }
  return best ? best.id : null
}

// ── Collapsible lists ──

/**
 * Folded lobby parts. The lobby keeps only the main choices open (tutorial / Luyện Vẽ, opponent,
 * controls, glove, arena); everything else sits below them, folded:
 * audio = Âm thanh & trong trận settings, event = the seasonal event, daily = streak + quests,
 * bosses = Đấu Trùm, modes = challenges & other modes (+ rank), howto = Cách chơi.
 */
export type CollapsibleId = 'gloves' | 'arenas' | 'codex' | 'fusions' | 'achievements' | 'audio' | 'event' | 'daily' | 'bosses' | 'modes' | 'howto'

export const COLLAPSIBLE_IDS: CollapsibleId[] = ['gloves', 'arenas', 'codex', 'fusions', 'achievements', 'audio', 'event', 'daily', 'bosses', 'modes', 'howto']

export const COLLAPSE_KEY = 'doodle-duel-lobby-open-v1'

export type OpenState = Record<CollapsibleId, boolean>

/** Long lists start closed so the lobby fits on a phone; the player's choice is remembered. */
export const DEFAULT_OPEN: OpenState = {
  gloves: false,
  arenas: false,
  codex: false,
  fusions: false,
  achievements: false,
  audio: false,
  event: false,
  daily: false,
  bosses: false,
  modes: false,
  howto: false,
}

/** Reads the saved open/closed state; anything missing or malformed falls back to the default. */
export function parseOpenState(raw: string | null): OpenState {
  const out: OpenState = { ...DEFAULT_OPEN }
  if (!raw) return out
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return out
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out
  const rec = data as Record<string, unknown>
  for (const id of COLLAPSIBLE_IDS) {
    if (typeof rec[id] === 'boolean') out[id] = rec[id] as boolean
  }
  return out
}

/** The list a jump-bar chip should open when tapped (null = nothing to open). */
export function collapsibleFor(id: LobbySectionId): CollapsibleId | null {
  if (id === 'bosses') return 'bosses'
  if (id === 'quests') return 'daily'
  return id === 'gloves' || id === 'arenas' || id === 'codex' || id === 'achievements' ? id : null
}

// ── First screen ──

/**
 * Someone who has finished the tutorial or played a match already knows the
 * pitch: the lobby shows a slim title bar instead of the full intro.
 */
export function isReturningPlayer(matches: number, tutorialDone: boolean): boolean {
  return tutorialDone || matches > 0
}

/** Win rate for the slim title bar, e.g. "60%" — "—" before the first match. */
export function winRateLabel(wins: number, matches: number): string {
  if (!(matches > 0)) return '—'
  const rate = Math.round((Math.min(Math.max(wins, 0), matches) / matches) * 100)
  return `${rate}%`
}

// ── Jump bar edge fades ──

/** Which edges of a sideways-scrolling strip still hide chips (a fade is drawn there). */
export function edgeFades(scrollLeft: number, scrollWidth: number, clientWidth: number): { left: boolean; right: boolean } {
  const slack = 4
  return { left: scrollLeft > slack, right: scrollLeft + clientWidth < scrollWidth - slack }
}

// ── Start bar ──

/** What the big start button will launch — same precedence as the button itself. */
export type PlayKind = 'boss' | 'daily' | 'drill-aim' | 'drill-shield' | 'rush' | 'tower' | 'online' | 'duel'

export interface PlayFlags {
  online: boolean
  boss: boolean
  daily: boolean
  drill: 'aim' | 'shield' | false
  rush: boolean
  tower: boolean
}

export function playKind(f: PlayFlags): PlayKind {
  if (f.boss && !f.online) return 'boss'
  if (f.daily) return 'daily'
  if (f.drill && !f.online) return f.drill === 'aim' ? 'drill-aim' : 'drill-shield'
  if (f.rush && !f.online) return 'rush'
  if (f.tower && !f.online) return 'tower'
  if (f.online) return 'online'
  return 'duel'
}

const PLAY_CHIP: Record<Exclude<PlayKind, 'duel'>, string> = {
  boss: '👑 Đấu trùm',
  daily: '📅 Thử thách',
  'drill-aim': '🎯 Bắn bia',
  'drill-shield': '🛡️ Đỡ đòn',
  rush: '👑 Đại chiến',
  tower: '🗼 Leo tháp',
  online: '👥 Bạn bè',
}

/** Short label of the "what am I playing" chip above the start button. */
export function playChipLabel(kind: PlayKind, duel: { avatar: string; label: string }): string {
  return kind === 'duel' ? `${duel.avatar} ${duel.label}` : PLAY_CHIP[kind]
}
