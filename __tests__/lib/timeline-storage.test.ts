import { getProjects, getTasks, importData, sanitizeProjects, sanitizeTasks } from '@/lib/timeline-storage'
import type { ExportData, Project } from '@/lib/timeline-types'

beforeEach(() => localStorage.clear())

const project: Project = {
  id: 'p1', name: 'Dự án Đà Lạt', sprintConfig: { defaultStartDayOfWeek: 1, defaultWeeksPerSprint: 2 },
  sprints: [{ id: 's1', name: 'Sprint 1', startDate: '2026-01-05', endDate: '2026-01-18', isManual: false }],
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
}

it('keeps a well-formed project exactly as saved', () => {
  expect(sanitizeProjects([project])).toEqual([project])
})

it.each(['{bad', 'null', '42', '"x"', '{}', '[null,1,"a",{},[]]'])('reads %s in storage as no projects and no tasks', (raw) => {
  localStorage.setItem('timeline:projects', raw)
  localStorage.setItem('timeline:tasks', raw)
  expect(getProjects()).toEqual([])
  expect(getTasks('p1')).toEqual([])
})

it('fills in what the screens read without checking', () => {
  const [p] = sanitizeProjects([{ id: 'p2', name: 'ok', sprints: 'x', tasks: 7 }, { id: 1, name: null }, { id: 'p3' }])
  expect(p.id).toBe('p2')
  expect(p.sprints).toEqual([])
  expect(p.sprintConfig).toEqual({ defaultStartDayOfWeek: 1, defaultWeeksPerSprint: 2 })
  expect(typeof p.updatedAt).toBe('string')
  expect(sanitizeProjects([{ ...project, sprints: [null, { id: 's' }, project.sprints[0]] }])[0].sprints).toEqual(project.sprints)
})

it('drops tasks without an id or project and repairs the rest', () => {
  const tasks = sanitizeTasks([null, { id: 't0' }, { id: 't1', projectId: 'p1', timeEntries: 'x', order: 'NaN' }])
  expect(tasks).toHaveLength(1)
  expect(tasks[0]).toMatchObject({ id: 't1', projectId: 'p1', title: '', timeEntries: [], order: 0 })
})

it('an import with broken rows does not poison the list', () => {
  importData({ version: '1.0', exportedAt: '', projects: [null, project], tasks: [null] } as unknown as ExportData)
  expect(getProjects()).toEqual([project])
  expect(getTasks('p1')).toEqual([])
})
