import {
  Measure,
  SHARE_GAME_PATH,
  buildShareCard,
  ellipsize,
  fitBlock,
  fitLine,
  formatRankDelta,
  formatShareDate,
  mostUsedWeapon,
  outcomeLine,
  outcomeWord,
  shareFileName,
  shareMessage,
  shareUrl,
  wrapLines,
} from '@/lib/games/doodle-duel/share-card'
import { WEAPONS } from '@/lib/games/doodle-duel/weapons'
import { RANK_TIERS } from '@/lib/games/doodle-duel/rank'

// Every code point is 0.5em wide: easy to reason about.
const measure: Measure = (t, size) => Array.from(t).length * size * 0.5

const base = {
  outcome: 'win' as const,
  oppName: 'Bù Nhìn Tập Đánh',
  oppAvatar: '🎃',
  arenaId: 'rooftop' as const,
  gloveId: 'arcane',
  durationMs: 65_000,
  hpLeft: 120.4,
  maxHp: 300,
  oppHpLeft: 0,
  oppMaxHp: 400,
  damageDealt: 300.2,
  bestCombo: 4,
  perfects: 3,
  weapons: [WEAPONS[1].id, WEAPONS[0].id, WEAPONS[1].id],
  rank: null,
  date: new Date(2026, 11, 20, 9, 5),
  origin: 'https://www.example.app',
}

describe('doodle-duel share card — data', () => {
  it('words and lines for each outcome', () => {
    expect(outcomeWord('win')).toBe('THẮNG')
    expect(outcomeWord('lose')).toBe('THUA')
    expect(outcomeWord('draw')).toBe('HÒA')
    expect(outcomeLine('win', '🎃', 'Bù')).toBe('Đã hạ 🎃 Bù')
    expect(outcomeLine('draw', '🤖', 'Bot')).toContain('Hòa')
  })

  it('most-used weapon: highest count, ties to whoever got there first, empty → null', () => {
    expect(mostUsedWeapon([])).toBeNull()
    expect(mostUsedWeapon(['a', 'b', 'b', 'a'])).toBe('b')
    expect(mostUsedWeapon(['a', 'b', 'c', 'c', 'a'])).toBe('c')
    expect(mostUsedWeapon(['x'])).toBe('x')
  })

  it('dates, file names, rank deltas', () => {
    expect(formatShareDate(new Date(2026, 0, 3))).toBe('03/01/2026')
    expect(shareFileName(new Date(2026, 11, 20, 9, 5))).toBe('doodle-duel-20261220-0905.png')
    expect(formatRankDelta(24)).toBe('+24')
    expect(formatRankDelta(-8)).toBe('−8')
    expect(formatRankDelta(0)).toBe('±0')
  })

  it('URL: origin + game path, scheme-less label; junk origin falls back to the path', () => {
    expect(shareUrl('https://www.example.app/')).toEqual({ url: `https://www.example.app${SHARE_GAME_PATH}`, label: `example.app${SHARE_GAME_PATH}` })
    expect(shareUrl('http://localhost:3214').label).toBe(`localhost:3214${SHARE_GAME_PATH}`)
    expect(shareUrl('null')).toEqual({ url: SHARE_GAME_PATH, label: SHARE_GAME_PATH })
  })

  it('builds the card from the match summary', () => {
    const d = buildShareCard(base)
    expect(d.arena).toBe('Sân Thượng Hoàng Hôn')
    expect(d.glove).toBe('Tay Phép Tím')
    expect(d.date).toBe('20/12/2026')
    const byLabel = Object.fromEntries(d.stats.map((s) => [s.label, s]))
    expect(byLabel['Thời gian'].value).toBe('1:05')
    expect(byLabel['Máu còn'].value).toBe('121')
    expect(byLabel['Máu còn'].note).toBe('/ 300')
    expect(byLabel['Sát thương'].value).toBe('300')
    expect(byLabel['Combo cao nhất'].value).toBe('x4')
    expect(byLabel['Nét hoàn hảo'].value).toBe('3')
    expect(byLabel['Vũ khí ruột'].value).toBe(WEAPONS[1].emoji)
    expect(byLabel['Vũ khí ruột'].note).toBe(WEAPONS[1].name)
    expect(d.rank).toBeNull()
    expect(d.url).toBe(`https://www.example.app${SHARE_GAME_PATH}`)
  })

  it('a loss shows the opponent\'s HP left instead; no weapons → a dash; blank name → "Đối thủ"', () => {
    const d = buildShareCard({ ...base, outcome: 'lose', weapons: [], oppName: '  ', hpLeft: 0, oppHpLeft: 34.2 })
    expect(d.stats.find((s) => s.label === 'Máu còn')).toBeUndefined()
    const opp = d.stats.find((s) => s.label === 'Địch còn')
    expect(opp?.value).toBe('35')
    expect(opp?.note).toBe('/ 400')
    expect(d.stats.find((s) => s.label === 'Vũ khí ruột')?.value).toBe('—')
    expect(d.oppName).toBe('Đối thủ')
    expect(buildShareCard({ ...base, hpLeft: NaN }).stats[1].value).toBe('0')
  })

  it('rank change and promotion', () => {
    const gold = RANK_TIERS.find((t) => t.name === 'Vàng')
    if (!gold) throw new Error('no gold tier')
    const d = buildShareCard({ ...base, rank: { state: { v: 1, points: gold.min + 4, best: gold.min + 4, streak: 2, played: 9, won: 6 }, delta: 24, promoted: gold } })
    expect(d.rank).toEqual({ emoji: gold.emoji, tierName: 'Vàng', delta: '+24', points: gold.min + 4, promoted: true })
  })

  it('share message names the opponent and carries the link', () => {
    const m = shareMessage(buildShareCard(base))
    expect(m).toContain('THẮNG')
    expect(m).toContain('Bù Nhìn Tập Đánh')
    expect(m).toContain(SHARE_GAME_PATH)
  })
})

