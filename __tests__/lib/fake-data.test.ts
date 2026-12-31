import {
  FIELD_TYPES, MAX_ROWS, PRESETS, ageOn, columnKeys, defaultSetup, exportText, formatTime, generateRows, hashSeed, listValues, makeAmount,
  makeCccd, birthWindow, decodeSetup, encodeSetup, makeEmail, makeField, makePerson, makePhone, makeRng, makeTime, makeUuid, parseDay, pickWeighted, presetFields, readSetup,
  sqlValue, toCamel, toCsv, toJson, toSql, toTsv, todayInVietnam, defaultOptions, fullName,
  type Cell, type Field, type FieldType,
} from '@/lib/fake-data'
import {
  FAMILY_NAMES, GIVEN_NAMES_FEMALE, GIVEN_NAMES_MALE, MIDDLE_NAMES_FEMALE, MIDDLE_NAMES_MALE, PHONE_PREFIXES, PROVINCES, SENTENCES,
} from '@/lib/fake-data-vn'
import { BANKS } from '@/lib/vietqr'

const TODAY = '2026-12-31'
const field = (type: FieldType, key = '', opts = {}): Field => makeField(type, `${type}-${key}`, TODAY, key, opts)
const table = (fields: Field[], rows = 200, seed = 'kiem-thu') => generateRows({ fields, rows, seed, ageMin: 18, ageMax: 60 }, TODAY)
const column = (type: FieldType, opts = {}, rows = 300): Cell[] => table([field(type, '', opts)], rows).map((r) => r[0])

/** RFC 4180 reader, written here so the export is checked by something other than the code that made it. */
function parseCsv(text: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\r' && text[i + 1] === '\n') { row.push(cell); out.push(row); row = []; cell = ''; i++ }
    else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row) }
  return out
}

describe('seeded randomness', () => {
  it('gives the same numbers for the same seed and different ones for another', () => {
    const a = makeRng('abc')
    const b = makeRng('abc')
    const c = makeRng('abd')
    const first = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(first)
    expect([c(), c(), c()]).not.toEqual(first)
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true)
  })

  it('hashes Vietnamese and empty seeds without failing', () => {
    expect(hashSeed('')).toBe(hashSeed(''))
    expect(hashSeed('hạt giống')).not.toBe(hashSeed('hat giong'))
  })

  it('picks by weight', () => {
    const rng = makeRng('w')
    const picks = Array.from({ length: 2000 }, () => pickWeighted(rng, [['a', 9], ['b', 1]]))
    const share = picks.filter((p) => p === 'a').length / picks.length
    expect(share).toBeGreaterThan(0.85)
    expect(share).toBeLessThan(0.95)
  })
})

describe('generateRows', () => {
  const all = FIELD_TYPES.map((t) => field(t.type))

  it('is deterministic for a seed and changes with it', () => {
    expect(table(all, 50, 's1')).toEqual(table(all, 50, 's1'))
    expect(table(all, 50, 's1')).not.toEqual(table(all, 50, 's2'))
  })

  it('keeps a column the same when other fields are added, removed or reordered', () => {
    const name = field('fullName')
    const phone = field('phone')
    const alone = table([phone], 30).map((r) => r[0])
    expect(table([name, field('amount'), phone], 30).map((r) => r[2])).toEqual(alone)
    expect(table([phone, name], 30).map((r) => r[0])).toEqual(alone)
  })

  it('gives two fields of the same type different values', () => {
    const rows = table([field('phone', 'a'), field('phone', 'b')], 20)
    expect(rows.some((r) => r[0] !== r[1])).toBe(true)
  })

  it('clamps the row count and copes with no fields', () => {
    expect(table([field('id')], 5000)).toHaveLength(MAX_ROWS)
    expect(table([field('id')], 0)).toEqual([])
    expect(table([field('id')], -3)).toEqual([])
    expect(table([], 3)).toEqual([[], [], []])
  })

  it('makes 1000 rows of every field quickly', () => {
    const started = Date.now()
    const rows = table(all, 1000)
    expect(Date.now() - started).toBeLessThan(1500)
    expect(rows).toHaveLength(1000)
    expect(rows.every((r) => r.length === all.length && r.every((v) => v !== undefined && v !== ''))).toBe(true)
  })
})

