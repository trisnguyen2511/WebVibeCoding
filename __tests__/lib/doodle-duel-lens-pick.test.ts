import { CamInfo, cameraDisplayName, cameraIndex, isUltraLabel, looksUnnamed, pickUltraWide, ultraCandidates } from '@/lib/games/doodle-duel/lens-pick'

const cam = (deviceId: string, label: string, extra: Partial<CamInfo> = {}): CamInfo => ({
  deviceId,
  label,
  isDefault: false,
  maxPixels: null,
  focusMin: null,
  fixedFocus: false,
  ...extra,
})

describe('doodle-duel lens pick — find the 0.5×/0.6× lens when the browser does not name it', () => {
  it('reads Android camera numbers and spots unnamed cameras', () => {
    expect(cameraIndex('camera2 2, facing back')).toBe(2)
    expect(cameraIndex('camera 0, facing back')).toBe(0)
    expect(cameraIndex('Back Camera')).toBeNull()
    expect(looksUnnamed('camera2 3, facing back')).toBe(true)
    expect(looksUnnamed('Back Telephoto Camera')).toBe(false)
  })

  it('a camera the browser names ultra-wide always wins (iPhone)', () => {
    const p = pickUltraWide([
      cam('a', 'Back Camera', { isDefault: true }),
      cam('b', 'Back Telephoto Camera'),
      cam('c', 'Back Ultra Wide Camera'),
    ])
    expect(p).toEqual({ deviceId: 'c', how: 'label' })
    expect(isUltraLabel('ống 0.6x')).toBe(true)
  })

  it('Redmi K70 style: main + unnamed 8 MP ultra-wide + 2 MP macro → picks the ultra-wide, not the macro', () => {
    const p = pickUltraWide([
      cam('main', 'camera2 0, facing back', { isDefault: true, maxPixels: 4096 * 3072 }),
      cam('front', 'camera2 1, facing front', { maxPixels: 4000 * 3000 }),
      cam('uw', 'camera2 2, facing back', { maxPixels: 3264 * 2448, fixedFocus: true }),
      cam('macro', 'camera2 3, facing back', { maxPixels: 1600 * 1200, fixedFocus: true }),
    ])
    expect(p).toEqual({ deviceId: 'uw', how: 'guess' })
  })

  it('prefers the close-focusing / fixed-focus lens over a telephoto', () => {
    const p = pickUltraWide([
      cam('main', 'camera2 0, facing back', { isDefault: true }),
      cam('tele', 'camera2 2, facing back', { maxPixels: 4000 * 3000, focusMin: 0.6 }),
      cam('uw', 'camera2 3, facing back', { maxPixels: 4000 * 3000, focusMin: 0.04 }),
    ])
    expect(p?.deviceId).toBe('uw')
  })

  it('with nothing else to go on, the lower camera number', () => {
    const p = pickUltraWide([cam('main', 'camera2 0, facing back', { isDefault: true }), cam('x4', 'camera2 4, facing back'), cam('x2', 'camera2 2, facing back')])
    expect(p?.deviceId).toBe('x2')
  })

  it('never guesses the main camera, a front camera, a named telephoto or a tiny helper sensor', () => {
    const c = ultraCandidates([
      cam('main', 'camera2 0, facing back', { isDefault: true }),
      cam('front', 'camera2 1, facing front'),
      cam('tele', 'Back Telephoto Camera'),
      cam('depth', 'camera2 3, facing back', { maxPixels: 1600 * 1200 }),
    ])
    expect(c).toEqual([])
    expect(pickUltraWide([cam('main', 'camera2 0, facing back', { isDefault: true })])).toBeNull()
  })

  it('names cameras in Vietnamese for the picker', () => {
    expect(cameraDisplayName('camera2 2, facing back', 1)).toBe('Camera sau 2')
    expect(cameraDisplayName('camera2 2, facing back', 1, { ultra: true })).toBe('Góc rộng 0.5–0.6x')
    expect(cameraDisplayName('camera2 0, facing back', 0, { main: true })).toBe('Ống chính 1x')
    expect(cameraDisplayName('Back Telephoto Camera', 2)).toBe('Back Telephoto Camera')
    expect(cameraDisplayName('', 2)).toBe('Camera sau 3')
  })
})
