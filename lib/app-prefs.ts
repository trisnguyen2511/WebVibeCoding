// App-wide choices kept in this browser. Read defensively: storage can be blocked or hold anything.

export const SHOW_VERSION_KEY = 'wv-show-version'
/** Fired in this tab when a preference changes; other tabs hear the browser's own `storage` event. */
export const PREFS_EVENT = 'wv-prefs-changed'

/** Version number, "Có gì mới" and everything else about releases: hidden unless switched on in Settings. */
export function readShowVersion(): boolean {
  try { return localStorage.getItem(SHOW_VERSION_KEY) === 'on' } catch { return false }
}

export function writeShowVersion(on: boolean): void {
  try {
    if (on) localStorage.setItem(SHOW_VERSION_KEY, 'on')
    else localStorage.removeItem(SHOW_VERSION_KEY)
  } catch { /* storage blocked: the choice lasts for this page only */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { showVersion: on } }))
}

export const SEASON_FX_KEY = 'wv-season-fx'
/** Which celebration's fireworks this device has already seen (`ny-2027`, `tet-2027`). */
export const SEASON_SEEN_KEY = 'wv-season-seen'

/** New Year greeting and fireworks on the home page: on unless switched off in Settings. */
export function readSeasonFx(): boolean {
  try { return localStorage.getItem(SEASON_FX_KEY) !== 'off' } catch { return true }
}

export function writeSeasonFx(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SEASON_FX_KEY)
    else localStorage.setItem(SEASON_FX_KEY, 'off')
  } catch { /* storage blocked: the choice lasts for this page only */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { seasonFx: on } }))
}

export function readSeasonSeen(): string {
  try { return localStorage.getItem(SEASON_SEEN_KEY) ?? '' } catch { return '' }
}

export function writeSeasonSeen(id: string): void {
  try { localStorage.setItem(SEASON_SEEN_KEY, id) } catch { /* storage blocked: it plays again next visit */ }
}

/** "Góc Tết" on the home page was closed for this Tết — holds the lunar year, so it comes back next season. */
export const TET_CORNER_HIDDEN_KEY = 'wv-tet-corner-hidden'

export function readTetCornerHidden(): number | null {
  try {
    const raw = localStorage.getItem(TET_CORNER_HIDDEN_KEY)
    const year = Number(raw)
    return raw !== null && /^\d{4}$/.test(raw) && Number.isInteger(year) ? year : null
  } catch { return null }
}

export function writeTetCornerHidden(year: number): void {
  try { localStorage.setItem(TET_CORNER_HIDDEN_KEY, String(year)) } catch { /* storage blocked: it is back on the next visit */ }
}