describe('names', () => {
  const families = FAMILY_NAMES.map(([n]) => n)

  it('are built only from the lists, with a middle name that fits the gender', () => {
    const rows = table([field('fullName'), field('gender')], 500)
    for (const [name, gender] of rows) {
      const male = gender === 'Nam'
      const middles = (male ? MIDDLE_NAMES_MALE : MIDDLE_NAMES_FEMALE).map(([n]) => n)
      const givens = male ? GIVEN_NAMES_MALE : GIVEN_NAMES_FEMALE
      const family = families.find((f) => String(name).startsWith(`${f} `))
      expect(family).toBeDefined()
      const rest = String(name).slice(String(family).length + 1)
      expect(middles.some((m) => rest.startsWith(`${m} `) && givens.includes(rest.slice(m.length + 1)))).toBe(true)
      expect(['Nam', 'Nữ']).toContain(gender)
    }
  })

  it('make Nguyễn by far the most common family name', () => {
    const names = column('fullName', {}, 1000).map(String)
    const share = (family: string) => names.filter((n) => n.startsWith(`${family} `)).length / names.length
    expect(share('Nguyễn')).toBeGreaterThan(0.3)
    expect(share('Nguyễn')).toBeLessThan(0.48)
    expect(share('Nguyễn')).toBeGreaterThan(share('Trần') * 2)
  })

  it('drop every accent when asked', () => {
    const names = column('fullName', { noAccent: true }, 300).map(String)
    expect(names.every((n) => /^[A-Za-z ]+$/.test(n))).toBe(true)
    expect(column('address', { noAccent: true }, 100).every((a) => /^[\x20-\x7e]+$/.test(String(a)))).toBe(true)
  })

  it('offer other gender formats', () => {
    expect(new Set(column('gender', { format: 'en' }))).toEqual(new Set(['male', 'female']))
    expect(new Set(column('gender', { format: 'short' }))).toEqual(new Set(['M', 'F']))
  })
})

describe('phone numbers', () => {
  const prefixes = Object.values(PHONE_PREFIXES).flat() as string[]

  it('always have 10 digits and a declared prefix', () => {
    for (const phone of column('phone', {}, 1000)) {
      expect(phone).toMatch(/^0\d{9}$/)
      expect(prefixes).toContain(String(phone).slice(0, 3))
    }
  })

  it('stay inside the chosen carrier', () => {
    for (const carrier of ['viettel', 'vinaphone', 'mobifone', 'vietnamobile', 'gmobile'] as const) {
      const list: readonly string[] = PHONE_PREFIXES[carrier]
      expect(column('phone', { carrier }, 200).every((p) => list.includes(String(p).slice(0, 3)))).toBe(true)
    }
  })

  it('format with spaces and with +84', () => {
    expect(column('phone', { format: 'spaced' }, 100).every((p) => /^0\d{3} \d{3} \d{3}$/.test(String(p)))).toBe(true)
    for (const phone of column('phone', { format: 'intl' }, 100)) {
      expect(phone).toMatch(/^\+84\d{9}$/)
      expect(prefixes).toContain(`0${String(phone).slice(3, 5)}`)
    }
    const rng = makeRng('one')
    expect(makePhone(rng, 'gmobile', 'plain')).toMatch(/^0(99|59)\d{7}$/)
  })

  it('keeps every prefix list to three digits starting with 0', () => {
    expect(prefixes.every((p) => /^0\d{2}$/.test(p))).toBe(true)
    expect(new Set(prefixes).size).toBe(prefixes.length)
  })
})

describe('emails', () => {
  it('are plain ASCII, look valid and are never repeated in a column', () => {
    const emails = column('email', {}, 1000).map(String)
    for (const email of emails) expect(email).toMatch(/^[a-z0-9]+(\.[a-z0-9]+)*@[a-z0-9-]+(\.[a-z]{2,})+$/)
    expect(new Set(emails).size).toBe(emails.length)
  })

  it('use example.com when asked', () => {
    const emails = column('email', { format: 'example' }, 300).map(String)
    expect(emails.every((e) => e.endsWith('@example.com'))).toBe(true)
    expect(new Set(emails).size).toBe(emails.length)
  })

  it('come from the name on the same row', () => {
    const rows = table([field('fullName', '', { noAccent: true }), field('email')], 100)
    for (const [name, email] of rows) {
      const given = String(name).split(' ').pop()!.toLowerCase()
      const family = String(name).split(' ')[0].toLowerCase()
      expect(String(email).split('@')[0].includes(given) || String(email).includes(family)).toBe(true)
    }
    const person = makePerson(makeRng('p'), 20, 30, parseDay(TODAY)!)
    expect(makeEmail(makeRng('e'), { ...person, family: 'Đỗ', middle: 'Thị', given: 'Thủy' }, true)).toMatch(/^[a-z0-9.]*(thuy|do)[a-z0-9.]*@example\.com$/)
  })
})

