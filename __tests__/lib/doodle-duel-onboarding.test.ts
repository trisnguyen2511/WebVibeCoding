import {
  FIRST_DRAW_HINT_DELAY_MS,
  HAND_LOST_WARN_MS,
  LOADING_TIPS,
  LOAD_STAGE_CAP,
  cameraFailureInfo,
  classifyCameraError,
  dayNumber,
  drawHintGlyph,
  glyphPathD,
  handTrackState,
  loadingChecklist,
  loadingProgress,
  pointAlong,
  tipOfTheDay,
  tutorialChips,
  tutorialFeedback,
  tutorialNudge,
  type DrawHintInput,
} from '@/lib/games/doodle-duel/onboarding'
import { GLYPHS } from '@/lib/games/doodle-duel/glyphs'

describe('tip of the day', () => {
  it('is the same all day and changes the next day', () => {
    const morning = dayNumber(new Date(2026, 11, 20, 7, 0))
    const night = dayNumber(new Date(2026, 11, 20, 23, 30))
    expect(morning).toBe(night)
    expect(tipOfTheDay(morning)).not.toBe(tipOfTheDay(morning + 1))
  })
  it('"Mẹo khác" cycles through every tip and wraps (also for negative offsets)', () => {
    const seen = new Set(LOADING_TIPS.map((_, i) => tipOfTheDay(100, i)))
    expect(seen.size).toBe(LOADING_TIPS.length)
    expect(tipOfTheDay(100, LOADING_TIPS.length)).toBe(tipOfTheDay(100))
    expect(LOADING_TIPS).toContain(tipOfTheDay(-7, -3))
  })
  it('tips are short enough for a 390px card', () => {
    for (const t of LOADING_TIPS) expect(t.length).toBeLessThanOrEqual(110)
  })
})

describe('loading progress', () => {
  it('grows over time but never claims done before the scene is up', () => {
    const a = loadingProgress({ codeReady: false, sceneReady: false, elapsedMs: 0 })
    const b = loadingProgress({ codeReady: false, sceneReady: false, elapsedMs: 3000 })
    const c = loadingProgress({ codeReady: false, sceneReady: false, elapsedMs: 1e7 })
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(c).toBeLessThanOrEqual(LOAD_STAGE_CAP.code)
  })
  it('jumps past the code stage once the code is in, caps below 100%', () => {
    const code = loadingProgress({ codeReady: true, sceneReady: false, elapsedMs: 0 })
    expect(code).toBeGreaterThanOrEqual(LOAD_STAGE_CAP.code)
    expect(loadingProgress({ codeReady: true, sceneReady: false, elapsedMs: 1e7 })).toBeLessThan(1)
    expect(loadingProgress({ codeReady: true, sceneReady: true, elapsedMs: 0 })).toBe(1)
  })
  it('checklist marks done / active / to-do and adds the hand AI only with a camera', () => {
    expect(loadingChecklist({ codeReady: false, sceneReady: false, hand: null }).map((i) => i.state)).toEqual(['active', 'todo'])
    expect(loadingChecklist({ codeReady: true, sceneReady: false, hand: 'loading' }).map((i) => i.state)).toEqual(['done', 'active', 'active'])
    const err = loadingChecklist({ codeReady: true, sceneReady: true, hand: 'error' })
    expect(err[2].state).toBe('done')
    expect(err[2].label).toMatch(/cảm ứng/)
  })
})

describe('camera failures', () => {
  const ok = { secure: true, hasMediaDevices: true }
  it('maps DOMException names to a kind', () => {
    expect(classifyCameraError('NotAllowedError', ok)).toBe('denied')
    expect(classifyCameraError('NotFoundError', ok)).toBe('missing')
    expect(classifyCameraError('OverconstrainedError', ok)).toBe('missing')
    expect(classifyCameraError('NotReadableError', ok)).toBe('busy')
    expect(classifyCameraError('Declined', ok)).toBe('declined')
    expect(classifyCameraError('Weird', ok)).toBe('unknown')
  })
  it('http and missing mediaDevices win over the error name', () => {
    expect(classifyCameraError('NotAllowedError', { secure: false, hasMediaDevices: false })).toBe('insecure')
    expect(classifyCameraError('NotAllowedError', { secure: true, hasMediaDevices: false })).toBe('unsupported')
  })
  it('every kind explains itself in Vietnamese with at least one next step', () => {
    for (const k of ['declined', 'denied', 'missing', 'busy', 'insecure', 'unsupported', 'unknown'] as const) {
      const info = cameraFailureInfo(k)
      expect(info.kind).toBe(k)
      expect(info.title.length).toBeGreaterThan(0)
      expect(info.steps.length).toBeGreaterThan(0)
    }
    expect(cameraFailureInfo('denied').steps.join(' ')).toMatch(/Cho phép/)
  })
})

