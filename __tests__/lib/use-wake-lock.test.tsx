import { act, renderHook } from '@testing-library/react'
import { useWakeLock } from '@/lib/use-wake-lock'

const newLock = () => {
  const t = new EventTarget()
  return Object.assign(t, { release: jest.fn(async () => { t.dispatchEvent(new Event('release')) }) })
}
const give = (request: unknown) => Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
const see = (v: 'visible' | 'hidden') => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }

afterEach(() => { see('visible'); delete (navigator as { wakeLock?: unknown }).wakeLock })

test('asks at once, asks again on return, lets go at the end', async () => {
  const locks: ReturnType<typeof newLock>[] = []
  const request = jest.fn(async () => { const l = newLock(); locks.push(l); return l })
  give(request)
  const tell = jest.fn()
  const { unmount } = renderHook(() => useWakeLock(true, tell))
  await act(async () => {})
  expect(request).toHaveBeenCalledTimes(1)
  await act(async () => { see('hidden'); locks[0].dispatchEvent(new Event('release')) })
  await act(async () => { see('visible') })
  expect(request).toHaveBeenCalledTimes(2)
  // Leaving for another app is not a refusal.
  expect(tell.mock.calls.every(([on]) => on === true)).toBe(true)
  unmount()
  expect(locks[1].release).toHaveBeenCalled()
  expect(tell).not.toHaveBeenCalledWith(false)
})

test('says so when the browser cannot, when it refuses, and when it lets go by itself', async () => {
  const tell = jest.fn()
  renderHook(() => useWakeLock(true, tell))
  expect(tell).toHaveBeenLastCalledWith(false)

  give(jest.fn(async () => { throw new Error('battery') }))
  const refused = jest.fn()
  renderHook(() => useWakeLock(true, refused))
  await act(async () => {})
  expect(refused).toHaveBeenLastCalledWith(false)

  const l = newLock()
  give(jest.fn(async () => l))
  const lost = jest.fn()
  renderHook(() => useWakeLock(true, lost))
  await act(async () => {})
  expect(lost).toHaveBeenLastCalledWith(true)
  await act(async () => { l.dispatchEvent(new Event('release')) })
  expect(lost).toHaveBeenLastCalledWith(false)
})

test('does nothing while not active', () => {
  const request = jest.fn()
  give(request)
  renderHook(() => useWakeLock(false))
  expect(request).not.toHaveBeenCalled()
})