describe('dates and ages', () => {
  it('keep every birthday inside the age range on any day of the year', () => {
    const rows = generateRows({ fields: [field('birthDate'), field('age')], rows: 1000, seed: 'age', ageMin: 25, ageMax: 30 }, TODAY)
    for (const [birth, age] of rows) {
      const day = parseDay(String(birth))
      expect(day).not.toBeNull()
      for (const on of ['2026-01-01', '2026-06-15', TODAY]) {
        const years = ageOn(day!, parseDay(on)!)
        expect(years).toBeGreaterThanOrEqual(25)
        expect(years).toBeLessThanOrEqual(30)
      }
      expect(age).toBe(ageOn(day!, parseDay(TODAY)!))
    }
  })

  it('handles a single age, a swapped range and the Vietnamese format', () => {
    const one = generateRows({ fields: [field('age')], rows: 200, seed: 'x', ageMin: 40, ageMax: 40 }, TODAY)
    expect(new Set(one.map((r) => r[0]))).toEqual(new Set([40]))
    const swapped = generateRows({ fields: [field('age')], rows: 200, seed: 'x', ageMin: 50, ageMax: 20 }, TODAY)
    expect(swapped.every(([a]) => Number(a) >= 20 && Number(a) <= 50)).toBe(true)
    expect(column('birthDate', { format: 'vn' }, 50).every((d) => /^\d{2}\/\d{2}\/\d{4}$/.test(String(d)))).toBe(true)
  })

  it('keeps a one-year range exact today, with birthdays spread over the year, also on 29/02', () => {
    for (const today of [TODAY, '2028-02-29', '2027-03-01']) {
      const rows = generateRows({ fields: [field('birthDate'), field('age')], rows: 400, seed: 'narrow', ageMin: 17, ageMax: 17 }, today)
      expect(rows.every(([birth, age]) => age === 17 && ageOn(parseDay(String(birth))!, parseDay(today)!) === 17)).toBe(true)
      expect(new Set(rows.map(([birth]) => String(birth).slice(5))).size).toBeGreaterThan(150)
    }
    const [first, last] = birthWindow(17, 17, parseDay('2028-02-29')!)
    expect([ageOn(first, parseDay('2028-02-29')!), ageOn(first - 86_400_000, parseDay('2028-02-29')!)]).toEqual([17, 18])
    expect([ageOn(last, parseDay('2028-02-29')!), ageOn(last + 86_400_000, parseDay('2028-02-29')!)]).toEqual([17, 16])
  })

  it('gives a wide range the same birthdays on every day of the year', () => {
    const on = (today: string) => generateRows({ fields: [field('birthDate')], rows: 100, seed: 'year', ageMin: 18, ageMax: 60 }, today)
    expect(on('2026-01-01')).toEqual(on('2026-12-31'))
  })

  it('counts age across a birthday and a leap day', () => {
    expect(ageOn(parseDay('2000-02-29')!, parseDay('2026-02-28')!)).toBe(25)
    expect(ageOn(parseDay('2000-02-29')!, parseDay('2026-03-01')!)).toBe(26)
    expect(ageOn(parseDay('1990-12-31')!, parseDay('2026-12-31')!)).toBe(36)
  })

  it('reads only real dates', () => {
    expect(parseDay('2026-02-30')).toBeNull()
    expect(parseDay('31/12/2026')).toBeNull()
    expect(parseDay('')).toBeNull()
    expect(parseDay(' 2026-12-31 ')).toBe(Date.UTC(2026, 11, 31))
  })

  it('puts timestamps inside the range, counted in Việt Nam time', () => {
    const opts = { from: '2026-12-01', to: '2026-12-03' }
    const stamps = column('timestamp', { ...opts, format: 'iso' }, 1000).map(String)
    for (const s of stamps) {
      expect(s).toMatch(/^2026-12-0[123]T\d{2}:\d{2}:\d{2}\+07:00$/)
      expect(Number.isNaN(Date.parse(s))).toBe(false)
    }
    expect(new Set(stamps.map((s) => s.slice(0, 10)))).toEqual(new Set(['2026-12-01', '2026-12-02', '2026-12-03']))
    const unix = column('timestamp', { ...opts, format: 'unix' }, 300).map(Number)
    const start = Date.parse('2026-12-01T00:00:00+07:00') / 1000
    const end = Date.parse('2026-12-03T23:59:59+07:00') / 1000
    expect(unix.every((u) => Number.isInteger(u) && u >= start && u <= end)).toBe(true)
  })

  it('accepts one day, a swapped range and a damaged range', () => {
    const day = column('timestamp', { from: '2026-12-31', to: '2026-12-31' }, 100).map(String)
    expect(day.every((s) => s.startsWith('2026-12-31 '))).toBe(true)
    const swapped = column('timestamp', { from: '2026-12-03', to: '2026-12-01' }, 100).map(String)
    expect(swapped.every((s) => s >= '2026-12-01 00:00:00' && s <= '2026-12-03 23:59:59')).toBe(true)
    const today = parseDay(TODAY)!
    const t = makeTime(makeRng('t'), { ...defaultOptions('timestamp', TODAY), from: 'x', to: '' }, today)
    expect(t).toBeGreaterThanOrEqual(today - 30 * 86_400_000 - 7 * 3_600_000)
    expect(t).toBeLessThan(today + 86_400_000)
  })

  it('formats one moment four ways', () => {
    const ms = Date.parse('2026-12-31T17:05:09Z')
    expect(formatTime(ms, 'sql')).toBe('2027-01-01 00:05:09')
    expect(formatTime(ms, 'iso')).toBe('2027-01-01T00:05:09+07:00')
    expect(formatTime(ms, 'vn')).toBe('01/01/2027 00:05')
    expect(formatTime(ms, 'unix')).toBe(ms / 1000)
    expect(todayInVietnam(ms)).toBe('2027-01-01')
  })
})

