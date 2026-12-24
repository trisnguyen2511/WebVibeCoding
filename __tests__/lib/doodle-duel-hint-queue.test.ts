import { HINTS, createHintQueue, hintClear, hintDuration, hintPush, hintSticky, hintTick } from '@/lib/games/doodle-duel/hint-queue'

/** Tick every 200 ms from `from` to `to` (as the battle screen does), returning what shows at `to`. */
function tickTo(q: ReturnType<typeof createHintQueue>, from: number, to: number) {
  let shown = hintTick(q, from)
  for (let t = from + 200; t < to; t += 200) shown = hintTick(q, t)
  shown = hintTick(q, to)
  return shown
}

describe('💬 magic-smoke hints', () => {
  it('shows one hint at a time, each long enough to read', () => {
    const q = createHintQueue()
    hintPush(q, 'Vẽ lên màn hình', 0)
    hintPush(q, 'Vung nhanh về phía đối thủ để ném', 10)
    expect(hintTick(q, 20)?.text).toBe('Vẽ lên màn hình')
    const d = hintDuration('Vẽ lên màn hình')
    expect(tickTo(q, 20, 20 + d - 1)?.text).toBe('Vẽ lên màn hình')
    expect(tickTo(q, 20 + d - 1, 20 + d + 1)?.text).toBe('Vung nhanh về phía đối thủ để ném')
  })

  it('longer hints stay longer, within limits', () => {
    expect(hintDuration('ngắn')).toBeGreaterThanOrEqual(HINTS.minMs)
    expect(hintDuration('x'.repeat(40))).toBeGreaterThan(hintDuration('x'.repeat(5)))
    expect(hintDuration('x'.repeat(1000))).toBe(HINTS.maxMs)
  })

  it('does not nag: the same hint waits a while before it can show again, and can be capped per match', () => {
    const q = createHintQueue()
    expect(hintPush(q, 'A', 0)).toBe(true)
    tickTo(q, 0, HINTS.maxMs + 1)
    expect(hintTick(q, HINTS.maxMs + 1)).toBeNull()
    expect(hintPush(q, 'A', HINTS.maxMs + 2)).toBe(false)
    expect(hintPush(q, 'A', HINTS.repeatMs + 10)).toBe(true)
    const c = createHintQueue()
    expect(hintPush(c, 'ctl', 0, 'k', 1)).toBe(true)
    hintTick(c, 0)
    expect(hintPush(c, 'ctl', HINTS.repeatMs * 3, 'k', 1)).toBe(false)
  })

  it('keeps only the freshest few waiting', () => {
    const q = createHintQueue()
    for (const t of ['1', '2', '3', '4']) hintPush(q, t, 0)
    expect(q.pending.map((p) => p.text)).toEqual(['3', '4'])
  })

  it('a sticky hint stays while its cause lasts and returns after a passing hint', () => {
    const q = createHintQueue()
    hintSticky(q, 'Mất dấu tay')
    expect(hintTick(q, 0)?.text).toBe('Mất dấu tay')
    hintPush(q, 'Hộp quà!', 100)
    expect(hintTick(q, 100)?.text).toBe('Hộp quà!')
    expect(tickTo(q, 100, 100 + HINTS.maxMs + 1)?.text).toBe('Mất dấu tay')
    hintSticky(q, null)
    expect(hintTick(q, 100 + HINTS.maxMs + 2)).toBeNull()
  })

  it('time while the page is frozen (loading, tab hidden) does not count', () => {
    const q = createHintQueue()
    hintPush(q, 'Vẽ hình trên lá bài', 0)
    hintTick(q, 0)
    hintTick(q, 200)
    // the page hangs for 6s right after the hint appears
    expect(hintTick(q, 6200)?.text).toBe('Vẽ hình trên lá bài')
    expect(hintTick(q, 6400)?.text).toBe('Vẽ hình trên lá bài')
  })

  it('turning hints off clears the screen', () => {
    const q = createHintQueue()
    hintPush(q, 'A', 0)
    hintSticky(q, 'B')
    hintTick(q, 0)
    hintClear(q)
    expect(hintTick(q, 1)).toBeNull()
  })
})
