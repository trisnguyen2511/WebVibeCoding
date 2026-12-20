import { HAND_MONITOR, MonitorSample, monitorLabel, monitorView } from '@/lib/games/doodle-duel/hand-monitor'

const base = (palm: { x: number; y: number }, extra: Partial<MonitorSample> = {}): MonitorSample => ({
  palm,
  at: 1000,
  video: { w: 720, h: 960 },
  screen: { w: 390, h: 844 },
  mirrored: false,
  gain: 1,
  ...extra,
})

describe('doodle-duel hand monitor — square with a dot for where your hand is', () => {
  it('hand in the middle of the camera → dot in the middle, green "centre"', () => {
    const v = monitorView(base({ x: 0.5, y: 0.5 }), 1000)
    expect(v.dot).toEqual({ x: 0.5, y: 0.5 })
    expect(v.zone).toBe('centre')
    expect(monitorLabel(v)).toBe('Tay ở giữa')
  })

  it('hand to the left → dot to the left (and the label says so)', () => {
    const v = monitorView(base({ x: 0.3, y: 0.5 }), 1000)
    expect(v.dot!.x).toBeLessThan(0.5)
    expect(v.dot!.y).toBeCloseTo(0.5)
    expect(monitorLabel(v)).toContain('trái')
  })

  it('hand low → dot low', () => {
    const v = monitorView(base({ x: 0.5, y: 0.75 }), 1000)
    expect(v.dot!.y).toBeGreaterThan(0.5)
    expect(monitorLabel(v)).toContain('xuống dưới')
  })

  it('a front (mirrored) camera flips left/right so the dot follows your real hand on screen', () => {
    const v = monitorView(base({ x: 0.3, y: 0.5 }, { mirrored: true }), 1000)
    expect(v.dot!.x).toBeGreaterThan(0.5)
  })

  it('past the screen-spanning box → "far" (amber); at the picture edge → "edge" (red)', () => {
    expect(monitorView(base({ x: 0.85, y: 0.5 }), 1000).zone).toBe('far')
    expect(monitorView(base({ x: 0.97, y: 0.5 }), 1000).zone).toBe('edge')
    expect(monitorLabel(monitorView(base({ x: 0.97, y: 0.5 }), 1000))).toContain('sắp ra khỏi camera')
  })

  it('higher sensitivity shrinks the box, so the same hand counts as further out', () => {
    const lo = monitorView(base({ x: 0.7, y: 0.5 }, { gain: 1 }), 1000)
    const hi = monitorView(base({ x: 0.7, y: 0.5 }, { gain: 1.6 }), 1000)
    expect(hi.span.w).toBeLessThan(lo.span.w)
    expect(['far', 'ok']).toContain(hi.zone)
    expect(lo.zone).toBe('ok')
  })

  it('the picture keeps its shape inside the square and the dot stays inside the picture', () => {
    const v = monitorView(base({ x: 0, y: 1 }), 1000)
    expect(v.frame.w).toBeCloseTo(0.75)
    expect(v.frame.h).toBe(1)
    expect(v.dot!.x).toBeCloseTo(0.5 - 0.375)
    expect(v.dot!.y).toBeCloseTo(1)
    expect(v.span.w).toBeLessThanOrEqual(v.frame.w + 1e-9)
  })

  it('no hand (or a stale one) → no dot, "?"', () => {
    expect(monitorView(null, 0).zone).toBe('lost')
    const stale = monitorView(base({ x: 0.5, y: 0.5 }), 1000 + HAND_MONITOR.staleMs + 1)
    expect(stale.dot).toBeNull()
    expect(monitorLabel(stale)).toBe('Không thấy tay trong camera')
  })
})
