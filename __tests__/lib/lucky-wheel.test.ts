import {
  MAX_DRAW, MAX_ITEMS, MAX_ITEM_LENGTH, MAX_SHARE_LENGTH, MAX_WEIGHT, decodeShare, drawMany, encodeShare, formatOdds, landOnSlice, makeTeams, odds,
  parseEntry, pickWeighted, prizeName, sanitizeWheel, shuffle, sliceAt, teamCount, teamSizes, teamsText, type Rand,
} from '@/lib/lucky-wheel'

/** Small seeded generator (mulberry32), so a failing run can be repeated. */
function seeded(seed: number): Rand {
  let a = seed >>> 0
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
  }
}

describe('weights', () => {
  it('reads "x3", "×3" and "*3" at the end of an entry', () => {
    expect(parseEntry('Phở x3')).toEqual({ label: 'Phở', weight: 3 })
    expect(parseEntry('  Bún bò 🥣 ×2 ')).toEqual({ label: 'Bún bò 🥣', weight: 2 })
    expect(parseEntry('Phở*3')).toEqual({ label: 'Phở', weight: 3 })
    expect(parseEntry('Cơm tấm * 10')).toEqual({ label: 'Cơm tấm', weight: 10 })
    expect(parseEntry('Phở x 4')).toEqual({ label: 'Phở', weight: 4 })
  })
  it('leaves names alone', () => {
    for (const name of ['Max2', 'Linux3', 'Phởx3', '2× Dare 🔥', 'Lựa chọn 1', 'x3', '*3', '6', 'Truth 💬', 'iPhone X', 'Phở x', 'Phở x0', 'Phở x1234', ''])
      expect(parseEntry(name)).toEqual({ label: name, weight: 1 })
  })
  it('lets a name really end in "x2" by writing x1 after it', () => {
    expect(parseEntry('Dự án x2 x1')).toEqual({ label: 'Dự án x2', weight: 1 })
    expect(parseEntry('Combo *2 x3')).toEqual({ label: 'Combo *2', weight: 3 })
  })
  it('caps a huge weight', () => {
    expect(parseEntry('Phở x999')).toEqual({ label: 'Phở', weight: MAX_WEIGHT })
  })
  it('shows odds as percentages', () => {
    expect(odds([3, 1])).toEqual([75, 25])
    expect(odds([1, 1, 1])).toEqual([33.3, 33.3, 33.3])
    expect(odds([])).toEqual([])
    expect(odds([0, 0])).toEqual([0, 0])
    expect([75, 33.3, 0.5].map(formatOdds)).toEqual(['75%', '33,3%', '0,5%'])
  })
  it('draws in proportion to the weights', () => {
    const weights = [3, 1, 0, 6]
    for (const seed of [1, 2, 3]) {
      const rand = seeded(seed)
      const hits = [0, 0, 0, 0]
      const runs = 20000
      for (let i = 0; i < runs; i++) hits[pickWeighted(weights, rand)]++
      expect(hits[2]).toBe(0)
      expect(hits[0] / runs).toBeCloseTo(0.3, 1)
      expect(hits[1] / runs).toBeCloseTo(0.1, 1)
      expect(hits[3] / runs).toBeCloseTo(0.6, 1)
      expect(Math.abs(hits[0] / runs - 0.3)).toBeLessThan(0.015)
    }
    // every ticket maps to exactly one entry
    expect(Array.from({ length: 10 }, (_, t) => pickWeighted(weights, () => t))).toEqual([0, 0, 0, 1, 3, 3, 3, 3, 3, 3])
    expect(pickWeighted([], seeded(1))).toBe(-1)
    expect(pickWeighted([0, 0], seeded(1))).toBe(-1)
  })
  it('puts the pointer inside the slice it was sent to, whatever the widths', () => {
    for (const weights of [[1, 1], [3, 1], [1, 20, 1], [5, 1, 1, 1, 7, 2], Array.from({ length: 100 }, (_, i) => 1 + (i % 4))]) {
      for (let i = 0; i < weights.length; i++) for (const spot of [0, 0.5, 0.999]) for (const start of [0, 123.4, 98765.4]) {
        const end = landOnSlice(i, weights, start, 2, spot)
        expect(sliceAt(end, weights)).toBe(i)
        expect(end - start).toBeGreaterThanOrEqual(720)
        expect(end - start).toBeLessThan(1080)
      }
    }
    // a wheel at rest points at the first slice; a tiny clockwise turn brings the last one under the pointer
    expect([sliceAt(0, [3, 1]), sliceAt(1, [3, 1]), sliceAt(-269, [3, 1]), sliceAt(-271, [3, 1])]).toEqual([0, 1, 0, 1])
  })
})

