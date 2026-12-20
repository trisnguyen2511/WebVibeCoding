// DOM helpers behind <Sheet>: which elements Tab can reach, where Tab wraps to,
// which modal is on top, and a counted body scroll lock so stacked sheets give the
// page its scroll back only when the last one closes. No React here (unit-tested).

/** Everything that can take keyboard focus (filtered further by `tabbables`). */
export const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]',
].join(',')

/** Tab-reachable elements inside `root`, in DOM order (skips tabindex<0, hidden, inert and aria-hidden subtrees). */
export function tabbables(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    const ti = el.getAttribute('tabindex')
    if (ti !== null && Number(ti) < 0) return false
    if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false
    if (el.closest('fieldset[disabled]')) return false
    return true
  })
}

/**
 * Where a Tab press inside a focus trap should land: the index to focus, or null
 * to let the browser move normally. `current` is -1 when focus is outside the trap.
 */
export function trapTarget(count: number, current: number, back: boolean): number | null {
  if (count <= 0) return null
  if (current < 0) return back ? count - 1 : 0
  if (back && current === 0) return count - 1
  if (!back && current === count - 1) return 0
  return null
}

/** True when `el` is the last-opened modal (portals append to <body>, so the last one is on top). */
export function isTopModal(el: Element, doc: Document = document): boolean {
  const all = doc.querySelectorAll('[aria-modal="true"]')
  return all.length > 0 && all[all.length - 1] === el
}

let locks = 0
let savedOverflow = ''

/** Lock page scroll behind a sheet; returns the unlock (idempotent). Nested locks are counted. */
export function lockBodyScroll(doc: Document = document): () => void {
  if (locks === 0) {
    savedOverflow = doc.body.style.overflow
    doc.body.style.overflow = 'hidden'
  }
  locks++
  let done = false
  return () => {
    if (done) return
    done = true
    locks = Math.max(0, locks - 1)
    if (locks === 0) doc.body.style.overflow = savedOverflow
  }
}

/** Swipe-down-to-close decision for the drag handle: far enough, or a quick flick. */
export const SWIPE_CLOSE_PX = 96
export const SWIPE_FLICK_PX = 40
export const SWIPE_FLICK_PX_PER_MS = 0.6

export function shouldSwipeClose(dy: number, ms: number): boolean {
  if (dy >= SWIPE_CLOSE_PX) return true
  return dy >= SWIPE_FLICK_PX && ms > 0 && dy / ms >= SWIPE_FLICK_PX_PER_MS
}
