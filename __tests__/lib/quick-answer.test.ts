import { quickAnswers } from '@/lib/quick-answer'

const NOW = new Date(2026, 11, 28, 19, 0).getTime()
const ask = (q: string) => quickAnswers(q, NOW).map((a) => `${a.kind} ${a.copy}`)

it('works out sums, with the way Vietnamese amounts are written', () => {
  const cases: [string, string][] = [
    ['15% * 2tr', '300000'], ['2tr5 + 300k', '2800000'], ['15% của 1,5 tỷ', '225000000'], ['1.500.000 + 200.000', '1700000'], ['2 triệu chia 4', '500000'],
    ['3 x 4', '12'], ['(1+2)*3=', '9'], ['100 - 20%', '80'], ['2tr', '2000000'], ['45k*3', '135000'], ['0.1+0.2', '0.3'], ['1,5tr/2', '750000'], ['3 tỉ 2', ''],
  ]
  for (const [q, want] of cases) expect([q, ask(q)]).toEqual([q, want ? [`math ${want}`] : []])
})

it('leaves searches for tools alone', () => {
  for (const q of ['', '5', 'color', 'xi dach', 'aes', '2048', '3d', 'markdown', 'k', 'tr', '#', '#xyz', 'c++', 'json-tools', '0912-345-678', '0912345678', '1/0', 'qr code 2', '12 tran', 'dad', '99/99/2026',
    // Names of tools and plain words: Enter must still open the tool.
    'lich am', 'mat khau', 'password', 'pin', 'luong', 'tinh luong', 'random', 'chọn màu', 'tet duong lich', 'ngay', '45 ngay', '5 in', '2 chi', 'hex', 'gio', 'tokyo', '1995', 'nam']) expect([q, ask(q)]).toEqual([q, []])
})

it('answers dates, timestamps and colours', () => {
  expect(quickAnswers('28/12', NOW)[0]).toMatchObject({ kind: 'date', text: 'Thứ Hai 28/12/2026', copy: 'Thứ Hai 28/12/2026 (20/11 âm lịch)' })
  expect(ask('10/2')).toEqual(['date Thứ Ba 10/02/2026 (23/12 âm lịch)', 'math 5'])
  expect(ask('30/2')).toEqual(['math 15'])
  expect(ask('2026-12-28')).toEqual(ask('28/12/2026'))
  expect(ask('28/12/2026')).toHaveLength(1)
  expect(quickAnswers('2/9/2027', NOW)[0].note).toContain('Quốc khánh')
  expect(quickAnswers(String(Math.floor(NOW / 1000)), NOW)[0]).toMatchObject({ kind: 'time', text: '28/12/2026 19:00:00' })
  expect(quickAnswers('#7c3aed', NOW)[0]).toMatchObject({ copy: '#7C3AED', note: expect.stringContaining('rgb(124, 58, 237)'), href: '/tools/color-palette?color=%237c3aed' })
  expect(ask('hsl(0, 100%, 50%)')).toEqual(['color #FF0000'])
})

// Wednesday 30/12/2026, 22 tháng 11 âm; Tết Đinh Mùi is 06/02/2027.
const DAY = new Date(2026, 11, 30, 10, 30).getTime()
const first = (q: string, pick: (n: number) => number = () => 0) => quickAnswers(q, DAY, pick)[0]
const day = (q: string) => first(q)?.text

it('finds days asked in words', () => {
  expect(day('hôm nay')).toBe('Thứ Tư 30/12/2026')
  expect(day('ngày mai')).toBe('Thứ Năm 31/12/2026')
  expect(day('hom qua')).toBe('Thứ Ba 29/12/2026')
  for (const q of ['tết', 'tet', 'còn bao nhiêu ngày nữa đến tết', 'bao giờ tết', 'Tết Nguyên Đán']) expect([q, day(q)]).toEqual([q, 'Thứ Bảy 06/02/2027'])
  expect(first('tết').note).toContain('Tết Đinh Mùi')
  expect(first('tết').note).toContain('còn 38 ngày')
  expect(day('tết 2028')).toBe('Thứ Tư 26/01/2028')
  expect(day('giao thừa')).toBe('Thứ Sáu 05/02/2027')
  expect(day('tết 2099')).toBeUndefined()
})

