// Word lists for the test-data generator. Everything built from these lists is invented:
// no row describes a real person, and a combination may not exist in real life.

/** [value, weight] — the bigger the weight, the more often the value comes up. */
export type Weighted = readonly [string, number]

// Rough shares of family names in Việt Nam (Nguyễn is close to 4 people in 10); the tail is flattened.
export const FAMILY_NAMES: readonly Weighted[] = [
  ['Nguyễn', 384], ['Trần', 121], ['Lê', 95], ['Phạm', 70], ['Phan', 45], ['Hoàng', 30], ['Vũ', 22], ['Huỳnh', 21],
  ['Đặng', 21], ['Bùi', 20], ['Võ', 17], ['Đỗ', 14], ['Hồ', 13], ['Ngô', 13], ['Dương', 10], ['Đinh', 8],
  ['Trương', 8], ['Lâm', 6], ['Đoàn', 6], ['Mai', 6], ['Trịnh', 6], ['Lý', 5], ['Đào', 5], ['Cao', 5],
  ['Hà', 5], ['Lương', 5], ['Tạ', 4], ['Châu', 4], ['Tô', 3], ['Quách', 2],
]

export const MIDDLE_NAMES_MALE: readonly Weighted[] = [
  ['Văn', 30], ['Hữu', 8], ['Đức', 8], ['Minh', 8], ['Quốc', 7], ['Công', 5], ['Xuân', 5], ['Thanh', 5], ['Ngọc', 4],
  ['Gia', 4], ['Anh', 4], ['Hoàng', 4], ['Bảo', 3], ['Đình', 3], ['Quang', 3], ['Thành', 3], ['Trọng', 2], ['Tuấn', 2],
]

export const MIDDLE_NAMES_FEMALE: readonly Weighted[] = [
  ['Thị', 30], ['Ngọc', 9], ['Thu', 7], ['Thanh', 6], ['Hồng', 5], ['Kim', 5], ['Mỹ', 4], ['Phương', 4], ['Bích', 4],
  ['Thùy', 4], ['Minh', 4], ['Diệu', 3], ['Khánh', 3], ['Hoài', 3], ['Như', 3], ['Bảo', 3], ['Tuyết', 2],
]

export const GIVEN_NAMES_MALE: readonly string[] = [
  'Anh', 'Minh', 'Hùng', 'Dũng', 'Tuấn', 'Hải', 'Nam', 'Long', 'Sơn', 'Huy', 'Hoàng', 'Đức', 'Khoa', 'Phúc', 'Quân',
  'Thắng', 'Tùng', 'Trung', 'Kiên', 'Hiếu', 'Bình', 'Cường', 'Đạt', 'Duy', 'Khánh', 'Lâm', 'Phong', 'Quang', 'Tâm',
  'Thành', 'Thịnh', 'Toàn', 'Trí', 'Việt', 'Vinh', 'Bảo', 'Khang', 'Nhân', 'Tài', 'Hưng',
]

export const GIVEN_NAMES_FEMALE: readonly string[] = [
  'Anh', 'Linh', 'Hương', 'Lan', 'Mai', 'Hoa', 'Trang', 'Thảo', 'Ngọc', 'Hà', 'Phương', 'Nhung', 'Yến', 'Hằng',
  'Huyền', 'Thu', 'Vy', 'My', 'Ngân', 'Quỳnh', 'Trâm', 'Uyên', 'Giang', 'Châu', 'Diệp', 'Hạnh', 'Hiền', 'Loan', 'Nga',
  'Nhi', 'Oanh', 'Thư', 'Trinh', 'Tú', 'Vân', 'Xuân', 'Dung', 'Thủy', 'Tuyết', 'Chi',
]

/**
 * Mobile prefixes by carrier, as in use since the 2018 change from 11-digit to 10-digit numbers
 * (Bộ Thông tin và Truyền thông's conversion plan, plus the 09x/08x ranges the carriers had before it).
 * Kept conservative: only ranges that are well established. Number portability means a prefix
 * no longer proves the carrier — it is the carrier the range was issued to.
 */
export const PHONE_PREFIXES = {
  viettel: ['086', '096', '097', '098', '032', '033', '034', '035', '036', '037', '038', '039'],
  vinaphone: ['088', '091', '094', '081', '082', '083', '084', '085'],
  mobifone: ['089', '090', '093', '070', '076', '077', '078', '079'],
  vietnamobile: ['092', '056', '058'],
  gmobile: ['099', '059'],
} as const

export type Carrier = keyof typeof PHONE_PREFIXES

export const CARRIERS: readonly (readonly [Carrier, string, number])[] = [
  ['viettel', 'Viettel', 50], ['vinaphone', 'Vinaphone', 22], ['mobifone', 'MobiFone', 22], ['vietnamobile', 'Vietnamobile', 4], ['gmobile', 'Gmobile', 2],
]

export const EMAIL_DOMAINS: readonly Weighted[] = [
  ['gmail.com', 70], ['yahoo.com', 8], ['outlook.com', 8], ['hotmail.com', 6], ['icloud.com', 5], ['yahoo.com.vn', 3],
]