describe('drawing several at once', () => {
  it('gives different winners, in order', () => {
    const rand = seeded(7)
    for (let run = 0; run < 200; run++) {
      const got = drawMany([1, 1, 5, 1, 2, 1], 4, rand)
      expect(got).toHaveLength(4)
      expect(new Set(got).size).toBe(4)
      got.forEach((i) => expect(i >= 0 && i < 6).toBe(true))
    }
  })
  it('stops when there is nobody left', () => {
    expect(drawMany([1, 1, 1], 10, seeded(1)).slice().sort()).toEqual([0, 1, 2])
    expect(drawMany([], 3, seeded(1))).toEqual([])
    expect(drawMany([2, 0], 2, seeded(1))).toEqual([0])
    expect(drawMany([1, 1], 0, seeded(1))).toEqual([])
  })
  it('favours the heavy entry for first place', () => {
    const rand = seeded(11)
    let first = 0
    for (let run = 0; run < 5000; run++) if (drawMany([8, 1, 1], 2, rand)[0] === 0) first++
    expect(first / 5000).toBeCloseTo(0.8, 1)
  })
  it('names the prizes', () => {
    expect([0, 1, 2, 3, 9].map(prizeName)).toEqual(['Giải nhất', 'Giải nhì', 'Giải ba', 'Giải 4', 'Giải 10'])
  })
})

describe('teams', () => {
  const people = (n: number) => Array.from({ length: n }, (_, i) => `P${i}`)

  it('keeps sizes within one of each other and uses everybody exactly once', () => {
    const rand = seeded(42)
    for (let n = 0; n <= 40; n++) for (const by of ['teams', 'size'] as const) for (let count = 1; count <= 12; count++) {
      const names = people(n)
      const teams = makeTeams(names, { by, count }, rand)
      expect(teams.reduce<string[]>((all, t) => all.concat(t), []).sort()).toEqual(names.slice().sort())
      const sizes = teams.map((t) => t.length)
      if (n > 0) {
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1)
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(1)
        if (by === 'teams') expect(teams).toHaveLength(Math.min(n, count))
        else expect(Math.max(...sizes)).toBeLessThanOrEqual(count)
      } else {
        expect(teams).toEqual([])
      }
      expect(sizes).toEqual(teamSizes(n, { by, count }))
    }
  })
  it('handles one person, more teams than people and odd plans', () => {
    expect(makeTeams(['An'], { by: 'teams', count: 2 }, seeded(1))).toEqual([['An']])
    expect(makeTeams(['An', 'Bình'], { by: 'teams', count: 5 }, seeded(1)).map((t) => t.length)).toEqual([1, 1])
    expect(teamSizes(7, { by: 'size', count: 3 })).toEqual([3, 2, 2])
    expect(teamSizes(7, { by: 'teams', count: 2 })).toEqual([4, 3])
    expect(teamCount(5, { by: 'teams', count: 0 })).toBe(1)
    expect(teamCount(5, { by: 'size', count: -3 })).toBe(5)
    expect(teamCount(5, { by: 'teams', count: NaN })).toBe(1)
    expect(teamCount(5, { by: 'teams', count: 2.9 })).toBe(2)
  })
  it('treats two people with the same name as two people, and keeps accents and emoji whole', () => {
    const names = ['An', 'An', 'Nguyễn Thị Ánh', '👨‍👩‍👧 Nhà Bình', 'Đỗ Ý 🎉', 'An']
    const teams = makeTeams(names, { by: 'teams', count: 3 }, seeded(5))
    const all = teams.reduce<string[]>((a, t) => a.concat(t), [])
    expect(all.filter((n) => n === 'An')).toHaveLength(3)
    expect(all.slice().sort()).toEqual(names.slice().sort())
  })
  it('really mixes: every person reaches every team over many runs', () => {
    const rand = seeded(9)
    const seen = new Set<string>()
    for (let run = 0; run < 300; run++) makeTeams(people(6), { by: 'teams', count: 3 }, rand).forEach((t, i) => t.forEach((p) => seen.add(`${p}@${i}`)))
    expect(seen.size).toBe(18)
    const order = shuffle(people(50), rand)
    expect(order).not.toEqual(people(50))
    expect(order.slice().sort()).toEqual(people(50).sort())
  })
  it('does not change the list it was given', () => {
    const names = people(9)
    makeTeams(names, { by: 'size', count: 2 }, seeded(3))
    expect(names).toEqual(people(9))
  })
  it('writes the result for a chat', () => {
    expect(teamsText([['An', 'Bình'], ['Chi']])).toBe('Đội 1: An, Bình\nĐội 2: Chi')
    expect(teamsText([])).toBe('')
  })
})

