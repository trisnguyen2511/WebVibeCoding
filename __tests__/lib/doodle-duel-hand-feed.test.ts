import { HAND_FEED, createHandFeed, feedSize, frameDone, nextTimestamp, takeFrame } from '@/lib/games/doodle-duel/hand-feed'

describe('hand AI frame feed (worker)', () => {
  it('sends only new camera frames, one at a time', () => {
    const f = createHandFeed()
    expect(takeFrame(f, 0, 0.033)).toBe(true)
    // the worker is still busy: skip (don't queue) the next frames
    expect(takeFrame(f, 40, 0.066)).toBe(false)
    expect(takeFrame(f, 70, 0.1)).toBe(false)
    frameDone(f)
    expect(takeFrame(f, 80, 0.1)).toBe(true)
    frameDone(f)
    // same camera frame again: nothing to send
    expect(takeFrame(f, 140, 0.1)).toBe(false)
  })

  it('never sends more than 30 frames a second, even from a 60 fps camera', () => {
    const f = createHandFeed()
    let sent = 0
    for (let i = 0; i < 120; i++) {
      const now = i * (1000 / 60)
      if (takeFrame(f, now, i / 60)) {
        sent++
        frameDone(f) // instant worker
      }
    }
    // 2 s of 60 fps camera frames
    expect(sent).toBeLessThanOrEqual(2 * HAND_FEED.maxHz + 1)
    expect(sent).toBeGreaterThanOrEqual(2 * HAND_FEED.maxHz - 2)
  })

  it('keeps every frame of a 30 fps camera despite timer jitter', () => {
    const f = createHandFeed()
    let sent = 0
    for (let i = 0; i < 60; i++) {
      const now = i * 33.3 + (i % 2 ? 2 : -2)
      if (takeFrame(f, now, i / 30)) {
        sent++
        frameDone(f)
      }
    }
    expect(sent).toBe(60)
  })

  it('gives up on a frame the worker never answered', () => {
    const f = createHandFeed()
    expect(takeFrame(f, 0, 1)).toBe(true)
    expect(takeFrame(f, HAND_FEED.stallMs - 1, 2)).toBe(false)
    expect(takeFrame(f, HAND_FEED.stallMs + 1, 3)).toBe(true)
  })

  it('scales frames down to a 640 px long side, keeping the shape', () => {
    expect(feedSize(960, 720)).toEqual({ w: 640, h: 480 })
    expect(feedSize(720, 960)).toEqual({ w: 480, h: 640 })
    expect(feedSize(480, 360)).toEqual({ w: 480, h: 360 })
  })

  it('keeps the AI timestamps strictly increasing', () => {
    expect(nextTimestamp(-1, 100)).toBe(100)
    expect(nextTimestamp(100, 100)).toBe(101)
    expect(nextTimestamp(100, 90)).toBe(101)
  })
})