export const STREETS: readonly string[] = [
  'Lê Lợi', 'Trần Hưng Đạo', 'Nguyễn Huệ', 'Hai Bà Trưng', 'Lý Thường Kiệt', 'Nguyễn Trãi', 'Lê Duẩn', 'Điện Biên Phủ',
  'Trần Phú', 'Quang Trung', 'Hùng Vương', 'Nguyễn Văn Cừ', 'Phan Chu Trinh', 'Lê Hồng Phong', 'Võ Văn Kiệt',
  'Nguyễn Thị Minh Khai', 'Cách Mạng Tháng Tám', 'Hoàng Diệu', 'Phan Đình Phùng', 'Bà Triệu', 'Ngô Quyền', 'Lý Thái Tổ',
  'Nguyễn Du', 'Tôn Đức Thắng', 'Phạm Văn Đồng', 'Võ Nguyên Giáp', 'Trường Chinh', 'Nguyễn Văn Linh', 'Lê Lai', 'Đinh Tiên Hoàng',
]

/** Names that many wards and communes across the country share. Not matched to the district they are put in. */
export const WARD_NAMES: readonly string[] = [
  'Tân Lập', 'Tân Tiến', 'Hòa Bình', 'Thống Nhất', 'Quang Trung', 'Trần Phú', 'Tân Thành', 'An Phú', 'Phú Hòa',
  'Đông Hòa', 'Tân Phú', 'Bình An', 'Tân Hòa', 'Hưng Phú', 'Phước Long', 'An Bình',
]

export interface Province {
  name: string
  /** The 3-digit province code that opens a 12-digit citizen number issued there. */
  code: string
  weight: number
  /** Written out in full ("Quận Ba Đình", "TP. Vinh", "Huyện Diễn Châu"). */
  districts: readonly string[]
  /** Wards are numbered here ("Phường 7") instead of named. */
  numberedWards?: boolean
}

/**
 * A short list "for looks", not a gazetteer: the units as they were BEFORE the 2025 reorganisation
 * (provinces merged from 63 to 34 and the district level removed on 01/07/2025). Most test databases
 * still hold addresses in this three-level shape. District names are real; the ward put under them is not checked.
 */
export const PROVINCES: readonly Province[] = [
  { name: 'Hà Nội', code: '001', weight: 22, districts: ['Quận Ba Đình', 'Quận Hoàn Kiếm', 'Quận Đống Đa', 'Quận Cầu Giấy', 'Quận Hai Bà Trưng', 'Quận Thanh Xuân', 'Quận Long Biên', 'Quận Hà Đông'] },
  { name: 'TP. Hồ Chí Minh', code: '079', weight: 28, numberedWards: true, districts: ['Quận 1', 'Quận 3', 'Quận 7', 'Quận 10', 'Quận Bình Thạnh', 'Quận Tân Bình', 'Quận Phú Nhuận', 'Quận Gò Vấp'] },
  { name: 'Đà Nẵng', code: '048', weight: 7, districts: ['Quận Hải Châu', 'Quận Thanh Khê', 'Quận Sơn Trà', 'Quận Ngũ Hành Sơn', 'Quận Liên Chiểu'] },
  { name: 'Hải Phòng', code: '031', weight: 6, districts: ['Quận Hồng Bàng', 'Quận Lê Chân', 'Quận Ngô Quyền', 'Quận Hải An', 'Quận Kiến An'] },
  { name: 'Cần Thơ', code: '092', weight: 5, districts: ['Quận Ninh Kiều', 'Quận Bình Thủy', 'Quận Cái Răng', 'Quận Ô Môn'] },
  { name: 'Thừa Thiên Huế', code: '046', weight: 3, districts: ['TP. Huế', 'Thị xã Hương Thủy', 'Thị xã Hương Trà'] },
  { name: 'Khánh Hòa', code: '056', weight: 3, districts: ['TP. Nha Trang', 'TP. Cam Ranh', 'Thị xã Ninh Hòa'] },
  { name: 'Quảng Ninh', code: '022', weight: 3, districts: ['TP. Hạ Long', 'TP. Cẩm Phả', 'TP. Uông Bí', 'TP. Móng Cái'] },
  { name: 'Nghệ An', code: '040', weight: 4, districts: ['TP. Vinh', 'Thị xã Cửa Lò', 'Huyện Diễn Châu', 'Huyện Quỳnh Lưu'] },
  { name: 'Thanh Hóa', code: '038', weight: 4, districts: ['TP. Thanh Hóa', 'TP. Sầm Sơn', 'Thị xã Bỉm Sơn'] },
  { name: 'Bình Dương', code: '074', weight: 4, districts: ['TP. Thủ Dầu Một', 'TP. Dĩ An', 'TP. Thuận An'] },
  { name: 'Đồng Nai', code: '075', weight: 4, districts: ['TP. Biên Hòa', 'TP. Long Khánh', 'Huyện Long Thành'] },
  { name: 'Lâm Đồng', code: '068', weight: 2, districts: ['TP. Đà Lạt', 'TP. Bảo Lộc', 'Huyện Đức Trọng'] },
  { name: 'Bắc Ninh', code: '027', weight: 2, districts: ['TP. Bắc Ninh', 'TP. Từ Sơn', 'Huyện Yên Phong'] },
  { name: 'Đắk Lắk', code: '066', weight: 2, districts: ['TP. Buôn Ma Thuột', 'Thị xã Buôn Hồ'] },
  { name: 'An Giang', code: '089', weight: 2, districts: ['TP. Long Xuyên', 'TP. Châu Đốc'] },
]

