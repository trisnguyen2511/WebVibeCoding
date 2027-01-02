import { useEffect, useRef } from 'react'

/** Keeps the screen on while `active`. Browsers drop the lock when the page is hidden, so it is asked for again on return.
 *  `tell` hears whether it worked: old browsers cannot, and a phone that saves its battery may refuse. */
export function useWakeLock(active: boolean, tell?: (on: boolean) => void) {
  const told = useRef(tell)
  told.current = tell
  useEffect(() => {
    if (!active) return
    if (!('wakeLock' in navigator)) { told.current?.(false); return }
    let lock: WakeLockSentinel | null = null
    let ended = false
    let held = false
    const ask = () => {
      if (held || document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((l) => {
        if (ended) { void l.release().catch(() => {}); return }
        lock = l
        held = true
        told.current?.(true)
        // Going to another app lets go of it too, and that is put right on return.
        l.addEventListener('release', () => {
          held = false
          if (!ended && document.visibilityState === 'visible') told.current?.(false)
        })
      }).catch(() => { if (!ended) told.current?.(false) })
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    // Some browsers only say yes to somebody who has touched the page.
    document.addEventListener('click', ask)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', ask)
      document.removeEventListener('click', ask)
      void lock?.release().catch(() => {})
    }
  }, [active])
}