describe('hand tracking indicator', () => {
  it('off without a tracker, searching until first seen', () => {
    expect(handTrackState({ active: false, seenAt: 5, now: 10 })).toBe('off')
    expect(handTrackState({ active: true, seenAt: null, now: 10 })).toBe('searching')
  })
  it('ignores short dropouts, warns after the threshold', () => {
    expect(handTrackState({ active: true, seenAt: 1000, now: 1000 + HAND_LOST_WARN_MS })).toBe('tracking')
    expect(handTrackState({ active: true, seenAt: 1000, now: 1001 + HAND_LOST_WARN_MS })).toBe('lost')
  })
})

describe('tutorial presentation', () => {
  it('four chips: done before, active now, to-do after', () => {
    expect(tutorialChips('draw').map((c) => c.state)).toEqual(['active', 'todo', 'todo', 'todo'])
    expect(tutorialChips('shield').map((c) => c.state)).toEqual(['done', 'done', 'active', 'todo'])
    expect(tutorialChips('done').every((c) => c.state === 'done')).toBe(true)
  })
  it('praises a step forward, encourages a retry after a miss, stays quiet otherwise', () => {
    expect(tutorialFeedback('draw', 'throw')).toEqual({ kind: 'success', text: expect.stringMatching(/Vẽ chuẩn/) })
    expect(tutorialFeedback('eat', 'done')?.kind).toBe('success')
    expect(tutorialFeedback('throw', 'draw')?.kind).toBe('retry')
    expect(tutorialFeedback('throw', 'throw')).toBeNull()
    expect(tutorialFeedback('done', 'draw')).toBeNull()
  })
  it('nudges by what you hold, with camera wording in camera mode', () => {
    expect(tutorialNudge('throw', null, false)).toBeNull()
    expect(tutorialNudge('throw', 'fireball', false)).toMatch(/kéo/)
    expect(tutorialNudge('throw', 'fireball', true)).toMatch(/vung/)
    expect(tutorialNudge('eat', null, false)).toMatch(/sổ dọc/)
    expect(tutorialNudge('done', null, false)).toBeNull()
  })
})

describe('ghost trace', () => {
  it('path data starts with M and has one command per point', () => {
    const d = glyphPathD(GLYPHS.triangle.points)
    expect(d.startsWith('M0.500 0.000')).toBe(true)
    expect(d.split(/[ML]/).filter(Boolean)).toHaveLength(GLYPHS.triangle.points.length)
  })
  it('pointAlong walks the stroke by length and clamps', () => {
    const line = GLYPHS['line-v'].points
    expect(pointAlong(line, 0)).toEqual({ x: 0.5, y: 0 })
    expect(pointAlong(line, 0.5).y).toBeCloseTo(0.5)
    expect(pointAlong(line, 2)).toEqual({ x: 0.5, y: 1 })
    expect(pointAlong([], 0.3)).toEqual({ x: 0.5, y: 0.5 })
    // Triangle: halfway along three equal-ish sides lands on the bottom edge.
    expect(pointAlong(GLYPHS.triangle.points, 0.5).y).toBeCloseTo(0.9)
  })
  const base: DrawHintInput = {
    tutorialStep: null,
    tutorialGlyph: null,
    phase: 'fight',
    holding: false,
    drawing: false,
    fightMs: FIRST_DRAW_HINT_DELAY_MS + 1,
    castBefore: false,
    castThisMatch: false,
    firstReadyGlyph: 'circle',
  }
  it('first real match: shows the first ready card after a few idle seconds', () => {
    expect(drawHintGlyph(base)).toBe('circle')
    expect(drawHintGlyph({ ...base, fightMs: 100 })).toBeNull()
    expect(drawHintGlyph({ ...base, castBefore: true })).toBeNull()
    expect(drawHintGlyph({ ...base, castThisMatch: true })).toBeNull()
  })
  it('never while drawing, holding, or outside the fight', () => {
    expect(drawHintGlyph({ ...base, drawing: true })).toBeNull()
    expect(drawHintGlyph({ ...base, holding: true })).toBeNull()
    expect(drawHintGlyph({ ...base, phase: 'countdown' })).toBeNull()
  })
  it('tutorial: shows the step glyph right away, even for veterans', () => {
    expect(drawHintGlyph({ ...base, tutorialStep: 'shield', tutorialGlyph: 'triangle', fightMs: 0, castBefore: true })).toBe('triangle')
    expect(drawHintGlyph({ ...base, tutorialStep: 'throw', tutorialGlyph: null })).toBeNull()
  })
})