it('turns lunar days into the calendar on the wall', () => {
  expect(day('rằm')).toBe('Thứ Sáu 22/01/2027')
  expect(day('mùng 1')).toBe('Thứ Sáu 08/01/2027')
  expect(day('rằm tháng 7')).toBe('Thứ Hai 16/08/2027')
  expect(first('rằm tháng 7').note).toContain('Vu Lan')
  expect(day('rằm tháng giêng')).toBe('Thứ Bảy 20/02/2027')
  expect(day('23/12 âm')).toBe('Thứ Bảy 30/01/2027')
  expect(day('10/3/2027 âm lịch')).toBe('Thứ Sáu 16/04/2027')
  expect(day('ngày 5 tháng 5 âm')).toBe('Thứ Tư 09/06/2027')
  // No such lunar day, and a plain "ngày 5 tháng 5" is the solar one, which the date reader owns.
  expect(day('31/12 âm')).toBeUndefined()
  expect(day('ngày 5 tháng 5')).toBeUndefined()
})

it('counts days from today, working days too', () => {
  expect(day('45 ngày nữa')).toBe('Thứ Bảy 13/02/2027')
  expect(day('sau 2 tuần')).toBe('Thứ Tư 13/01/2027')
  expect(day('+3 tháng')).toBe('Thứ Ba 30/03/2027')
  expect(day('10 ngày trước')).toBe('Chủ Nhật 20/12/2026')
  // 1/1 is a holiday and weekends do not count.
  expect(day('1 ngày làm việc nữa')).toBe('Thứ Năm 31/12/2026')
  expect(day('2 ngày làm việc nữa')).toBe('Thứ Hai 04/01/2027')
  expect(first('20 ngày làm việc nữa')).toMatchObject({ text: 'Thứ Năm 28/01/2027', slug: 'date-time' })
  expect(day('9999 ngày nữa')).toBeUndefined()
  expect(day('sau 3 ngày trước')).toBeUndefined()
})

it('names the year someone was born in', () => {
  expect(first('sinh 1995')).toMatchObject({ kind: 'date', text: 'Ất Hợi 🐷', note: expect.stringContaining('Năm nay 31 tuổi, tuổi mụ 32') })
  expect(first('sinh 1995').note).toContain('31/01/1995')
  expect(first('2027 con gì').text).toBe('Đinh Mùi 🐐')
  expect(first('2027 con gì').note).not.toContain('tuổi mụ')
  expect(first('sinh 1800')).toBeUndefined()
})

it('reads clocks elsewhere and the current timestamp', () => {
  const noonUtc = Date.UTC(2026, 11, 30, 12, 0, 0)
  expect(quickAnswers('giờ tokyo', noonUtc)[0]).toMatchObject({ kind: 'time', text: '21:00 ngày 30/12', copy: '30/12/2026 21:00:00', note: expect.stringContaining('Tokyo (UTC+9)') })
  expect(quickAnswers('mấy giờ ở new york', noonUtc)[0].text).toBe('07:00 ngày 30/12')
  expect(quickAnswers('ấn độ mấy giờ rồi', noonUtc)[0].note).toContain('UTC+5.5')
  expect(quickAnswers('giờ utc', noonUtc)[0].text).toBe('12:00 ngày 30/12')
  expect(quickAnswers('giờ sao hoả', noonUtc)).toEqual([])
  expect(quickAnswers('now', noonUtc)[0]).toMatchObject({ kind: 'time', copy: String(noonUtc / 1000) })
})

