'use client'
import { useEffect, useRef } from 'react'
import { dayOf } from '@/lib/games/ar/daily'

/** Calls `f` once when another day has begun while the page lay open: on coming back to it, or out of a game (`idle`). */
export function useNewDay(idle: boolean, f: () => void) {
  const day = useRef(dayOf())
  const then = useRef(f)
  then.current = f
  useEffect(() => {
    if (!idle) return
    const look = () => {
      if (dayOf() === day.current) return
      day.current = dayOf()
      then.current()
    }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [idle])
}
