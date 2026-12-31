import { Zap } from 'lucide-react'
import { PaletteButton } from '@/components/command-palette'
import { SearchableToolGrid } from '@/components/searchable-tool-grid'
import { LastToolRedirect } from '@/components/last-tool-redirect'
import { TodayStrip } from '@/components/today-strip'
import { SeasonGreeting } from '@/components/season-greeting'
import { TetCorner } from '@/components/tet-corner'
import { SettingsMenu } from '@/components/settings-menu'
import { AppChangelog, FooterVersion, VersionBadge } from '@/components/app-changelog'

export default function HomePage() {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background">
      <LastToolRedirect />

      {/* ── Ambient blobs ────────────────────────────────────── */}
      <div aria-hidden className="pointer-events-none fixed inset-0 select-none overflow-hidden">
        <div className="absolute -left-60 -top-60 h-[700px] w-[700px] rounded-full bg-accent/[0.08] blur-[140px]" />
        <div className="absolute -right-40 top-10 h-[500px] w-[500px] rounded-full bg-accent-soft/[0.05] blur-[120px]" />
        <div className="absolute bottom-0 left-1/2 h-[400px] w-[600px] -translate-x-1/2 rounded-full bg-accent/[0.04] blur-[100px]" />
      </div>

      {/* ── Header ───────────────────────────────────────────── */}
      <header className="sticky top-0 z-20 border-b border-overlay/[0.06] bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent shadow-[0_0_14px_rgba(124,58,237,0.55)]">
              <Zap size={13} className="text-white" fill="white" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-fg">WebVibe</span>
            <VersionBadge />
          </div>
          <div className="flex items-center gap-2">
            <PaletteButton />
            <SettingsMenu />
          </div>
        </div>
      </header>

      <main>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative border-b border-overlay/[0.05] pb-6 pt-6 sm:pb-10 sm:pt-10">
        <div className="mx-auto max-w-5xl px-6">

          {/* Badge — on the New Years a greeting takes its place */}
          <SeasonGreeting>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/[0.08] px-3.5 py-1.5 sm:mb-7">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-soft" style={{ animationDuration: '2.4s' }} />
              <span className="font-mono text-xs text-accent-soft">Personal toolkit · open source</span>
            </div>
          </SeasonGreeting>

          {/* Headline */}
          <h1 className="mb-3 max-w-3xl text-balance font-display text-[2.3rem] font-bold leading-[1.06] tracking-tight text-fg sm:mb-5 sm:text-5xl lg:text-[3.75rem]">
            Every tool you{' '}
            <span className="bg-gradient-to-r from-accent-soft via-fg to-fg bg-clip-text text-transparent">
              actually need
            </span>
          </h1>

          {/* Subline */}
          <p className="max-w-[480px] text-base leading-relaxed text-fg/70 sm:text-[1.05rem]">
            Developer utilities, crypto tools, media, games & productivity — right in your browser. No setup, no tracking.
          </p>
          <TodayStrip />
        </div>
      </section>

      {/* ── Góc Tết: only in the weeks around Tết ─────────────── */}
      <TetCorner />

      {/* ── Tool grid ────────────────────────────────────────── */}
      <div className="mx-auto max-w-5xl px-6 pb-14 pt-6">
        <SearchableToolGrid />
        {/* Hidden unless "Hiện thông tin phiên bản" is on in Settings; the gap above comes with the block. */}
        <div className="[&>section]:mt-14">
          <AppChangelog />
        </div>
      </div>
      </main>

      {/* ── Footer ───────────────────────────────────────────── */}
      <footer className="border-t border-overlay/[0.05]">
        <div className="mx-auto max-w-5xl px-6 py-5">
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
            <p className="font-mono text-[11px] text-fg/60">
              Built with Next.js · Utilities run in your browser · Chat & sync use the cloud
            </p>
            <p className="font-mono text-[11px] text-fg/60">
              <FooterVersion />Made by{' '}
              <a
                href="https://trisnguyen2511.github.io/CVHTML/Index/index.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-soft underline decoration-accent/40 underline-offset-2 transition-colors hover:text-fg"
              >
                Tris
              </a>
            </p>
          </div>
        </div>
      </footer>

    </div>
  )
}