it('reads numbers in other bases, however long', () => {
  expect(first('0xff')).toMatchObject({ kind: 'code', copy: '255', note: expect.stringContaining('1111 1111') })
  expect(first('0XFF').copy).toBe('255')
  expect(first('0b1010')).toMatchObject({ copy: '10', note: expect.stringContaining('0xA') })
  expect(first('255 sang hex').copy).toBe('0xFF')
  expect(first('255 to bin')).toMatchObject({ text: '0b1111 1111', copy: '0b11111111' })
  expect(first('8 sang oct').copy).toBe('0o10')
  expect(first('0xdeadbeefcafebabe1234').copy).toBe('1051570404360395033547316')
  expect(first('0xzz')).toBeUndefined()
})

it('works out pay both ways with the rules in force', () => {
  expect(first('lương 30tr')).toMatchObject({ kind: 'salary', text: 'Net 26.215.000đ', copy: '26215000', href: '/tools/salary?gross=30000000' })
  for (const q of ['gross 30tr', 'lương 30', '30tr gross', 'lương 30 triệu', 'luong gross 30tr sang net']) expect([q, first(q)?.copy]).toEqual([q, '26215000'])
  expect(first('net 25tr')).toMatchObject({ text: 'Gross 28.491.620đ', href: '/tools/salary?net=25000000' })
  expect(first('lương net 25tr 2 npt')).toMatchObject({ copy: '27932961', href: '/tools/salary?net=25000000&npt=2', note: expect.stringContaining('2 người phụ thuộc') })
})

it('makes secrets on the spot, only when clearly asked', () => {
  expect(first('uuid').copy).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(first('uuid v7').copy).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/)
  expect(first('mật khẩu 20').copy).toHaveLength(20)
  expect(first('tạo mật khẩu').copy).toHaveLength(16)
  expect(first('mật khẩu 99').copy).toHaveLength(64)
  expect(first('pin 4').copy).toMatch(/^\d{4}$/)
  expect(first('tạo pin').copy).toMatch(/^\d{6}$/)
  expect(first('uuid')).toMatchObject({ kind: 'secret', slug: 'password' })
  expect(first('uuid').again).toBeUndefined()
})

it('draws: coin, dice, a number, one of a list', () => {
  const zero = () => 0
  const top = (n: number) => n - 1
  expect(first('tung xu', zero)).toMatchObject({ kind: 'random', text: 'Sấp', again: true })
  expect(first('tung xu', top).text).toBe('Ngửa')
  expect(first('xúc xắc', top)).toMatchObject({ text: '⚅ 6', copy: '6' })
  expect(first('3 xúc xắc', top)).toMatchObject({ text: '⚅ ⚅ ⚅ = 18', copy: '18' })
  expect(first('2d6', zero).copy).toBe('2')
  expect(first('random 1-100', zero).copy).toBe('1')
  expect(first('random 1-100', top).copy).toBe('100')
  expect(first('ngẫu nhiên từ 10 đến 5', top).copy).toBe('10')
  expect(first('random 7 7')).toBeUndefined()
  expect(first('oẳn tù tì', zero).text).toBe('✌️ Kéo')
  expect(first('có hay không', top).text).toBe('Có')
  expect(first('chọn phở, bún chả, cơm tấm', top)).toMatchObject({ text: 'cơm tấm', note: 'Chọn 1 trong 3' })
  expect(first('chọn trà sữa hay cà phê', zero).text).toBe('trà sữa')
  expect(first('chọn phở')).toBeUndefined()
  // Every draw stays within its range.
  for (let k = 0; k < 200; k++) expect(Number(quickAnswers('random 3-5', DAY)[0].copy)).toBeGreaterThanOrEqual(3)
  for (let k = 0; k < 200; k++) expect(Number(quickAnswers('random 3-5', DAY)[0].copy)).toBeLessThanOrEqual(5)
})

