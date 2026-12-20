// Finding the 0.5× / 0.6× ultra-wide lens when the browser doesn't name it.
//
// iPhones label it ("Back Ultra Wide Camera"), but Android Chrome only says
// "camera2 2, facing back". On phones like the Redmi K70 (0.6× ultra-wide +
// macro) the extra back cameras are listed, just unnamed, so we look at what
// each one can do:
//   - tiny sensors (≤ ~3 MP) are the macro / depth helpers, not the ultra-wide;
//   - ultra-wides are usually fixed-focus or focus very close, a telephoto
//     can't focus close;
//   - otherwise the lower camera number (Android lists the ultra-wide before
//     the telephoto on most phones).
//
// Pure — camera.ts gathers the facts, this picks.

export interface CamInfo {
  deviceId: string
  label: string
  /** The camera the browser opened for "rear camera" (the main lens). */
  isDefault: boolean
  /** Largest picture it can give (w × h), when the browser says. */
  maxPixels: number | null
  /** Closest focus distance in metres, when known. */
  focusMin: number | null
  /** No autofocus (common for ultra-wides). */
  fixedFocus: boolean
}

export interface UltraPick {
  deviceId: string
  /** 'label' = the browser named it ultra-wide; 'guess' = picked from its capabilities. */
  how: 'label' | 'guess'
}

export const LENS_PICK = {
  /** Smaller sensors than this are macro / depth helpers (2 MP = 1600×1200 ≈ 1.9 M). */
  minUltraPixels: 3_500_000,
} as const

const ULTRA_RE = /ultra[\s-]?wide|ultrawide|siêu rộng|0[.,][56]\s?x/i
const FRONT_RE = /front|trước|user|facetime|selfie/i
/** Lenses that are named and are not the ultra-wide (iPhone "Back Telephoto Camera", …). */
const OTHER_LENS_RE = /tele|macro|depth|dual|triple/i

export const isUltraLabel = (label: string) => ULTRA_RE.test(label)
export const isFrontLabel = (label: string) => FRONT_RE.test(label)

/** "camera2 2, facing back" → 2 (Android Chrome); null when there's no number. */
export function cameraIndex(label: string): number | null {
  const m = /camera2?\s*(\d+)/i.exec(label)
  return m ? Number(m[1]) : null
}

/** Android-style unnamed camera list ("camera2 N, facing back")? Then guessing is worth it. */
export function looksUnnamed(label: string): boolean {
  return /^camera2?\s*\d+/i.test(label.trim()) || label.trim() === ''
}

/** Rear cameras other than the main one that could be the ultra-wide. */
export function ultraCandidates(cams: CamInfo[]): CamInfo[] {
  return cams.filter(
    (c) =>
      !c.isDefault &&
      !isFrontLabel(c.label) &&
      !OTHER_LENS_RE.test(c.label) &&
      looksUnnamed(c.label) &&
      (c.maxPixels === null || c.maxPixels >= LENS_PICK.minUltraPixels)
  )
}

export function pickUltraWide(cams: CamInfo[]): UltraPick | null {
  const named = cams.find((c) => !isFrontLabel(c.label) && isUltraLabel(c.label))
  if (named) return { deviceId: named.deviceId, how: 'label' }
  const cands = ultraCandidates(cams)
  if (cands.length === 0) return null
  const rank = (c: CamInfo): [number, number, number, number] => [
    c.fixedFocus ? 0 : 1,
    c.focusMin ?? Number.POSITIVE_INFINITY,
    c.maxPixels === null ? 1 : 0,
    cameraIndex(c.label) ?? Number.POSITIVE_INFINITY,
  ]
  const best = [...cands].sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] < rb[i] ? -1 : 1
    return 0
  })[0]
  return { deviceId: best.deviceId, how: 'guess' }
}

/** Friendly Vietnamese name for a rear camera in the picker. */
export function cameraDisplayName(label: string, i: number, opts: { ultra?: boolean; main?: boolean } = {}): string {
  if (opts.ultra) return 'Góc rộng 0.5–0.6x'
  if (opts.main) return 'Ống chính 1x'
  if (label && !looksUnnamed(label)) return label
  const n = cameraIndex(label)
  return `Camera sau ${n !== null ? n : i + 1}`
}