describe('share link', () => {
  it('carries a list there and back, accents, emoji and weights included', () => {
    const items = ['Nguyễn Văn An', 'Phở 🍜 x3', '👨‍👩‍👧 Nhà Bình', 'a,b;c', 'Đỗ Ý*2']
    const code = encodeShare(items)!
    expect(code).toMatch(/^v1\.[A-Za-z0-9_-]+$/)
    expect(decodeShare(code)).toEqual(items)
    const full = Array.from({ length: MAX_ITEMS }, (_, i) => `Nguyễn Thị Hồng Nhung ${i}`)
    expect(decodeShare(encodeShare(full)!)).toEqual(full)
  })
  it('refuses a list too long to send', () => {
    expect(encodeShare(Array.from({ length: MAX_ITEMS }, () => 'ễ'.repeat(MAX_ITEM_LENGTH)))).toBeNull()
    expect(encodeShare(['\ud800', 'b'])).toBeNull() // half an emoji can't be written as text
  })
  it('reads links defensively', () => {
    const enc = (text: string) => `v1.${Buffer.from(text, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
    for (const bad of [null, undefined, 42, {}, '', 'v1.', 'v2.QQ', 'QQ', 'v1.QQ==', 'v1.<script>', 'v1.Q', `v1.${'A'.repeat(MAX_SHARE_LENGTH)}`, enc('một mình'), enc('\n\n \n'), 'v1._w', 'v1.4pyT4p']) {
      expect(decodeShare(bad)).toBeNull()
    }
    // too many, too long, blank lines, markup, control characters and direction marks
    expect(decodeShare(enc(Array.from({ length: 500 }, (_, i) => `n${i}`).join('\n')))).toHaveLength(MAX_ITEMS)
    expect(decodeShare(enc(`${'x'.repeat(500)}\n\n  b  `))).toEqual(['x'.repeat(MAX_ITEM_LENGTH), 'b'])
    expect(decodeShare(enc('<img src=x onerror=alert(1)>\r\nb'))).toEqual(['<img src=x onerror=alert(1)>', 'b'])
    expect(decodeShare(enc('An\u202egnoH\u0000\u0007\n\u200bB\ufeffình\u2066'))).toEqual(['AngnoH', 'Bình'])
  })
})

describe('saved wheel', () => {
  it('reads the newer settings and falls back when they are missing or wrong', () => {
    const base = { items: ['a', 'b'] }
    expect(sanitizeWheel({ ...base, muted: true, draw: 3, ranked: true }, 7, 5)).toMatchObject({ muted: true, draw: 3, ranked: true })
    expect(sanitizeWheel(base, 7, 5)).toMatchObject({ muted: false, draw: 1, ranked: false })
    for (const draw of [0, -1, 2.5, '3', MAX_DRAW + 1, null]) expect(sanitizeWheel({ ...base, draw, muted: 'yes', ranked: 1 }, 7, 5)).toMatchObject({ muted: false, draw: 1, ranked: false })
    expect(sanitizeWheel({ ...base, draw: MAX_DRAW }, 7, 5)?.draw).toBe(MAX_DRAW)
  })
})
