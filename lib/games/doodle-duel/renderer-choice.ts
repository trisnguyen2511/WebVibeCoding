// Which 3D renderer draws the duel: the PlayCanvas one ("Đồ hoạ: Mới", default)
// or the older three.js scene ("Cũ"), kept as a fallback. Pure helpers — the
// battle screen reads the saved choice, the URL and whether WebGL worked.

/** Saved in the lobby settings JSON (see quick-settings.ts) as `graphics`. */
export type GraphicsChoice = 'new' | 'old'

export type RendererId = 'pc' | 'three'

export const GRAPHICS_OPTIONS: { id: GraphicsChoice; label: string; hint: string }[] = [
  { id: 'new', label: 'Mới', hint: 'Ánh sáng thật, bóng đổ' },
  { id: 'old', label: 'Cũ', hint: 'Nhẹ hơn cho máy yếu' },
]

export const DEFAULT_GRAPHICS: GraphicsChoice = 'new'

export function parseGraphics(v: unknown): GraphicsChoice {
  return v === 'old' ? 'old' : DEFAULT_GRAPHICS
}

/** The `graphics` field of the saved lobby settings (missing / broken JSON → the default). */
export function storedGraphics(raw: string | null): GraphicsChoice {
  if (!raw) return DEFAULT_GRAPHICS
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parseGraphics((parsed as Record<string, unknown>).graphics)
  } catch {
    /* broken save */
  }
  return DEFAULT_GRAPHICS
}

/** `?gfx=three` / `?gfx=old` forces the old renderer, `?gfx=pc` / `?gfx=new` the new one (testing). */
export function graphicsFromQuery(search: string): GraphicsChoice | null {
  const m = /[?&]gfx=([a-z]+)/i.exec(search)
  if (!m) return null
  const v = m[1].toLowerCase()
  if (v === 'three' || v === 'old') return 'old'
  if (v === 'pc' || v === 'new') return 'new'
  return null
}

export interface RendererInput {
  /** The player's saved choice. */
  choice: GraphicsChoice
  /** `location.search`. */
  search: string
  /** PlayCanvas could not start (no WebGL device) in this session. */
  pcFailed: boolean
}

/** URL beats the setting; a failed PlayCanvas start always falls back to three.js. */
export function chooseRenderer({ choice, search, pcFailed }: RendererInput): RendererId {
  if (pcFailed) return 'three'
  const forced = graphicsFromQuery(search)
  return (forced ?? choice) === 'old' ? 'three' : 'pc'
}
