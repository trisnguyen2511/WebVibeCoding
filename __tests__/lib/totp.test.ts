/** @jest-environment node */
import { createHmac, randomBytes } from 'crypto'
import {
  DEFAULT_TOTP, buildOtpauth, decodeBase32, encodeBase32, groupCode, hotp, looksLikeOtpauth, parseOtpauth, randomSecret, secondsLeft, stepAt, totp,
  type TotpAlgorithm, type TotpOptions,
} from '@/lib/totp'

const ascii = (s: string) => new Uint8Array(Buffer.from(s, 'ascii'))
const RFC_SHA1 = ascii('12345678901234567890')
const RFC_SHA256 = ascii('12345678901234567890123456789012')
const RFC_SHA512 = ascii('1234567890123456789012345678901234567890123456789012345678901234')
const RFC_BASE32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'

/** Written separately from the code under test, on Node's own HMAC. */
function reference(key: Uint8Array, counter: number, hash: 'sha1' | 'sha256' | 'sha512', digits: number): string {
  const message = Buffer.alloc(8)
  message.writeBigUInt64BE(BigInt(counter))
  const mac = createHmac(hash, Buffer.from(key)).update(message).digest()
  const offset = mac[mac.length - 1] & 15
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits).padStart(digits, '0')
}

function bytesOf(text: string): Uint8Array {
  const r = decodeBase32(text)
  if (!r.ok) throw new Error(r.error)
  return r.bytes
}
const errorOf = (r: { ok: true } | { ok: false; error: string }) => (r.ok ? '' : r.error)

describe('decodeBase32 / encodeBase32', () => {
  it('reads the RFC 4648 test vectors', () => {
    const cases: [string, string][] = [['MY======', 'f'], ['MZXQ====', 'fo'], ['MZXW6===', 'foo'], ['MZXW6YQ=', 'foob'], ['MZXW6YTB', 'fooba'], ['MZXW6YTBOI======', 'foobar']]
    cases.forEach(([text, plain]) => expect(Buffer.from(bytesOf(text)).toString('ascii')).toBe(plain))
  })

  it('takes lower case, spaces, line breaks and missing padding', () => {
    expect(Array.from(bytesOf(RFC_BASE32))).toEqual(Array.from(RFC_SHA1))
    expect(Array.from(bytesOf('gezd gnbv gy3t qojq\ngezd gnbv gy3t qojq'))).toEqual(Array.from(RFC_SHA1))
    expect(Buffer.from(bytesOf('mzxw6yq')).toString('ascii')).toBe('foob')
    expect(Buffer.from(bytesOf('  MZXW6YQ=  ')).toString('ascii')).toBe('foob')
  })

  it('refuses a wrong character and says where it is', () => {
    const r = decodeBase32('GEZD1NBV')
    expect(r.ok).toBe(false)
    expect(r.at).toBe(5)
    expect(errorOf(r)).toContain('Ký tự thứ 5')
    expect(errorOf(r)).toContain('“1”')
    // 0, 1, 8, 9 are not in the alphabet; neither are accents or symbols.
    ;['A0', 'A8AA', 'AB-CD', 'ĐẶNG', 'AAAA🙂'].forEach((bad) => expect(decodeBase32(bad).ok).toBe(false))
    expect(decodeBase32('ab cd!').at).toBe(6)
  })

  it('refuses padding in the middle, empty input, impossible lengths and huge input', () => {
    expect(decodeBase32('MZ=XW6').at).toBe(4)
    expect(errorOf(decodeBase32(''))).toBe('Chưa có khoá.')
    expect(errorOf(decodeBase32('   \n '))).toBe('Chưa có khoá.')
    expect(errorOf(decodeBase32('===='))).toBe('Chưa có khoá.')
    ;['A', 'AAA', 'AAAAAA', 'AAAAAAAAA'].forEach((bad) => expect(errorOf(decodeBase32(bad))).toContain('không ghép thành byte'))
    expect(errorOf(decodeBase32('A'.repeat(5000)))).toContain('quá dài')
  })

  it('round-trips every length from 1 to 64 bytes', () => {
    for (let n = 1; n <= 64; n++) {
      const bytes = new Uint8Array(randomBytes(n))
      const text = encodeBase32(bytes)
      expect(text).toMatch(/^[A-Z2-7]+$/)
      expect(Array.from(bytesOf(text))).toEqual(Array.from(bytes))
    }
    expect(encodeBase32(RFC_SHA1)).toBe(RFC_BASE32)
    expect(encodeBase32(new Uint8Array(0))).toBe('')
  })

  it('makes a 160-bit secret that is different every time', () => {
    const a = randomSecret(), b = randomSecret()
    expect(a).toMatch(/^[A-Z2-7]{32}$/)
    expect(bytesOf(a)).toHaveLength(20)
    expect(a).not.toBe(b)
  })
})

