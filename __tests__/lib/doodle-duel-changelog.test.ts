import { LATEST_RELEASE, RELEASE_NOTES, releasePage, unseenCount } from '@/lib/games/doodle-duel/changelog'

describe('doodle-duel release notes', () => {
  it('are listed newest first with unique versions and real content', () => {
    for (let i = 1; i < RELEASE_NOTES.length; i++) expect(RELEASE_NOTES[i - 1].version).toBeGreaterThan(RELEASE_NOTES[i].version)
    expect(LATEST_RELEASE).toBe(RELEASE_NOTES[0].version)
    for (const n of RELEASE_NOTES) {
      expect(n.items.length).toBeGreaterThan(0)
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('pages are clamped and cover every note exactly once', () => {
    const per = 2
    const { pages } = releasePage(0, per)
    const all = Array.from({ length: pages }, (_, i) => releasePage(i, per).notes).flat()
    expect(all.map((n) => n.version)).toEqual(RELEASE_NOTES.map((n) => n.version))
    expect(releasePage(99, per).page).toBe(pages - 1)
    expect(releasePage(-3, per).page).toBe(0)
  })

  it('counts releases you have not seen yet', () => {
    expect(unseenCount(LATEST_RELEASE)).toBe(0)
    expect(unseenCount(0)).toBe(RELEASE_NOTES.length)
  })
})
