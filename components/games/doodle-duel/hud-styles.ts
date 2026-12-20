// Shared class tokens for the in-match overlays, so chips, panels and toasts
// read as one family on every screen size. (Lives under components/ so
// Tailwind sees the class names.) Short-landscape phones use the
// `[@media(max-height:500px)]:` variant inline at each call site.

/** One-line status pill: opponent intent, timer, hazard, hand tracking, net link… Never below 11px. */
export const HUD_CHIP =
  'inline-flex min-h-7 max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight backdrop-blur-md'
export const HUD_CHIP_NEUTRAL = 'border-white/15 bg-black/60 text-white'
export const HUD_CHIP_ACCENT = 'border-accent-soft/50 bg-accent/30 text-white'

/** Boxes that hold several lines (HP bars, held weapon). */
export const HUD_PANEL = 'rounded-2xl border bg-black/60 backdrop-blur-md'

/** Messages that may wrap (toasts, emotes): rounded box rather than a pill so two lines still look tidy. */
export const HUD_TOAST =
  'max-w-full rounded-2xl border px-3 py-1.5 text-center text-xs font-semibold leading-snug shadow-lg backdrop-blur-md [text-wrap:balance]'

/** Big centred cards (tutorial step, banner, flash). */
export const HUD_CARD = 'rounded-2xl border border-accent-soft/50 bg-[#0F0F1A]/90 shadow-[0_0_30px_rgba(124,58,237,0.45)] backdrop-blur-md'

/** Grows a short pill's hit area to ≥44px tall without changing how it looks. */
export const TAP_PAD = "relative after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-['']"
