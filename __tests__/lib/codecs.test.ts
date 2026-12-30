/** @jest-environment node */
import { CODECS, binaryPreview, convert, detect, textInfo, toHex, type CodecId } from '@/lib/codecs'
import { encodeBase64 } from '@/lib/base64'

const enc = (id: CodecId, s: string) => convert(id, 'encode', s)
const dec = (id: CodecId, s: string) => convert(id, 'decode', s)
const VI = 'Tiếng Việt có dấu: ắ ằ ẳ ẵ ặ, đường Đà Nẵng 🎉👨‍👩‍👧 <b>"a" & \'b\'</b>\n\tdòng 2 = 100% ?x=1&y=2 #z \\ /'

describe('every codec', () => {
  it.each(CODECS.map(([id]) => id))('%s round-trips Vietnamese, emoji and markup', (id) => {
    for (const text of [VI, 'a', ' ', 'ASCII only 123', '😀', 'e\u0301 tách dấu', '\u00a0', 'x'.repeat(100_000)]) {
      const coded = enc(id, text)
      expect(coded.error).toBe('')
      expect(dec(id, coded.output)).toEqual({ output: text, error: '' })
    }
  })
  it.each(CODECS.map(([id]) => id))('%s returns nothing for nothing and never throws on junk', (id) => {
    expect(enc(id, '')).toEqual({ output: '', error: '' })
    expect(dec(id, '')).toEqual({ output: '', error: '' })
    for (const junk of ['%', '%%%', '&#;', '\\u', '\\u12', '===', '!!!', 'zz', '\ud83d', 'a\u0000b', '&#99999999;', '&#xD800;', '\\u{110000}', '-', 'Zm9', '0x', 'ÿ'.repeat(999)]) {
      const out = dec(id, junk)
      expect(typeof out.output).toBe('string')
      expect(out.error === '' || /^[A-ZĐK].*\.$/.test(out.error)).toBe(true)
      expect(typeof enc(id, junk).output).toBe('string')
    }
  })
})

describe('Base64 and Base64URL', () => {
  it('encodes UTF-8 the standard way', () => {
    expect(enc('base64', 'Việt').output).toBe('Vmnhu4d0')
    expect(enc('base64', 'a').output).toBe('YQ==')
    expect(enc('base64', '>>>???').output).toBe('Pj4+Pz8/')
    expect(enc('base64url', '>>>???').output).toBe('Pj4-Pz8_')
    expect(enc('base64url', 'a').output).toBe('YQ')
  })
  it('decodes either alphabet, padded or not, with line breaks', () => {
    for (const id of ['base64', 'base64url'] as const) {
      expect(dec(id, 'Pj4+Pz8/').output).toBe('>>>???')
      expect(dec(id, 'Pj4-Pz8_').output).toBe('>>>???')
      expect(dec(id, 'YQ').output).toBe('a')
      expect(dec(id, ' Vmnh\n u4d0 \r\n').output).toBe('Việt')
    }
  })
  it('says what is wrong in Vietnamese', () => {
    expect(dec('base64', 'xin chào').error).toBe('Không phải Base64: có ký tự «à» không thuộc bảng Base64.')
    expect(dec('base64', 'abcde').error).toContain('thiếu hoặc thừa một ký tự')
    expect(dec('base64', '/9j/4AAQ').error).toBe('Base64 hợp lệ, nhưng bên trong là dữ liệu nhị phân chứ không phải chữ (6 byte).')
    expect(dec('base64', 'YQ=a').error).toContain('«=»')
  })
  it('shows binary content as hex instead of nothing', () => {
    expect(binaryPreview('base64', '/9j/4AAQ')).toBe('ff d8 ff e0 00 10')
    expect(binaryPreview('hex', 'ffd8ff')).toBe('ff d8 ff')
    expect(binaryPreview('base64', 'Vmnhu4d0')).toBeNull()
    expect(binaryPreview('base64', 'not base64!')).toBeNull()
    expect(binaryPreview('url', '%ff')).toBeNull()
    expect(binaryPreview('base64', '')).toBeNull()
    const long = binaryPreview('base64', encodeBase64('x').replace('eA==', '') + btoa(String.fromCharCode(...Array.from({ length: 300 }, () => 255))))
    expect(long?.endsWith(' …')).toBe(true)
    expect(long?.split(' ')).toHaveLength(257)
  })
})

describe('URL', () => {
  it('encodes and decodes components', () => {
    expect(enc('url', 'tiền=1.000đ & phí').output).toBe('ti%E1%BB%81n%3D1.000%C4%91%20%26%20ph%C3%AD')
    expect(dec('url', '  ti%E1%BB%81n%3D1.000%C4%91  ').output).toBe('tiền=1.000đ')
    expect(dec('url', 'a+b').output).toBe('a+b')
  })
  it('explains a stray percent sign and broken bytes', () => {
    expect(dec('url', 'giảm 50% hôm nay').error).toContain('dấu % ở vị trí 8')
    expect(dec('url', '%E1%BB').error).toContain('không ghép lại thành chữ UTF-8')
    expect(enc('url', 'a\ud83d').error).toContain('ký tự hỏng')
  })
})

