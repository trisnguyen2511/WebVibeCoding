'use client'
// Hooks that wire the lobby's UI cues (lib/games/doodle-duel/ui-sfx.ts) to the page:
// one delegated listener for every tap inside a `[data-ui-sfx]` area, plus an
// open / close whoosh for bottom sheets. Nothing plays without a real press.
import { useEffect } from 'react'
import { UI_TAP_SLOP_PX, markUiGesture, playLobbyCue, tapCueFor } from '@/lib/games/doodle-duel/ui-sfx'

/** Marks an area whose taps play lobby cues (spread onto the element). */
export const UI_SFX_AREA = { 'data-ui-sfx': '' } as const

const inArea = (t: EventTarget | null): t is Element => t instanceof Element && t.closest('[data-ui-sfx]') !== null

/**
 * Install once on the lobby page. Clicks are classified in the capture phase
 * (before React flips a switch) and played a tick later, so a sheet that opens
 * or closes on the same tap gets to play its own cue first and the tick is dropped.
 */
export function useLobbySfx() {
  useEffect(() => {
    let down: { el: Element; x: number; y: number } | null = null
    const timers = new Set<number>()

    const onDown = (e: PointerEvent) => {
      if (!e.isTrusted) return
      markUiGesture()
      down = inArea(e.target) ? { el: e.target, x: e.clientX, y: e.clientY } : null
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.isTrusted && !e.repeat) markUiGesture()
    }
    // Native-disabled buttons never get a click, so their "bonk" comes from the pointer.
    const onUp = (e: PointerEvent) => {
      const d = down
      down = null
      if (!d || !e.isTrusted || !inArea(e.target)) return
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > UI_TAP_SLOP_PX) return
      const btn = d.el.closest('button')
      if (btn?.disabled && btn.contains(e.target)) playLobbyCue('error')
    }
    const onClick = (e: MouseEvent) => {
      if (!e.isTrusted || !inArea(e.target)) return
      const cue = tapCueFor(e.target)
      if (!cue) return
      const id = window.setTimeout(() => {
        timers.delete(id)
        playLobbyCue(cue)
      }, 0)
      timers.add(id)
    }

    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('pointerup', onUp, true)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('pointerup', onUp, true)
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('click', onClick, true)
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [])
}

/** A bottom sheet's whoosh: up when it mounts, down when it goes (only right after a real press). */
export function useSheetSfx() {
  useEffect(() => {
    playLobbyCue('open')
    return () => {
      playLobbyCue('close')
    }
  }, [])
}
