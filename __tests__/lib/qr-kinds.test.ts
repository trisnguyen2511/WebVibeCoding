import {
  DEFAULT_STYLE, DENSE_BYTES, LEVEL_CAPACITY, MAX_BATCH, MAX_BYTES, MAX_SCANS, MIN_QR_CONTRAST, QR_COLORS, QR_LEVELS, QR_SIZES,
  addScan, batchLines, byteLength, colorOf, describeScan, emailPayload, eventPayload, eventProblem, fileSlug, fitLevel, formatPlace, isEmail,
  parsePlace, phonePayload, placePayload, readScanned, sanitizeScans, sanitizeStyle, smsPayload, wifiPayload, type EventInfo,
} from '@/lib/qr-code'
import { contrast, luminance } from '@/lib/color-utils'
import { vietQrPayload } from '@/lib/vietqr'

describe('phone and SMS codes', () => {
  it('writes a number the way a phone dials it', () => {
    expect(phonePayload(' +84 (90) 123-45.67 ')).toBe('tel:+84901234567')
    expect(phonePayload('0901 234 567')).toBe('tel:0901234567')
    expect(phonePayload('113')).toBe('tel:113')
    expect(phonePayload('09+01+')).toBe('tel:0901')
    for (const bad of ['', '  ', 'abc', '+', '12']) expect(phonePayload(bad)).toBeNull()
  })
  it('writes an SMS with or without a message, accents and colons kept', () => {
    expect(smsPayload({ phone: '0901 234 567', message: ' Mẹ ơi: con về trễ; 8h, nhé \r\nYêu mẹ ' })).toBe('SMSTO:0901234567:Mẹ ơi: con về trễ; 8h, nhé \nYêu mẹ')
    expect(smsPayload({ phone: '+84901234567', message: '   ' })).toBe('SMSTO:+84901234567')
    expect(smsPayload({ phone: '', message: 'x' })).toBeNull()
  })
  it('reads them back, in every spelling phones meet', () => {
    expect(readScanned('tel:+84901234567')).toEqual({ kind: 'phone', phone: '+84901234567' })
    expect(readScanned('TEL:0901-234-567')).toEqual({ kind: 'phone', phone: '0901234567' })
    const sms = { phone: '0901234567', message: 'Mẹ ơi: con về trễ; 8h, nhé\nYêu mẹ' }
    expect(readScanned(smsPayload(sms)!)).toEqual({ kind: 'sms', ...sms })
    expect(readScanned('SMSTO:0901234567')).toEqual({ kind: 'sms', phone: '0901234567', message: '' })
    expect(readScanned('sms:+84901234567?body=Ch%C3%A0o%20b%E1%BA%A1n')).toEqual({ kind: 'sms', phone: '+84901234567', message: 'Chào bạn' })
    expect(readScanned('sms:0901234567')).toEqual({ kind: 'sms', phone: '0901234567', message: '' })
    expect(readScanned('sms:0901234567?body=100%')).toEqual({ kind: 'sms', phone: '0901234567', message: '100%' }) // broken escape left as typed
    for (const text of ['tel:', 'tel:abc', 'sms:', 'SMSTO::hello', 'smsto:xx:hi']) expect(readScanned(text)).toEqual({ kind: 'text' })
  })
})