describe('Hex', () => {
  it('writes lowercase bytes', () => {
    expect(enc('hex', 'Việt').output).toBe('5669e1bb8774')
    expect(toHex(new Uint8Array([0, 15, 255]))).toBe('000fff')
  })
  it('reads the shapes people paste', () => {
    for (const s of ['5669e1bb8774', '56 69 E1 BB 87 74', '0x56 0x69 0xe1 0xbb 0x87 0x74', '\\x56\\x69\\xe1\\xbb\\x87\\x74', '56:69:e1:bb:87:74', '56,69,e1,bb,87,74\n']) expect(dec('hex', s).output).toBe('Việt')
  })
  it('explains odd length, bad characters and binary', () => {
    expect(dec('hex', 'abc').error).toContain('số ký tự chẵn')
    expect(dec('hex', 'xyz1').error).toContain('«x»')
    expect(dec('hex', 'ffd8').error).toContain('dữ liệu nhị phân')
  })
})

describe('HTML entities', () => {
  it('escapes the five characters that matter and nothing else', () => {
    expect(enc('html', '<a href="x">Tom & "Jerry\'s" đ</a>').output).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; &quot;Jerry&#39;s&quot; đ&lt;/a&gt;')
  })
  it('decodes named, decimal and hex entities, Vietnamese included', () => {
    expect(dec('html', 'Ti&#7871;ng Vi&#x1EC7;t &amp; c&ocirc; &Aacute;nh &copy; 2026 &lt;b&gt; &#128512; &nbsp;|').output).toBe('Tiếng Việt & cô Ánh © 2026 <b> 😀 \u00a0|')
    expect(dec('html', '&amp;lt;').output).toBe('&lt;')
  })
  it('leaves what is not an entity alone', () => {
    for (const s of ['AT&T', 'a & b; c', '&unknownthing;', '&#0;', '&#xD800;', '&#99999999;', '&;', '&#;', '&constructor;', '&toString;']) expect(dec('html', s)).toEqual({ output: s, error: '' })
  })
})

describe('Unicode escapes', () => {
  it('writes \\uXXXX for everything beyond ASCII', () => {
    expect(enc('unicode', 'Tiếng Việt 😀\n').output).toBe('Ti\\u1ebfng Vi\\u1ec7t \\ud83d\\ude00\n')
    expect(enc('unicode', 'abc 123 ~!').output).toBe('abc 123 ~!')
    expect(enc('unicode', '\u0000\u007f').output).toBe('\\u0000\\u007f')
  })
  it('reads \\uXXXX, \\u{…} and \\xXX, in JSON or source code', () => {
    expect(dec('unicode', '{"name":"Nguy\\u1EC5n V\\u0103n An","icon":"\\ud83d\\ude00 \\u{1F600} \\xe0"}').output).toBe('{"name":"Nguyễn Văn An","icon":"😀 😀 à"}')
  })
  it('leaves half-written escapes as they are', () => {
    for (const s of ['\\u12', '\\u{}', '\\u{110000}', '\\x4', 'C:\\users\\x', '\\uZZZZ']) expect(dec('unicode', s)).toEqual({ output: s, error: '' })
  })
})

describe('textInfo', () => {
  it('counts characters the way people do and bytes the way servers do', () => {
    expect(textInfo('')).toEqual({ chars: 0, bytes: 0, lines: 0 })
    expect(textInfo('abc')).toEqual({ chars: 3, bytes: 3, lines: 1 })
    expect(textInfo('Việt')).toEqual({ chars: 4, bytes: 6, lines: 1 })
    expect(textInfo('😀')).toEqual({ chars: 1, bytes: 4, lines: 1 })
    expect(textInfo('a\nb\n')).toEqual({ chars: 4, bytes: 4, lines: 3 })
  })
})

