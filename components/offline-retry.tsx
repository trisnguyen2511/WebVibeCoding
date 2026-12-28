'use client'
import { useEffect } from 'react'
import { STATUS_PRIMARY } from '@/components/status-page'

/** The offline page is served under the address that failed, so reloading retries the real page. */
export function OfflineRetry() {
  useEffect(() => {
    const retry = () => window.location.reload()
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [])
  return <button type="button" onClick={() => window.location.reload()} className={STATUS_PRIMARY}>Thử lại</button>
}
