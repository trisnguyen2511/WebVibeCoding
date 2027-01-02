import { buzz, unlockBeeps, vibrates } from '@/lib/games/real-action/motion'

it('a phone that cannot vibrate beeps the same pattern, once a press has allowed sound', () => {
  const starts: number[] = []
  const gain = { gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() }, connect: jest.fn() }
  class Fake {
    state = 'running'; currentTime = 10; destination = {}
    resume() { return Promise.resolve() }
    createGain() { return gain }
    createOscillator() { return { type: '', frequency: { value: 0 }, connect: jest.fn(), start: (t: number) => starts.push(t), stop: jest.fn() } }
  }
  Object.assign(globalThis, { AudioContext: Fake })
  expect(vibrates()).toBe(false)
  buzz(40)
  expect(starts).toEqual([])
  unlockBeeps()
  buzz([100, 50, 200])
  expect(starts.map((t) => Math.round(t * 1000))).toEqual([10000, 10150])
})
