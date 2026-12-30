// Ready-made patterns for the things a developer in Vietnam checks most often.
// Each one comes with a sample text, the exact matches it must find there, and near misses it must leave alone:
// the test file runs all of them, so a pattern cannot be edited into something that no longer does its job.

export const LIBRARY_GROUPS = [['vn', 'Việt Nam'], ['web', 'Web'], ['number', 'Số & thời gian'], ['text', 'Văn bản']] as const
export type LibraryGroup = (typeof LIBRARY_GROUPS)[number][0]

export interface LibraryPattern {
  id: string
  name: string
  /** One line: what it accepts, and what it deliberately does not check. */
  note: string
  group: LibraryGroup
  pattern: string
  flags: string
  /** Text to try it on. */
  sample: string
  /** Every match the pattern finds in the sample, in order. */
  matches: string[]
  /** Strings in which it must find nothing. */
  rejects: string[]
  /** Extra words to find it by, without accents. */
  keywords: string
}

export const REGEX_LIBRARY: LibraryPattern[] = [
  {
    id: 'vn-mobile', name: 'Số di động Việt Nam', group: 'vn',
    note: 'Đầu số mới 03, 05, 07, 08, 09 · viết liền, bắt đầu bằng 0, 84 hoặc +84',
    pattern: '(?<!\\d)(?:\\+?84|0)(?:3[2-9]|5[25689]|7[06-9]|8[1-9]|9\\d)\\d{7}(?!\\d)', flags: 'g',
    sample: 'Gọi 0901234567 hoặc +84387654321.\nZalo: 84781234567\nSố cũ 01234567890 và số bàn 02838123456 không tính.',
    matches: ['0901234567', '+84387654321', '84781234567'],
    rejects: ['01234567890', '0212345678', '090123456', '09012345678', '+840901234567', '0601234567'],
    keywords: 'sdt so dien thoai phone mobile viettel vinaphone mobifone',
  },
  {
    id: 'vn-mobile-loose', name: 'Số di động viết có dấu cách', group: 'vn',
    note: 'Như trên nhưng chấp nhận dấu cách, chấm hoặc gạch giữa các nhóm số',
    pattern: '(?<!\\d)(?:\\+?84|0)[ .-]?(?:3[2-9]|5[25689]|7[06-9]|8[1-9]|9\\d)(?:[ .-]?\\d){7}(?!\\d)', flags: 'g',
    sample: 'Hotline 090 123 4567, 0387.654.321\nQuốc tế: +84 90 123 4567 hoặc 84-78-123-4567',
    matches: ['090 123 4567', '0387.654.321', '+84 90 123 4567', '84-78-123-4567'],
    rejects: ['012 345 6789', '090 123 456', '090 123 45678'],
    keywords: 'sdt so dien thoai phone hotline',
  },
  {
    id: 'cccd', name: 'CCCD 12 số', group: 'vn',
    note: 'Mã tỉnh 001–096, số thế kỷ/giới tính 0–3 · chỉ kiểm tra dạng, không biết số có thật không',
    pattern: '(?<!\\d)0(?:0[1-9]|[1-8]\\d|9[0-6])[0-3]\\d{8}(?!\\d)', flags: 'g',
    sample: 'CCCD: 079203001234\nCăn cước 001199012345 (Hà Nội)\nCMND cũ 9 số 025123456 và mã 099203001234 không hợp lệ.',
    matches: ['079203001234', '001199012345'],
    rejects: ['025123456', '099203001234', '000203001234', '179203001234', '0792030012345', '079903001234'],
    keywords: 'can cuoc cong dan cmnd chung minh id card',
  },
  {
    id: 'mst', name: 'Mã số thuế', group: 'vn',
    note: '10 số, hoặc 10 số kèm -3 số của chi nhánh · chỉ kiểm tra dạng',
    pattern: '(?<![\\d-])\\d{10}(?:-\\d{3})?(?![\\d-])', flags: 'g',
    sample: 'MST công ty: 0312345678\nChi nhánh: 0312345678-001\nSai: 031234567 và 0312345678-01',
    matches: ['0312345678', '0312345678-001'],
    rejects: ['031234567', '03123456789', '0312345678-01', '0312345678-0001'],
    keywords: 'mst ma so thue tax code doanh nghiep',
  },
  {
    id: 'plate', name: 'Biển số xe', group: 'vn',
    note: 'Ô tô 51H-123.45, 30A-12345 · xe máy 59-X1 234.56 · biển cũ 4 số',
    pattern: '\\b[1-9]\\d-?[A-Z][A-Z0-9]?[- ]?(?:\\d{3}\\.?\\d{2}|\\d{4})\\b', flags: 'g',
    sample: 'Ô tô 51H-123.45 và 30A-12345\nXe máy 59-X1 234.56, 29B1-23456\nBiển cũ 43A-1234. Sai: 5H-12345, 51-12345',
    matches: ['51H-123.45', '30A-12345', '59-X1 234.56', '29B1-23456', '43A-1234'],
    rejects: ['5H-12345', '51-12345', '51H-123', '51H-1234567', '51h-12345'],
    keywords: 'bien so xe o to xe may license plate',
  },
  {
    id: 'bank-card', name: 'Số thẻ 16 số', group: 'vn',
    note: 'Viết liền hoặc cách nhau từng nhóm 4 số · chỉ kiểm tra dạng, không kiểm tra số Luhn',
    pattern: '(?<![\\d-])\\d{4}(?:[ -]?\\d{4}){3}(?![\\d-])', flags: 'g',
    sample: 'Thẻ 9704 1234 5678 9012\nVisa 4111-1111-1111-1111 hoặc 5500000000000004\nThiếu số: 9704 1234 5678',
    matches: ['9704 1234 5678 9012', '4111-1111-1111-1111', '5500000000000004'],
    rejects: ['9704 1234 5678', '97041234567890123', '9704 12345 678 9012'],
    keywords: 'the ngan hang atm visa napas card pan',
  },
  {
    id: 'vnd', name: 'Số tiền có dấu chấm/phẩy', group: 'vn',
    note: 'Nhóm 3 số ngăn bằng cùng một loại dấu, có thể kèm đ, ₫ hoặc VND',
    pattern: '(?<![\\d.,])\\d{1,3}(?:([.,])\\d{3})(?:\\1\\d{3})*(?![\\d.,]*\\d)(?:\\s?(?:₫|đ|VNĐ|VND)(?![\\p{L}\\d]))?', flags: 'giu',
    sample: 'Tổng: 1.250.000đ, phí 12,500 VND\nChuyển 35.000.000 ₫ hôm qua.\nKhông tính: 1.25 và 1.250,000',
    matches: ['1.250.000đ', '12,500 VND', '35.000.000 ₫'],
    rejects: ['1.25', '12345', '1.250,000', '1.2500', '1234.567'],
    keywords: 'tien vnd dong so tien amount currency',
  },
  {
    id: 'vn-name', name: 'Họ tên tiếng Việt', group: 'vn',
    note: 'Mỗi dòng một tên: từ 2 chữ trở lên, mỗi chữ viết hoa chữ đầu, có dấu',
    pattern: '^\\p{Lu}\\p{Ll}*(?: \\p{Lu}\\p{Ll}*)+$', flags: 'gmu',
    sample: 'Nguyễn Văn An\nTrần Thị Ánh Tuyết\nĐặng Lê\nnguyễn văn an\nAn\nLê  Hai Cách',
    matches: ['Nguyễn Văn An', 'Trần Thị Ánh Tuyết', 'Đặng Lê'],
    rejects: ['nguyễn văn an', 'An', 'Lê  Hai Cách', 'Nguyễn Văn An 2', 'NGUYỄN VĂN AN'],
    keywords: 'ho ten name tieng viet co dau',
  },
  {
    id: 'vn-word', name: 'Từ tiếng Việt có dấu', group: 'vn',
    note: 'Chỉ lấy những từ có ít nhất một chữ mang dấu · cần cờ u',
    pattern: '(?<![\\p{L}\\p{M}])(?=[\\p{L}\\p{M}]*[^\\x00-\\x7F])[\\p{L}\\p{M}]+', flags: 'gu',
    sample: 'Don hang da giao: Đơn hàng đã giao cho anh Nam ở Đà Nẵng',
    matches: ['Đơn', 'hàng', 'đã', 'ở', 'Đà', 'Nẵng'],
    rejects: ['Don hang da giao', 'hello world 123', ''],
    keywords: 'tieng viet co dau unicode chu accent',
  },
  {
    id: 'letters', name: 'Mọi từ, kể cả có dấu', group: 'text',
    note: '\\w không nhận chữ có dấu, \\p{L} thì có · cần cờ u',
    pattern: '\\p{L}+', flags: 'gu',
    sample: 'Nguyễn Văn An, 1990, ở Đà Nẵng!',
    matches: ['Nguyễn', 'Văn', 'An', 'ở', 'Đà', 'Nẵng'],
    rejects: ['1990', '!!! 123 ...', ''],
    keywords: 'tu word chu cai unicode',
  },
  {
    id: 'email', name: 'Email', group: 'web',
    note: 'Dạng thường gặp: tên@miền.đuôi, đuôi từ 2 chữ cái',
    pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\\.[a-zA-Z0-9-]+)*\\.[a-zA-Z]{2,}', flags: 'g',
    sample: 'Liên hệ an.nguyen@example.com hoặc support+vn@mail.example.vn\nSai: an@example, @example.com, an@.com',
    matches: ['an.nguyen@example.com', 'support+vn@mail.example.vn'],
    rejects: ['an@example', '@example.com', 'an@.com', 'an.example.com'],
    keywords: 'email thu dien tu mail',
  },
  {
    id: 'url', name: 'Đường link http(s)', group: 'web',
    note: 'Lấy cả tham số phía sau, bỏ dấu chấm phẩy dính ở cuối câu',
    pattern: 'https?:\\/\\/[^\\s<>"\']*[^\\s<>"\'.,;:!?)]', flags: 'gi',
    sample: 'Xem https://example.com/a?b=1&c=2, hoặc http://example.org.\nHTTPS://EXAMPLE.VN/thanh-toan và ftp://example.com không tính',
    matches: ['https://example.com/a?b=1&c=2', 'http://example.org', 'HTTPS://EXAMPLE.VN/thanh-toan'],
    rejects: ['ftp://example.com', 'example.com', 'http://', 'https:/example.com'],
    keywords: 'url link lien ket http https website',
  },
  {
    id: 'ipv4', name: 'Địa chỉ IPv4', group: 'web',
    note: 'Bốn số 0–255 cách nhau bằng dấu chấm',
    pattern: '(?<![\\d.])(?:(?:25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)(?!\\.?\\d)', flags: 'g',
    sample: 'Server 192.168.1.10, gateway 10.0.0.1.\nSai: 256.1.1.1, 1.2.3 và 1.2.3.4.5',
    matches: ['192.168.1.10', '10.0.0.1'],
    rejects: ['256.1.1.1', '1.2.3', '1.2.3.4.5', '192.168.1.300', '01.2.3.4'],
    keywords: 'ip ipv4 dia chi mang address',
  },
  {
    id: 'uuid', name: 'UUID', group: 'web',
    note: 'Dạng 8-4-4-4-12 ký tự hex, phiên bản 1–8',
    pattern: '\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b', flags: 'gi',
    sample: 'id=3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9a0b3e\nrequestId: 018F4E5A-7B3C-7D2E-9A1B-2C3D4E5F6A7B\nSai: 3f2b8c1e-9d4a-0b6f-8e2a-1c5d7f9a0b3e',
    matches: ['3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9a0b3e', '018F4E5A-7B3C-7D2E-9A1B-2C3D4E5F6A7B'],
    rejects: ['3f2b8c1e-9d4a-0b6f-8e2a-1c5d7f9a0b3e', '3f2b8c1e9d4a4b6f8e2a1c5d7f9a0b3e', '3f2b8c1e-9d4a-4b6f-7e2a-1c5d7f9a0b3e', 'g f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9a0b3'],
    keywords: 'uuid guid id ma dinh danh',
  },
  {
    id: 'hex-color', name: 'Mã màu hex', group: 'web',
    note: '#RGB, #RGBA, #RRGGBB hoặc #RRGGBBAA',
    pattern: '#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\\b', flags: 'gi',
    sample: 'color: #7C3AED; background: #08080e; border: #fff;\nNền mờ #0F0F1A80, sai: #12345 và #ggg',
    matches: ['#7C3AED', '#08080e', '#fff', '#0F0F1A80'],
    rejects: ['#12345', '#ggg', '7C3AED', '#1234567', '#12'],
    keywords: 'mau hex color css ma mau',
  },
  {
    id: 'slug', name: 'Slug', group: 'web',
    note: 'Mỗi dòng một slug: chữ thường không dấu và số, nối bằng một gạch ngang',
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', flags: 'gm',
    sample: 'thanh-toan-qr\nwebvibe2026\nThanh-Toan\nthanh--toan\n-thanh-toan\nthanh_toan',
    matches: ['thanh-toan-qr', 'webvibe2026'],
    rejects: ['Thanh-Toan', 'thanh--toan', '-thanh-toan', 'thanh-toan-', 'thanh_toan', 'thanh toán'],
    keywords: 'slug duong dan url khong dau',
  },
  {
    id: 'html-tag', name: 'Thẻ HTML', group: 'web',
    note: 'Thẻ mở, thẻ đóng và thẻ tự đóng, kèm thuộc tính',
    pattern: '<\\/?[a-zA-Z][\\w-]*(?:\\s[^<>]*)?\\/?>', flags: 'g',
    sample: '<p class="note">Xin <b>chào</b><br/>2 < 3 và 5 > 4</p>',
    matches: ['<p class="note">', '<b>', '</b>', '<br/>', '</p>'],
    rejects: ['2 < 3 và 5 > 4', '<>', '< p>', '<1a>'],
    keywords: 'html tag the xml',
  },
  {
    id: 'date-vn', name: 'Ngày dd/mm/yyyy', group: 'number',
    note: 'Ngày 1–31, tháng 1–12, năm 1900–2099, ngăn bằng / hoặc - · tách sẵn nhóm ngay, thang, nam',
    pattern: '(?<!\\d)(?<ngay>0?[1-9]|[12]\\d|3[01])[\\/-](?<thang>0?[1-9]|1[0-2])[\\/-](?<nam>(?:19|20)\\d{2})(?!\\d)', flags: 'g',
    sample: 'Từ 28/12/2026 đến 6-2-2027, hạn chót 01/01/2027.\nSai: 32/01/2026, 28/13/2026, 28/12/26',
    matches: ['28/12/2026', '6-2-2027', '01/01/2027'],
    rejects: ['32/01/2026', '28/13/2026', '28/12/26', '0/12/2026', '28/12/3026'],
    keywords: 'ngay thang nam date dd/mm/yyyy',
  },
  {
    id: 'iso-datetime', name: 'Ngày giờ ISO 8601', group: 'number',
    note: 'Dạng 2026-12-30T10:19:12Z hay +07:00 trong log và API',
    pattern: '\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])T(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)', flags: 'g',
    sample: 'createdAt=2026-12-30T10:19:12Z\npaidAt: 2026-12-30T17:19:12.345+07:00\nSai: 2026-13-30T10:19:12Z, 2026-12-30 10:19:12',
    matches: ['2026-12-30T10:19:12Z', '2026-12-30T17:19:12.345+07:00'],
    rejects: ['2026-13-30T10:19:12Z', '2026-12-30 10:19:12', '2026-12-30T25:19:12Z', '2026-12-30T10:19:12'],
    keywords: 'iso 8601 datetime timestamp ngay gio log',
  },
  {
    id: 'time', name: 'Giờ hh:mm', group: 'number',
    note: 'Giờ 24 tiếng 0:00–23:59, có thể kèm giây',
    pattern: '(?<![\\d:])(?:[01]?\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?(?![\\d:])', flags: 'g',
    sample: 'Họp lúc 9:05, nghỉ 12:30, tan 17:45:30.\nSai: 24:00, 12:60, 7:5',
    matches: ['9:05', '12:30', '17:45:30'],
    rejects: ['24:00', '12:60', '7:5', '123:45', '12:345'],
    keywords: 'gio phut time hh:mm dong ho',
  },
  {
    id: 'number', name: 'Số nguyên và số thập phân', group: 'number',
    note: 'Có thể có dấu trừ; phần thập phân sau dấu chấm hoặc phẩy',
    pattern: '(?<![\\w.,-])-?\\d+(?:[.,]\\d+)?(?![\\w.,]*\\w)', flags: 'g',
    sample: 'Nhiệt độ -3,5 độ, tăng 12.75 % trong 30 ngày\nKhông tính: abc123, 1.2.3',
    matches: ['-3,5', '12.75', '30'],
    rejects: ['abc123', '1.2.3', 'v2', '12abc'],
    keywords: 'so number integer decimal thap phan',
  },
  {
    id: 'otp', name: 'Mã OTP 6 số', group: 'number',
    note: 'Đúng 6 chữ số đứng riêng, không nằm trong dãy số dài hơn',
    pattern: '(?<!\\d)\\d{6}(?!\\d)', flags: 'g',
    sample: 'Ma OTP cua ban la 482913, hieu luc 5 phut. Khong chia se ma 0901234567.',
    matches: ['482913'],
    rejects: ['12345', '1234567', '0901234567', '12 34 56'],
    keywords: 'otp ma xac thuc verification code 6 so',
  },
  {
    id: 'extra-space', name: 'Khoảng trắng thừa', group: 'text',
    note: 'Dấu cách ở đầu dòng, cuối dòng, hoặc từ 2 dấu liền nhau · dùng với Thay thế để dọn văn bản',
    pattern: '^[ \\t]+|[ \\t]+$|[ \\t]{2,}', flags: 'gm',
    sample: '  Đầu dòng thừa\nGiữa  câu   thừa\nCuối dòng thừa  \nDòng sạch',
    matches: ['  ', '  ', '   ', '  '],
    rejects: ['Dòng sạch', 'một hai ba', 'a\nb'],
    keywords: 'khoang trang thua space trim dau cach',
  },
  {
    // Not ^…$ with the m flag: there ^ also matches between \r and \n, and the pattern would eat half of a Windows line break.
    id: 'blank-line', name: 'Dòng trống', group: 'text',
    note: 'Dòng không có gì hoặc chỉ có dấu cách · thay bằng rỗng để xoá',
    pattern: '(?<=^|\\n)[ \\t]*\\r?\\n', flags: 'g',
    sample: 'Dòng 1\n\nDòng 2\n   \nDòng 3\n',
    matches: ['\n', '   \n'],
    rejects: ['Dòng 1\nDòng 2', 'một dòng', 'a \n b'],
    keywords: 'dong trong blank empty line xoa dong',
  },
  {
    id: 'strong-password', name: 'Mật khẩu mạnh', group: 'text',
    note: 'Mỗi dòng một mật khẩu: từ 8 ký tự, có chữ thường, chữ hoa, số và ký hiệu',
    pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s])\\S{8,}$', flags: 'gm',
    sample: 'Matkhau@2026\nmatkhau@2026\nMATKHAU2026\nMk@1\nMat khau@2026',
    matches: ['Matkhau@2026'],
    rejects: ['matkhau@2026', 'MATKHAU@2026', 'Matkhau2026', 'Mk@1', 'Mat khau@2026', 'Matkhau@abc'],
    keywords: 'mat khau password manh strong',
  },
]

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

/** Patterns whose name, note, keywords or source contain every word typed, accents or not. */
export function searchLibrary(query: string, group: LibraryGroup | null = null): LibraryPattern[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return REGEX_LIBRARY.filter((p) => {
    if (group && p.group !== group) return false
    const hay = `${plain(p.name)} ${plain(p.note)} ${p.keywords} ${p.pattern.toLowerCase()}`
    return words.every((w) => hay.includes(w))
  })
}
