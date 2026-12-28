export type ToolCategory = 'utility' | 'crypto' | 'game' | 'media' | 'dev' | 'productivity' | 'social'

export interface Tool {
  name: string
  slug: string
  icon: string
  description: string
  category: ToolCategory
  /** Extra words people may search for (accents optional), e.g. the Vietnamese name. */
  keywords?: string
}

export const tools: Tool[] = [
  {
    name: 'Calculator',
    slug: 'calculator',
    icon: '🔢',
    description: 'Quick calculations, full keyboard support',
    category: 'utility',
    keywords: 'máy tính cộng trừ nhân chia',
  },
  {
    name: 'Color Picker',
    slug: 'color-picker',
    icon: '🎨',
    description: 'Pick colors and convert between HEX, RGB, HSL',
    category: 'utility',
    keywords: 'chọn màu mã màu',
  },
  {
    name: 'Hash Generator',
    slug: 'hash',
    icon: '#',
    description: 'MD5, SHA-1, SHA-256, SHA-512 for text and files, with checksum compare',
    category: 'crypto',
    keywords: 'băm checksum md5 sha',
  },
  {
    name: 'Game Controller',
    slug: 'game-controller',
    icon: '🎮',
    description: 'Use your phone as a wireless gamepad',
    category: 'game',
    keywords: 'tay cầm gamepad',
  },
  {
    name: 'Markdown Editor',
    slug: 'markdown-editor',
    icon: '📝',
    description: 'Write Markdown with live preview and auto-save',
    category: 'utility',
    keywords: 'soạn thảo ghi chú md',
  },
  {
    name: 'JSON Tools',
    slug: 'json-tools',
    icon: '{ }',
    description: 'Format, validate and diff JSON documents',
    category: 'dev',
    keywords: 'định dạng so sánh',
  },
  {
    name: 'Color Palette',
    slug: 'color-palette',
    icon: '🖌️',
    description: 'Generate palettes — shades, complementary, triadic and more',
    category: 'utility',
    keywords: 'bảng màu phối màu',
  },
  {
    name: 'Regex Tester',
    slug: 'regex-tester',
    icon: '.*',
    description: 'Test regular expressions with live match highlighting',
    category: 'dev',
    keywords: 'biểu thức chính quy',
  },
  {
    name: 'Encode / Decode',
    slug: 'encode-decode',
    icon: '⇄',
    description: 'Base64, URL encode, JWT decode, and AES-256 encryption',
    category: 'dev',
    keywords: 'mã hoá giải mã token',
  },
  {
    name: 'Pomodoro',
    slug: 'pomodoro',
    icon: '🍅',
    description: 'Focus timer with task list and break reminders',
    category: 'productivity',
    keywords: 'đồng hồ tập trung hẹn giờ',
  },
  {
    name: 'Image Tools',
    slug: 'image-tools',
    icon: '🖼️',
    description: 'Compress, resize and convert images in the browser',
    category: 'media',
    keywords: 'ảnh nén đổi kích thước',
  },
  {
    name: 'Lucky Wheel',
    slug: 'lucky-wheel',
    icon: '🎡',
    description: 'Vòng quay may mắn — preset đa dạng, tùy chỉnh lựa chọn, lịch sử kết quả',
    category: 'utility',
    keywords: 'bốc thăm random ngẫu nhiên',
  },
  {
    name: 'Emulator',
    slug: 'emulator',
    icon: '🕹️',
    description: 'Nintendo emulator trên web — NES, SNES, GBA, N64; điện thoại làm controller, multiplayer 4P',
    category: 'game',
    keywords: 'giả lập arcade',
  },
  {
    name: 'Private Chat',
    slug: 'private-chat',
    icon: '💬',
    description: 'PIN-based private chat with push notifications',
    category: 'social',
    keywords: 'nhắn tin trò chuyện',
  },
  {
    name: 'Games',
    slug: 'games',
    icon: '🎲',
    description: 'Danh sách game tự code, chơi trực tiếp trên web — PC host phòng, điện thoại làm tay cầm cảm biến',
    category: 'game',
    keywords: 'trò chơi',
  },
  {
    name: 'AI Media Studio',
    slug: 'ai-media-studio',
    icon: '🎬',
    description: 'Generate images and videos via the Agnes AI API — multi-model, reference image support',
    category: 'media',
    keywords: 'tạo ảnh tạo video trí tuệ nhân tạo',
  },
  {
    name: 'Timeline',
    slug: 'timeline',
    icon: '📅',
    description: 'Scrum project manager with Gantt chart, sprint tracking, and Jira sync',
    category: 'productivity',
    keywords: 'dự án kế hoạch tiến độ',
  },
  {
    name: 'Task Queue',
    slug: 'task-queue',
    icon: '📋',
    description: 'Sắp xếp công việc theo hàng đợi — thêm/xóa/sửa, kéo thả đổi thứ tự, bấm giờ, xuất nhập JSON',
    category: 'productivity',
    keywords: 'việc cần làm todo',
  },
  {
    name: 'Board Games',
    slug: 'board-games',
    icon: '🎲',
    description: 'Ma Sói, Xì Dách, Meme Party và các board game khác — chọn game để vào',
    category: 'game',
    keywords: 'trò chơi bài',
  },
  {
    name: 'Chia Tiền',
    slug: 'split-bill',
    icon: '💸',
    description: 'Chia tiền ăn chơi theo nhóm — gom nợ còn ít lượt chuyển nhất, có mã VietQR, gửi link cho cả nhóm',
    category: 'utility',
    keywords: 'split bill nợ ăn uống du lịch chuyển khoản ngân hàng qr',
  },
]