describe('money and numbers', () => {
  it('keeps amounts inside the range and on whole thousands', () => {
    for (const amount of column('amount', { min: 15_500, max: 2_000_000 }, 1000)) {
      expect(typeof amount).toBe('number')
      expect(Number(amount) % 1000).toBe(0)
      expect(Number(amount)).toBeGreaterThanOrEqual(16_000)
      expect(Number(amount)).toBeLessThanOrEqual(2_000_000)
    }
  })

  it('copes with a swapped range and one with no whole thousand in it', () => {
    const rng = makeRng('m')
    expect(makeAmount(rng, 5000, 1000)).toBeGreaterThanOrEqual(1000)
    expect(makeAmount(rng, 5000, 1000)).toBeLessThanOrEqual(5000)
    expect(makeAmount(rng, 1200, 1800)).toBe(2000)
    expect(makeAmount(rng, 0, 0)).toBe(0)
  })

  it('keeps integers and decimals inside their ranges', () => {
    expect(column('integer', { min: -3, max: 3 }, 500).every((n) => Number.isInteger(n) && Number(n) >= -3 && Number(n) <= 3)).toBe(true)
    expect(new Set(column('integer', { min: -3, max: 3 }, 500)).size).toBe(7)
    expect(column('integer', { min: 7, max: 7 }, 20).every((n) => n === 7)).toBe(true)
    for (const n of column('decimal', { min: 1.5, max: 2.5, decimals: 3 }, 500)) {
      expect(Number(n)).toBeGreaterThanOrEqual(1.5)
      expect(Number(n)).toBeLessThanOrEqual(2.5)
      expect(String(n)).toMatch(/^\d(\.\d{1,3})?$/)
    }
  })

  it('follows the true percentage', () => {
    expect(column('boolean', { truePercent: 0 }, 200).every((b) => b === false)).toBe(true)
    expect(column('boolean', { truePercent: 100 }, 200).every((b) => b === true)).toBe(true)
    const share = column('boolean', { truePercent: 50 }, 1000).filter(Boolean).length / 1000
    expect(share).toBeGreaterThan(0.42)
    expect(share).toBeLessThan(0.58)
  })
})

