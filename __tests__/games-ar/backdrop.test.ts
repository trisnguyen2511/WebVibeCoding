import { backdrop, forgetBackdrop, onBackdrop, setBackdrop } from '@/lib/games/ar/backdrop'

beforeEach(() => { localStorage.clear(); forgetBackdrop() })

it('mặc định thấy căn phòng; tắt nền thì nhớ cho lần sau và báo cho màn đang mở', () => {
  expect(backdrop()).toBe('phong')
  const told = jest.fn()
  const stop = onBackdrop(told)
  setBackdrop('dem')
  expect([backdrop(), told.mock.calls.length]).toEqual(['dem', 1])
  forgetBackdrop()
  expect(backdrop()).toBe('dem')
  stop()
  setBackdrop('phong')
  expect(told).toHaveBeenCalledTimes(1)
  forgetBackdrop()
  expect(backdrop()).toBe('phong')
})

it('trình duyệt không cho lưu, hay lưu thứ lạ, thì vẫn đổi được cho lúc này', () => {
  localStorage.setItem('wv-ar-nen', '{"x":1}')
  expect(backdrop()).toBe('phong')
  const set = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  setBackdrop('dem')
  expect(backdrop()).toBe('dem')
  set.mockRestore()
})
