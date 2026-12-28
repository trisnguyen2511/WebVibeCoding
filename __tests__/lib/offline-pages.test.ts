import { existsSync } from 'fs'
import { join } from 'path'
import offlinePages from '@/worker/offline-pages.json'

it('every page saved for offline use exists', () => {
  expect(offlinePages).toContain('/offline')
  expect(new Set(offlinePages).size).toBe(offlinePages.length)
  for (const path of offlinePages) expect([path, existsSync(join(process.cwd(), 'app', path, 'page.tsx'))]).toEqual([path, true])
})
