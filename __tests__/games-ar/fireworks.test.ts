import { addCount, COLORS, COUNTDOWN, dice, KINDS, loadCount, loadMessage, MESSAGE_MAX, MOST_UP, RISE, saveMessage, showOf, Sky, sparksOf, tidyMessage, toMidnight, wordsOf } from '@/lib/games/ar/fireworks'

const run = (s: Sky, seconds: number) => { const all = []; for (let t = 0; t < seconds; t += 1 / 30) all.push(...s.advance(1 / 30)); return all }

test('a rocket goes up and bursts once, a moment later', () => {
  const s = new Sky('a', 1)
  expect(s.launch('cuc', 0.2, -0.4)).toBe(true)
  expect(run(s, RISE - 0.1).map((f) => f.what)).toEqual(['up'])
  expect(run(s, 0.3)).toMatchObject([{ what: 'burst', rocket: { kind: 'cuc', x: 0.2, z: -0.4 } }])
  expect([s.count, s.up.length]).toEqual([1, 0])
})

test('not more in the air than one can look at', () => {
  const s = new Sky('a', 1)
  expect(Array.from({ length: 30 }, () => s.launch('no', 0, 0)).filter(Boolean)).toHaveLength(MOST_UP)
  run(s, 2)
  expect(s.launch('no', 0, 0)).toBe(true)
})

test('every kind is made of sparks that fit', () => {
  for (const { id } of KINDS) for (let color = 0; color < COLORS.length; color++) {
    const list = sparksOf({ kind: id, color, second: (color + 1) % COLORS.length }, dice(3), [[-1, 0], [1, 0.3]])
    expect(list.length).toBeGreaterThan(30)
    expect(list.length).toBeLessThan(800)
    for (const s of list) {
      expect(Math.hypot(...s.to)).toBeLessThan(1.75)
      expect(s.life).toBeGreaterThan(0.3)
      expect(COLORS[s.color]).toBeDefined()
    }
  }
})

test('a message becomes words that can be read', () => {
  expect(wordsOf('Chúc mừng năm mới 2027')).toEqual(['CHÚC', 'MỪNG NĂM', 'MỚI 2027'])
  expect(wordsOf('  Nhớ   em ')).toEqual(['NHỚ EM'])
  expect(wordsOf('')).toEqual([])
  expect(wordsOf('abcdefghijklmnopqrstuvwxyz').every((w) => w.length <= 10)).toBe(true)
  expect(tidyMessage('x'.repeat(99))).toHaveLength(MESSAGE_MAX)
  expect(tidyMessage(null)).toBe('')
})

test('by hand the words take turns', () => {
  const s = new Sky('Chúc mừng năm mới 2027', 1)
  const got = Array.from({ length: 4 }, () => { s.launch('chu', 0, 0); return s.up[s.up.length - 1].word })
  expect(got).toEqual(['CHÚC', 'MỪNG NĂM', 'MỚI 2027', 'CHÚC'])
})

test('the show says the whole message, in order, and ends', () => {
  const s = new Sky('Chúc mừng sinh nhật', 1)
  s.play(true, { x: 1, z: 2, yaw: Math.PI / 2 })
  const all = run(s, 60)
  const up = all.filter((f) => f.what === 'up')
  expect(up.length).toBe(showOf(s.message).length)
  expect(up.filter((f) => f.rocket.word).map((f) => f.rocket.word)).toEqual(wordsOf(s.message))
  expect(s.show).toBeNull()
  // Looking along x: what was ahead (-z) is now at a larger x.
  expect(up.every((f) => f.rocket.x > 1)).toBe(true)
  // The word has the sky to itself.
  const cues = showOf('a')
  const at = cues.find((c) => c.word)!
  expect(cues.filter((c) => c !== at && Math.abs(c.at - at.at) < 1)).toEqual([])
})

test('a show fits in one film, and no word covers another', () => {
  for (const m of ['', 'a', 'Chúc mừng năm mới 2027', 'Chúc mừng sinh nhật', 'Chúc cả nhà năm mới bình an vui vẻ nhé']) {
    const cues = showOf(m, 5)
    expect(cues[cues.length - 1].at + RISE + 2.3).toBeLessThan(30)
    expect(cues[cues.length - 1].at).toBeGreaterThan(10)
    const words = cues.filter((c) => c.word).map((c) => c.at)
    for (let i = 1; i < words.length; i++) expect(words[i] - words[i - 1]).toBeGreaterThan(3)
  }
})

test('stopping the show stops it', () => {
  const s = new Sky('a', 1)
  s.play(true)
  run(s, 3)
  s.play(false)
  run(s, 2)
  expect(run(s, 5)).toEqual([])
})

test('kept on this phone', () => {
  localStorage.clear()
  expect([loadCount(), loadMessage()]).toEqual([0, ''])
  addCount(3)
  addCount(0)
  addCount(4)
  saveMessage('Nhớ em')
  expect([loadCount(), loadMessage()]).toEqual([7, 'Nhớ em'])
})

test('a countdown: ten numbers a second apart, all at once at nought, then the message', () => {
  const cues = showOf('Chúc mừng năm mới', 4, true)
  const words = cues.flatMap((c) => (c.word ? [c.word] : []))
  expect(words).toEqual(['10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'CHÚC', 'MỪNG NĂM', 'MỚI'])
  cues.slice(0, 10).forEach((c, i) => expect(c.at).toBe(i))
  expect(cues.filter((c) => Math.abs(c.at + RISE - COUNTDOWN) < 0.01).length).toBeGreaterThan(2)
  // Gone before the next one is there, which a word of the message is not.
  const dots = [[0, 0]] as const
  expect(Math.max(...sparksOf({ kind: 'chu', color: 0, second: 1, word: '7' }, dice(1), dots).filter((s) => s.size === 1.7).map((s) => s.life + s.late))).toBeLessThan(1.2)
  expect(sparksOf({ kind: 'chu', color: 0, second: 1, word: '2027' }, dice(1), dots)[0].life).toBeGreaterThan(2)
  const s = new Sky('a', 3)
  let most = 0
  s.play(true, undefined, true)
  for (let t = 0; t < 60 && s.show !== null; t += 1 / 30) { s.advance(1 / 30); most = Math.max(most, s.up.length) }
  // Not one of them was turned away.
  expect(s.count).toBe(showOf('a', 1, true).length)
  expect(most).toBeLessThanOrEqual(MOST_UP)
})

test('how long until midnight', () => {
  expect(toMidnight(new Date(2027, 1, 5, 23, 59, 50))).toBe(10)
  expect(toMidnight(new Date(2027, 11, 31, 12))).toBe(12 * 3600)
  expect(toMidnight(new Date(2027, 1, 6))).toBe(24 * 3600)
})