export const COMPANY_FORMS: readonly Weighted[] = [
  ['Công ty TNHH', 40], ['Công ty Cổ phần', 30], ['Công ty TNHH MTV', 15], ['Công ty CP', 10], ['Doanh nghiệp tư nhân', 5],
]

export const COMPANY_FIELDS: readonly string[] = [
  'Thương mại', 'Dịch vụ', 'Thương mại Dịch vụ', 'Công nghệ', 'Xây dựng', 'Đầu tư', 'Vận tải', 'Sản xuất', 'Giải pháp Phần mềm',
  'Thực phẩm', 'Du lịch', 'Xuất nhập khẩu', 'Tư vấn', 'Thiết bị', 'Truyền thông',
]

// Two auspicious syllables, the way small companies are usually named. A pair can coincide with a real company.
export const COMPANY_FIRST: readonly string[] = ['An', 'Bảo', 'Đại', 'Gia', 'Hải', 'Hoàng', 'Hưng', 'Kim', 'Minh', 'Nam', 'Phú', 'Tân', 'Thành', 'Thiên', 'Trường', 'Việt']
export const COMPANY_SECOND: readonly string[] = ['Phát', 'Tín', 'Long', 'Lộc', 'Thịnh', 'Khang', 'Tâm', 'Đạt', 'Phúc', 'Quang', 'Nguyên', 'Cường', 'Vượng', 'Khôi']

export const JOB_TITLES: readonly string[] = [
  'Nhân viên kinh doanh', 'Kế toán viên', 'Kế toán trưởng', 'Lập trình viên', 'Kỹ sư phần mềm', 'Chuyên viên nhân sự',
  'Trưởng phòng kinh doanh', 'Giám đốc chi nhánh', 'Chuyên viên phân tích nghiệp vụ', 'Nhân viên chăm sóc khách hàng',
  'Kiểm thử phần mềm', 'Quản lý dự án', 'Chuyên viên marketing', 'Thủ kho', 'Giao dịch viên', 'Trợ lý giám đốc',
  'Nhân viên hành chính', 'Kỹ sư hệ thống', 'Chuyên viên pháp chế', 'Thiết kế đồ họa', 'Trưởng nhóm kỹ thuật', 'Nhân viên giao nhận',
]

export const SENTENCES: readonly string[] = [
  'Khách hẹn giao hàng vào buổi chiều.',
  'Đơn hàng đã được xác nhận qua điện thoại.',
  'Vui lòng gọi trước khi giao khoảng mười lăm phút.',
  'Khách yêu cầu xuất hóa đơn cho công ty.',
  'Thanh toán bằng chuyển khoản, đã nhận đủ tiền.',
  'Hàng dễ vỡ, cần đóng gói cẩn thận.',
  'Khách muốn đổi sang màu khác nếu còn hàng.',
  'Giao giờ hành chính, không giao thứ bảy và chủ nhật.',
  'Địa chỉ nằm trong hẻm nhỏ, xe tải không vào được.',
  'Khách quen, đã mua nhiều lần trong năm nay.',
  'Cần kiểm tra lại số lượng trước khi xuất kho.',
  'Giao dịch đang chờ ngân hàng đối soát.',
  'Khách báo chưa nhận được tin nhắn xác nhận.',
  'Hoàn tiền về tài khoản trong ba ngày làm việc.',
  'Nhân viên mới, đang trong thời gian thử việc.',
  'Hợp đồng sẽ được gia hạn vào đầu quý sau.',
  'Cuộc họp dời sang sáng thứ năm tuần tới.',
  'Báo cáo tháng đã gửi cho trưởng phòng duyệt.',
  'Sản phẩm còn bảo hành mười hai tháng.',
  'Khách để lại số điện thoại của người nhận thay.',
  'Phí vận chuyển do người mua thanh toán.',
  'Mã giảm giá chỉ áp dụng cho đơn đầu tiên.',
  'Tài khoản đã được xác minh bằng mã gửi qua tin nhắn.',
  'Đã liên hệ hai lần nhưng khách chưa nghe máy.',
  'Yêu cầu hỗ trợ đã chuyển cho bộ phận kỹ thuật.',
  'Hệ thống ghi nhận giao dịch lúc gần nửa đêm.',
  'Khách hài lòng với thái độ phục vụ của nhân viên.',
  'Cần bổ sung giấy tờ trước ngày cuối tháng.',
  'Lô hàng về kho chậm hơn dự kiến hai ngày.',
  'Số tiền chênh lệch sẽ được trả lại vào lần mua sau.',
]
