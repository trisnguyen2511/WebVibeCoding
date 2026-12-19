// Jitter filters for the tracked hand.
//
// The One Euro filter (Casiez, Roussel & Vogel, CHI 2012) is a low-pass filter
// whose cut-off rises with speed: a hand held still stops trembling, while a
// fast flick still comes through with almost no lag. Pure maths, unit-tested.

export interface OneEuroParams {
  /** Cut-off (Hz) when the hand is still — lower = steadier but laggier. */
  minCutoff: number
  /** How fast the cut-off rises with speed (per unit/s) — higher = less lag on fast moves. */
  beta: number
  /** Cut-off (Hz) for the speed estimate itself. */
  dCutoff: number
}

/** Tuned for screen pixels on a phone (hand speeds of ~100–4000 px/s). */
export const SCREEN_PX_FILTER: OneEuroParams = { minCutoff: 1.4, beta: 0.006, dCutoff: 1.2 }

const alpha = (cutoff: number, dtS: number) => {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dtS)
}

export class OneEuro {
  private x: number | null = null
  private dx = 0
  private lastT = 0

  constructor(private readonly p: OneEuroParams) {}

  reset() {
    this.x = null
    this.dx = 0
  }

  /** Filter `value` sampled at time `tMs`. */
  filter(value: number, tMs: number): number {
    if (this.x === null) {
      this.x = value
      this.lastT = tMs
      return value
    }
    const dtS = Math.max(1, tMs - this.lastT) / 1000
    this.lastT = tMs
    const rawDx = (value - this.x) / dtS
    this.dx += alpha(this.p.dCutoff, dtS) * (rawDx - this.dx)
    const cutoff = this.p.minCutoff + this.p.beta * Math.abs(this.dx)
    this.x += alpha(cutoff, dtS) * (value - this.x)
    return this.x
  }
}

export interface P3 {
  x: number
  y: number
  z?: number
}

/** One Euro filter over a whole set of points (e.g. 21 hand landmarks in screen px). */
export class PointSetFilter {
  private fx: OneEuro[] = []
  private fy: OneEuro[] = []
  private fz: OneEuro[] = []

  constructor(
    private readonly xy: OneEuroParams = SCREEN_PX_FILTER,
    /** z is MediaPipe's relative depth (≈ fraction of the image width), so it needs its own tuning. */
    private readonly z: OneEuroParams = { minCutoff: 1, beta: 2, dCutoff: 1 }
  ) {}

  reset() {
    this.fx = []
    this.fy = []
    this.fz = []
  }

  filter(points: P3[], tMs: number): P3[] {
    if (this.fx.length !== points.length) {
      this.fx = points.map(() => new OneEuro(this.xy))
      this.fy = points.map(() => new OneEuro(this.xy))
      this.fz = points.map(() => new OneEuro(this.z))
    }
    return points.map((p, i) => ({
      x: this.fx[i].filter(p.x, tMs),
      y: this.fy[i].filter(p.y, tMs),
      z: this.fz[i].filter(p.z ?? 0, tMs),
    }))
  }
}

/**
 * Frame-rate independent easing factor: move this fraction of the way to the
 * target this frame so that half the gap closes every `halfLifeMs`.
 */
export function easeFactor(dtMs: number, halfLifeMs: number): number {
  if (halfLifeMs <= 0) return 1
  return 1 - Math.pow(0.5, Math.max(0, dtMs) / halfLifeMs)
}
