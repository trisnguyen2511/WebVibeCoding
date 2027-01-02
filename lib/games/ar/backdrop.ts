// What lies behind an AR game: the room as the camera sees it, or a night sky in its place. One choice for every game,
// kept on this phone.

export type Backdrop = 'phong' | 'dem'
const KEY = 'wv-ar-nen'
const ears = new Set<() => void>()
let now: Backdrop | null = null

function kept(): Backdrop {
  try { return localStorage.getItem(KEY) === 'dem' ? 'dem' : 'phong' } catch { return 'phong' }
}
export const backdrop = (): Backdrop => (now ??= kept())
export function setBackdrop(to: Backdrop) {
  now = to
  try { localStorage.setItem(KEY, to) } catch { /* Private browsing: then only for now. */ }
  ears.forEach((tell) => tell())
}
export function onBackdrop(tell: () => void) {
  ears.add(tell)
  return () => { ears.delete(tell) }
}
/** As if the page had just been opened. */
export const forgetBackdrop = () => { now = null }
