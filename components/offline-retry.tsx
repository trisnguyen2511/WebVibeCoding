'use client'
import { useEffect } from 'react'
import { STATUS_PRIMARY } from '@/components/status-page'

/** The offline page is served under the address that failed, so reloading retries the real page. */
export function OfflineRetry() {
  useEffect(() => {
    // "online" only means some network appeared, and it can misfire: reload once the server really answers,
    // or it would cut off a link the visitor just tapped.
    const retry = () => {
      fetch('/api/version', { cache: 'no-store' })
        .then((res) => { if (res.ok) window.location.reload() })
        .catch(() => undefined)
    }
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [])
  return <button type="button" onClick={() => window.location.reload()} className={STATUS_PRIMARY}>Thử lại</button>
}
