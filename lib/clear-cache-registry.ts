/**
 * Danh sách các tool có lưu dữ liệu local (localStorage) và các key liên quan
 * — dùng cho tính năng "Xoá cache" trong Cài đặt để xoá đúng 1 tool mà không
 * đụng tới dữ liệu của tool khác.
 */
export interface CacheEntry {
  slug: string
  label: string
  /** Key chính xác hoặc tiền tố (kết thúc bằng '-') để match nhiều key cùng lúc. */
  keys: string[]
}

export const CLEARABLE_CACHES: CacheEntry[] = [
  { slug: 'home', label: 'Trang chủ — tool đã ghim & thứ tự dùng gần đây', keys: ['wv-pinned-tools', 'wv-tool-history', 'wv-season-seen', 'wv-tet-corner-hidden'] },
  { slug: 'werewolf-gm', label: 'Werewolf GM — ván đang chơi', keys: ['wv-werewolf-gm-state'] },
  { slug: 'calculator', label: 'Calculator — lịch sử', keys: ['wv-calc-history'] },
  { slug: 'color-picker', label: 'Color Picker — màu gần đây', keys: ['wv-recent-colors'] },
  { slug: 'color-palette', label: 'Color Palette — bảng màu đã lưu', keys: ['wv-color-palettes'] },
  { slug: 'date-time', label: 'Ngày & Giờ — các nơi đã chọn ở tab Múi giờ', keys: ['wv-date-time-zones'] },
  { slug: 'markdown-editor', label: 'Markdown Editor — các ghi chú', keys: ['wv-markdown-notes', 'wv-markdown-current', 'wv-markdown-content'] },
  { slug: 'score-board', label: 'Ghi Điểm — bảng điểm đang chơi', keys: ['wv-score-board'] },
  { slug: 'bau-cua', label: 'Bầu Cua — người chơi, số xu & lịch sử các ván', keys: ['wv-bau-cua'] },
  { slug: 'lo-to', label: 'Lô Tô — vai, phòng, số đã kêu, vé & dấu đã dò', keys: ['wv-lo-to'] },
  { slug: 'li-xi', label: 'Bốc Lì Xì — khay đang bốc, cách xếp khay & danh sách người', keys: ['wv-li-xi'] },
  { slug: 'chop-mau', label: 'Chộp Màu — tên của bạn & bật tắt tiếng', keys: ['wv-chop-mau'] },
  { slug: 'ar-xay-nha', label: 'AR Xây Nhà — công trình đang xây, nhà đã cất, tên của bạn & số hình mỗi giây', keys: ['wv-ar-xay-nha', 'wv-ar-xay-nha-kho', 'wv-ar-xay-nha-thu', 'wv-ar-toi', 'wv-ar-fps', 'wv-ar-tired'] },
  { slug: 'ar-chien-tranh', label: 'AR Chiến Tranh Trên Bàn — sao chiến dịch, huy chương, kỷ lục & tuỳ chọn', keys: ['wv-ar-chien-tranh', 'wv-ar-chien-tranh-tieng', 'wv-ar-chien-tranh-hoc', 'wv-ar-chien-tranh-nut', 'wv-ar-chien-tranh-san', 'wv-ar-chien-dich', 'wv-ar-huy-chuong', 'wv-ar-huy-chuong-co', 'wv-ar-sinh-ton'] },
  { slug: 'ar-dau-giay', label: 'AR Đấu Trên Giấy — sao leo thang, thú đã chọn & cỡ sân', keys: ['wv-ar-dau-giay', 'wv-ar-dau-giay-sao', 'wv-ar-dau-giay-tay'] },
  { slug: 'ar-gon', label: 'AR Gôn Quanh Phòng — kỷ lục, sân tự vẽ, cỡ sân & tên người chơi', keys: ['wv-ar-gon', 'wv-ar-gon-gay', 'wv-ar-gon-san'] },
  { slug: 'ar-san-ma', label: 'AR Săn Ma Quanh Phòng — sao từng đêm, kỷ lục & sổ tay săn ma', keys: ['wv-ar-san-ma-sao', 'wv-ar-san-ma-dai', 'wv-ar-san-ma-so', 'wv-ar-san-ma-sang'] },
  { slug: 'ar-phao-hoa', label: 'AR Pháo Hoa — lời chúc & số quả đã bắn', keys: ['wv-ar-phao-hoa', 'wv-ar-phao-hoa-loi'] },
  { slug: 'ar-ngay', label: 'AR — nhiệm vụ hôm nay, chuỗi ngày & đã chơi lần nào chưa', keys: ['wv-ar-ngay', 'wv-ar-da-choi'] },
  { slug: 'ar-domino', label: 'AR Domino Quanh Phòng — sao thử thách, kỷ lục & hàng domino đang xếp', keys: ['wv-ar-domino', 'wv-ar-domino-sao', 'wv-ar-domino-dai', 'wv-ar-domino-co'] },
  { slug: 'real-action', label: 'Real Action — tên của bạn, kỷ lục & bản hình của TV', keys: ['wv-real-action-me', 'wv-real-action-tv'] },
  { slug: 'password', label: 'Mật Khẩu — tùy chọn', keys: ['wv-password-options'] },
  { slug: 'cron', label: 'Cron — biểu thức & múi giờ lần trước', keys: ['wv-cron'] },
  { slug: 'regex-tester', label: 'Regex Tester — mẫu & văn bản thử lần trước', keys: ['wv-regex-state'] },
  { slug: 'json-tools', label: 'JSON Tools — tùy chọn', keys: ['wv-json-options', 'wv-resize-json-diff'] },
  { slug: 'split-bill', label: 'Chia Tiền — các buổi đã lưu', keys: ['wv-split-bill'] },
  { slug: 'qr-code', label: 'Mã QR — tài khoản nhận tiền, kiểu mã & các mã đã quét', keys: ['wv-qr-account', 'wv-qr-style', 'wv-qr-history'] },
  { slug: 'lunar-calendar', label: 'Lịch Âm — các ngày cần nhớ, số ngày phép và ngày phép đã đánh dấu', keys: ['wv-lunar-reminders', 'wv-lunar-leave'] },
  { slug: 'fake-data', label: 'Dữ Liệu Mẫu — các trường đã chọn & tuỳ chọn xuất', keys: ['wv-fake-data'] },
  { slug: 'lucky-wheel', label: 'Lucky Wheel — danh sách & lịch sử quay', keys: ['wv-lucky-wheel'] },
  { slug: 'pomodoro', label: 'Pomodoro — việc cần làm, đồng hồ, thống kê & cài đặt', keys: ['wv-pomodoro-tasks', 'wv-pomodoro-state', 'wv-pomodoro-history', 'wv-pomodoro-sound'] },
  {
    slug: 'private-chat',
    label: 'Private Chat — phiên đăng nhập & tin nhắn đã cache',
    keys: ['wv-chat-session', 'wv-chat-device-id', 'wv-chat-style', 'wv-chat-oversize-dismissed-at', 'wv-chat-cache-'],
  },
]

function removeMatchingKeys(matchers: string[]) {
  const toRemove: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key) continue
    if (matchers.some((m) => (m.endsWith('-') ? key.startsWith(m) : key === m))) toRemove.push(key)
  }
  toRemove.forEach((key) => localStorage.removeItem(key))
  return toRemove.length
}

/** Xoá toàn bộ cache local của 1 tool theo slug — trả về số key đã xoá. */
export function clearToolCache(slug: string): number {
  const entry = CLEARABLE_CACHES.find((c) => c.slug === slug)
  if (!entry) return 0
  return removeMatchingKeys(entry.keys)
}
