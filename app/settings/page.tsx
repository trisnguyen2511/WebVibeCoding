'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { Settings as SettingsIcon, Moon, Sun, Monitor, Trash2 } from 'lucide-react'
import { CLEARABLE_CACHES, clearToolCache } from '@/lib/clear-cache-registry'
import { APP_VERSION, RELEASES, formatReleaseDate } from '@/lib/app-changelog'
import { BackupSection } from '@/components/backup-section'
import { useBackNavigation } from '@/hooks/use-back-navigation'
import { useShowVersion } from '@/hooks/use-show-version'
import { useSeasonFx } from '@/hooks/use-season-fx'

// App-wide settings — deliberately its own page (not a tool, doesn't use
// ToolShell) so it isn't tracked as "last tool visited" and so more setting
// sections can be added here later without redesigning the entry point.
export default function SettingsPage() {
  const { theme, setTheme } = useTheme()
  const { goBack } = useBackNavigation()
  const [mounted, setMounted] = useState(false)
  const [clearedSlug, setClearedSlug] = useState<string | null>(null)
  const [showVersion, setShowVersion] = useShowVersion()
  const [seasonFx, setSeasonFx] = useSeasonFx()
  useEffect(() => setMounted(true), [])

  function handleClearCache(slug: string, label: string) {
    if (!window.confirm(`Xoá dữ liệu local của "${label}"? Không thể hoàn tác.`)) return
    clearToolCache(slug)
    setClearedSlug(slug)
    setTimeout(() => setClearedSlug((s) => (s === slug ? null : s)), 2000)
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
          <Link
            href="/"
            onClick={(e) => { e.preventDefault(); goBack('/') }}
            aria-label="Back"
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-fg/70 transition-all hover:border-accent/50 hover:text-fg"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M19 12H5M12 5l-7 7 7 7" />
            </svg>
            <span className="hidden sm:inline">Back</span>
          </Link>

          <div className="h-4 w-px shrink-0 bg-border" />

          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-fg/70">
              <SettingsIcon size={15} />
            </span>
            <h1 className="font-display text-sm font-semibold leading-tight text-fg">Cài đặt</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="font-display text-sm font-semibold text-fg">Giao diện</h2>
          <p className="mt-0.5 text-xs text-fg/70">Chọn giao diện sáng, tối, hoặc theo hệ thống cho toàn bộ app</p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <button
              onClick={() => setTheme('system')}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-all ${
                mounted && theme === 'system'
                  ? 'border-accent bg-accent/[0.12] text-accent-soft'
                  : 'border-border bg-background text-fg/70 hover:text-fg'
              }`}
            >
              <Monitor size={16} /> Hệ thống
            </button>
            <button
              onClick={() => setTheme('dark')}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-all ${
                mounted && theme === 'dark'
                  ? 'border-accent bg-accent/[0.12] text-accent-soft'
                  : 'border-border bg-background text-fg/70 hover:text-fg'
              }`}
            >
              <Moon size={16} /> Tối
            </button>
            <button
              onClick={() => setTheme('light')}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-all ${
                mounted && theme === 'light'
                  ? 'border-accent bg-accent/[0.12] text-accent-soft'
                  : 'border-border bg-background text-fg/70 hover:text-fg'
              }`}
            >
              <Sun size={16} /> Sáng
            </button>
          </div>
        </section>

        <BackupSection />

        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="font-display text-sm font-semibold text-fg">Xoá cache</h2>
          <p className="mt-0.5 text-xs text-fg/70">
            Xoá dữ liệu lưu cục bộ (localStorage) của 1 tool — dùng khi tool gặp lỗi do dữ liệu cũ không tương thích.
          </p>
          <ul className="mt-4 space-y-2">
            {CLEARABLE_CACHES.map((entry) => (
              <li
                key={entry.slug}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5"
              >
                <span className="text-xs text-fg/70">{entry.label}</span>
                <button
                  type="button"
                  onClick={() => handleClearCache(entry.slug, entry.label)}
                  className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    clearedSlug === entry.slug
                      ? 'border-emerald-500/40 text-emerald-400'
                      : 'border-border text-fg/70 hover:border-red-500/40 hover:text-red-400'
                  }`}
                >
                  <Trash2 size={13} />
                  {clearedSlug === entry.slug ? 'Đã xoá' : 'Xoá'}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="season-fx-title" className="font-display text-sm font-semibold text-fg">Hiệu ứng ngày lễ</h2>
              <p id="season-fx-help" className="mt-0.5 text-xs text-fg/70">
                Lời chúc, đếm ngược, pháo hoa và Góc Tết ở trang chủ vào dịp Tết Dương lịch và Tết Nguyên đán.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={seasonFx}
              aria-labelledby="season-fx-title"
              aria-describedby="season-fx-help"
              onClick={() => setSeasonFx(!seasonFx)}
              className={`relative mt-0.5 flex h-10 w-[3.75rem] shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${
                seasonFx ? 'border-accent bg-accent' : 'border-border bg-background'
              }`}
            >
              <span aria-hidden className={`absolute left-1 h-7 w-7 rounded-full transition-transform motion-reduce:transition-none ${seasonFx ? 'translate-x-[1.375rem] bg-white' : 'bg-fg/45'}`} />
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="show-version-title" className="font-display text-sm font-semibold text-fg">Hiện thông tin phiên bản</h2>
              <p id="show-version-help" className="mt-0.5 text-xs text-fg/70">
                Số phiên bản và khối “Có gì mới” ở trang chủ, số phiên bản trong thông báo có bản mới, và chi tiết bản build ở đây.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showVersion}
              aria-labelledby="show-version-title"
              aria-describedby="show-version-help"
              onClick={() => setShowVersion(!showVersion)}
              className={`relative mt-0.5 flex h-10 w-[3.75rem] shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${
                showVersion ? 'border-accent bg-accent' : 'border-border bg-background'
              }`}
            >
              <span aria-hidden className={`absolute left-1 h-7 w-7 rounded-full transition-transform motion-reduce:transition-none ${showVersion ? 'translate-x-[1.375rem] bg-white' : 'bg-fg/45'}`} />
            </button>
          </div>
          {showVersion && (
            <>
              <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-t border-border pt-4 text-xs">
                <dt className="text-fg/60">Đang dùng</dt>
                <dd className="font-mono font-semibold text-accent-soft">v{APP_VERSION}</dd>
                <dt className="text-fg/60">Phát hành</dt>
                <dd className="font-mono text-fg">{formatReleaseDate(RELEASES[0].date)}</dd>
                <dt className="text-fg/60">Bản build</dt>
                <dd className="font-mono text-fg">{process.env.NEXT_PUBLIC_BUILD_ID}</dd>
              </dl>
              <Link
                href="/#co-gi-moi"
                className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-fg/80 transition-colors hover:border-accent/50 hover:text-fg"
              >
                Xem có gì mới
              </Link>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