describe('detect', () => {
  const kind = (s: string) => detect(s)?.kind ?? null
  const JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'

  it('recognises each format from a real example', () => {
    expect(kind(JWT)).toBe('jwt')
    expect(kind(`Bearer ${JWT}`)).toBe('jwt')
    expect(kind(`  ${JWT}\n`)).toBe('jwt')
    expect(kind(`wv2:${'A'.repeat(60)}==`)).toBe('aes')
    expect(kind('https://example.com/pay?amount=100000&desc=Thanh%20to%C3%A1n')).toBe('link')
    expect(kind('Thanh%20to%C3%A1n%20%C4%91%C6%A1n%20h%C3%A0ng')).toBe('url')
    expect(kind('Ti\\u1ebfng Vi\\u1ec7t')).toBe('unicode')
    expect(kind('Tom &amp; Jerry &lt;3')).toBe('html')
    expect(kind('Ti&#7871;ng')).toBe('html')
    expect(kind(enc('base64', 'Đơn hàng #123 đã thanh toán').output)).toBe('base64')
    expect(kind(enc('base64', '{"orderId":123,"status":"PAID"}').output)).toBe('base64')
    expect(kind('SGVsbG8gV29ybGQ=')).toBe('base64')
    expect(kind(enc('base64url', '{"a":"???>>>"}').output)).toBe('base64url')
    expect(kind(enc('hex', 'Xin chào').output)).toBe('hex')
    expect(kind('48 65 6C 6C 6F 20 57 6F 72 6C 64')).toBe('hex')
    expect(kind('0x48656c6c6f20576f726c64')).toBe('hex')
  })

  it('offers labels a person can read', () => {
    expect(detect(JWT)).toEqual({ kind: 'jwt', label: 'JWT' })
    expect(detect('SGVsbG8gV29ybGQ=')?.label).toBe('Base64')
  })

  it('does not mistake ordinary text for an encoding', () => {
    const plain = [
      '', 'a', 'abc', 'test', 'password', 'username', 'Password', 'PASSWORD', 'HelloWorld', 'helloWorld', 'deadbeef', 'DEADBEEF', 'cafebabe', 'facade', 'decade', 'accede',
      '12345678', '0901234567', '20261230', '1234567890123456', 'abcdefgh', 'ABCDEFGH', 'aaaaaaaa', 'Nguyen Van An', 'hello world', 'Xin chào các bạn', 'iPhone15', 'version2', 'Nguyen12',
      'DTMM_20261230_000123', 'DTMM_123456_789012', 'order_id', 'user-name', 'my_variable_name', 'kebab-case-name', 'snake_case_1', 'REQ-2026-0001', 'INV_00012345', 'TXN20261230ABCD', 'AbCdEfGh',
      'https://example.com', 'https://example.com/path', 'an.nguyen@example.com', 'AT&T', 'a & b', '100%', 'giảm 50% hôm nay', 'C:\\Users\\an', '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9a0b3e',
      '#7C3AED', '7C3AED', 'ffffff', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'd41d8cd98f00b204e9800998ecf8427e', 'a.b.c', '1.2.3', 'v1.40.0', 'x.y.', 'SELECT * FROM users',
      '{"a":1}', 'true', 'null', 'Lorem ipsum dolor sit amet', 'TODO', 'README', 'WebVibeCoding', 'JavaScript', 'TypeScript', 'camelCaseIdentifierName', 'PascalCaseName12',
    ]
    for (const s of plain) expect([s, kind(s)]).toEqual([s, null])
  })

  it('stays quiet on identifier-like strings almost always', () => {
    // A fixed pseudo-random run over the kinds of ids and words a developer pastes all day.
    let seed = 20261230
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
    const words = ['order', 'Order', 'ORDER', 'pay', 'Payment', 'user', 'User', 'ID', 'Id', 'txn', 'TXN', 'merchant', 'Merchant', 'DTMM', 'req', 'Request', 'token', 'key', 'Viet', 'QR', 'napas', 'Bank', 'test', 'prod', 'stg', 'api', 'v2', 'data', 'Name', 'code']
    const seps = ['', '', '_', '-']
    let wrong = 0
    const total = 5000
    for (let i = 0; i < total; i++) {
      const sep = seps[rnd(seps.length)]
      const parts = Array.from({ length: 1 + rnd(4) }, () => (rnd(3) === 0 ? String(rnd(10 ** (1 + rnd(8)))) : words[rnd(words.length)]))
      if (detect(parts.join(sep)) !== null) wrong++
    }
    expect(wrong).toBe(0)
  })

  it('stays quick and correct on long input', () => {
    const text = 'Tiếng Việt có dấu 😀 & <b>đậm</b>\n'.repeat(1500)
    const started = Date.now()
    expect(kind(enc('base64', text).output)).toBe('base64')
    expect(kind(enc('hex', text).output)).toBe('hex')
    expect(kind(enc('url', text).output)).toBe('url')
    expect(kind(enc('unicode', text).output)).toBe('unicode')
    expect(kind(enc('html', text).output)).toBe('html')
    expect(kind(text)).toBeNull()
    expect(kind('a'.repeat(199_999))).toBeNull()
    expect(kind('aB1'.repeat(66_000))).toBeNull()
    expect(Date.now() - started).toBeLessThan(3000)
  })

  it('does not suggest decoding random tokens and hashes into noise', () => {
    expect(kind('SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c')).toBeNull()
    expect(kind('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD')).toBeNull()
    expect(kind('a.b.c')).toBeNull()
    expect(kind('x'.repeat(200_001))).toBeNull()
  })
})
