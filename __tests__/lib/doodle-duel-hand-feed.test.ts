import { HAND_FEED, createHandFeed, feedBroken, feedSize, frameDone, handMode, nextTimestamp, takeFrame } from '@/lib/games/doodle-duel/hand-feed'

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

  it('keeps up with a 60 fps camera when the AI is fast, but never beyond the cap', () => {
    const f = createHandFeed()
    let sent = 0
    for (let i = 0; i < 240; i++) {
      const now = i * (1000 / 120)
      if (takeFrame(f, now, i / 120)) {
        sent++
        frameDone(f) // instant worker
      }
    }
    // 2 s of a 120 fps source: capped at maxHz (60)
    expect(HAND_FEED.maxHz).toBeGreaterThanOrEqual(60)
    expect(sent).toBeLessThanOrEqual(2 * HAND_FEED.maxHz + 1)
    expect(sent).toBeGreaterThanOrEqual(2 * HAND_FEED.maxHz - 2)
  })

  it('a slow AI sets the pace: frames that arrive while it is busy are skipped, not queued', () => {
    const f = createHandFeed()
    let sent = 0
    let busyUntil = -1
    for (let i = 0; i < 60; i++) {
      const now = i * (1000 / 60)
      if (busyUntil >= 0 && now >= busyUntil) {
        frameDone(f)
        busyUntil = -1
      }
      if (takeFrame(f, now, i / 60)) {
        sent++
        busyUntil = now + 45 // 45 ms per reading
      }
    }
    expect(sent).toBeGreaterThanOrEqual(19)
    expect(sent).toBeLessThanOrEqual(21)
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

describe('where the hand AI runs (iPhone fix)', () => {
  const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
  const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
  const IPAD_DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
  const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
  const DESKTOP_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

  it('iPhone and iPad (any browser — all WebKit) and Safari read the hand on the page, as before the worker', () => {
    expect(handMode(IPHONE_SAFARI, 5, '')).toBe('main')
    expect(handMode(IPHONE_CHROME, 5, '')).toBe('main')
    expect(handMode(IPAD_DESKTOP_UA, 5, '')).toBe('main')
    expect(handMode(IPAD_DESKTOP_UA, 0, '')).toBe('main') // desktop Safari
  })

  it('Chrome on Android and desktop keeps the worker', () => {
    expect(handMode(ANDROID_CHROME, 5, '')).toBe('worker')
    expect(handMode(DESKTOP_CHROME, 0, '')).toBe('worker')
  })

  it('test flags override', () => {
    expect(handMode(ANDROID_CHROME, 5, '?hand=main')).toBe('main')
    expect(handMode(IPHONE_SAFARI, 5, '?hand=worker')).toBe('worker')
    expect(handMode(DESKTOP_CHROME, 0, '?x=1&hand=cpu')).toBe('worker-cpu')
  })

  it('frames that keep failing mark the worker broken (so the game falls back instead of never seeing a hand)', () => {
    const f = createHandFeed()
    for (let i = 0; i < HAND_FEED.failLimit - 1; i++) frameDone(f, false)
    expect(feedBroken(f)).toBe(false)
    frameDone(f, true) // one good frame resets the streak
    for (let i = 0; i < HAND_FEED.failLimit - 1; i++) frameDone(f, false)
    expect(feedBroken(f)).toBe(false)
    frameDone(f, false)
    expect(feedBroken(f)).toBe(true)
  })

  it('no hand in the picture is not a failure', () => {
    const f = createHandFeed()
    for (let i = 0; i < 50; i++) frameDone(f)
    expect(feedBroken(f)).toBe(false)
  })
})