it('converts units and says the rate the readable way round', () => {
  expect(first('5 inch sang cm')).toMatchObject({ kind: 'unit', text: '12.7 cm', copy: '12.7', note: '5 inch · 1 inch = 2.54 cm', href: '/tools/calculator?doi=5%20inch%20sang%20cm' })
  // The link must give the same answer when the calculator reads it back.
  for (const q of ['1,5 tấn ra kg', '100°F', '2 chỉ vàng', '-40 c sang f', '1.5 GB sang MB']) {
    const a = first(q)
    const again = quickAnswers(decodeURIComponent(a.href.split('doi=')[1]), DAY)[0]
    expect([q, again?.copy]).toEqual([q, a.copy])
  }
  expect(first('90 phút sang giờ').note).toBe('90 phút · 1 giờ = 60 phút')
  expect(first('1.5 GB sang MB').text).toBe('1\u202f536 MB')
  expect(first('100°F')).toMatchObject({ text: '37.7778 °C', note: '100 °F' })
})

it('gives one answer per kind, so rows keep their place', () => {
  for (const q of ['10/2', '28/12', 'tết', '5 inch', 'tung xu', '0xff', 'lương 30tr']) {
    const kinds = quickAnswers(q, DAY).map((a) => a.kind)
    expect(new Set(kinds).size).toBe(kinds.length)
  }
})

it('works out a loan asked in one line', () => {
  expect(first('vay 100tr 12% 12 tháng')).toMatchObject({ text: '8.884.879đ mỗi tháng', copy: '8884879', slug: 'interest', href: '/tools/interest?vay=100000000&lai=12&thang=12' })
  expect(first('vay 100tr 12% 1 năm').copy).toBe('8884879')
  expect(first('vay 1 tỷ 2 lãi suất 9,5%/năm trong 20 năm')).toMatchObject({ href: '/tools/interest?vay=1200000000&lai=9.5&thang=240', note: expect.stringContaining('20 năm') })
  for (const q of ['vay', 'vay 100tr', 'vay 100tr 12%', 'vay abc 12% 5 năm', 'vay 100tr 12% 99 năm', 'vay 100tr 12% 0 tháng']) expect([q, first(q)]).toEqual([q, undefined])
})

it('writes amounts in words and takes accents off', () => {
  expect(first('1.250.000 bằng chữ')).toMatchObject({ text: 'Một triệu hai trăm năm mươi nghìn đồng', href: '/tools/text-tools?so=1250000', slug: 'text-tools' })
  expect(first('đọc số 15000').copy).toBe('Mười lăm nghìn đồng')
  expect(first('bỏ dấu Nguyễn Văn Ánh')).toMatchObject({ text: 'Nguyen Van Anh', copy: 'Nguyen Van Anh' })
  for (const q of ['bỏ dấu', 'bo dau abc', 'đọc số', 'abc bằng chữ', '1.5.7 bằng chữ']) expect([q, first(q)]).toEqual([q, undefined])
})

it('knows the public holidays and the leave worth asking for', () => {
  expect(first('nghỉ tết')).toMatchObject({ kind: 'date', text: 'Nghỉ 7 ngày, 04–10/02', href: '/tools/lunar-calendar?tab=nghi-le&nam=2027', note: expect.stringContaining('Tết Đinh Mùi') })
  expect(first('tết nghỉ mấy ngày').text).toBe('Nghỉ 7 ngày, 04–10/02')
  expect(first('nghỉ tết 2028').note).toContain('dự kiến')
  expect(first('nghỉ tết 2027').note).not.toContain('dự kiến')
  expect(first('nghỉ lễ')).toMatchObject({ text: 'Tết Dương lịch: 3 ngày, 01–03/01', note: expect.stringContaining('còn 2 ngày') })
  expect(first('nghỉ phép')).toMatchObject({ text: 'Xin 11–12/02, nghỉ liền 11 ngày', href: '/tools/lunar-calendar?tab=nghi-phep&nam=2027&phep=2' })
  expect(first('nghỉ phép 5 ngày').href).toBe('/tools/lunar-calendar?tab=nghi-phep&nam=2027&phep=5')
  // Plain words stay searches; "tết" alone is still the day itself.
  for (const q of ['lễ', 'nghỉ', 'phép', 'nghỉ tết 1900']) expect([q, first(q)]).toEqual([q, undefined])
  expect(first('tết').text).toBe('Thứ Bảy 06/02/2027')
})

