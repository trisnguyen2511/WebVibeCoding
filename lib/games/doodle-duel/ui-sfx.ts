// Lobby micro-interactions: which UI cue a tap plays, a gate so one tap never
// sounds twice, and a "was this a real tap?" check so nothing plays on page load.
// The classifier and the gate are pure; `playLobbyCue` at the bottom is the only
// part that makes sound (via sfx.ts, which already respects mute + volume) or buzzes.

import { HAPTIC_PRIORITY, vibrate } from './haptics'
import { playSound } from './sfx'
import { LOBBY_CUES, LobbyCue } from './weapon-fx'

export type { LobbyCue }

/** Higher wins when two cues land on the same tap (a sheet's "open" beats the button's tick). */
export const LOBBY_CUE_PRIORITY: Record<LobbyCue, number> = {
  tick: 1,
  toggleOn: 2,
  toggleOff: 2,
  error: 2,
  open: 3,
  close: 3,
  equip: 4,
  claim: 4,
}

/** A short buzz on the taps that matter (ms, ≤ 10 so it stays a tick); plain ticks stay silent. */
export const LOBBY_CUE_HAPTIC: Record<LobbyCue, number | null> = {
  tick: null,
  toggleOn: 8,
  toggleOff: 8,
  error: 10,
  open: 6,
  close: null,
  equip: 10,
  claim: 10,
}

/** Cues closer than this belong to one tap: only a more important one still plays. */
export const UI_CUE_GAP_MS = 90
/** A cue only plays this soon after a real pointer / key press (so never on load). */
export const UI_GESTURE_WINDOW_MS = 1000
/** A press that moved more than this was a scroll, not a tap (for the disabled "bonk"). */
export const UI_TAP_SLOP_PX = 12

export const LOBBY_CUE_IDS = Object.keys(LOBBY_CUES) as LobbyCue[]

export function isLobbyCue(v: string | null | undefined): v is LobbyCue {
  return typeof v === 'string' && v in LOBBY_CUES
}

/** What counts as tappable for a cue. Range sliders / text inputs are left alone. */
export const TAPPABLE = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="checkbox"], summary, [data-sfx]'

/**
 * The cue a tap on `target` plays, read *before* the click is handled.
 * - `data-sfx="none"` on the control (or an ancestor) silences it; `data-sfx="<cue>"` picks one.
 * - Disabled controls bonk; switches go up / down by their current state; anything else ticks.
 */
export function tapCueFor(target: Element | null): LobbyCue | null {
  const el = target?.closest(TAPPABLE)
  if (!el) return null
  const tag = el.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return null
  const disabled = el.getAttribute('aria-disabled') === 'true' || (el as HTMLButtonElement).disabled === true
  if (disabled) return 'error'
  const marked = el.closest('[data-sfx]')?.getAttribute('data-sfx')
  if (marked === 'none') return null
  if (isLobbyCue(marked)) return marked
  if (el.getAttribute('role') === 'switch' || el.hasAttribute('aria-checked')) {
    // Read before the click flips it: off → on plays the rising blip.
    return el.getAttribute('aria-checked') === 'true' ? 'toggleOff' : 'toggleOn'
  }
  return 'tick'
}

export interface UiCueGate {
  lastAt: number
  lastPriority: number
}

export function newUiCueGate(): UiCueGate {
  return { lastAt: -1e9, lastPriority: 0 }
}

/** Within one tap only a more important cue gets through; after the gap anything does. */
export function uiCueAllowed(gate: UiCueGate, now: number, cue: LobbyCue, gapMs = UI_CUE_GAP_MS): boolean {
  if (now - gate.lastAt < gapMs) return LOBBY_CUE_PRIORITY[cue] > gate.lastPriority
  return true
}

export function recordUiCue(gate: UiCueGate, now: number, cue: LobbyCue): UiCueGate {
  return { lastAt: now, lastPriority: LOBBY_CUE_PRIORITY[cue] }
}

/** Was there a real press recently enough for a cue to be its answer? */
export function gestureRecent(lastGestureAt: number, now: number, windowMs = UI_GESTURE_WINDOW_MS): boolean {
  return now >= lastGestureAt && now - lastGestureAt <= windowMs
}

// ── runtime (browser only) ─────────────────────────────────────

let gate = newUiCueGate()
let lastGestureAt = -1e9

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

/** Called on every trusted pointerdown / keydown in the lobby. */
export function markUiGesture(now: number = clock()) {
  lastGestureAt = now
}

/**
 * Play a lobby cue (+ its tiny buzz if Rung is on). Skips when there was no real
 * press just now, or a more important cue already answered this tap.
 * Muted / volume are handled by playSound itself.
 */
export function playLobbyCue(cue: LobbyCue, now: number = clock()): boolean {
  if (!gestureRecent(lastGestureAt, now) || !uiCueAllowed(gate, now, cue)) return false
  gate = recordUiCue(gate, now, cue)
  playSound(LOBBY_CUES[cue], { jitter: cue === 'tick', duck: false })
  const buzz = LOBBY_CUE_HAPTIC[cue]
  if (buzz !== null) vibrate(buzz, HAPTIC_PRIORITY.tick)
  return true
}

/** Test hook: forget the gate and the last press. */
export function resetUiSfx() {
  gate = newUiCueGate()
  lastGestureAt = -1e9
}
