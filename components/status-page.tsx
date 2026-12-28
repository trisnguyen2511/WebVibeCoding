import type { ReactNode } from 'react'

/** Centered full-screen message for the 404 and error pages. */
export function StatusPage({ code, title, children, actions }: { code: string; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-md">
        <p className="font-mono text-sm text-accent-soft">{code}</p>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-fg">{title}</h1>
        <div className="mt-3 text-sm leading-relaxed text-fg/70">{children}</div>
        <div className="mt-7 flex flex-wrap items-center gap-2.5">{actions}</div>
      </div>
    </main>
  )
}

const BTN = 'inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background'
export const STATUS_PRIMARY = `${BTN} bg-accent text-white hover:bg-accent/85`
export const STATUS_SECONDARY = `${BTN} border border-border bg-surface text-fg/80 hover:border-accent/50 hover:text-fg`
