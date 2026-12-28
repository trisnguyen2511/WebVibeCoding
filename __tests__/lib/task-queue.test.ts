import { foldText, moveInQueue, putBack, readTasks, sameTasks, type Task } from '@/app/tools/task-queue/_lib/queue'

const mk = (id: string, state: Task['state'] = 'pending', over: Partial<Task> = {}): Task =>
  ({ id, name: `Task ${id}`, state, partialPercent: 50, timerMs: 0, timerRunning: false, createdAt: 1, ...over })
const ids = (t: Task[]) => t.map((x) => x.id).join('')

it('moves past finished tasks and stops at the ends', () => {
  const list = [mk('a'), mk('d', 'done'), mk('b'), mk('c')]
  expect(ids(moveInQueue(list, 'b', -1))).toBe('bdac')
  expect(ids(moveInQueue(list, 'a', 1))).toBe('bdac')
  expect(moveInQueue(list, 'a', -1)).toBe(list)
  expect(moveInQueue(list, 'c', 1)).toBe(list)
  expect(moveInQueue([mk('a'), mk('d', 'done')], 'a', 1)).toHaveLength(2)
  expect(moveInQueue(list, 'x', 1)).toBe(list)
})

it('puts removed tasks back without losing later changes', () => {
  const list = [mk('a'), mk('b', 'done'), mk('c'), mk('d', 'done')]
  const removed = list.map((task, index) => ({ task, index })).filter((r) => r.task.state === 'done')
  expect(ids(putBack([mk('a'), mk('c')], removed))).toBe('abcd')
  expect(ids(putBack([mk('a'), mk('c'), mk('e')], removed))).toBe('abcde')
  expect(ids(putBack(list, removed))).toBe('abcd')
  expect(putBack([], [{ task: mk('a', 'pending', { timerRunning: true }), index: 5 }])[0].timerRunning).toBe(false)
})

it('reads saved tasks, stops timers and drops damaged ones', () => {
  for (const bad of [null, undefined, 1, 'x', {}]) expect(readTasks(bad)).toBeNull()
  expect(readTasks([null, 1, { id: 1 }, { id: 'a', name: ' ' }])).toEqual([])
  expect(readTasks([{ id: 'a', name: 'A', state: '??', timerMs: -5, partialPercent: 900 }, { id: 'a', name: 'again' }]))
    .toEqual([{ id: 'a', name: 'A', state: 'pending', timerMs: 0, partialPercent: 100, timerRunning: false, createdAt: 0 }])
  const full = mk('a', 'partial', { linkTitles: { 'https://x.vn': 'X' }, timerMs: 1500 })
  expect(readTasks([{ ...full, timerRunning: true }])).toEqual([full])
})

it('compares lists by what people see', () => {
  expect(sameTasks([mk('a')], [mk('a', 'pending', { timerRunning: true, createdAt: 9, partialPercent: 10 })])).toBe(true)
  expect(sameTasks([mk('a')], [mk('a', 'done')])).toBe(false)
  expect(sameTasks([mk('a'), mk('b')], [mk('b'), mk('a')])).toBe(false)
})

it('searches without accents', () => expect(foldText('Đặt Bàn')).toBe('dat ban'))
