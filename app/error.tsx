'use client'
import Link from 'next/link'
import { useEffect } from 'react'
import { STATUS_PRIMARY, STATUS_SECONDARY, StatusPage } from '@/components/status-page'
import { useShowVersion } from '@/hooks/use-show-version'
import { APP_VERSION } from '@/lib/app-changelog'

// Any tool that throws while rendering lands here instead of on Next's blank
// "Application error" screen — the rest of the app stays usable.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  // The version is shown only to people who asked to see versions (Cài đặt → Hiện thông tin phiên bản).
  const [showVersion] = useShowVersion()

  return (
    <StatusPage
      code="Lỗi"
      title="Trang này vừa bị lỗi"
      actions={
        <>
          <button type="button" onClick={reset} className={STATUS_PRIMARY}>Thử lại</button>
          <Link href="/" className={STATUS_SECONDARY}>Về trang chủ</Link>
          <Link href="/settings" className={STATUS_SECONDARY}>Xoá cache tool</Link>
        </>
      }
    >
      <p>Dữ liệu đã lưu của bạn vẫn còn nguyên. Nếu thử lại vẫn lỗi, hãy xoá cache của tool đó trong Cài đặt.</p>
      <p className="mt-4 break-words rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-fg/60">
        {(error.message || 'Không rõ nguyên nhân').slice(0, 200)}{showVersion && <> · v{APP_VERSION}</>}
      </p>
    </StatusPage>
  )
}
