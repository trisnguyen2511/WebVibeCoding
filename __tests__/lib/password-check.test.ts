import { DEFAULT_PASSWORD, DEFAULT_PHRASE, makePassword, makePhrase, makePin, strength } from '@/lib/password'
import { checkPassword, howLong } from '@/lib/password-check'

const bits = (p: string) => checkPassword(p)!.bits
const why = (p: string) => checkPassword(p)!.weaknesses

it('has nothing to say about nothing', () => {
  expect(checkPassword('')).toBeNull()
})

it('sees through the passwords everybody tries first', () => {
  for (const p of ['123456', 'password', 'Password', 'p@ssw0rd', 'qwerty', 'matkhau', 'anhyeuem', 'iloveyou', 'admin123', '111111']) {
    expect([p, bits(p) < 12, why(p).includes('common')]).toEqual([p, true, true])
    expect(strength(bits(p)).level).toBe(1)
  }
})

it('is not fooled by a name with a birthday, capitals or @ for a', () => {
  const cases: [string, string][] = [['Tri@2511', 'date'], ['minh1995', 'year'], ['Linh25111995', 'date'], ['hoang123', 'run'], ['Tu@n2000', 'year'], ['Nguyen@123', 'word'], ['Phương1998', 'word']]
  for (const [p, reason] of cases) {
    expect([p, why(p).includes(reason as never)]).toEqual([p, true])
    expect([p, strength(bits(p)).level]).toEqual([p, 1])
  }
})

it('counts runs and repeats as one idea, not many characters', () => {
  expect(bits('aaaaaaaaaaaa')).toBeLessThan(15)
  expect(why('aaaaaaaaaaaa')).toContain('repeat')
  expect(bits('qwertyuiop')).toBeLessThan(12)
  expect(bits('abcdefgh')).toBeLessThan(15)
  expect(why('abcdefgh')).toContain('run')
  expect(bits('987654321')).toBeLessThan(15)
  // A run inside punctuation is not a run.
  expect(why('x./0x')).not.toContain('run')
})

it('knows numbers for what they are', () => {
  expect(why('0912345678')).toContain('phone')
  expect(bits('0912345678')).toBeLessThanOrEqual(Math.log2(3e8))
  expect(why('84912345678')).toContain('phone')
  expect(why('48291573')).toEqual(expect.arrayContaining(['digits', 'short']))
  expect(why(makePin(6))).toContain('digits')
})

it('gives random passwords and long phrases their due', () => {
  for (let k = 0; k < 40; k++) {
    const p = makePassword(DEFAULT_PASSWORD)
    expect([p, bits(p) >= 70]).toEqual([p, true])
    expect(why(p)).not.toContain('common')
    const long = makePassword({ ...DEFAULT_PASSWORD, length: 32 })
    expect(strength(bits(long)).level).toBe(4)
    const phrase = makePhrase(DEFAULT_PHRASE)
    expect([phrase, strength(bits(phrase)).level >= 3]).toEqual([phrase, true])
  }
})

it('rates a phrase by its words, with the separator counted once', () => {
  // Six words from a list of about 700 are near 57 bits, however many dashes join them.
  const six = bits('con-meo-leo-cay-cau-xanh')
  expect(six).toBeGreaterThan(50)
  expect(six).toBeLessThan(66)
  expect(bits('con.meo.leo.cay.cau.xanh')).toBeCloseTo(six, 6)
  expect(bits('con-meo-leo')).toBeLessThan(six / 2 + 2)
  expect(strength(bits('anh-yeu-em')).level).toBe(1)
  // Mixed separators are not that scheme, and each one then counts.
  expect(bits('con-meo.leo_cay cau')).toBeGreaterThan(bits('con-meo-leo-cay-cau'))
})

it('never rates a password above its length in random characters', () => {
  for (const p of ['a', 'Zq', 'x9$K', 'hT7#pL2@', 'mật khẩu của tôi', '🙂🙂🙂🙂', 'correct horse battery staple', makePassword(DEFAULT_PASSWORD)]) {
    expect(bits(p)).toBeLessThanOrEqual(Array.from(p).length * Math.log2(205) + 1e-9)
    expect(bits(p)).toBeGreaterThan(0)
  }
})

it('adds strength as a password grows', () => {
  const grow = ['k', 'kT', 'kT7', 'kT7#', 'kT7#pW', 'kT7#pW2x', 'kT7#pW2xLq', 'kT7#pW2xLq9!']
  for (let i = 1; i < grow.length; i++) expect(bits(grow[i])).toBeGreaterThan(bits(grow[i - 1]))
})

it('copes with accents, emoji and very long input', () => {
  expect(why('mậtkhẩu')).toContain('common')
  expect(checkPassword('🙂'.repeat(10))!.weaknesses).toContain('repeat')
  const huge = checkPassword('xK9#'.repeat(5000))!
  expect(Number.isFinite(huge.bits)).toBe(true)
  expect(huge.offline).toBeGreaterThan(0)
})

it('turns seconds into words people can weigh', () => {
  expect(howLong(0.2)).toBe('chưa tới 1 giây')
  expect(howLong(59)).toBe('59 giây')
  expect(howLong(3 * 3600 + 5)).toBe('3 giờ')
  expect(howLong(40 * 86_400)).toBe('1 tháng')
  expect(howLong(5 * 31_556_952)).toBe('5 năm')
  expect(howLong(25_000 * 31_556_952)).toBe('khoảng 25 nghìn năm')
  expect(howLong(3e6 * 31_556_952)).toBe('khoảng 3 triệu năm')
  expect(howLong(2e9 * 31_556_952)).toBe('khoảng 2 tỷ năm')
  expect(howLong(1e30)).toBe('lâu hơn tuổi vũ trụ')
  expect(howLong(Infinity)).toBe('lâu hơn tuổi vũ trụ')
})
