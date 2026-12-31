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
