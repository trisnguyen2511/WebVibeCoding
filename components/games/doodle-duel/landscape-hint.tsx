'use client'
// A small, dismissible tip in the lobby: the duel can be played with the phone
// held sideways for a wider view. Only on a touch phone held upright; once
// closed it never comes back. Orientation is never locked.

import { useCallback, useEffect, useState } from 'react'
import { LANDSCAPE_HINT_KEY, shouldShowLandscapeHint } from '@/lib/games/doodle-duel/orientation'
import { FOCUS, TAP } from './ui'

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(LANDSCAPE_HINT_KEY) === '1'
  } catch {
    return false
  }
}

export function LandscapeHint() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)')
    const check = () =>
      setShow(shouldShowLandscapeHint({ coarsePointer: coarse.matches, width: window.innerWidth, height: window.innerHeight, dismissed: readDismissed() }))
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  const dismiss = useCallback(() => {
    setShow(false)
    try {
      window.localStorage.setItem(LANDSCAPE_HINT_KEY, '1')
    } catch {
      /* storage off: hidden for this visit */
    }
  }, [])

  if (!show) return null
  return (
    <div role="note" className="flex items-center gap-2 rounded-xl border border-border bg-surface py-1 pl-3 pr-1 text-xs text-muted">
      <span aria-hidden className="text-base">
        📱↻
      </span>
      <p className="min-w-0 flex-1 leading-snug">
        <span className="font-semibold text-fg">Xoay ngang điện thoại</span> để nhìn sân đấu rộng hơn — dọc hay ngang đều chơi được.
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Ẩn gợi ý xoay ngang"
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm text-muted transition hover:text-fg ${FOCUS} ${TAP}`}
      >
        ✕
      </button>
    </div>
  )
}
