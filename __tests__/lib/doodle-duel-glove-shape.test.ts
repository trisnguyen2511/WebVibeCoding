import { PALM_ROWS, PALM_SEGMENTS, PALM_VERTS, createPalmScratch, palmShellIndex, seamSpans, writePalmShell } from '@/lib/games/doodle-duel/glove-shape'
import { templateHand } from '@/lib/games/doodle-duel/hand-model'
import type { HandPose } from '@/lib/games/doodle-duel/hand-pose'
import { Vec3, v3 } from '@/lib/games/doodle-duel/vec'

const POSES: (HandPose | 'none')[] = ['open', 'point', 'grab', 'pinch', 'peace', 'none']
const VIEWER = v3(0, 0, 0.5)

function shell(joints: Vec3[], k = 1, viewer: Vec3 | null = VIEWER) {
  const out = new Float32Array(PALM_VERTS * 3)
  const ok = writePalmShell(joints, k, viewer, createPalmScratch(), out)
  return { ok, out }
}

/** Signed volume of a triangle mesh (positive when every face points outward). */
function signedVolume(pos: Float32Array, idx: number[]): number {
  let v = 0
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3]
    v +=
      (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) -
        pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) +
        pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) /
      6
  }
  return v
}

const mirror = (j: Vec3[]) => j.map((p) => v3(-p.x, p.y, p.z))

describe('doodle-duel glove palm shell', () => {
  test('index buffer is a closed surface: every edge is shared by exactly two triangles, once each way', () => {
    const idx = palmShellIndex()
    expect(idx.length).toBe(PALM_SEGMENTS * 2 * PALM_ROWS * 3)
    const edges = new Map<string, number>()
    for (let t = 0; t < idx.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e]
        const b = idx[t + ((e + 1) % 3)]
        const key = `${a}>${b}`
        edges.set(key, (edges.get(key) ?? 0) + 1)
      }
    }
    for (const [key, count] of Array.from(edges)) {
      expect(count).toBe(1)
      const [a, b] = key.split('>')
      expect(edges.get(`${b}>${a}`)).toBe(1)
    }
    expect(Math.max(...idx)).toBe(PALM_VERTS - 1)
  })

  test.each(POSES)('pose %s: finite positions, outward winding for right and left hands', (pose) => {
    const idx = palmShellIndex()
    for (const joints of [templateHand(pose), mirror(templateHand(pose))]) {
      for (const k of [0.62, 1, 1.18]) {
        const { ok, out } = shell(joints, k)
        expect(ok).toBe(true)
        expect(out.every((n) => Number.isFinite(n))).toBe(true)
        expect(signedVolume(out, idx)).toBeGreaterThan(0)
      }
    }
  })

  test('outward winding holds with the palm turned to the viewer and without a viewer', () => {
    const idx = palmShellIndex()
    const hand = templateHand('open')
    for (const viewer of [v3(0, 0, -0.5), null]) {
      const { ok, out } = shell(hand, 1, viewer)
      expect(ok).toBe(true)
      expect(signedVolume(out, idx)).toBeGreaterThan(0)
    }
  })

  test('the domed back faces the viewer and the palm is thicker than a sheet', () => {
    const scratch = createPalmScratch()
    const out = new Float32Array(PALM_VERTS * 3)
    writePalmShell(templateHand('open'), 1, VIEWER, scratch, out)
    const top = PALM_SEGMENTS * PALM_ROWS * 3
    // Back pole is nearer the viewer (+z) than the palm pole.
    expect(out[top + 2]).toBeGreaterThan(out[top + 5])
    expect(out[top + 2] - out[top + 5]).toBeGreaterThan(0.02)
    expect(scratch.n[2]).toBeGreaterThan(0.9)
  })

  test('the shell spans the knuckles and reaches past the wrist joint', () => {
    const hand = templateHand('open')
    const { out } = shell(hand)
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < PALM_VERTS; i++) {
      minY = Math.min(minY, out[i * 3 + 1])
      maxY = Math.max(maxY, out[i * 3 + 1])
    }
    expect(minY).toBeLessThan(hand[0].y)
    for (const k of [5, 9, 13, 17]) expect(maxY).toBeGreaterThan(hand[k].y)
  })

  test('degenerate hands are rejected without touching the buffer', () => {
    const flat = Array.from({ length: 21 }, () => v3(0, 0, 0))
    const out = new Float32Array(PALM_VERTS * 3).fill(7)
    expect(writePalmShell(flat, 1, VIEWER, createPalmScratch(), out)).toBe(false)
    expect(out.every((n) => n === 7)).toBe(true)
    expect(writePalmShell(flat.slice(0, 5), 1, VIEWER, createPalmScratch(), out)).toBe(false)
  })

  test.each(POSES)('pose %s: the palm outline winds exactly once around the palm centre (no fold-overs)', (pose) => {
    for (const joints of [templateHand(pose), mirror(templateHand(pose))]) {
      const s = createPalmScratch()
      writePalmShell(joints, 1, VIEWER, s, new Float32Array(PALM_VERTS * 3))
      const anchors = s.anchors.length / 5
      let cx = 0
      let cy = 0
      for (let i = 0; i < anchors; i++) {
        cx += s.anchors[i * 5] / anchors
        cy += s.anchors[i * 5 + 1] / anchors
      }
      let turn = 0
      for (let i = 0; i < PALM_SEGMENTS; i++) {
        const j = (i + 1) % PALM_SEGMENTS
        const a0 = Math.atan2(s.outline[i * 5 + 1] - cy, s.outline[i * 5] - cx)
        const a1 = Math.atan2(s.outline[j * 5 + 1] - cy, s.outline[j * 5] - cx)
        let d = a1 - a0
        while (d > Math.PI) d -= 2 * Math.PI
        while (d < -Math.PI) d += 2 * Math.PI
        // Every step turns the same way (star-shaped around the centre)…
        expect(Math.sign(d)).toBe(Math.sign(turn || d))
        turn += d
      }
      // …and the steps add up to one full turn.
      expect(Math.abs(turn)).toBeCloseTo(2 * Math.PI, 5)
    }
  })

  test('the back seam skips the knuckle line but runs down both sides', () => {
    const spans = seamSpans()
    expect(spans.length).toBeGreaterThan(PALM_SEGMENTS / 3)
    expect(spans.length).toBeLessThan(PALM_SEGMENTS)
    expect(new Set(spans).size).toBe(spans.length)
    expect(spans.every((i) => i >= 0 && i < PALM_SEGMENTS)).toBe(true)
  })
})