describe('email codes', () => {
  it('escapes everything that would cut the link short', () => {
    expect(emailPayload({ to: ' an@cty.vn ', subject: 'Họp 9:00 & ăn trưa?', body: 'Chào anh,\ndòng 2 = 100% #1' }))
      .toBe('mailto:an@cty.vn?subject=H%E1%BB%8Dp%209%3A00%20%26%20%C4%83n%20tr%C6%B0a%3F&body=Ch%C3%A0o%20anh%2C%0D%0Ad%C3%B2ng%202%20%3D%20100%25%20%231')
    expect(emailPayload({ to: 'an@cty.vn', subject: '', body: '  ' })).toBe('mailto:an@cty.vn')
    expect(emailPayload({ to: 'an@cty.vn', subject: '', body: 'chỉ nội dung' })).toBe('mailto:an@cty.vn?body=ch%E1%BB%89%20n%E1%BB%99i%20dung')
    expect(emailPayload({ to: 'a+b&c@x.vn', subject: 's', body: '' })).toBe('mailto:a%2Bb%26c@x.vn?subject=s')
  })
  it('refuses what is not one address', () => {
    for (const bad of ['', 'an', 'an@', '@cty.vn', 'an@cty', 'a b@cty.vn', 'a@b.vn, c@d.vn', 'a@b.vn?bcc=x@y.vn', 'a@b@c.vn', 'javascript:alert(1)']) {
      expect(isEmail(bad)).toBe(false)
      expect(emailPayload({ to: bad, subject: 'x', body: 'y' })).toBeNull()
    }
    expect(['an@cty.vn', 'nguyen.van-an_1@mail.cty.com.vn'].map(isEmail)).toEqual([true, true])
  })
  it('goes out and back', () => {
    const mail = { to: 'a+b&c@x.vn', subject: 'Họp 9:00 & ăn trưa?', body: 'Chào anh,\r\ndòng 2 = 100% #1' }
    expect(readScanned(emailPayload(mail)!)).toEqual({ kind: 'email', ...mail })
    expect(readScanned('mailto:an@cty.vn')).toEqual({ kind: 'email', to: 'an@cty.vn', subject: '', body: '' })
    expect(readScanned('MAILTO:an@cty.vn?Subject=Hi+there&BODY=%zz')).toEqual({ kind: 'email', to: 'an@cty.vn', subject: 'Hi there', body: '%zz' })
    expect(readScanned('MATMSG:TO:an@cty.vn;SUB:Chào\\; bạn;BODY:Nội dung;;')).toEqual({ kind: 'email', to: 'an@cty.vn', subject: 'Chào; bạn', body: 'Nội dung' })
    for (const text of ['mailto:', 'mailto:?subject=x', 'mailto:a@b.vn,c@d.vn', 'MATMSG:SUB:x;;']) expect(readScanned(text)).toEqual({ kind: 'text' })
  })
})

describe('place codes', () => {
  it('finds the point in what people paste', () => {
    const hcm = { lat: 10.7769, lng: 106.7009 }
    for (const text of [
      '10.7769, 106.7009', ' 10.7769,106.7009 ', '10.7769 106.7009', 'geo:10.7769,106.7009', 'GEO:10.7769,106.7009?z=17', 'geo:10.7769,106.7009;u=35',
      'https://www.google.com/maps/@10.7769,106.7009,17z', 'https://maps.google.com/?q=10.7769,106.7009', 'https://www.google.com/maps/search/?api=1&query=10.7769%2C106.7009',
      'https://www.google.com/maps/place/Ch%E1%BB%A3+B%E1%BA%BFn+Th%C3%A0nh/@10.77,106.69,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d10.7769!4d106.7009',
      'https://maps.google.com/maps?ll=10.7769,106.7009&z=16', 'https://www.google.com/maps/dir/?api=1&destination=10.7769,106.7009',
    ]) expect(parsePlace(text)).toEqual(hcm)
    expect(parsePlace('-33.8568, 151.2153')).toEqual({ lat: -33.8568, lng: 151.2153 })
    expect(parsePlace('0, 0')).toEqual({ lat: 0, lng: 0 })
    const dms = parsePlace('10°46\'36.8"N 106°42\'03.2"E')!
    expect(dms.lat).toBeCloseTo(10.776889, 5)
    expect(dms.lng).toBeCloseTo(106.700889, 5)
    expect(parsePlace('33°51\'24.5"S 151°12\'55.1"E')!.lat).toBeCloseTo(-33.856806, 5)
    expect(parsePlace('106°42\'03.2"E 10°46\'36.8"N')!.lat).toBeCloseTo(10.776889, 5) // either order
  })
  it('refuses what is not a point on Earth', () => {
    for (const bad of ['', 'Chợ Bến Thành', '10.7769', '91, 10', '10, 181', '-90.1, 0', '10.7769, abc', '1e3, 5', 'https://www.google.com/maps/place/Ch%E1%BB%A3', 'geo:', '10°46\'36.8"N', '10°46\'36.8"N 11°46\'36.8"N', '1, 2, 3', 'x'.repeat(5000)])
      expect(parsePlace(bad)).toBeNull()
  })
  it('writes a link for any phone, or geo: for a map app', () => {
    const p = { lat: 10.776889123456, lng: 106.7 }
    expect(placePayload(p, 'maps')).toBe('https://www.google.com/maps/search/?api=1&query=10.776889%2C106.7')
    expect(placePayload(p, 'geo')).toBe('geo:10.776889,106.7')
    expect(placePayload({ lat: -0.5, lng: -179.9999999 }, 'geo')).toBe('geo:-0.5,-180')
    expect(formatPlace(p)).toBe('10.776889, 106.7')
    for (const bad of [null, { lat: 91, lng: 0 }, { lat: NaN, lng: 0 }, { lat: 0, lng: Infinity }]) expect(placePayload(bad, 'maps')).toBeNull()
  })
  it('reads geo: back as a place and the link as a link', () => {
    expect(readScanned('geo:10.7769,106.7009')).toEqual({ kind: 'place', lat: 10.7769, lng: 106.7009 })
    expect(readScanned('geo:999,999')).toEqual({ kind: 'text' })
    expect(readScanned(placePayload({ lat: 10.7769, lng: 106.7009 }, 'maps')!)).toMatchObject({ kind: 'url', host: 'www.google.com' })
  })
})

