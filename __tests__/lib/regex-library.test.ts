/** @jest-environment node */
import { LIBRARY_GROUPS, REGEX_LIBRARY, searchLibrary } from '@/lib/regex-library'
import { tokenizeRegex } from '@/lib/regex-explain'
import { REGEX_FLAGS, runRegex } from '@/lib/regex-run'

const found = (pattern: string, flags: string, text: string) => runRegex({ pattern, flags, text, replacement: '' }).matches.map((m) => m.value)

describe('pattern library', () => {
  it('has unique ids, known groups and known flags', () => {
    expect(new Set(REGEX_LIBRARY.map((p) => p.id)).size).toBe(REGEX_LIBRARY.length)
    expect(new Set(REGEX_LIBRARY.map((p) => p.name)).size).toBe(REGEX_LIBRARY.length)
    const groups = LIBRARY_GROUPS.map(([id]) => id as string)
    for (const p of REGEX_LIBRARY) {
      expect(groups).toContain(p.group)
      expect(p.flags).toMatch(/^g/)
      for (const f of p.flags) expect(REGEX_FLAGS as readonly string[]).toContain(f)
      expect(p.note.length).toBeLessThanOrEqual(110)
      expect(p.matches.length).toBeGreaterThan(0)
      expect(p.rejects.length).toBeGreaterThan(2)
    }
    for (const [id] of LIBRARY_GROUPS) expect(REGEX_LIBRARY.some((p) => p.group === id)).toBe(true)
  })

  it.each(REGEX_LIBRARY.map((p) => [p.id, p] as const))('%s finds exactly its matches in the sample', (_id, p) => {
    expect(() => new RegExp(p.pattern, p.flags)).not.toThrow()
    expect(found(p.pattern, p.flags, p.sample)).toEqual(p.matches)
  })

  it.each(REGEX_LIBRARY.map((p) => [p.id, p] as const))('%s leaves its near misses alone', (_id, p) => {
    for (const bad of p.rejects) expect([bad, found(p.pattern, p.flags, bad)]).toEqual([bad, []])
  })

  it('accepts every real mobile prefix and no retired one', () => {
    const mobile = REGEX_LIBRARY.find((p) => p.id === 'vn-mobile')!
    const real = ['032', '033', '034', '035', '036', '037', '038', '039', '052', '055', '056', '058', '059', '070', '076', '077', '078', '079', '081', '082', '083', '084', '085', '086', '087', '088', '089', '090', '091', '092', '093', '094', '096', '097', '098', '099']
    for (const prefix of real) {
      expect(found(mobile.pattern, mobile.flags, `${prefix}1234567`)).toEqual([`${prefix}1234567`])
      expect(found(mobile.pattern, mobile.flags, `+84${prefix.slice(1)}1234567`)).toEqual([`+84${prefix.slice(1)}1234567`])
    }
    for (const prefix of ['030', '031', '050', '051', '053', '054', '057', '071', '072', '073', '074', '075', '080', '012', '016', '018', '019', '02', '04', '06']) {
      expect(found(mobile.pattern, mobile.flags, `${prefix}1234567`.padEnd(10, '0'))).toEqual([])
    }
  })

  it('checks dates, times and addresses at their limits', () => {
    const by = (id: string) => REGEX_LIBRARY.find((p) => p.id === id)!
    const date = by('date-vn')
    expect(found(date.pattern, date.flags, '31/12/1900 1/1/2099 30-06-2026')).toEqual(['31/12/1900', '1/1/2099', '30-06-2026'])
    expect(runRegex({ pattern: date.pattern, flags: date.flags, text: '28/12/2026', replacement: '' }).matches[0].groups).toEqual([{ name: 'ngay', value: '28' }, { name: 'thang', value: '12' }, { name: 'nam', value: '2026' }])
    const time = by('time')
    expect(found(time.pattern, time.flags, '0:00 23:59 23:59:59 00:00')).toEqual(['0:00', '23:59', '23:59:59', '00:00'])
    const ip = by('ipv4')
    expect(found(ip.pattern, ip.flags, '0.0.0.0 255.255.255.255 127.0.0.1')).toEqual(['0.0.0.0', '255.255.255.255', '127.0.0.1'])
    const money = by('vnd')
    expect(found(money.pattern, money.flags, '999.999.999.999 VNĐ, 1,000 vnd, 500.000Đ')).toEqual(['999.999.999.999 VNĐ', '1,000 vnd', '500.000Đ'])
  })

  it('cleans text with the whitespace patterns', () => {
    const by = (id: string) => REGEX_LIBRARY.find((p) => p.id === id)!
    const blank = by('blank-line')
    expect(runRegex({ pattern: blank.pattern, flags: blank.flags, text: 'a\n\n\nb\r\n \r\nc', replacement: '' }).replaced).toBe('a\nb\r\nc')
    const spaces = by('extra-space')
    expect(runRegex({ pattern: spaces.pattern, flags: spaces.flags, text: '  a  b \n\tc', replacement: '' }).replaced).toBe('ab\nc')
  })

  it('every pattern is fully understood by the explainer', () => {
    for (const p of REGEX_LIBRARY) {
      const tokens = tokenizeRegex(p.pattern, p.flags)
      expect(tokens.map((t) => t.raw).join('')).toBe(p.pattern)
      expect([p.id, tokens.filter((t) => t.kind === 'unknown').map((t) => t.raw)]).toEqual([p.id, []])
    }
  })

  it('searches with or without accents, by group and by what the pattern is for', () => {
    expect(searchLibrary('')).toHaveLength(REGEX_LIBRARY.length)
    expect(searchLibrary('dien thoai').map((p) => p.id)).toEqual(['vn-mobile', 'vn-mobile-loose'])
    expect(searchLibrary('điện thoại').map((p) => p.id)).toEqual(['vn-mobile', 'vn-mobile-loose'])
    expect(searchLibrary('BIỂN SỐ')[0].id).toBe('plate')
    expect(searchLibrary('thuế').map((p) => p.id)).toEqual(['mst'])
    expect(searchLibrary('email', 'vn')).toEqual([])
    expect(searchLibrary('', 'number').every((p) => p.group === 'number')).toBe(true)
    expect(searchLibrary('khong co mau nay')).toEqual([])
  })
})
