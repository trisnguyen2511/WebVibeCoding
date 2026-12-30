import { TOOL_HISTORY_KEY, getMostRecentTool, getSlugVisitOrder, getToolHistory, recordToolVisit } from '@/lib/tool-history'

beforeEach(() => localStorage.clear())

it('records visits most recent first, one row per path', () => {
  recordToolVisit('/tools/salary')
  recordToolVisit('/tools/qr-code')
  recordToolVisit('/tools/salary')
  expect(getToolHistory().map((e) => e.path)).toEqual(['/tools/salary', '/tools/qr-code'])
  expect(getMostRecentTool()?.path).toBe('/tools/salary')
  expect(getSlugVisitOrder()).toEqual(['salary', 'qr-code'])
})

it('ignores rows that are not visits instead of crashing on them', () => {
  localStorage.setItem(TOOL_HISTORY_KEY, JSON.stringify([null, 1, 'a', {}, [], { path: 5, visitedAt: 1 }, { path: '/tools/hash' }, { path: '/tools/xi-dach', visitedAt: 7 }]))
  expect(getToolHistory()).toEqual([{ path: '/tools/xi-dach', visitedAt: 7 }])
  expect(getSlugVisitOrder()).toEqual(['xi-dach'])
  expect(() => recordToolVisit('/tools/salary')).not.toThrow()
  expect(getToolHistory().map((e) => e.path)).toEqual(['/tools/salary', '/tools/xi-dach'])
})

it.each(['{bad', 'null', '42', '"x"', '{}'])('treats %s in storage as no history', (raw) => {
  localStorage.setItem(TOOL_HISTORY_KEY, raw)
  expect(getToolHistory()).toEqual([])
  expect(getMostRecentTool()).toBeNull()
})

it('does not throw when storage refuses the write', () => {
  const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })
  expect(() => recordToolVisit('/tools/salary')).not.toThrow()
  spy.mockRestore()
})