describe('calendar codes', () => {
  const party: EventInfo = { title: 'Tất niên; lớp 12A, 2026', start: '2026-12-31T19:00', end: '2026-12-31T22:30', allDay: false, location: 'Quán Ốc: 12, Lê Lợi', note: 'Mang quà\nKhông trễ; nhé\\' }

  it('writes a timed event, escaping ; , \\ and line breaks but not colons', () => {
    expect(eventPayload(party)).toBe([
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:Tất niên\\; lớp 12A\\, 2026', 'DTSTART:20261231T190000', 'DTEND:20261231T223000',
      'LOCATION:Quán Ốc: 12\\, Lê Lợi', 'DESCRIPTION:Mang quà\\nKhông trễ\\; nhé\\\\', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\n'))
  })
  it('leaves out empty fields and gives an hour when no end is set, over midnight and new year too', () => {
    expect(eventPayload({ ...party, title: ' Giao thừa ', start: '2026-12-31T23:30', end: '', location: ' ', note: '' })).toBe([
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:Giao thừa', 'DTSTART:20261231T233000', 'DTEND:20270101T003000', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\n'))
  })
  it('writes whole days with the end on the day after', () => {
    const lines = (e: EventInfo) => eventPayload(e)!.split('\n').filter((l) => l.startsWith('DT'))
    expect(lines({ ...party, allDay: true, start: '2026-12-31', end: '' })).toEqual(['DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101'])
    expect(lines({ ...party, allDay: true, start: '2028-02-27', end: '2028-02-29' })).toEqual(['DTSTART;VALUE=DATE:20280227', 'DTEND;VALUE=DATE:20280301'])
    // a date-time left in the field from before the switch still counts as that day
    expect(lines({ ...party, allDay: true, start: '2026-12-31T19:00', end: '2026-12-31T22:30' })).toEqual(['DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101'])
  })
  it('says what is missing', () => {
    expect(eventProblem(party)).toBeNull()
    expect(eventProblem({ ...party, title: '  ' })).toBe('Nhập tên sự kiện.')
    for (const start of ['', 'mai', '2026-13-01T10:00', '2026-02-30T10:00', '2026-12-31T25:00']) expect(eventProblem({ ...party, start })).toBe('Chọn ngày bắt đầu.')
    expect(eventProblem({ ...party, end: '2026-12-31T19:00' })).toBe('Kết thúc phải sau lúc bắt đầu.')
    expect(eventProblem({ ...party, end: '2026-12-30T23:00' })).toBe('Kết thúc phải sau lúc bắt đầu.')
    expect(eventProblem({ ...party, end: 'x' })).toBe('Ngày kết thúc chưa đúng.')
    expect(eventProblem({ ...party, allDay: true, start: '2026-12-31', end: '2026-12-30' })).toBe('Kết thúc phải sau lúc bắt đầu.')
    expect(eventPayload({ ...party, title: '' })).toBeNull()
  })
  it('goes out and back', () => {
    expect(readScanned(eventPayload(party)!)).toEqual({ kind: 'event', title: party.title, start: '31/12/2026 19:00', end: '31/12/2026 22:30', utc: false, location: party.location, note: party.note })
    expect(readScanned(eventPayload({ ...party, allDay: true, start: '2026-12-31', end: '', location: '', note: '' })!))
      .toEqual({ kind: 'event', title: party.title, start: '31/12/2026', end: '', utc: false, location: '', note: '' })
    expect(readScanned(eventPayload({ ...party, allDay: true, start: '2026-12-30', end: '2027-01-01' })!)).toMatchObject({ start: '30/12/2026', end: '01/01/2027' })
  })
  it('reads events other apps wrote', () => {
    // no calendar wrapper, CRLF, UTC, parameters, a folded line
    expect(readScanned('BEGIN:VEVENT\r\nSUMMARY;LANGUAGE=vi:Họp nhóm\r\nDTSTART;TZID=Asia/Ho_Chi_Minh:20270105T090000\r\nDTEND:20270105T100000\r\nDESCRIPTION:Dòng dài bị\r\n  gấp lại\r\nEND:VEVENT'))
      .toEqual({ kind: 'event', title: 'Họp nhóm', start: '05/01/2027 09:00', end: '05/01/2027 10:00', utc: false, location: '', note: 'Dòng dài bị gấp lại' })
    expect(readScanned('BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Flight\nDTSTART:20270105T020000Z\nEND:VEVENT\nEND:VCALENDAR')).toMatchObject({ kind: 'event', start: '05/01/2027 02:00', utc: true })
    expect(readScanned('BEGIN:VEVENT\nSUMMARY:Hỏng giờ\nDTSTART:hôm nay\nDTEND:20271340T000000')).toMatchObject({ kind: 'event', title: 'Hỏng giờ', start: '', end: '' })
    expect(readScanned('BEGIN:VEVENT\nEND:VEVENT')).toEqual({ kind: 'text' })
  })
})

describe('what a scanned code is', () => {
  it('names every kind in one line', () => {
    expect(describeScan('https://shop.vn/a?b=1')).toEqual({ title: 'Đường link', line: 'shop.vn/a?b=1' })
    expect(describeScan('https://shop.vn/')).toEqual({ title: 'Đường link', line: 'shop.vn' })
    expect(describeScan('https://vietcombank.com.vn@evil.example/login').line).toBe('evil.example/login')
    expect(describeScan(vietQrPayload({ bin: '970436', account: '0123456789', amount: 50000 })!)).toEqual({ title: 'Chuyển khoản', line: 'Vietcombank · 0123456789' })
    expect(describeScan('tel:113')).toEqual({ title: 'Số điện thoại', line: '113' })
    expect(describeScan('SMSTO:0901234567:hi')).toEqual({ title: 'Tin nhắn SMS', line: '0901234567' })
    expect(describeScan('mailto:an@cty.vn')).toEqual({ title: 'Email', line: 'an@cty.vn' })
    expect(describeScan('geo:10.7769,106.7009')).toEqual({ title: 'Vị trí', line: '10.7769, 106.7009' })
    expect(describeScan('BEGIN:VEVENT\nSUMMARY:Tất niên\nEND:VEVENT')).toEqual({ title: 'Sự kiện', line: 'Tất niên' })
    expect(describeScan('BEGIN:VCARD\nFN:Nguyễn Văn A\nTEL:0901\nEND:VCARD')).toEqual({ title: 'Danh bạ', line: 'Nguyễn Văn A' })
    expect(describeScan(`  nhiều\n dòng ${'x'.repeat(200)}`).line).toHaveLength(80)
  })
  it('never puts the Wi-Fi password in the line shown in the list', () => {
    const d = describeScan(wifiPayload({ ssid: 'Nhà Bình', password: 'bimat-12345', security: 'WPA', hidden: false })!)
    expect(d).toEqual({ title: 'Mạng Wi-Fi', line: 'Nhà Bình' })
  })
  it('treats hostile text as text', () => {
    for (const text of [
      'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'file:///etc/passwd', ' https://a.vn\njavascript:alert(1)',
      '<img src=x onerror=alert(1)>', 'http://', 'https://exa mple.com', 'intent://scan/#Intent;scheme=zxing;end', '\u0000', 'tel:javascript:alert(1)', 'mailto:javascript:alert(1)',
    ]) expect(readScanned(text)).toEqual({ kind: 'text' })
    // only http(s) ever becomes a link, and the host shown is the real one, not the look-alike before the @
    expect(readScanned('https://vietcombank.com.vn@evil.example/login')).toEqual({ kind: 'url', url: 'https://vietcombank.com.vn@evil.example/login', host: 'evil.example' })
    expect(readScanned('HTTP://EXAMPLE.COM/x')).toMatchObject({ kind: 'url', host: 'example.com' })
    // A mark that reverses the reading direction can dress one address up as another: never a link.
    for (const mark of ['\u202e', '\u200f', '\u2067']) expect(readScanned(`https://example.com/${mark}moc.live`).kind).not.toBe('url')
    expect(readScanned('ftp://example.com/x')).toEqual({ kind: 'text' })
    // huge and odd input comes back quickly and whole
    const big = `WIFI:${'S:a\\;'.repeat(20000)}`
    expect(['wifi', 'text']).toContain(readScanned(big).kind)
    expect(readScanned(`BEGIN:VEVENT\n${'SUMMARY'.repeat(30000)}`).kind).toBe('text')
    expect(readScanned(`geo:${'1'.repeat(50000)}`).kind).toBe('text')
    expect(readScanned(`mailto:${'a'.repeat(50000)}@b`).kind).toBe('text')
  })
})

describe('scan history', () => {
  it('keeps the newest 20 and lists a code once', () => {
    let list = addScan([], 'a', 1)
    list = addScan(list, 'b', 2)
    list = addScan(list, 'a', 3)
    expect(list).toEqual([{ text: 'a', at: 3 }, { text: 'b', at: 2 }])
    for (let i = 0; i < 30; i++) list = addScan(list, `code ${i}`, 10 + i)
    expect(list).toHaveLength(MAX_SCANS)
    expect(list[0]).toEqual({ text: 'code 29', at: 39 })
    expect(list.some((s) => s.text === 'a')).toBe(false)
    expect(addScan(list, '   ', 99)).toBe(list)
    expect(addScan(list, 'x'.repeat(8000), 99)).toBe(list)
  })
  it('rebuilds whatever storage holds', () => {
    for (const junk of [null, undefined, 'x', 42, {}, { text: 'a' }]) expect(sanitizeScans(junk)).toEqual([])
    expect(sanitizeScans([{ text: 'a', at: 5 }, null, 'b', { text: 7 }, { text: '' }, { text: 'a', at: 9 }, { text: 'c', at: 'x' }, { text: 'd', at: -1 }, { text: 'y'.repeat(8000), at: 1 }, { text: '<b>e</b>', at: Infinity }]))
      .toEqual([{ text: 'a', at: 5 }, { text: 'c', at: 0 }, { text: 'd', at: 0 }, { text: '<b>e</b>', at: 0 }])
    expect(sanitizeScans(Array.from({ length: 200 }, (_, i) => ({ text: `t${i}`, at: i + 1 })))).toHaveLength(MAX_SCANS)
  })
})

describe('how the code looks', () => {
  it('only offers colour pairs a camera can read: dark squares on a light ground, far apart', () => {
    expect(QR_COLORS.length).toBeGreaterThanOrEqual(4)
    expect(new Set(QR_COLORS.map((c) => c.id)).size).toBe(QR_COLORS.length)
    for (const c of QR_COLORS) {
      expect(c.fg).toMatch(/^#[0-9A-F]{6}$/)
      expect(c.bg).toMatch(/^#[0-9A-F]{6}$/)
      expect(contrast(c.fg, c.bg)).toBeGreaterThanOrEqual(MIN_QR_CONTRAST)
      expect(luminance(c.fg)).toBeLessThan(0.1)
      expect(luminance(c.bg)).toBeGreaterThan(0.8)
      // the app's accent stays the app's: no pair uses it
      for (const accent of ['#7C3AED', '#A78BFA']) expect([c.fg, c.bg]).not.toContain(accent)
    }
    expect(QR_COLORS[0]).toMatchObject({ id: 'ink', fg: '#08080E', bg: '#FFFFFF' }) // what codes looked like before colours existed
  })
  it('picks a level that holds the text', () => {
    expect(fitLevel('auto', 10)).toBe('M')
    expect(fitLevel('auto', DENSE_BYTES)).toBe('M')
    expect(fitLevel('auto', DENSE_BYTES + 1)).toBe('L')
    expect(fitLevel('H', 1273)).toBe('H')
    expect(fitLevel('H', 1274)).toBe('Q')
    expect(fitLevel('H', 1664)).toBe('M')
    expect(fitLevel('Q', 2332)).toBe('L')
    expect(fitLevel('L', 2953)).toBe('L')
    expect(fitLevel('L', 2954)).toBeNull()
    expect(fitLevel('H', 99999)).toBeNull()
    expect(MAX_BYTES).toBeLessThanOrEqual(LEVEL_CAPACITY.L)
    expect(QR_LEVELS.map((l) => LEVEL_CAPACITY[l])).toEqual([2953, 2331, 1663, 1273])
  })
  it('counts bytes as the code stores them', () => {
    expect(['', 'abc', 'é', 'Phở', '€', '😀', 'a😀b', '\ud800', '👨‍👩‍👧'].map(byteLength)).toEqual([0, 3, 2, 5, 3, 4, 6, 3, 18])
  })
  it('reads saved choices piece by piece', () => {
    for (const junk of [null, 'x', 3, []]) expect(sanitizeStyle(junk)).toEqual(DEFAULT_STYLE)
    expect(sanitizeStyle({ color: 'navy', size: 2048, level: 'H', margin: false })).toEqual({ color: 'navy', size: 2048, level: 'H', margin: false })
    expect(sanitizeStyle({ color: '#fff', size: 99999, level: 'Z', margin: 'no' })).toEqual(DEFAULT_STYLE)
    expect(sanitizeStyle({ color: 'cream' })).toEqual({ ...DEFAULT_STYLE, color: 'cream' })
    expect(colorOf({ ...DEFAULT_STYLE, color: 'gone' })).toBe(QR_COLORS[0])
    expect(QR_SIZES.map((s) => s.px)).toContain(DEFAULT_STYLE.size)
  })
  it('splits a pasted list into codes', () => {
    expect(batchLines(' https://a.vn \r\n\n  \nBàn 2\nhttps://a.vn\nBàn 3')).toEqual(['https://a.vn', 'Bàn 2', 'Bàn 3'])
    expect(batchLines('')).toEqual([])
    expect(batchLines(Array.from({ length: 200 }, (_, i) => `Bàn ${i}`).join('\n'))).toHaveLength(MAX_BATCH)
    expect(batchLines(`ok\n${'ễ'.repeat(1000)}\nok2`)).toEqual(['ok', 'ok2']) // one line too long for a code is left out
  })
  it('makes file names any system takes', () => {
    expect(fileSlug('https://shop.vn/menu?ban=2')).toBe('shop-vn-menu-ban-2')
    expect(fileSlug('Bàn số 12 — Đặng Thị Ánh')).toBe('Ban-so-12-Dang-Thi-Anh')
    expect(fileSlug('../../etc/passwd')).toBe('etc-passwd')
    expect(fileSlug('😀😀')).toBe('qr')
    expect(fileSlug('', 'ma')).toBe('ma')
    expect(fileSlug('a'.repeat(100))).toHaveLength(40)
    expect(fileSlug(`${'a'.repeat(39)} b c`)).toBe('a'.repeat(39))
  })
})