describe('other fields', () => {
  it('numbers rows from 1 and builds codes from prefix, date and row', () => {
    expect(column('id', {}, 3)).toEqual([1, 2, 3])
    const codes = column('orderCode', { prefix: 'GD', from: '2026-12-01', to: '2026-12-02' }, 50).map(String)
    codes.forEach((code, i) => expect(code).toMatch(new RegExp(`^GD-2026120[12]-${String(i + 1).padStart(4, '0')}$`)))
    expect(String(column('orderCode', { prefix: '  ' }, 1)[0])).toMatch(/^\d{8}-0001$/)
  })

  it('uses the day of the row’s timestamp in its code', () => {
    const rows = table([field('orderCode'), field('timestamp', '', { from: '2026-01-01', to: '2026-12-31', format: 'sql' })], 100)
    for (const [code, stamp] of rows) expect(String(code).split('-')[1]).toBe(String(stamp).slice(0, 10).replace(/-/g, ''))
  })

  it('puts rows in time order when asked, renumbering but keeping every row', () => {
    const fields = (sorted: boolean) => [field('id'), field('orderCode'), field('timestamp', '', { from: '2026-11-01', to: '2026-12-31', sorted }), field('fullName'), field('phone')]
    const loose = table(fields(false), 300)
    const sorted = table(fields(true), 300)
    const stamps = sorted.map((r) => String(r[2]))
    expect(stamps).toEqual(stamps.slice().sort())
    expect(loose.map((r) => String(r[2]))).not.toEqual(stamps)
    expect(sorted.map((r) => r[0])).toEqual(Array.from({ length: 300 }, (_, i) => i + 1))
    sorted.forEach((r, i) => expect(String(r[1])).toBe(`DH-${stamps[i].slice(0, 10).replace(/-/g, '')}-${String(i + 1).padStart(4, '0')}`))
    const people = (rows: Cell[][]) => rows.map((r) => r.slice(2).join('|')).sort()
    expect(people(sorted)).toEqual(people(loose))
    expect(table(fields(true), 300)).toEqual(sorted)
  })

  it('makes valid version-4 UUIDs with no repeats', () => {
    const ids = column('uuid', {}, 1000).map(String)
    expect(ids.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(true)
    expect(new Set(ids).size).toBe(1000)
    expect(makeUuid(makeRng('u'))).toBe(makeUuid(makeRng('u')))
  })

  it('picks statuses only from the typed list', () => {
    expect(listValues(' a, b ,, c ')).toEqual(['a', 'b', 'c'])
    expect(listValues('Nguyễn, Văn A\r\n\n  Đã hủy \n')).toEqual(['Nguyễn, Văn A', 'Đã hủy'])
    expect(listValues('')).toEqual([])
    const list = "Mới\nĐang xử lý\nD'Arcy"
    expect(column('status', { list }, 200).every((s) => ['Mới', 'Đang xử lý', "D'Arcy"].includes(String(s)))).toBe(true)
    expect(column('status', { list: ' \n ' }, 3)).toEqual(['', '', ''])
  })

  it('keeps bank, address and province believable', () => {
    const rows = table([field('bankAccount'), field('bankName'), field('address'), field('province')], 300)
    for (const [account, bank, address, province] of rows) {
      expect(account).toMatch(/^\d{9,13}$/)
      expect(BANKS.map((b) => b.name)).toContain(bank)
      const place = PROVINCES.find((p) => p.name === province)
      expect(place).toBeDefined()
      const parts = String(address).split(', ')
      expect(parts).toHaveLength(4)
      expect(parts[3]).toBe(province)
      expect(place!.districts).toContain(parts[2])
      expect(parts[1]).toMatch(parts[2].startsWith('Huyện') ? /^Xã / : /^Phường /)
      expect(parts[0]).toMatch(/^\d+(\/\d+)? \S/)
    }
  })

  it('writes sentences and paragraphs from the sentence bank', () => {
    expect(column('lorem', {}, 100).every((s) => SENTENCES.includes(String(s)))).toBe(true)
    for (const p of column('lorem', { format: 'paragraph' }, 50)) {
      const count = String(p).split('. ').length
      expect(count).toBeGreaterThanOrEqual(3)
      expect(count).toBeLessThanOrEqual(5)
    }
    const whole = new RegExp('^\\p{Lu}.*\\.$', 'u')
    expect(SENTENCES.every((s) => whole.test(s))).toBe(true)
  })

  it('names companies in the usual forms', () => {
    expect(column('company', {}, 200).every((c) => /^(Công ty (TNHH( MTV)?|Cổ phần|CP)|Doanh nghiệp tư nhân) \S+/.test(String(c)))).toBe(true)
  })
})

describe('CCCD test numbers', () => {
  it('agree with the province, gender and birth year of the row', () => {
    const rows = table([field('cccd'), field('province'), field('gender'), field('birthDate')], 1000)
    for (const [cccd, province, gender, birth] of rows) {
      const text = String(cccd)
      expect(text).toMatch(/^\d{12}$/)
      expect(text.slice(0, 3)).toBe(PROVINCES.find((p) => p.name === province)!.code)
      const year = Number(String(birth).slice(0, 4))
      const century = Number(text[3])
      expect(century % 2).toBe(gender === 'Nam' ? 0 : 1)
      expect(Math.floor(century / 2)).toBe(Math.floor(year / 100) - 19)
      expect(text.slice(4, 6)).toBe(String(year % 100).padStart(2, '0'))
    }
  })

  it('uses 2 and 3 for people born from 2000 on', () => {
    const person = makePerson(makeRng('young'), 5, 10, parseDay(TODAY)!)
    expect(makeCccd(makeRng('c'), { ...person, male: true })[3]).toBe('2')
    expect(makeCccd(makeRng('c'), { ...person, male: false })[3]).toBe('3')
    expect(fullName(person).split(' ')).toHaveLength(3)
  })

  it('has a distinct three-digit code for every province', () => {
    expect(PROVINCES.every((p) => /^\d{3}$/.test(p.code) && p.districts.length >= 2)).toBe(true)
    expect(new Set(PROVINCES.map((p) => p.code)).size).toBe(PROVINCES.length)
  })
})

describe('column names', () => {
  it('follow the chosen case, keep typed names and number repeats', () => {
    const fields = [field('fullName'), field('birthDate'), field('fullName', 'Tên KH'), field('fullName'), field('orderCode', 'order_code')]
    expect(columnKeys(fields, 'snake')).toEqual(['full_name', 'birth_date', 'Tên KH', 'full_name_2', 'order_code'])
    expect(columnKeys(fields, 'camel')).toEqual(['fullName', 'birthDate', 'Tên KH', 'fullName2', 'order_code'])
    expect(columnKeys([], 'snake')).toEqual([])
    expect(columnKeys([field('id', '  ')], 'camel')).toEqual(['id'])
  })

  it('never repeats a name, even when a typed one collides with a default', () => {
    const keys = columnKeys([field('phone', 'email'), field('email'), field('email', 'email')], 'snake')
    expect(new Set(keys).size).toBe(3)
  })

  it('turns snake_case into camelCase', () => {
    expect(toCamel('created_at')).toBe('createdAt')
    expect(toCamel('is_active')).toBe('isActive')
    expect(toCamel('id')).toBe('id')
  })
})

describe('exports', () => {
  const keys = ['id', 'name', 'note', 'ok']
  const rows: Cell[][] = [
    [1, "D'Arcy \"Dế\" Nguyễn", 'một, hai\nba', true],
    [2, 'Trần Thị Bích Ngọc', ' đầu cuối ', false],
    [3, '', 'tab\tở giữa; \\ gạch chéo', true],
  ]

  it('writes JSON that parses back to the same values', () => {
    expect(JSON.parse(toJson(keys, rows))).toEqual([
      { id: 1, name: "D'Arcy \"Dế\" Nguyễn", note: 'một, hai\nba', ok: true },
      { id: 2, name: 'Trần Thị Bích Ngọc', note: ' đầu cuối ', ok: false },
      { id: 3, name: '', note: 'tab\tở giữa; \\ gạch chéo', ok: true },
    ])
    expect(toJson(keys, [])).toBe('[]')
  })

  it('writes CSV with a BOM that a strict reader gets back exactly', () => {
    const csv = toCsv(keys, rows)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.endsWith('\r\n')).toBe(true)
    expect(parseCsv(csv.slice(1))).toEqual([keys, ...rows.map((r) => r.map(String))])
    expect(csv).toContain('"D\'Arcy ""Dế"" Nguyễn"')
    expect(csv).toContain('"một, hai\nba"')
    expect(csv).toContain('" đầu cuối "')
  })

  it('quotes a CSV header that needs it', () => {
    expect(parseCsv(toCsv(['a,b', 'c"d'], [[1, 2]]).slice(1))).toEqual([['a,b', 'c"d'], ['1', '2']])
  })

  it('writes TSV with one line per row whatever is inside the values', () => {
    const lines = toTsv(keys, rows).split('\n')
    expect(lines).toHaveLength(4)
    expect(lines.every((l) => l.split('\t').length === 4)).toBe(true)
    expect(lines[1]).toBe('1\tD\'Arcy "Dế" Nguyễn\tmột, hai ba\ttrue')
  })

  it('escapes SQL values', () => {
    expect(sqlValue("D'Arcy")).toBe("'D''Arcy'")
    expect(sqlValue("'; DROP TABLE users; --")).toBe("'''; DROP TABLE users; --'")
    expect(sqlValue('Nguyễn Thị Ánh')).toBe("'Nguyễn Thị Ánh'")
    expect(sqlValue('')).toBe("''")
    expect(sqlValue(1500000)).toBe('1500000')
    expect(sqlValue(-0.25)).toBe('-0.25')
    expect(sqlValue(Infinity)).toBe('NULL')
    expect(sqlValue(true)).toBe('TRUE')
    expect(sqlValue(false)).toBe('FALSE')
    expect(sqlValue('0912345678')).toBe("'0912345678'")
  })

  it('writes one INSERT with quoted names only where needed', () => {
    const sql = toSql('customers', ['id', 'full name', 'select"x'], [[1, "D'Arcy", 'a'], [2, 'Lê', 'b']])
    expect(sql).toBe('INSERT INTO customers (id, "full name", "select""x") VALUES\n  (1, \'D\'\'Arcy\', \'a\'),\n  (2, \'Lê\', \'b\');')
  })

  it('handles schema names, an empty table name and many rows', () => {
    expect(toSql(' app.khách hàng ', ['a'], [[1]])).toContain('INSERT INTO app."khách hàng" (a) VALUES')
    expect(toSql('  ', ['a'], [[1]])).toContain('INSERT INTO my_table (a)')
    expect(toSql('t"; DROP TABLE x; --', ['a'], [[1]])).toContain('INSERT INTO "t""; DROP TABLE x; --" (a)')
    const many = toSql('t', ['a'], Array.from({ length: 250 }, (_, i) => [i]))
    expect(many.match(/INSERT INTO/g)).toHaveLength(3)
    expect(many.match(/;$/gm)).toHaveLength(3)
    expect(toSql('t', ['a'], [])).toBe('')
  })

  it('carries an apostrophe typed into a custom list through every format', () => {
    const fields = [field('status', 'name', { list: "D'Arcy, O\"Neil" }), field('fullName')]
    const data = table(fields, 40)
    const names = columnKeys(fields, 'snake')
    expect(data.some((r) => r[0] === "D'Arcy")).toBe(true)
    expect(JSON.parse(exportText('json', 't', names, data)).map((o: { name: string }) => o.name)).toEqual(data.map((r) => r[0]))
    expect(parseCsv(exportText('csv', 't', names, data).slice(1)).slice(1).map((r) => r[0])).toEqual(data.map((r) => r[0]))
    const sql = exportText('sql', 't', names, data)
    expect(sql).toContain("('D''Arcy', ")
    expect(sql).not.toMatch(/\('D'Arcy'/)
    expect(exportText('tsv', 't', names, data).split('\n')).toHaveLength(41)
  })
})

describe('presets and saved setup', () => {
  it('offers the four presets, each generating full rows', () => {
    expect(PRESETS.map((p) => p.label)).toEqual(['Khách hàng', 'Giao dịch thanh toán', 'Nhân viên', 'Đơn hàng'])
    for (const preset of PRESETS) {
      const fields = presetFields(preset.id, TODAY)
      expect(new Set(fields.map((f) => f.id)).size).toBe(fields.length)
      const keys = columnKeys(fields, 'snake')
      expect(new Set(keys).size).toBe(keys.length)
      expect(table(fields, 20).every((r) => r.length === fields.length && r.every((v) => v !== ''))).toBe(true)
    }
  })

  it('reads back what it saved', () => {
    const setup = { ...defaultSetup(TODAY), rows: 77, seed: 'abc', keyCase: 'camel' as const, format: 'sql' as const, table: 'kh' }
    expect(readSetup(JSON.parse(JSON.stringify(setup)), TODAY)).toEqual(setup)
  })

  it('falls back to the default for garbage', () => {
    const base = defaultSetup(TODAY)
    for (const junk of [null, undefined, 'x', 5, [], [1, 2]]) expect(readSetup(junk, TODAY)).toEqual(base)
    expect(readSetup({}, TODAY)).toEqual(base)
  })

  it('repairs damaged pieces one by one', () => {
    const setup = readSetup({
      rows: 99999, seed: 5, ageMin: 70, ageMax: 20, keyCase: 'kebab', format: 'xml', table: 7,
      fields: [
        { id: 'a', type: 'phone', key: 'tel', opts: { format: 'nope', carrier: 'acme', min: 'x', decimals: 'x', from: '2026-13-01', list: 5, noAccent: 'yes' } },
        { id: 'a', type: 'email' },
        { type: 'not-a-field' },
        'junk',
        null,
      ],
    }, TODAY)
    expect(setup.rows).toBe(MAX_ROWS)
    expect(setup.seed).toBe('')
    expect([setup.ageMin, setup.ageMax]).toEqual([70, 70])
    expect([setup.keyCase, setup.format, setup.table]).toEqual(['snake', 'json', 'customers'])
    expect(setup.fields.map((f) => [f.id, f.type, f.key])).toEqual([['a', 'phone', 'tel'], ['a_', 'email', '']])
    expect(setup.fields[0].opts).toEqual(defaultOptions('phone', TODAY))
    expect(readSetup({ fields: [] }, TODAY).fields).toEqual([])
    expect(readSetup({ fields: Array.from({ length: 90 }, () => ({ type: 'id' })) }, TODAY).fields).toHaveLength(40)
  })
})

describe('setup in a link', () => {
  const mine = {
    ...defaultSetup(TODAY), rows: 250, seed: 'đội thanh toán #1', keyCase: 'camel' as const, format: 'sql' as const, table: 'giao_dich', ageMin: 20, ageMax: 21,
    fields: [
      makeField('orderCode', 'a', TODAY, 'mã', { prefix: 'GD' }),
      makeField('timestamp', 'b', TODAY, '', { sorted: true, format: 'iso' }),
      makeField('status', 'c', TODAY, 'tên', { list: "D'Arcy\nNguyễn, Văn A\n“ngoặc” + / = ?" }),
      makeField('amount', 'd', TODAY),
      makeField('fullName', 'e', TODAY),
    ],
  }
  const data = (setup: typeof mine | ReturnType<typeof defaultSetup>, today: string) => generateRows(setup, today)

  it('uses only characters that are safe in a link and stays short', () => {
    const text = encodeSetup(mine, TODAY)
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(text.length).toBeLessThan(900)
    expect(encodeSetup(defaultSetup(TODAY), TODAY).length).toBeLessThan(400)
  })

  it('gives the reader the same settings and the same rows, also on a later day of the year', () => {
    for (const day of [TODAY, '2026-03-05']) {
      const theirs = decodeSetup(encodeSetup(mine, TODAY), day)!
      expect(theirs.fields.map((f) => [f.type, f.key])).toEqual(mine.fields.map((f) => [f.type, f.key]))
      expect(theirs.fields[1].opts).toEqual(mine.fields[1].opts)
      expect(theirs.fields[2].opts.list).toBe(mine.fields[2].opts.list)
      expect({ ...theirs, fields: [] }).toEqual({ ...mine, fields: [] })
      expect(columnKeys(theirs.fields, theirs.keyCase)).toEqual(columnKeys(mine.fields, mine.keyCase))
      expect(data({ ...theirs, ageMin: 18, ageMax: 60 }, day)).toEqual(data({ ...mine, ageMin: 18, ageMax: 60 }, TODAY))
    }
    expect(decodeSetup(encodeSetup(defaultSetup(TODAY), TODAY), TODAY)!.fields.map((f) => f.opts)).toEqual(defaultSetup(TODAY).fields.map((f) => f.opts))
  })

  it('refuses text that is not a setup', () => {
    for (const junk of ['', 'abc', '%%%', 'bm90IGpzb24', 'eyJhIjoxfQ', 'WzEsMl0', 'đây không phải link']) expect(decodeSetup(junk, TODAY)).toBeNull()
    expect(decodeSetup('eyJmaWVsZHMiOlt7InR5cGUiOiJ4In0sNV19', TODAY)!.fields).toEqual([])
  })
})
