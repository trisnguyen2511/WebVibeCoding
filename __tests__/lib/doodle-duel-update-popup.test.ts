import { LATEST_RELEASE, RELEASE_NOTES, type ReleaseNote } from '@/lib/games/doodle-duel/changelog'
import {
  UPDATE_POPUP_MAX,
  markSeen,
  noteTitle,
  parseWhatsNewPrefs,
  shouldShowUpdatePopup,
  updateCountLabel,
  updateSummary,
} from '@/lib/games/doodle-duel/update-popup'

const note = (version: number, title = `🎯 Bản ${version}`, emoji = '🎯'): ReleaseNote => ({ version, date: '2026-12-20', title, emoji, items: [`Mục ${version}`] })
const NOTES = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((v) => note(v))

describe('doodle-duel update popup — which notes', () => {
  it('lists only releases newer than lastSeen, newest first', () => {
    const s = updateSummary(NOTES, 7)
    expect(s.count).toBe(3)
    expect(s.highlights.map((h) => h.version)).toEqual([10, 9, 8])
    expect(s.more).toBe(0)
  })

  it('caps highlights and counts the rest as "more"', () => {
    const s = updateSummary(NOTES, 0)
    expect(s.count).toBe(10)
    expect(s.highlights).toHaveLength(UPDATE_POPUP_MAX)
    expect(s.highlights[0].version).toBe(10)
    expect(s.more).toBe(10 - UPDATE_POPUP_MAX)
    expect(updateSummary(NOTES, 0, 2).highlights.map((h) => h.version)).toEqual([10, 9])
  })

  it('sorts even if notes come unordered', () => {
    const s = updateSummary([note(3), note(5), note(4)], 2)
    expect(s.highlights.map((h) => h.version)).toEqual([5, 4, 3])
  })

  it('is empty when everything is seen', () => {
    expect(updateSummary(NOTES, 10)).toEqual({ count: 0, highlights: [], more: 0 })
    expect(updateSummary(NOTES, 99).count).toBe(0)
  })

  it('makes one-line titles without the leading emoji and keeps items', () => {
    expect(noteTitle({ title: '🔥 Chuỗi ngày', emoji: '🔥' })).toBe('Chuỗi ngày')
    expect(noteTitle({ title: 'Ra mắt', emoji: '🎉' })).toBe('Ra mắt')
    const h = updateSummary(NOTES, 9).highlights[0]
    expect(h).toEqual({ version: 10, emoji: '🎯', title: 'Bản 10', items: ['Mục 10'] })
  })

  it('a player last seen at v64 gets the real changelog, capped, newest first', () => {
    const s = updateSummary(RELEASE_NOTES, 64)
    expect(s.count).toBe(RELEASE_NOTES.filter((n) => n.version > 64).length)
    expect(s.highlights[0].version).toBe(LATEST_RELEASE)
    expect(s.highlights.length).toBeLessThanOrEqual(UPDATE_POPUP_MAX)
    for (const h of s.highlights) {
      expect(h.title).not.toContain('\n')
      expect(h.title.length).toBeGreaterThan(0)
    }
  })
})

describe('doodle-duel update popup — who sees it', () => {
  it('never shows to brand-new players (no matches)', () => {
    expect(shouldShowUpdatePopup({ lastSeen: 64, latest: 86, matches: 0 })).toBe(false)
  })

  it('never shows without a stored board marker', () => {
    expect(shouldShowUpdatePopup({ lastSeen: null, latest: 86, matches: 12 })).toBe(false)
  })

  it('shows to a returning player who is behind', () => {
    expect(shouldShowUpdatePopup({ lastSeen: 64, latest: 86, matches: 3 })).toBe(true)
  })

  it('never shows twice for the same version', () => {
    const seen = markSeen({ show: true, seen: 64 }, 86)
    expect(shouldShowUpdatePopup({ lastSeen: seen.seen, latest: 86, matches: 3 })).toBe(false)
    expect(shouldShowUpdatePopup({ lastSeen: seen.seen, latest: 87, matches: 3 })).toBe(true)
  })
})

describe('doodle-duel update popup — shared board marker', () => {
  it('parses the board prefs and rejects junk', () => {
    expect(parseWhatsNewPrefs(JSON.stringify({ show: false, seen: 64 }))).toEqual({ show: false, seen: 64 })
    expect(parseWhatsNewPrefs(JSON.stringify({ seen: 70 }))).toEqual({ show: true, seen: 70 })
    expect(parseWhatsNewPrefs(null)).toBeNull()
    expect(parseWhatsNewPrefs('{oops')).toBeNull()
    expect(parseWhatsNewPrefs('null')).toBeNull()
    expect(parseWhatsNewPrefs(JSON.stringify({ show: true }))).toBeNull()
    expect(parseWhatsNewPrefs(JSON.stringify({ seen: 'x' }))).toBeNull()
  })

  it('marking seen keeps the board on/off choice and never moves backwards', () => {
    expect(markSeen({ show: false, seen: 64 }, 86)).toEqual({ show: false, seen: 86 })
    expect(markSeen({ show: true, seen: 90 }, 86)).toEqual({ show: true, seen: 90 })
    expect(markSeen(null, 86)).toEqual({ show: true, seen: 86 })
  })

  it('labels the count', () => {
    expect(updateCountLabel(22)).toBe('22 bản cập nhật')
    expect(updateCountLabel(-1)).toBe('0 bản cập nhật')
  })
})
