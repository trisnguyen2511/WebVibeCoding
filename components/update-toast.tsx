'use client'
import { useEffect, useRef, useState } from 'react'
import { useShowVersion } from '@/hooks/use-show-version'
import { APP_VERSION, compareVersions } from '@/lib/app-changelog'

const CHECK_EVERY_MS = 10 * 60 * 1000
const DISMISSED_KEY = 'wv-update-dismissed'

/**
 * "Có bản mới" — for the app left open (installed PWA, forgotten tab) while a
 * new version ships. Checks when the user comes back to it, never reloads by
 * itself, and stays quiet about a version already dismissed in this tab.
 */
export function UpdateToast() {
  const [latest, setLatest] = useState<string | null>(null)
  // The nudge to reload stays either way; the number is shown only to people who asked to see versions.
  const [showVersion] = useShowVersion()
  const lastCheck = useRef(Date.now())

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastCheck.current < CHECK_EVERY_MS) return
      lastCheck.current = Date.now()
      try {
        const res = await fetch('/api/version', { cache: 'no-store' })
        const { result } = (await res.json()) as { result?: unknown }
        if (typeof result !== 'string' || compareVersions(result, APP_VERSION) <= 0) return
        if (sessionStorage.getItem(DISMISSED_KEY) !== result) setLatest(result)
      } catch { /* offline — try again next time */ }
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])

  if (!latest) return null

  const dismiss = () => {
    try { sessionStorage.setItem(DISMISSED_KEY, latest) } catch { /* storage blocked */ }
    setLatest(null)
  }

  return (
    // Top, not bottom: the bottom edge belongs to chat inputs and game controls.
    <div role="status" className="fixed inset-x-3 top-16 z-40 mx-auto flex max-w-sm items-center gap-2 rounded-xl border border-accent/40 bg-surface p-2 pl-4 shadow-xl shadow-black/30 motion-safe:animate-panel-in">
      <p className="min-w-0 flex-1 text-sm text-fg">
        Có bản mới{showVersion && <> <span className="font-mono text-accent-soft">v{latest}</span></>}
      </p>
      <button type="button" onClick={() => window.location.reload()} className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-semibold text-white transition-colors hover:bg-accent/85">
        Tải lại
      </button>
      <button type="button" onClick={dismiss} aria-label="Để sau" className="h-10 w-10 rounded-lg text-xs text-fg/60 transition-colors hover:text-fg">
        ✕
      </button>
    </div>
  )
}