describe('hotp — RFC 4226 Appendix D', () => {
  const EXPECTED = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489']
  it('gives the ten published codes', async () => {
    for (let counter = 0; counter < EXPECTED.length; counter++) expect(await hotp(RFC_SHA1, counter)).toBe(EXPECTED[counter])
  })

  it('keeps leading zeros and handles counters beyond 32 bits', async () => {
    const big = 2 ** 40 + 12345
    expect(await hotp(RFC_SHA1, big, 'SHA-1', 8)).toBe(reference(RFC_SHA1, big, 'sha1', 8))
    expect(await hotp(RFC_SHA1, Number.MAX_SAFE_INTEGER, 'SHA-512', 6)).toBe(reference(RFC_SHA1, Number.MAX_SAFE_INTEGER, 'sha512', 6))
    let sawZero = false
    for (let counter = 0; counter < 60 && !sawZero; counter++) {
      const code = await hotp(RFC_SHA1, counter)
      expect(code).toMatch(/^\d{6}$/)
      if (code[0] === '0') sawZero = true
    }
    expect(sawZero).toBe(true)
  })

  it('refuses a broken counter or an empty key', async () => {
    await expect(hotp(RFC_SHA1, -1)).rejects.toThrow()
    await expect(hotp(RFC_SHA1, 1.5)).rejects.toThrow()
    await expect(hotp(RFC_SHA1, NaN)).rejects.toThrow()
    await expect(hotp(new Uint8Array(0), 1)).rejects.toThrow('Chưa có khoá.')
  })
})

