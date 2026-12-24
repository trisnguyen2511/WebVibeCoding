// Rune-stone dressing for the tablets (pure geometry, no DOM):
//   - archTop: the slab's arched top (shared by the 3D mesh and the face art so
//     the carved border follows the real edge),
//   - RUNES: a small set of angular futhark-style letters as line segments,
//   - runeBand: the centre line of the carved ribbon that runs up one side,
//     over the arch and down the other, with where each rune sits on it.
// The runes are decoration only: they spell nothing and hide nothing.

/**
 * Height of the slab's top at u (0 = left edge, 1 = right edge), as a share of its full
 * height: a standing stone's crown — rounded, rising to a blunt point a little left of
 * centre (not a gravestone's even arch).
 */
export function archTop(u: number): number {
  const x = Math.min(1, Math.max(0, u))
  const left = x < ARCH_PEAK
  const k = left ? (ARCH_PEAK - x) / ARCH_PEAK : (x - ARCH_PEAK) / (1 - ARCH_PEAK)
  const shoulder = left ? ARCH_SHOULDER[0] : ARCH_SHOULDER[1]
  return shoulder + (1 - shoulder) * (1 - Math.pow(k, 1.4))
}
/** The top-left / top-right corners stand at these shares of the full height (the crown is at 1). */
export const ARCH_SHOULDER: readonly [number, number] = [0.74, 0.8]
/** Where the crown peaks (0..1 across). */
export const ARCH_PEAK = 0.44

/** One rune: segments [x0, y0, x1, y1] in a box x −0.5..0.5 (right), y −0.5..0.5 (down). */
export type Rune = readonly (readonly [number, number, number, number])[]

const S = 0.5
export const RUNES: readonly Rune[] = [
  // stave with two rising branches
  [[-0.2, -S, -0.2, S], [-0.2, -0.1, 0.25, -0.45], [-0.2, 0.15, 0.25, -0.2]],
  // stave with two falling branches
  [[-0.2, -S, -0.2, S], [-0.2, -0.45, 0.25, -0.1], [-0.2, -0.2, 0.25, 0.15]],
  // thorn: stave + pointed bump
  [[-0.2, -S, -0.2, S], [-0.2, -0.25, 0.22, 0], [0.22, 0, -0.2, 0.25]],
  // arrow up
  [[0, -S, 0, S], [0, -S, -0.28, -0.15], [0, -S, 0.28, -0.15]],
  // X
  [[-0.3, -S, 0.3, S], [0.3, -S, -0.3, S]],
  // open angle
  [[0.25, -S, -0.2, 0], [-0.2, 0, 0.25, S]],
  // two staves joined by a slash
  [[-0.25, -S, -0.25, S], [0.25, -S, 0.25, S], [-0.25, -0.2, 0.25, 0.2]],
  // stave crossed by a slash
  [[0, -S, 0, S], [-0.25, -0.2, 0.25, 0.2]],
  // Y fork
  [[0, -S, 0, S], [0, -0.05, -0.28, -0.42], [0, -0.05, 0.28, -0.42]],
  // lightning
  [[0.2, -S, -0.2, -0.05], [-0.2, -0.05, 0.2, 0.05], [0.2, 0.05, -0.2, S]],
  // diamond
  [[0, -S, 0.3, 0], [0.3, 0, 0, S], [0, S, -0.3, 0], [-0.3, 0, 0, -S]],
  // bow tie
  [[-0.3, -S, -0.3, S], [0.3, -S, 0.3, S], [-0.3, -S, 0.3, S], [0.3, -S, -0.3, S]],
  // angular B
  [[-0.22, -S, -0.22, S], [-0.22, -S, 0.22, -0.25], [0.22, -0.25, -0.22, 0], [-0.22, 0, 0.22, 0.25], [0.22, 0.25, -0.22, S]],
  // M
  [[-0.3, -S, -0.3, S], [0.3, -S, 0.3, S], [-0.3, -S, 0.3, 0], [0.3, -S, -0.3, 0]],
  // stave with a flag
  [[-0.2, -S, -0.2, S], [-0.2, -S, 0.22, -0.25], [0.22, -0.25, -0.2, 0]],
  // single falling branch
  [[-0.15, -S, -0.15, S], [-0.15, -S, 0.25, -0.15]],
]

export interface RunePlace {
  x: number
  y: number
  /** Rotation (radians, canvas): the direction along the ribbon; the rune's top then points out to the edge. */
  angle: number
  rune: number
}

export interface RuneBand {
  /** Centre line of the ribbon (face px), from the bottom-left up, over the arch, down to the bottom-right. */
  line: [number, number][]
  places: RunePlace[]
}

/**
 * The carved ribbon on a face `w` × `h` px: `inset` px in from the edge, runes every
 * `step` px along it (the first and last `skip` px left plain), picked by `seed`.
 */
export function runeBand(w: number, h: number, inset: number, step: number, seed: number, skip = 18): RuneBand {
  const line: [number, number][] = []
  const bottom = h - inset * 2
  const topAt = (x: number) => h * (1 - archTop(x / w)) + inset
  const ySide = topAt(inset)
  for (let y = bottom; y > ySide; y -= 8) line.push([inset, y])
  const n = 36
  for (let i = 0; i <= n; i++) {
    const x = inset + ((w - 2 * inset) * i) / n
    line.push([x, topAt(x)])
  }
  for (let y = ySide + 8; y <= bottom; y += 8) line.push([w - inset, y])
  // Walk the line at even steps.
  const places: RunePlace[] = []
  let r = (seed * 2654435761) >>> 0
  const next = () => {
    r = (Math.imul(r ^ (r >>> 13), 1274126177) + 0x9e3779b9) >>> 0
    return r % RUNES.length
  }
  let total = 0
  for (let i = 1; i < line.length; i++) total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
  let at = skip
  let walked = 0
  for (let i = 1; i < line.length && at <= total - skip; i++) {
    const [ax, ay] = line[i - 1]
    const [bx, by] = line[i]
    const seg = Math.hypot(bx - ax, by - ay)
    while (seg > 0 && at <= walked + seg && at <= total - skip) {
      const t = (at - walked) / seg
      // Read along the ribbon, tops pointing out to the stone's edge (as on old rune stones).
      places.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, angle: Math.atan2(by - ay, bx - ax), rune: next() })
      at += step
    }
    walked += seg
  }
  return { line, places }
}
