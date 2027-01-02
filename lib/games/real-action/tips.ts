// Real Action — what the waiting room tells while nobody plays: the records of this TV, and things people overlook.
import { bestKey, GAMES, MOST_STARS, scoreText, starsOf, type Size, type StarBook } from './games'

const TIPS = [
  'Có bé chơi cùng? Bật "Chế độ bé" trên điện thoại của bé',
  'Ít người? Thêm bạn máy trên điện thoại của người chọn game',
  'Muốn phân thắng bại cả nhà thì chọn Giải đấu',
  'Giải đấu chia được 2 đội, thiếu người thì bạn máy vào',
  'Ván cuối của Giải đấu nhân đôi điểm, thua xa vẫn lật được',
  'Lắc điện thoại là nhân vật nhảy',
  'Ném Vòng: vòng bay một chút mới tới, ngắm phía trước con vịt',
  'Bơm Bóng: bóng run lên là sắp nổ, ngừng tay cho nó tự buộc',
  'Nhớ Điệu: mỗi động tác có một nốt nhạc riêng, nhớ theo điệu cho dễ',
  'Đi Dây: người nghiêng bên nào thì nghiêng máy sang bên kia',
  'Chưa được chọn game? Bấm "Xin chơi game" trên điện thoại',
  'Muốn chơi cùng phe? Bấm "Chơi đồng đội" trong danh sách game',
  'Đánh Quái: cả nhà đập cùng một lúc thì quái đau gấp đôi',
  'Xếp Bánh: thả hai tầng thẳng tắp liền nhau thì bánh to ra lại',
  'Thuyền Rồng: chèo cùng lúc với đồng đội, chèo loạn là đứng im',
  'Đá Bóng: vòng ra sau quả bóng rồi hãy chạy vào, kẻo sút về nhà mình',
  'Tâm Đầu Ý Hợp: đừng chọn món mình thích, chọn món cả nhà sẽ chọn',
  'Bút Chung: bạn chỉ lái một chiều thôi, nhớ gọi bạn kia dừng đúng góc',
  'Ban Nhạc Mochi: nốt vàng to là nốt của cả nhà, vung cùng lúc nhé',
  'Bắt Ma: thấy đôi mắt thì gọi bạn rọi cùng, hai đèn nhanh gấp ba',
  'Mê Cung Tối: chỉ "trái, phải, lên, xuống" theo hình trên TV',
  'Bóng Chuyền: đỡ chuẩn rồi đập chuẩn thì bóng bay nhanh nhất',
  'Diễn Đi, Đoán Nào: bí quá thì bấm "Khó quá, đổi từ khác"',
  'Phi Thuyền: máy bạn hiện việc của người khác, đọc tên rồi hô to',
  'Kéo Cưa: thuộc bài "Kéo cưa lừa xẻ" là kéo đúng nhịp ngay',
  'Nghiêng Mâm: mâm nghiêng theo cả nhà, hô nhau một phía nhé',
  'Tâng Bóng: chờ vòng tròn khép lại trên đầu rồi mới vung tay',
  'Ru Ngủ: bé khóc thì dừng hẳn tay một nhịp rồi ru lại',
  'Chỉ muốn vận động? Chọn loại "Mạnh tay" trong danh sách game',
] as const

/** Taking turns: a tip, a record, a tip… */
export function tipsOf(best: Readonly<Record<string, { ms: number; name: string }>>, book: StarBook = {}): string[] {
  const stars = starsOf(book), records = stars ? [`Sổ sao đồng đội: cả nhà gom được ${stars}/${MOST_STARS} sao`] : []
  records.push(... GAMES.flatMap((g) => ([0, 1, 2] as Size[]).flatMap((size) => {
    const b = best[bestKey(g.id, size)]
    return b ? [`Kỷ lục ${g.name}, ${g.sizes[size].toLowerCase()}: ${scoreText(g.id, b.ms)}, ${b.name}`] : []
  })))
  return Array.from({ length: Math.max(TIPS.length, records.length) * (records.length ? 2 : 1) }, (_, i) => (!records.length ? TIPS[i] : i % 2 ? records[((i - 1) / 2) % records.length] : TIPS[(i / 2) % TIPS.length]))
}
