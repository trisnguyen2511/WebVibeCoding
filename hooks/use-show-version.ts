'use client'
import { useCallback, useEffect, useState } from 'react'
import { PREFS_EVENT, SHOW_VERSION_KEY, readShowVersion, writeShowVersion } from '@/lib/app-prefs'

/**
 * Whether version details are shown. False on the server and on first paint, so pages built ahead of time
 * match the default; the saved choice arrives right after mount and follows changes made in Settings,
 * in this tab or another.
 */
export function useShowVersion(): [boolean, (on: boolean) => void] {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    setShown(readShowVersion())
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ showVersion?: unknown }>).detail
      setShown(typeof detail?.showVersion === 'boolean' ? detail.showVersion : readShowVersion())
    }
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === SHOW_VERSION_KEY) setShown(readShowVersion()) }
    window.addEventListener(PREFS_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(PREFS_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const set = useCallback((on: boolean) => { setShown(on); writeShowVersion(on) }, [])
  return [shown, set]
}
