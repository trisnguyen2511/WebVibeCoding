// The host's voice: short lines shown on every screen. Picked from the round number, so all phones show the same one.

const LINES = {
  deal: [
    'Bài về rồi. Xấu đẹp gì cũng là duyên.',
    'Ngắm bài đi, tình huống chưa biết đâu.',
    'Ai cũng ngần ấy lá. Không được đổ thừa số phận.',
    'Bài mới, hy vọng mới, thất vọng mới.',
    'Coi kỹ nha, lát hối hận không kịp.',
    'Cười mỉm thôi, đừng để lộ bài.',
  ],
  keep: [
    'Đánh rồi là mất. Còn nhiêu xài nhiêu.',
    'Lá ngon để dành, hay để dành tới hết trận luôn?',
    'Bài ít lại, liều nhiều lên.',
    'Lá xấu nhất vẫn còn đó, nó đợi bạn.',
    'Tiếc lá hồi nãy hả? Muộn rồi.',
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

/** Said on the big screen when someone walks in. */
const WELCOMES = [
  'vừa vô. Bàn này hết yên bình.',
  'tới rồi! Giấu đồ ăn đi.',
  'đã có mặt, cái duyên thì đang tới sau.',
  'vô phòng mà quên gõ cửa.',
  'xuất hiện. Nhạc nền tự tưởng tượng nha.',
  'tới để thắng. Đó là lời người ta nói.',
  'vô rồi, ai nợ tiền thì trốn lẹ.',
  'đã nhập tiệc, mang theo mỗi cái miệng.',
]
export const welcome = (name: string, seat: number) => `${name} ${WELCOMES[seat % WELCOMES.length]}`

/** Ready-made teasing, sent to every screen with one tap. */
export const QUIPS = [
  'Lẹ lẹ đi mấy má',
  'Ảo thật đấy',
  'Không đỡ nổi',
  'Xin vía nha',
  'Gà quá gà',
  'Tới công chuyện rồi',
  'Đỉnh của chóp',
  'Chịu luôn',
  'Khóc đi rồi chơi tiếp',
  'Cũng cũng',
  'Thôi xong',
  'Đếm lại phiếu coi',
]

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

/** For whoever ends up last. Silly, quick, and doable in any living room. */
export const DARES = [
  'Rót nước cho cả bàn, rót ly nào cũng phải nói "Dạ mời sếp"',
  'Để người vô địch đặt lại biệt danh cho mình trong nhóm chat, giữ 24 giờ',
  'Hát một câu nhạc thiếu nhi bằng giọng opera',
  'Nói chuyện như robot trong 5 phút tới',
  'Bắt chước một lá meme vừa chơi cho cả bàn chụp hình',
  'Khen từng người trong bàn một câu, không được cười',
  'Làm mặt xấu nhất có thể, giữ đủ 10 giây',
  'Kể một chuyện quê nhất đời mình',
  'Đứng một chân cho tới khi có người kể xong một chuyện cười',
  'Tự chọn một tin nhắn rồi đọc bằng giọng phát thanh viên',
  'Đi một vòng quanh phòng như đang trình diễn thời trang',
  'Mở đầu câu nào cũng phải nói "Dạ thưa sếp", trong 10 phút',
  'Làm trợ lý cho người vô địch tới hết trận sau',
  'Diễn cảnh shipper gọi hoài mà khách không bắt máy',
  'Kể chuyện cười. Không ai cười thì kể thêm chuyện nữa',
  'Đi lấy đồ ăn vặt cho cả bàn',
  'Cầm món đồ gần nhất và bán nó như đang livestream, 30 giây',
  'Nhảy 15 giây. Không có nhạc',
  'Thú nhận món đồ mua online hối hận nhất',
  'Xin lỗi thật chân thành cái ghế mình đang ngồi',
  'Dọn bàn sau khi chơi xong',
  'Giả giọng một người trong bàn cho mọi người đoán',
  'Nhìn thẳng vào mắt người vô địch 15 giây, ai cười trước thì rửa ly',
  'Được tha! Nhưng phải cúi đầu cảm ơn cả bàn',
]

/** When the machine that plays any card beats everybody. */
export const MACHINE_WINS = [
  'Máy bốc đại mà thắng. Cả bàn kiểm điểm lại nhân phẩm đi.',
  'Nó còn không biết đề là gì luôn đó.',
  'Suy nghĩ nát óc mà thua một con máy bốc bừa.',
  'Máy không cười, máy chỉ thắng.',
  'Thôi, ván sau tụi mình cũng nhắm mắt bốc đi.',
]

export const AVATARS = ['🐸', '🐹', '🐱', '🐶', '🐵', '🦆', '🐷', '🐔', '🦖', '👻', '🤡', '👽', '🥸', '🍌', '🥑', '💩']

/** What the MC says about how a round went: `votes` is every card's score, `duel` when two players rated each other. */
export function verdict(votes: number[], duel: boolean, seed: number): string {
  const [first = 0, second = 0] = [...votes].sort((a, b) => b - a)
  const total = votes.reduce((sum, v) => sum + v, 0)
  const pick = (lines: string[]) => lines[Math.abs(Math.trunc(seed)) % lines.length]
  if (total === 0) return 'Cả bàn thống nhất: không lá nào cứu nổi.'
  if (first === second) {
    return pick(votes.filter((v) => v === first).length > 2
      ? ['Hoà cả đám. Dân chủ tới vậy là cùng.', 'Đông vui ghê, ai cũng thắng thì ai thua?']
      : ['Hoà! Hai bên bắt tay, không ai phục ai.', 'Bằng phiếu. Tình bạn vẫn còn, tạm thời.'])
  }
  if (duel) {
    return first - second === 1 ? 'Hơn nhau đúng một nụ cười.' : mcLine('result', seed)
  }
  // Nobody can vote for themselves, so one stray vote (the winner's own) is still a clean sweep.
  if (total >= 3 && total - first <= 1) return pick(['Thắng áp đảo! Mấy lá còn lại coi như chưa từng giơ.', 'Cả bàn đồng lòng. Hiếm lắm nha.', 'Quét sạch phiếu! Người khác về nhà tập meme lại.'])
  if (first - second === 1) return pick(['Hơn đúng một phiếu. Ai vừa vote nhầm thì nín luôn đi.', 'Suýt nữa là lật kèo. Một phiếu thôi đó.', 'Sát nút! Có người đang tiếc đứt ruột.'])
  return mcLine('result', seed)
}
