// The host's voice: short lines shown on every screen. Picked from the round number, so all phones show the same one.

const LINES = {
  deal: [
    'Bài về rồi. Xấu đẹp gì cũng là duyên.',
    'Ngắm bài đi, tình huống chưa biết đâu.',
    'Mỗi người 6 lá. Không được đổ thừa số phận.',
    'Bài mới, hy vọng mới, thất vọng mới.',
    'Coi kỹ nha, lát hối hận không kịp.',
    'Cười mỉm thôi, đừng để lộ bài.',
  ],
  show: [
    'Không giải thích. Meme tự lên tiếng.',
    'Ai cười trước là người đó thấm.',
    'Giơ cao lên, cho cả xóm cùng coi!',
    'Úp mặt xuống bàn cười cũng được tính.',
    'Nhìn kỹ từng tấm rồi hãy phán xét.',
    'Cấm lật kèo, bài đã giơ là bài đã chết.',
  ],
  vote: [
    'Bỏ phiếu bằng cái bụng đang đau vì cười.',
    'Tình bạn để qua một bên, chấm cho công tâm.',
    'Ghét ai thì ghét, meme hay vẫn phải vote.',
    'Phiếu kín, nhưng lát nữa lộ hết nha.',
    'Không được tự vote mình đâu, đừng cố.',
    'Cầm tiền hối lộ cũng nhớ vote cho đúng.',
  ],
  result: [
    'Kết quả không ai mua chuộc được. Chắc vậy.',
    'Người thắng cười, người thua đòi đếm lại phiếu.',
    'Cảm ơn ban giám khảo thiếu công tâm.',
    'Thua ván này thì còn ván sau. Hoặc không.',
    'Ai thua uống nước lọc. Hoặc nước khác.',
    'Vinh quang này kéo dài khoảng 3 phút.',
  ],
} as const

export type McMoment = keyof typeof LINES

export function mcLine(moment: McMoment, seed: number): string {
  const lines = LINES[moment]
  return lines[Math.abs(Math.trunc(seed)) % lines.length]
}

/** Said to whoever is still choosing. */
export const NAG_LINES = [
  'đang suy nghĩ như thi đại học',
  'chọn meme lâu hơn chọn người yêu',
  'vẫn đang hội ý với tổ tiên',
  'chắc ngủ quên rồi',
  'đang đợi vũ trụ gửi tín hiệu',
  'coi chừng cả bàn đói bụng',
  'chọn đại đi, đời ngắn lắm',
  'đang tính xác suất cười',
]

export const FUNNY_NAMES = [
  'Bé Ba Báo Đời', 'Tư Hết Tiền', 'Chúa Tể Ngủ Nướng', 'Cục Nợ', 'Trùm Cuối', 'Sáu Bảnh Tỏn', 'Út Lì', 'Ngài Thứ Hai',
  'Bà Hoàng Trà Sữa', 'Nam Thần Xóm Trọ', 'Hai Lúa Tinh Tế', 'Chị Đẹp Hết Pin', 'Anh Bảy Hay Quên', 'Mỏ Hỗn', 'Hội Trưởng Trễ Giờ', 'Cô Giáo Mập',
]

export const AVATARS = ['🐸', '🐹', '🐱', '🐶', '🐵', '🦆', '🐷', '🐔', '🦖', '👻', '🤡', '👽', '🥸', '🍌', '🥑', '💩']
