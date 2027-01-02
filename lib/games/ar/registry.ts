export interface ArGame {
  name: string
  slug: string
  icon: string
  description: string
  /** At most so many at once; over the internet, each on their own phone. */
  players: number
  /** How much room it takes. */
  room: 'bàn' | 'bàn hoặc sàn' | 'cả phòng'
}

export const arGames: ArGame[] = [
  {
    name: 'Xây Nhà Quanh Mình',
    slug: 'xay-nha',
    icon: '🏠',
    description: 'Xây nhà khối ngay trong phòng, tối đến thì canh lửa cho quái khỏi vào. Một mình hoặc tới 6 người',
    players: 6,
    room: 'cả phòng',
  },
  { name: 'Chiến Tranh Trên Bàn', slug: 'chien-tranh', icon: '⚔️', description: 'Nuôi quân, lên đời, tranh mỏ vàng ngay trên mặt bàn, hoặc tự tay cầm một người lính. Đấu với máy hoặc với bạn', players: 2, room: 'bàn' },
  { name: 'Đấu Trên Giấy', slug: 'dau-giay', icon: '📄', description: 'Thú giấy đứng lên từ tờ A4 và đẩy nhau rơi khỏi mép. Đấu với máy hoặc tới 4 người', players: 4, room: 'bàn' },
  { name: 'Gôn Quanh Phòng', slug: 'gon', icon: '⛳', description: 'Sân gôn mini 24 lỗ hiện trên bàn hoặc giữa sàn nhà. Một mình hoặc tới 6 người cùng chơi', players: 6, room: 'bàn hoặc sàn' },
  { name: 'Săn Ma Quanh Phòng', slug: 'san-ma', icon: '👻', description: 'Phòng tối đi, ma bay quanh bốn phía. Lia máy tìm rồi hút chúng vào. Tới 4 người săn chung', players: 4, room: 'cả phòng' },
  { name: 'Domino Quanh Phòng', slug: 'domino', icon: '🎲', description: 'Vuốt tới đâu domino mọc tới đó, đẩy một cái đổ cả hàng theo điệu nhạc. 15 thử thách rung chuông, hoặc tới 6 người cùng xếp', players: 6, room: 'bàn hoặc sàn' },
  { name: 'Pháo Hoa Quanh Phòng', slug: 'phao-hoa', icon: '🎆', description: 'Chạm là pháo hoa nổ ngay trong phòng, lời chúc của bạn nở thành chữ. Quay video hoặc gửi cả màn cho bạn bè', players: 6, room: 'cả phòng' },
]
