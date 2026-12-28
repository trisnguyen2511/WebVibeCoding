import { lostByPull, lostBySync, namesOf } from '@/lib/timeline-sync'
import type { Task } from '@/lib/timeline-types'

const mk = (id: string, updatedAt: string): Task => ({ id, projectId: 'p', title: `Task ${id}`, status: 'todo', timeEntries: [], order: 0, createdAt: '2026-01-01', updatedAt })
const ids = (t: Task[]) => t.map((x) => x.id).join('')

it('warns about cloud tasks a sync would lose', () => {
  const local = [mk('a', '2026-01-05'), mk('b', '2026-01-05')]
  expect(ids(lostBySync(local, [mk('a', '2026-01-05'), mk('b', '2026-01-04')], '2026-01-05'))).toBe('')
  expect(ids(lostBySync(local, [mk('a', '2026-01-06')], '2026-01-05'))).toBe('a')
  // Missing here: added there after the last sync, or deleted here before it.
  const cloud = [mk('new', '2026-01-07'), mk('gone', '2026-01-02')]
  expect(ids(lostBySync(local, cloud, '2026-01-05'))).toBe('new')
  expect(ids(lostBySync(local, cloud, null))).toBe('newgone')
})

it('warns about newer tasks here before a pull', () => {
  const local = [mk('a', '2026-01-05'), mk('only-here', '2026-01-09')]
  expect(ids(lostByPull(local, [mk('a', '2026-01-04')]))).toBe('a')
  expect(ids(lostByPull(local, [mk('a', '2026-01-05'), mk('c', '2026-01-09')]))).toBe('')
})

it('names a few tasks', () => {
  expect(namesOf(['1', '2', '3', '4', '5'].map((i) => mk(i, '')))).toBe('• Task 1\n• Task 2\n• Task 3\n• and 2 more')
})
