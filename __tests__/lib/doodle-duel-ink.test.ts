// Realtime ink: small lossy messages of what another player is drawing.

import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  InkPoint,
  decodeInk,
  emptyInkBoard,
  encodeInk,
  forwardInk,
  inkChunk,
  inkClear,
  inkFlushMs,
  inkPoints,
  inkPolylines,
  inkRecipients,
  mergeInk,
  newInkSender,
  pruneInk,
  thinInk,
} from '@/lib/games/doodle-duel/ink'

const I = DUEL_CONFIG.ink
const line = (n: number, y = 0.5): InkPoint[] => Array.from({ length: n }, (_, i) => [i / Math.max(1, n - 1), y])

describe('ink: encoding', () => {
  it('quantises to the card grid, clamps, and comes back within half a step', () => {
    const m = encodeInk([[0.1234, 0.9876], [-1, 2], [Number.NaN, 0.5]], 3, 0)
    expect(m).toEqual({ t: 'ink', s: 3, c: 0, p: [123, 988, 0, I.quant, 0, 500] })
    const back = inkPoints(m)
    expect(back[0][0]).toBeCloseTo(0.1234, 2)
    expect(back[1]).toEqual([0, 1])
  })

  it('caps the size: long chunks are thinned evenly, keeping both ends', () => {
    const pts = line(100)
    const thin = thinInk(pts)
    expect(thin).toHaveLength(I.maxPoints)
    expect(thin[0]).toEqual(pts[0])
    expect(thin[thin.length - 1]).toEqual(pts[99])
    const m = encodeInk(pts, 0, 0, true)
    expect(m.p).toHaveLength(I.maxPoints * 2)
    expect(m.done).toBe(true)
    expect(JSON.stringify(m).length).toBeLessThan(260)
  })

  it('decoding rejects anything odd and never throws', () => {
    const ok = encodeInk(line(3), 7, 2)
    expect(decodeInk(JSON.parse(JSON.stringify(ok)))).toEqual(ok)
    expect(decodeInk(forwardInk(ok, 4))).toEqual({ ...ok, from: 4 })
    for (const bad of [
      null,
      'ink',
      { t: 'ink' },
      { ...ok, p: [1, 2, 3] },
      { ...ok, p: [1, 2000] },
      { ...ok, p: [1.5, 2] },
      { ...ok, s: -1 },
      { ...ok, s: I.idWrap },
      { ...ok, from: 9 },
      { ...ok, p: new Array(I.maxPoints * 2 + 2).fill(1) },
    ]) {
      expect(decodeInk(bad)).toBeNull()
    }
  })
})

describe('ink: sending while drawing', () => {
  it('flushes new points at most every everyMs, overlapping one point so the line joins', () => {
    let snd = newInkSender()
    const stroke: InkPoint[] = []
    const msgs = []
    for (let t = 0; t <= 500; t += 16) {
      stroke.push([t / 1000, 0.5])
      const r = inkChunk(snd, stroke, t, 100)
      snd = r.sender
      if (r.msg) msgs.push({ t, m: r.msg })
    }
    expect(msgs.length).toBeGreaterThanOrEqual(5)
    expect(msgs.length).toBeLessThanOrEqual(7)
    for (let i = 1; i < msgs.length; i++) expect(msgs[i].t - msgs[i - 1].t).toBeGreaterThanOrEqual(100)
    expect(msgs.map((x) => x.m.c)).toEqual(msgs.map((_, i) => i))
    // Chunk k+1 starts where chunk k ended.
    for (let i = 1; i < msgs.length; i++) expect(msgs[i].m.p.slice(0, 2)).toEqual(msgs[i - 1].m.p.slice(-2))
    // Pen up: sent at once, marked done, and the next stroke gets a new id.
    stroke.push([0.6, 0.6])
    const end = inkChunk(snd, stroke, 501, 100, true)
    expect(end.msg?.done).toBe(true)
    expect(end.sender.stroke).toBe(1)
    expect(end.sender.chunk).toBe(0)
  })

  it('nothing to send → no message; clear starts a fresh stroke id', () => {
    const snd = newInkSender()
    expect(inkChunk(snd, [], 0, 50).msg).toBeNull()
    expect(inkChunk(snd, [], 0, 50, true).msg).toBeNull()
    const c = inkClear({ ...snd, stroke: I.idWrap - 1 })
    expect(c.msg).toMatchObject({ t: 'ink', clear: true, p: [] })
    expect(c.sender.stroke).toBe(0)
  })

  it('relay links send less often than direct ones', () => {
    expect(inkFlushMs('relay')).toBeGreaterThan(inkFlushMs('direct'))
    expect(1000 / inkFlushMs('relay')).toBeLessThanOrEqual(5)
  })
})

describe('ink: a remote player\'s board', () => {
  const chunks = () => {
    let snd = newInkSender()
    const stroke: InkPoint[] = []
    const out = []
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 3; k++) stroke.push([(i * 3 + k) / 12, 0.2])
      const r = inkChunk(snd, stroke, i * 100, 50, i === 3)
      snd = r.sender
      if (r.msg) out.push(r.msg)
    }
    return out
  }

  it('chunks arriving out of order still make one joined line', () => {
    const [a, b, c, d] = chunks()
    let board = emptyInkBoard()
    for (const m of [c, a, d, b, b]) board = mergeInk(board, m, 10)
    const lines = inkPolylines(board, 10)
    expect(lines).toHaveLength(1)
    expect(lines[0].points).toHaveLength(12)
    expect(lines[0].points[0][0]).toBeCloseTo(0, 3)
    expect(board.strokes[0].done).toBe(true)
  })

  it('a lost chunk leaves a gap (two lines), never a wrong join', () => {
    const [a, , c, d] = chunks()
    let board = emptyInkBoard()
    for (const m of [a, c, d]) board = mergeInk(board, m, 10)
    const lines = inkPolylines(board, 10)
    expect(lines).toHaveLength(2)
  })

  it('fades out, is pruned, keeps only the last few strokes, and clear wipes it', () => {
    let board = emptyInkBoard()
    for (let s = 0; s < I.maxStrokes + 3; s++) board = mergeInk(board, encodeInk(line(2), s, 0, true), 0)
    expect(board.strokes).toHaveLength(I.maxStrokes)
    expect(board.strokes[0].id).toBe(3)
    expect(inkPolylines(board, I.fadeMs / 2)[0].alpha).toBeCloseTo(0.5, 5)
    expect(inkPolylines(board, I.fadeMs)).toEqual([])
    expect(pruneInk(board, I.fadeMs).strokes).toEqual([])
    expect(pruneInk(board, 1)).toBe(board)
    board = mergeInk(board, { t: 'ink', s: 0, c: 0, p: [], clear: true }, 5)
    expect(board.strokes).toEqual([])
    expect(mergeInk(board, null, 5)).toBe(board)
  })

  it('the host forwards a drawer\'s ink only to those who switched it on', () => {
    expect(inkRecipients({ 1: true, 2: false, 3: true, 4: true }, 3)).toEqual([1, 4])
    expect(inkRecipients({}, 0)).toEqual([])
  })
})
