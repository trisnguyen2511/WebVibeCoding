export interface Game {
  name: string
  slug: string
  icon: string
  description: string
}

export const games: Game[] = [
  {
    name: 'Gỡ Rối Rương Xoay',
    slug: 'untangle-chest',
    icon: '🔗',
    description: 'Xoay điện thoại để gỡ dây xoắn treo rương — vật lý con lắc xoắn thật, PC hiện màn hình, tối đa 4 người chơi',
  },
  {
    name: 'Doodle Duel 3D — Vẽ Là Chiến',
    slug: 'doodle-duel',
    icon: '🪄',
    description: 'Đấu phép góc nhìn thứ nhất: vẽ bùa bằng tay thật trước camera, cầm món đồ rồi ném dép, kéo cung, giơ khiên, vung chảo phản đòn — đấu máy 4 độ khó',
  },
  {
    name: 'AR',
    slug: 'ar',
    icon: '📱',
    description: 'Game chơi ngay trong phòng bạn qua camera: xây nhà khối trên sàn rồi đi vòng quanh. Sắp có chiến tranh trên bàn, đấu trên giấy',
  },
  {
    name: 'Real Action',
    slug: 'real-action',
    icon: '🕹️',
    description: 'TV là sân khấu, điện thoại là tay cầm cảm biến: quấn giấy, câu cá, kéo co, bưng phở, 26 game cho 1 đến 4 người',
  },
]
