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
    name: 'Doodle Duel AR — Vẽ Là Chiến',
    slug: 'doodle-duel',
    icon: '🪄',
    description: 'Vẽ bùa trong không khí trước camera để triệu hồi vũ khí (dép tổ ong, búa thần sấm, con gà…) — đấu máy 4 độ khó, thời tiết & phân tâm',
  },
]