it('reads a whole cron expression, and nothing that only looks like one', () => {
  expect(first('30 8 * * 1-5')).toMatchObject({ kind: 'cron', text: 'Lúc 08:30, từ thứ Hai đến thứ Sáu', copy: 'Lúc 08:30, từ thứ Hai đến thứ Sáu', note: 'Lần tới: 08:30 Thứ Năm 31/12/2026 · còn 22 giờ · giờ máy này', slug: 'cron', href: '/tools/cron?expr=30%208%20*%20*%201-5' })
  expect(first('*/15 * * * *')).toMatchObject({ text: 'Mỗi 15 phút', note: expect.stringContaining('Lần tới: 10:45 Thứ Tư 30/12/2026 · còn 15 phút') })
  expect(first('@daily')).toMatchObject({ text: 'Lúc 00:00 mỗi ngày', href: '/tools/cron?expr=0%200%20*%20*%20*' })
  // Six fields start with seconds; names are read in any case.
  expect(first('0 30 8 * * MON-FRI')).toMatchObject({ text: 'Lúc 08:30, từ thứ Hai đến thứ Sáu', note: expect.stringContaining('08:30:00 Thứ Năm 31/12/2026') })
  expect(first('0 9 * * mon').note).toContain('09:00 Thứ Hai 04/01/2027 · còn 4 ngày')
  expect(first('0 0 29 2 *').note).toContain('29/02/2028')
  expect(first('0 0 31 2 *')).toMatchObject({ kind: 'cron', note: 'Không có lần chạy nào trong 12 năm tới' })
  // Numbers in a row, too few or too many fields, a field out of range, Quartz extras, a shortcut with no clock.
  for (const q of ['1 2 3 4 5', '1 2 3 4 5 6', '1 2 3 4 5 6 7', '* * * *', '* * * * * * *', '61 * * * *', '0 0 L * *', '@reboot', '@daily 5', '0912 345 678 * *', 'a b c d e', '*', '* *']) expect([q, quickAnswers(q, DAY)]).toEqual([q, []])
  // Sums with a star stay sums.
  expect(ask('1 * 2 * 3')).toEqual(['math 6'])
  expect(ask('3 * 4')).toEqual(['math 12'])
})

it('picks good days of a month, Tam nương and Nguyệt kỵ left out', () => {
  expect(first('ngày tốt tháng 2')).toMatchObject({
    kind: 'date', text: 'T2\u00a001/02 · T5\u00a004/02 · T6\u00a005/02', slug: 'lunar-calendar', href: '/tools/lunar-calendar?tab=chon-ngay&tu=2027-02-01&den=2027-02-28',
    note: '3 ngày đầu trong 10 ngày tốt tháng 2/2027 · 01/02 là 25 tháng Chạp âm, Hoàng đạo Minh Đường · Trực Khai · đã bỏ Tam nương, Nguyệt kỵ',
    copy: 'Ngày tốt tháng 2/2027: Thứ Hai 01/02/2027 (25 tháng Chạp), Thứ Năm 04/02/2027 (28 tháng Chạp), Thứ Sáu 05/02/2027 (29 tháng Chạp)',
  })
  for (const q of ['ngày đẹp tháng 2 2027', 'ngày hoàng đạo tháng 2', 'xem ngày tốt tháng 2/2027', 'ngay tot thang 2 nam 2027']) expect([q, first(q)?.text]).toEqual([q, 'T2\u00a001/02 · T5\u00a004/02 · T6\u00a005/02'])
  expect(first('ngày hoàng đạo tháng 3').text).toBe('T3\u00a002/03 · T4\u00a003/03 · T6\u00a005/03')
  expect(first('ngày tốt tháng 2/2028').href).toBe('/tools/lunar-calendar?tab=chon-ngay&tu=2028-02-01&den=2028-02-29')
  // A purpose keeps the days whose trực suits it, and the link carries it.
  expect(first('ngày tốt khai trương tháng 2')).toMatchObject({ text: 'T2\u00a001/02 · CN\u00a007/02 · CN\u00a014/02', note: expect.stringContaining('5 ngày tốt khai trương tháng 2/2027'), href: '/tools/lunar-calendar?tab=chon-ngay&tu=2027-02-01&den=2027-02-28&viec=opening' })
  expect(first('ngày tốt để cưới tháng 2').href).toContain('&viec=wedding')
  // A month already gone is next year's; the month we are in only offers the days still to come.
  expect(first('ngày tốt tháng 12').note).toContain('tháng 12/2027')
  expect(first('ngày tốt tháng 12 2026').note).toContain('tháng 12/2026')
  // No day offered is one the almanac warns about.
  for (const q of ['ngày tốt tháng 2', 'ngày tốt tháng 7', 'ngày tốt chuyển nhà tháng 5', 'ngày tốt']) expect([q, first(q).copy]).toEqual([q, expect.not.stringMatching(/Tam nương|Nguyệt kỵ|tránh/)])
})

