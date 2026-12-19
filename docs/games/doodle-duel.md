# Doodle Duel AR — Vẽ Là Chiến

Slug: `doodle-duel` · Code: `lib/games/doodle-duel/`, `components/games/doodle-duel/`, `app/tools/games/doodle-duel/`

## In your words
> Tôi muốn làm một game kiểu action theo camera AR và action từ nhận dạng action tay.
> Có 1 hoặc nhiều người chơi. Nếu một người chơi thì bắt buộc phải có máy làm đối thủ.
> Kiểu người chơi cầm điện thoại lên bằng tay này và tay kia để ngay camera sau như game góc nhìn thứ nhất,
> tay sẽ kiểu vẽ ra để vẽ ra một món đồ để tấn công phòng thủ kiểu súng, cung, khiên, chảo, phi tiêu, con gà
> (thêm mấy món vui vui bựa bựa) mấy món vũ khí siêu anh hùng nổi tiếng nữa ... đối phương cũng tấn công và
> phòng thủ tương tự mình, kiểu có vòng random để vẽ theo tầm 4 pattern để chọn 1 trong 4 món.
> Tôi muốn thêm nhiều tính năng hay ho như môi trường thời tiết, những thứ làm bất tiện phân tâm...
> Game đó có thể mở rộng rất nhiều. — "Làm luôn nha, game càng đẹp càng hay thì càng tốt."

## Pitch
Giơ điện thoại lên, vẽ bùa trong không khí trước camera sau — phi tiêu, dép tổ ong, búa thần sấm, con gà hên xui —
và đỡ đòn của đối thủ đang bay thẳng vào mặt bạn, giữa mưa gió, cúp điện và mẹ gọi về ăn cơm.

## Controls
- Tay trái cầm điện thoại (camera sau), tay phải **giơ ngón trỏ** trước camera = bút hạ, vẽ trong không khí;
  xòe tay / nắm tay = nhấc bút. Dừng ~0.4s = vẽ xong → nhận dạng.
- Dự phòng / desktop: vẽ thẳng lên màn hình bằng ngón tay hoặc chuột (luôn bật).
- (Tùy chọn) AR con quay: đối thủ được "ghim" vào một hướng trong phòng — xoay máy để nhắm.

## Core loop
1. Nhìn 4 lá bài (mỗi lá = món đồ + hình cần vẽ).
2. Vẽ hình của 1 lá → món đồ xuất hiện (vẽ đẹp = mạnh hơn 0.6×–1.2×), lá đó quay ra lá mới.
3. Thấy đòn đối thủ đang bay tới (đối thủ cũng "vẽ" và lộ ý định) → vẽ khiên/chảo/ô kịp lúc.
4. Sống sót qua thời tiết & phân tâm, hạ đối thủ về 0 máu.

## Goal & fail state
- Thắng: máu đối thủ về 0. Thua: máu mình về 0. Trận ~1–2 phút.

## MVP features (phase 1 — solo vs máy)
- [x] Nhận dạng hình vẽ $P (16 hình, 4 lá không bao giờ có 2 hình dễ nhầm) + điểm "vẽ đẹp"
- [x] Engine thời gian thực: đạn bay có thời gian, khắc chế bắn xa / cận chiến / phép thuật, phản đòn, né, trạng thái
- [x] 16 vũ khí (thường, siêu anh hùng nhái, bựa, hồi máu, hên xui)
- [x] Máy đối thủ 4 độ khó, lộ ý định đang vẽ
- [x] 8 thời tiết / phân tâm (mưa, gió lệch nét, sương mù, cúp điện, động đất xáo bài, muỗi, quảng cáo lừa đảo, mẹ gọi)
- [x] Camera sau + nhận diện tay MediaPipe (tải lười) + vẽ cảm ứng dự phòng + AR con quay tùy chọn
- [x] Sảnh chờ, đếm ngược, màn kết quả + thống kê, chế độ luyện tập

## Out of scope / later phases
- **Phase 2 — Nhiều người:** mỗi người 1 điện thoại, phòng QR + WebRTC (`lib/webrtc.ts`), host chạy engine
  (state đã serialisable + RNG có seed), broadcast snapshot ~15Hz. Chế độ 1v1, FFA 3–4, 2v2, co-op đánh Boss;
  thiếu người thì bot vào thế chỗ.
- **Phase 3 — Chiều sâu:** combo 2 món liên tiếp (Ô Dù → Mưa = sét), Boss nhiều phase, mở khóa vũ khí,
  bộ vũ khí theo mùa (Tết: pháo, lì xì; Trung thu: lồng đèn), thử thách hằng ngày, tự vẽ glyph riêng.
- **Phase 4 — Polish:** sprite vẽ tay thay emoji, nhạc nền, haptics theo vũ khí, replay highlight.

## Avoid
- Tên/hình nhân vật siêu anh hùng thật — chỉ dùng bản nhái chung chung (Búa Thần Sấm, Tơ Nhện Hàng Xóm…).

## Build order
1. Nhận dạng hình (rủi ro nhất) → đo độ chính xác bằng test. ✅ ~97–99% với nét run tay mô phỏng.
2. Engine + bot + test. ✅
3. Giao diện trận đấu + cảm ứng. 4. Camera + MediaPipe. 5. Thời tiết. 6. Polish.

## Open questions (playtest)
- Vẽ trong không khí bằng camera sau có mỏi/khó không? Ngưỡng nhận dạng có cần nới?
- Tốc độ máy ở độ "Thường" có vừa sức không?
- MediaPipe chạy mượt trên máy tầm trung không (mục tiêu ≥ 20fps)?
