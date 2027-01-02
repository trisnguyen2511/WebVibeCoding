// Real Action, Diễn Đi Đoán Nào — what is acted. `act` tells how: to whoever acts, and to somebody alone at the TV.
export interface Word { icon: string; name: string; act: string }
const set = (...all: readonly (readonly [string, string, string])[]): readonly Word[] => all.map(([icon, name, act]) => ({ icon, name, act }))

export const WORDS: readonly (readonly Word[])[] = [
  set(
    ['🐘', 'Con voi', 'Đưa một tay lên mũi làm vòi, bước nặng nề'], ['🐒', 'Con khỉ', 'Gãi đầu gãi nách, nhảy lom khom'], ['🦆', 'Con vịt', 'Đi lạch bạch, hai tay quạt sát hông'],
    ['🐸', 'Con ếch', 'Ngồi xổm rồi bật nhảy về phía trước'], ['🐍', 'Con rắn', 'Chắp hai tay, uốn éo cả người'], ['🐔', 'Con gà', 'Gập khuỷu tay vỗ cánh, đầu mổ mổ'],
    ['🦀', 'Con cua', 'Đi ngang, hai tay làm càng kẹp kẹp'], ['🐰', 'Con thỏ', 'Hai tay dựng trên đầu làm tai, nhảy nhảy'], ['🐱', 'Con mèo', 'Liếm tay rồi rửa mặt, duỗi lưng'],
    ['🐢', 'Con rùa', 'Rụt cổ, bò thật chậm'], ['🦋', 'Con bướm', 'Dang tay bay nhè nhẹ, đậu xuống rồi bay tiếp'], ['🐧', 'Chim cánh cụt', 'Khép tay sát người, lắc lư từng bước ngắn'],
  ),
  set(
    ['🪥', 'Đánh răng', 'Tay đưa qua đưa lại trước miệng, rồi súc miệng'], ['🚿', 'Tắm gội', 'Xoa đầu, kỳ lưng dưới vòi nước'], ['🧹', 'Quét nhà', 'Hai tay cầm cán dài, đưa từng nhát xuống sàn'],
    ['👕', 'Phơi đồ', 'Giũ mạnh một cái rồi treo lên cao'], ['🍳', 'Chiên trứng', 'Đập một cái vào thành chảo, lắc chảo rồi lật'], ['😴', 'Đi ngủ', 'Ngáp, áp hai tay lên má, nhắm mắt'],
    ['🍜', 'Ăn phở', 'Gắp lên cao, thổi phù phù rồi húp'], ['🌱', 'Tưới cây', 'Cầm bình nghiêng nghiêng, đi dọc từng chậu'], ['👶', 'Ru em bé', 'Ôm trong tay, đung đưa, suỵt khẽ'],
    ['🍽️', 'Rửa chén', 'Tay cầm đĩa, tay kia xoa tròn rồi úp lên kệ'], ['💇', 'Sấy tóc', 'Một tay cầm máy chĩa lên đầu, tay kia rũ tóc'], ['🛒', 'Đi siêu thị', 'Đẩy xe, với tay lấy đồ bỏ vào'],
  ),
  set(
    ['⚽', 'Đá bóng', 'Dẫn bóng bằng chân rồi sút, ăn mừng'], ['🏊', 'Bơi lội', 'Hai tay quạt nước thay phiên, ngửa mặt lấy hơi'], ['🏸', 'Cầu lông', 'Tung nhẹ lên rồi vung tay đập qua đầu'],
    ['🏋️', 'Cử tạ', 'Khom người nâng lên vai, đẩy qua đầu, run run'], ['🥊', 'Đấm bốc', 'Hai nắm tay trước mặt, đấm liên tục, né đầu'], ['🎣', 'Câu cá', 'Quăng ra xa, ngồi chờ, giật mạnh rồi quay tay'],
    ['🚴', 'Đạp xe', 'Hai tay cầm lái, chân đạp vòng tròn'], ['🏀', 'Bóng rổ', 'Đập bóng xuống sàn rồi nhún người ném lên cao'], ['🎳', 'Ném bowling', 'Chạy vài bước, khom người lăn bóng, nhìn theo'],
    ['🏹', 'Bắn cung', 'Một tay duỗi thẳng, tay kia kéo về sau tai rồi buông'], ['🧘', 'Tập yoga', 'Đứng một chân, chắp tay trước ngực, nhắm mắt'], ['🛹', 'Trượt ván', 'Đứng nghiêng, dang tay giữ thăng bằng, chân đẩy đẩy'],
  ),
  set(
    ['👮', 'Cảnh sát giao thông', 'Thổi còi, giơ tay chặn rồi vẫy cho đi'], ['💈', 'Thợ cắt tóc', 'Hai ngón tay làm kéo, cắt quanh đầu người khác'], ['🧑‍🍳', 'Đầu bếp', 'Băm băm trên thớt, nếm thử, gật gù'],
    ['🧑‍⚕️', 'Bác sĩ', 'Đeo ống nghe, áp lên ngực người khác, kê đơn'], ['🧑‍🏫', 'Thầy cô giáo', 'Viết lên bảng, quay lại chỉ từng bạn'], ['🧑‍🚒', 'Lính cứu hoả', 'Ôm vòi nước xịt lửa, leo thang'],
    ['📸', 'Thợ chụp ảnh', 'Nheo một mắt, ra hiệu cười lên rồi bấm'], ['🎤', 'Ca sĩ', 'Nắm tay trước miệng, tay kia đưa ra, nhắm mắt say sưa'], ['🧑‍🎨', 'Hoạ sĩ', 'Giơ ngón cái ngắm, quẹt quẹt lên khung trước mặt'],
    ['🧑‍🚀', 'Phi hành gia', 'Bước chậm bồng bềnh, cắm cờ'], ['🛵', 'Người giao hàng', 'Chạy xe, dừng lại, bấm chuông, đưa gói đồ'], ['🤡', 'Chú hề', 'Tung hứng ba quả bóng, vấp ngã, cười toe'],
  ),
  set(
    ['🎸', 'Đàn ghi ta', 'Một tay bấm phím, tay kia quạt trước bụng'], ['🥁', 'Trống', 'Hai tay cầm dùi gõ liên hồi'], ['🎹', 'Đàn piano', 'Ngồi thẳng, mười ngón tay lướt qua lại'],
    ['🎻', 'Đàn vĩ cầm', 'Kẹp cằm vào vai, tay kia kéo qua kéo lại'], ['🤖', 'Người máy', 'Đi giật từng khúc, tay chân cứng đơ'], ['✈️', 'Máy bay', 'Dang thẳng hai tay, nghiêng người lượn vòng'],
    ['☂️', 'Cây dù', 'Bung lên trên đầu, rụt vai tránh mưa'], ['⏰', 'Đồng hồ báo thức', 'Hai tay quay như kim, rồi rung cả người'], ['🚁', 'Trực thăng', 'Một tay quay vòng trên đầu, nhấc mình lên'],
    ['🧟', 'Xác sống', 'Hai tay duỗi trước mặt, lê từng bước'], ['👻', 'Con ma', 'Trùm đầu, lướt tới rồi hù một cái'], ['🗽', 'Bức tượng', 'Giơ một tay lên cao rồi đứng im phăng phắc'],
  ),
]
