// Lobby helpers for hearing weapons in the codex + the SFX volume setting.
// Pure data — no Web Audio here (sfx.ts plays the sounds).

import { WeaponFx, soundLength } from './weapon-fx'

export type SoundPart = 'cast' | 'launch' | 'impact'

export interface PreviewStep {
  part: SoundPart
  /** ms after the button press. */
  at: number
}

/** Usual gap between cast → launch → impact in the codex preview. */
export const PREVIEW_GAP_MS = 500
/** A long sound may push the next one back, but never by more than this. */
export const PREVIEW_MAX_GAP_MS = 900

const PARTS: SoundPart[] = ['cast', 'launch', 'impact']

/**
 * When to play each part of a weapon's sound so they read as three separate moments:
 * ~0.5 s apart, a little longer if the previous sound would still be ringing.
 */
export function previewSchedule(fx: WeaponFx): PreviewStep[] {
  const steps: PreviewStep[] = []
  let at = 0
  PARTS.forEach((part, i) => {
    if (i > 0) {
      const prevMs = Math.round(soundLength(fx[PARTS[i - 1]]) * 1000) + 80
      at += Math.min(PREVIEW_MAX_GAP_MS, Math.max(PREVIEW_GAP_MS, prevMs))
    }
    steps.push({ part, at })
  })
  return steps
}

/** How long a whole preview lasts (ms), so the button can show "playing". */
export function previewDuration(fx: WeaponFx): number {
  const steps = previewSchedule(fx)
  const last = steps[steps.length - 1]
  return last.at + Math.round(soundLength(fx[last.part]) * 1000)
}

/** Saved SFX volume (0..1) — anything missing or broken falls back to full volume. */
export function parseSfxVolume(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 1
  return Math.max(0, Math.min(1, v))
}

/** 0..1 → "0%".."100%" for the slider label. */
export function volumeLabel(v: number): string {
  return `${Math.round(parseSfxVolume(v) * 100)}%`
}
