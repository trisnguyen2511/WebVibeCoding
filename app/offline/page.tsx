import { OfflineRetry } from '@/components/offline-retry'
import { STATUS_SECONDARY, StatusPage } from '@/components/status-page'
import { NESTED_ITEMS, TOOL_ITEMS } from '@/lib/tool-search'
import offlinePages from '@/worker/offline-pages.json'

export const metadata = { title: 'Đang mất mạng · WebVibe Tools' }

const READY = [...TOOL_ITEMS, ...NESTED_ITEMS].filter((t) => offlinePages.includes(t.href))

/**
 * Shown by the service worker in place of any page it cannot load. Links are plain <a>: this page sits under
 * another page's address, which client-side navigation cannot recover from offline.
 */
export default function OfflinePage() {
  return (
    <StatusPage code="Offline" title="Đang mất mạng" actions={<><OfflineRetry /><a href="/" className={STATUS_SECONDARY}>Về trang chủ</a></>}>
      <p>Trang này cần mạng. Có mạng lại thì trang tự tải. Các tool dưới đây vẫn dùng được ngay:</p>
      <ul className="mt-4 grid grid-cols-2 gap-1">
        {READY.map((t) => (
          <li key={t.key}>
            <a href={t.href} className="-ml-2 flex min-h-[44px] items-center gap-2.5 rounded-lg px-2 text-sm text-fg transition-colors hover:bg-overlay/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70">
              <span aria-hidden className="w-6 text-center">{t.icon}</span>{t.name}
            </a>
          </li>
        ))}
      </ul>
    </StatusPage>
  )
}
