export interface BoardGame {
  name: string
  slug: string
  icon: string
  description: string
  /** Existing route of the game — kept as-is so shared links, QR codes and stored data keep working. */
  href: string
}

export const boardGames: BoardGame[] = [
  {
    name: 'Ma Sói',
    slug: 'werewolf-gm',
    icon: '🐺',
    description: 'Công cụ quản trò Ma Sói — chia vai, điều hành đêm, undo, lịch sử ván, phát thẻ vai trò online qua QR/mã phòng',
    href: '/tools/werewolf-gm',
  },
  {
    name: 'Xì Dách',
    slug: 'xi-dach',
    icon: '🃏',
    description: 'Tính xác suất quắc, thắng/thua và EV để quyết định rút hay dằn khi chơi xì dách',
    href: '/tools/xi-dach',
  },
  {
    name: 'Meme Khó Đỡ',
    slug: 'meme-party',
    icon: '🤣',
    description: 'Board game meme cho 2–8 người: mỗi người một tay bài, một tình huống khó đỡ, khoá bài, giơ điện thoại lên rồi vote. Có màn hình khán giả cho TV',
    href: '/tools/meme-party',
  },
  {
    name: 'Ghi Điểm',
    slug: 'score-board',
    icon: '🏆',
    description: 'Bộ đếm điểm toàn màn hình, bảng ván, quy ra tiền ai trả ai, xúc xắc và hẹn giờ lượt chơi',
    href: '/tools/score-board',
  },
  {
    name: 'Bầu Cua',
    slug: 'bau-cua',
    icon: '🦀',
    description: 'Bầu cua tôm cá ngày Tết trên một máy: 2–8 người đặt xu cho vui, lắc bát, tự tính thắng thua, có nhà cái',
    href: '/tools/bau-cua',
  },
  {
    name: 'Lô Tô',
    slug: 'lo-to',
    icon: '🎟️',
    description: 'Lô tô hội chợ ngày Tết: một máy kêu số và đọc thành tiếng, mỗi người một tờ dò trên điện thoại, dò vé khi có người Kinh',
    href: '/tools/lo-to',
  },
  {
    name: 'Bốc Lì Xì',
    slug: 'li-xi',
    icon: '🧧',
    description: 'Khay lì xì Tết trên một máy: tự xếp hoặc chia ngẫu nhiên, mỗi người bốc một bao, có bảng tổng kết',
    href: '/tools/li-xi',
  },
  {
    name: 'Chộp Màu',
    slug: 'chop-mau',
    icon: '🖐️',
    description: 'Đặt hết điện thoại lên bàn: mỗi người một màu, chạm trúng màu của mình trước khi nó nhảy sang máy khác. 2–8 người, hết giờ thì xếp hạng',
    href: '/tools/chop-mau',
  },
]