describe('totp — RFC 6238 Appendix B', () => {
  const VECTORS: [number, string, string, string][] = [
    [59, '94287082', '46119246', '90693936'],
    [1111111109, '07081804', '68084774', '25091201'],
    [1111111111, '14050471', '67062674', '99943326'],
    [1234567890, '89005924', '91819424', '93441116'],
    [2000000000, '69279037', '90698825', '38618901'],
    [20000000000, '65353130', '77737706', '47863826'],
  ]
  const at = (key: Uint8Array, seconds: number, algorithm: TotpAlgorithm) => totp(key, seconds * 1000, { algorithm, digits: 8, period: 30 })

  it.each(VECTORS)('at %d seconds', async (seconds, sha1, sha256, sha512) => {
    expect(await at(RFC_SHA1, seconds, 'SHA-1')).toBe(sha1)
    expect(await at(RFC_SHA256, seconds, 'SHA-256')).toBe(sha256)
    expect(await at(RFC_SHA512, seconds, 'SHA-512')).toBe(sha512)
  })

  it('shows the last six digits of the RFC value in 6-digit mode', async () => {
    expect(await totp(RFC_SHA1, 59_000)).toBe('287082')
    expect(await totp(bytesOf(RFC_BASE32), 59_999, DEFAULT_TOTP)).toBe('287082')
  })

  it('agrees with an independent implementation for random keys, times and options', async () => {
    const hashes = { 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-512': 'sha512' } as const
    const algorithms: TotpAlgorithm[] = ['SHA-1', 'SHA-256', 'SHA-512']
    for (let i = 0; i < 60; i++) {
      const key = new Uint8Array(randomBytes(10 + (i % 55)))
      const options: TotpOptions = { algorithm: algorithms[i % 3], digits: i % 2 ? 6 : 8, period: i % 4 < 2 ? 30 : 60 }
      const now = Math.floor(Math.random() * 4e12)
      const counter = Math.floor(now / 1000 / options.period)
      expect(await totp(key, now, options)).toBe(reference(key, counter, hashes[options.algorithm], options.digits))
      expect(await totp(key, now, options, 1)).toBe(reference(key, counter + 1, hashes[options.algorithm], options.digits))
    }
  })
})

describe('steps', () => {
  it('changes the code exactly at multiples of the period', async () => {
    for (const period of [30, 60] as const) {
      const options: TotpOptions = { ...DEFAULT_TOTP, period }
      const boundary = 1_800_000_000 - (1_800_000_000 % period)
      const before = await totp(RFC_SHA1, boundary * 1000 - 1, options)
      const first = await totp(RFC_SHA1, boundary * 1000, options)
      const last = await totp(RFC_SHA1, (boundary + period) * 1000 - 1, options)
      const after = await totp(RFC_SHA1, (boundary + period) * 1000, options)
      expect(first).toBe(last)
      expect(before).not.toBe(first)
      expect(after).not.toBe(first)
      // The "next" code shown now is the code shown after the boundary; the previous one is what was shown before.
      expect(await totp(RFC_SHA1, boundary * 1000, options, 1)).toBe(after)
      expect(await totp(RFC_SHA1, boundary * 1000, options, -1)).toBe(before)
    }
  })

  it('counts steps and the seconds left in one', () => {
    expect(stepAt(59_000, 30)).toBe(1)
    expect(stepAt(59_999, 30)).toBe(1)
    expect(stepAt(60_000, 30)).toBe(2)
    expect(stepAt(59_999, 60)).toBe(0)
    expect(secondsLeft(0, 30)).toBe(30)
    expect(secondsLeft(999, 30)).toBe(30)
    expect(secondsLeft(1_000, 30)).toBe(29)
    expect(secondsLeft(29_999, 30)).toBe(1)
    expect(secondsLeft(30_000, 30)).toBe(30)
    expect(secondsLeft(59_000, 60)).toBe(1)
    expect(secondsLeft(60_000, 60)).toBe(60)
  })

  it('treats a broken clock as the start of time instead of failing', async () => {
    expect(stepAt(-5_000, 30)).toBe(0)
    expect(stepAt(NaN, 30)).toBe(0)
    expect(secondsLeft(-1, 30)).toBe(30)
    expect(secondsLeft(Infinity, 30)).toBe(30)
    expect(await totp(RFC_SHA1, 0, DEFAULT_TOTP, -1)).toBe(await hotp(RFC_SHA1, 0))
  })

  it('groups a code in two halves', () => {
    expect(groupCode('287082')).toBe('287 082')
    expect(groupCode('94287082')).toBe('9428 7082')
    expect(groupCode('')).toBe('')
  })
})

describe('parseOtpauth', () => {
  it('reads a full link', () => {
    const r = parseOtpauth(`otpauth://totp/C%C3%B4ng%20ty%20A:an%40example.com?secret=${RFC_BASE32}&issuer=C%C3%B4ng%20ty%20A&algorithm=SHA256&digits=8&period=60`)
    expect(r).toEqual({ ok: true, account: { secret: RFC_BASE32, issuer: 'Công ty A', account: 'an@example.com', algorithm: 'SHA-256', digits: 8, period: 60 } })
  })

  it('falls back to SHA-1, 6 digits, 30 seconds and takes the issuer from the label', () => {
    const r = parseOtpauth(`  OTPAUTH://TOTP/Shop:demo?SECRET=${RFC_BASE32.toLowerCase()}  `)
    expect(r).toEqual({ ok: true, account: { secret: RFC_BASE32, issuer: 'Shop', account: 'demo', ...DEFAULT_TOTP } })
    const bare = parseOtpauth(`otpauth://totp/?secret=${RFC_BASE32}&algorithm=sha-512`)
    expect(bare).toEqual({ ok: true, account: { secret: RFC_BASE32, issuer: '', account: '', algorithm: 'SHA-512', digits: 6, period: 30 } })
  })

  it('round-trips with buildOtpauth', () => {
    const account = { secret: RFC_BASE32, issuer: 'Thử & nghiệm', account: 'khoá test/1', algorithm: 'SHA-512', digits: 8, period: 60 } as const
    const link = buildOtpauth(account)
    expect(link).toMatch(/^otpauth:\/\/totp\/[^ ]+\?secret=GEZD[A-Z2-7]+&issuer=[^ &]+&algorithm=SHA512&digits=8&period=60$/)
    expect(parseOtpauth(link)).toEqual({ ok: true, account })
    expect(buildOtpauth({ ...account, issuer: '', account: 'a' })).toBe(`otpauth://totp/a?secret=${RFC_BASE32}&algorithm=SHA512&digits=8&period=60`)
  })

  it('refuses a link without a secret', () => {
    expect(errorOf(parseOtpauth('otpauth://totp/Shop:demo'))).toContain('thiếu khoá')
    expect(errorOf(parseOtpauth('otpauth://totp/Shop:demo?issuer=Shop'))).toContain('thiếu khoá')
    expect(errorOf(parseOtpauth('otpauth://totp/Shop:demo?secret='))).toContain('thiếu khoá')
    expect(errorOf(parseOtpauth('otpauth://totp/Shop:demo?secret=%20%20'))).toContain('thiếu khoá')
  })

  it('refuses hotp and other types with a message', () => {
    expect(errorOf(parseOtpauth(`otpauth://hotp/Shop:demo?secret=${RFC_BASE32}&counter=1`))).toContain('HOTP')
    expect(errorOf(parseOtpauth(`otpauth://steam/x?secret=${RFC_BASE32}`))).toContain('“steam”')
    expect(errorOf(parseOtpauth(`otpauth://?secret=${RFC_BASE32}`))).toContain('otpauth://totp/')
    expect(errorOf(parseOtpauth('https://example.com/?secret=AAAA'))).toContain('Không phải link otpauth')
    expect(errorOf(parseOtpauth(''))).toContain('Không phải link otpauth')
  })

  it('refuses hostile or out-of-range values', () => {
    const base = `otpauth://totp/a?secret=${RFC_BASE32}`
    ;['digits=7', 'digits=999999999', 'digits=6.0', 'digits=-6', 'digits=', 'digits=0x6', 'digits=6%00'].forEach((p) => expect(errorOf(parseOtpauth(`${base}&${p}`))).toContain('Số chữ số'))
    ;['period=0', 'period=-30', 'period=1e9', 'period=15', 'period=30s', 'period=Infinity'].forEach((p) => expect(errorOf(parseOtpauth(`${base}&${p}`))).toContain('Chu kỳ'))
    ;['algorithm=MD5', 'algorithm=', 'algorithm=constructor', 'algorithm=__proto__', 'algorithm=SHA3'].forEach((p) => expect(errorOf(parseOtpauth(`${base}&${p}`))).toContain('Thuật toán'))
    expect(errorOf(parseOtpauth('otpauth://totp/a?secret=NOT!BASE32'))).toContain('Ký tự thứ 4')
    expect(errorOf(parseOtpauth('otpauth://totp/a?secret=%E0%A4%A'))).toContain('mã hoá sai')
    expect(errorOf(parseOtpauth(`otpauth://totp/%E0%A4%A?secret=${RFC_BASE32}`))).toContain('mã hoá sai')
    expect(errorOf(parseOtpauth(`${base}&x=${'A'.repeat(5000)}`))).toContain('quá dài')
    // An error message never echoes more than a few characters of what was pasted.
    expect(errorOf(parseOtpauth(`${base}&digits=${'9'.repeat(400)}`)).length).toBeLessThan(120)
  })

  it('keeps markup and control characters in a label as plain, bounded text', () => {
    const r = parseOtpauth(`otpauth://totp/%3Cscript%3Ealert(1)%3C%2Fscript%3E:a%0Ab%00c${'x'.repeat(500)}?secret=${RFC_BASE32}&__proto__=x&constructor=y`)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.account.issuer).toBe('<script>alert(1)</script>')
    expect(r.account.account.startsWith('a b cx')).toBe(true)
    expect(r.account.account).toHaveLength(120)
    expect(Object.keys(r.account).sort()).toEqual(['account', 'algorithm', 'digits', 'issuer', 'period', 'secret'])
  })

  it('uses the first value when a parameter is repeated and ignores a fragment', () => {
    const r = parseOtpauth(`otpauth://totp/a?secret=${RFC_BASE32}&digits=8&digits=6&secret=AAAA#digits=6`)
    expect(r.ok && r.account.digits).toBe(8)
    expect(r.ok && r.account.secret).toBe(RFC_BASE32)
  })

  it('tells a link from a bare secret', () => {
    expect(looksLikeOtpauth('  otpauth://totp/a?secret=AA')).toBe(true)
    expect(looksLikeOtpauth('OTPAUTH:')).toBe(true)
    expect(looksLikeOtpauth(RFC_BASE32)).toBe(false)
  })
})