it('names the next good day when no month is given', () => {
  expect(first('ngày tốt')).toMatchObject({ kind: 'date', text: 'Thứ Tư 06/01/2027', note: 'Ngày tốt gần nhất · 29 tháng 11 âm · Hoàng đạo Minh Đường · Trực Thành · còn 7 ngày', href: '/tools/lunar-calendar?tab=chon-ngay' })
  expect(first('ngày tốt').copy).toContain('Ngày hoàng đạo: Thứ Tư 06/01/2027 (29 tháng 11 âm lịch')
  expect(first('ngày tốt cưới hỏi')).toMatchObject({ note: expect.stringContaining('Ngày tốt cưới hỏi gần nhất'), href: '/tools/lunar-calendar?tab=chon-ngay&viec=wedding' })
  for (const q of ['ngày', 'tốt', 'ngày tốt tháng', 'ngày tốt tháng 13', 'ngày tốt tháng 0', 'ngày tốt tháng 2 1800', 'ngày tốt nghiệp', 'ngày xấu', 'khai trương', 'ngày tốt abc tháng 2', 'chọn ngày']) expect([q, first(q)]).toEqual([q, undefined])
})

it('invents a name or a mobile number for a form being tested', () => {
  const zero = () => 0
  const top = (n: number) => n - 1
  expect(first('tên giả', zero)).toMatchObject({ kind: 'random', text: 'Nguyễn Văn Anh', copy: 'Nguyễn Văn Anh', note: 'Tên bịa để test · không phải người thật', slug: 'fake-data', href: '/tools/fake-data', again: true })
  expect(first('tên ngẫu nhiên', top).text).toBe('Quách Tuyết Chi')
  expect(first('họ tên giả', zero).text).toBe('Nguyễn Văn Anh')
  expect(first('sđt giả', zero)).toMatchObject({ kind: 'random', text: '0860 000 000', copy: '0860000000', note: expect.stringContaining('Số bịa để test'), slug: 'fake-data', again: true })
  expect(first('số điện thoại giả', top).copy).toBe('0599999999')
  // Real draws: always a Vietnamese mobile number, always a name of three words or more.
  for (let k = 0; k < 100; k++) {
    expect(quickAnswers('sdt giả', DAY)[0].copy).toMatch(/^0[35789]\d{8}$/)
    expect(quickAnswers('tên giả', DAY)[0].text.split(' ').length).toBeGreaterThanOrEqual(3)
  }
  for (const q of ['tên', 'giả', 'sđt', 'số điện thoại', 'tên miền', 'tên giả mạo', 'dữ liệu mẫu', 'fake', 'email giả']) expect([q, first(q)]).toEqual([q, undefined])
})

it('offers examples that all answer', () => {
  const { QUICK_EXAMPLES } = jest.requireActual<typeof import('@/lib/quick-answer')>('@/lib/quick-answer')
  for (const example of QUICK_EXAMPLES.flatMap((g) => g.examples)) expect([example, quickAnswers(example, DAY).length]).toEqual([example, 1])
})
