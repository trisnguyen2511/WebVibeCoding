'use client'
import { useCallback, useEffect, useState } from 'react'
import { PREFS_EVENT, SEASON_FX_KEY, readSeasonFx, writeSeasonFx } from '@/lib/app-prefs'

/**
 * Whether the holiday greeting and fireworks are wanted. True on the server and on first paint (the default);
 * the saved choice arrives right after mount and follows changes made in Settings, in this tab or another.
 */
export function useSeasonFx(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true)

  useEffect(() => {
    setOn(readSeasonFx())
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ seasonFx?: unknown }>).detail
      setOn(typeof detail?.seasonFx === 'boolean' ? detail.seasonFx : readSeasonFx())
    }
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === SEASON_FX_KEY) setOn(readSeasonFx()) }
    window.addEventListener(PREFS_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(PREFS_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const set = useCallback((next: boolean) => { setOn(next); writeSeasonFx(next) }, [])
  return [on, set]
}