describe('doodle-duel share card — text fitting', () => {
  it('ellipsize keeps short text and cuts long text (emoji stay whole)', () => {
    expect(ellipsize('abc', 100, 10, measure)).toBe('abc')
    const cut = ellipsize('abcdefghij', 30, 10, measure) // 6 slots
    expect(cut).toBe('abcde…')
    expect(measure(cut, 10)).toBeLessThanOrEqual(30)
    expect(ellipsize('🎃🎃🎃🎃🎃', 15, 10, measure)).toBe('🎃🎃…')
    expect(ellipsize('abc', 1, 10, measure)).toBe('…')
  })

  it('fitLine shrinks before it cuts', () => {
    expect(fitLine('abcd', 200, 60, 20, measure)).toEqual({ text: 'abcd', size: 60 })
    const f = fitLine('abcdefghij', 200, 60, 20, measure) // fits at 40
    expect(f).toEqual({ text: 'abcdefghij', size: 40 })
    const g = fitLine('a'.repeat(40), 200, 60, 20, measure)
    expect(g.size).toBe(20)
    expect(g.text.endsWith('…')).toBe(true)
    expect(measure(g.text, 20)).toBeLessThanOrEqual(200)
  })

  it('wrapLines wraps by word, respects maxLines and never overflows', () => {
    expect(wrapLines('aa bb cc', 20, 10, 3, measure)).toEqual(['aa', 'bb', 'cc'])
    expect(wrapLines('aa bb', 100, 10, 2, measure)).toEqual(['aa bb'])
    const two = wrapLines('one two three four five six', 40, 10, 2, measure)
    expect(two).toHaveLength(2)
    expect(two[1].endsWith('…')).toBe(true)
    for (const l of two) expect(measure(l, 10)).toBeLessThanOrEqual(40)
    const long = wrapLines('Siêuuuuuuuuuuuuuuuuuuuuuu dài', 40, 10, 2, measure)
    expect(long[0].endsWith('…')).toBe(true)
    for (const l of long) expect(measure(l, 10)).toBeLessThanOrEqual(40)
    expect(wrapLines('   ', 40, 10, 2, measure)).toEqual([])
  })

  it('fitBlock: one line when it can, else wrapped at the minimum size', () => {
    expect(fitBlock('ab cd', 100, 40, 20, 2, measure)).toEqual({ lines: ['ab cd'], size: 40 })
    const b = fitBlock('Người Tuyết Tập Đánh Siêu Cấp Vũ Trụ', 200, 60, 20, 2, measure)
    expect(b.size).toBe(20)
    expect(b.lines.length).toBeLessThanOrEqual(2)
    for (const l of b.lines) expect(measure(l, 20)).toBeLessThanOrEqual(200)
  })
})
