import { finer, forgetGraphics, graphics, onGraphics, setGraphics, smooth } from '@/lib/games/ar/graphics'
import { Pace, SHARPNESS } from '@/lib/games/ar/pace'

beforeEach(() => { localStorage.clear(); forgetGraphics() })

it('mặc định có khử răng cưa; đổi thì nhớ cho lần sau và báo cho màn đang mở', () => {
  expect([graphics(), smooth(), finer()]).toEqual(['dep', true, 1])
  const told = jest.fn()
  const stop = onGraphics(told)
  setGraphics('nhe')
  expect([smooth(), told.mock.calls.length]).toEqual([false, 1])
  forgetGraphics()
  expect(graphics()).toBe('nhe')
  stop()
  setGraphics('net')
  expect([smooth(), told.mock.calls.length]).toEqual([true, 1])
})

it('mức càng cao thì càng nhiều điểm ảnh, kể cả đang chơi dở', () => {
  const pace = new Pace()
  const at = (['nhe', 'dep', 'net'] as const).map((g) => { setGraphics(g); return pace.sharpness })
  expect(at[0]).toBeLessThan(at[1])
  expect(at[1]).toBe(SHARPNESS[0])
  expect(at[2]).toBeGreaterThan(at[1])
})

it('lưu thứ lạ hay không lưu được thì vẫn đổi được cho lúc này', () => {
  localStorage.setItem('wv-ar-do-hoa', 'toString')
  expect(graphics()).toBe('dep')
  const set = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  setGraphics('net')
  expect(graphics()).toBe('net')
  set.mockRestore()
})
