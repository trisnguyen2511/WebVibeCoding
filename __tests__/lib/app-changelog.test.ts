import pkg from '@/package.json'
import { APP_VERSION, RELEASES, compareVersions, formatReleaseDate, releasePage } from '@/lib/app-changelog'

describe('app changelog', () => {
  it('package.json carries the same version as the newest release', () => {
    expect(pkg.version).toBe(APP_VERSION)
  })

  it('lists unique versions newest first, dates never going forward', () => {
    for (let k = 1; k < RELEASES.length; k++) {
      expect(compareVersions(RELEASES[k - 1].version, RELEASES[k].version)).toBeGreaterThan(0)
      expect(RELEASES[k - 1].date >= RELEASES[k].date).toBe(true)
    }
  })

  it('every release is complete but short', () => {
    for (const r of RELEASES) {
      expect(r.version).toMatch(/^\d+\.\d+\.\d+$/)
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(r.title.trim()).not.toBe('')
      expect(r.changes.length).toBeGreaterThan(0)
      for (const c of r.changes) expect(c.text.length).toBeLessThanOrEqual(100)
    }
  })

  it('pages cover every release exactly once and clamp out-of-range pages', () => {
    const { pages } = releasePage(0, 3)
    const all = Array.from({ length: pages }, (_, p) => releasePage(p, 3).items).flat()
    expect(all).toEqual(RELEASES)
    expect(releasePage(999, 3).page).toBe(pages - 1)
    expect(releasePage(-1, 3).page).toBe(0)
  })

  it('compares versions numerically, not alphabetically', () => {
    expect(compareVersions('1.9.0', '1.10.0')).toBeLessThan(0)
    expect(compareVersions('2.0.0', '1.99.9')).toBeGreaterThan(0)
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0)
  })

  it('formats dates the Vietnamese way', () => {
    expect(formatReleaseDate('2026-12-28')).toBe('28/12/2026')
  })
})
