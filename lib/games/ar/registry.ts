export interface ArGame {
  name: string
  slug: string
  icon: string
  description: string
}

export const arGames: ArGame[] = [
  {
    name: 'Xây Nhà Quanh Mình',
    slug: 'xay-nha',
    icon: '🏠',
    description: 'Quét tờ giấy một lần rồi xây nhà khối ngay trong phòng, một mình hoặc tới 6 người',
  },
  { name: 'Chiến Tranh Trên Bàn', slug: 'chien-tranh', icon: '⚔️', description: 'Nuôi quân, lên đời, kéo lính tranh mỏ vàng ngay trên mặt bàn. Đấu với máy hoặc với bạn' },
  { name: 'Đấu Trên Giấy', slug: 'dau-giay', icon: '📄', description: 'Thú giấy đứng lên từ tờ A4 và đẩy nhau rơi khỏi mép. Đấu với máy hoặc tới 4 người' },
  { name: 'Gôn Quanh Phòng', slug: 'gon', icon: '⛳', description: 'Sân gôn mini 18 lỗ hiện trên bàn hoặc giữa sàn nhà. Một mình hoặc tới 6 người cùng chơi' },
  { name: 'Săn Ma Quanh Phòng', slug: 'san-ma', icon: '👻', description: 'Phòng tối đi, ma bay quanh bốn phía. Lia máy tìm rồi hút chúng vào. Tới 4 người săn chung' },
  { name: 'Domino Quanh Phòng', slug: 'domino', icon: '🎲', description: 'Vuốt tới đâu domino mọc tới đó, đẩy một cái đổ cả hàng theo điệu nhạc. 10 thử thách rung chuông, hoặc tới 6 người cùng xếp' },
  { name: 'Pháo Hoa Quanh Phòng', slug: 'phao-hoa', icon: '🎆', description: 'Chạm là pháo hoa nổ ngay trong phòng, lời chúc của bạn nở thành chữ. Quay video hoặc gửi cả màn cho bạn bè' },
]
