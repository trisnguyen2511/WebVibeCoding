# Doodle Duel 3D — Vẽ Là Chiến

Slug: `doodle-duel` · Code: `lib/games/doodle-duel/`, `components/games/doodle-duel/`, `app/tools/games/doodle-duel/`

## In your words
> Tôi muốn làm một game kiểu action theo camera AR và action từ nhận dạng action tay.
> Có 1 hoặc nhiều người chơi. Nếu một người chơi thì bắt buộc phải có máy làm đối thủ.
> … tay sẽ kiểu vẽ ra để vẽ ra một món đồ để tấn công phòng thủ kiểu súng, cung, khiên, chảo, phi tiêu, con gà …
>
> **v2:** "Tôi chỉ cần tay là camera thôi không cần hiển thị. Hãy làm giống game War of Wizards …
> tự tạo màn hình riêng chứ không phải thấy qua camera, tay thì mới được hiển thị thôi, mỗi vũ khí vẽ ra
> và tương tác theo nó chứ không phải vẽ ra rồi quăng như vậy. Sửa lại toàn bộ cho tôi."

## Pitch
Đấu phép góc nhìn thứ nhất trên sân thượng Sài Gòn lúc hoàng hôn. Camera sau **chỉ để bắt cử động tay**
(không hiển thị); trên màn hình là thế giới 3D riêng và **bàn tay phép thuật** của bạn. Vẽ bùa → món đồ hiện
trong tay → dùng nó như đồ thật: vung ném dép, kéo cung, bóp cò súng nước, giơ khiên chặn đúng chỗ đòn bay tới,
vung chảo phản đòn, đập búa tạo sóng đất, đưa bánh mì lên miệng, thả rồng giấy.

Cảm hứng cơ chế (thể loại): đấu phép góc nhìn thứ nhất kiểu War of Wizards. Tên, nhân vật, sân đấu, vũ khí,
hình vẽ và đồ hoạ đều là của riêng game này — không dùng tên/hình/âm thanh của game đó.

## Controls
| Tay thật (camera sau, MediaPipe) | Cảm ứng / chuột (dự phòng) |
|---|---|
| ☝️ Ngón trỏ = bút hạ, vẽ trong không khí; xòe tay = nhấc bút | Chạm-kéo khi tay trống = vẽ |
| ✊ Nắm tay / 🤏 chụm ngón = "nắm" món đồ | Chạm giữ khi đang cầm đồ = nắm |
| Vẽ món mới bất cứ lúc nào = thay món đang cầm | Nút "Bỏ ✋" để vẽ món khác |

Cách dùng từng loại (`UseMode`): ném = nắm, vung lên, xòe/nhả · cung = chụm chỗ muốn bắn, kéo xuống, thả ·
súng = mỗi lần chụm/chạm một phát · búa = đập mạnh xuống · vuốt = cào ngang nhanh · kính laser = giữ chụm và rê ·
khiên/chảo/ô = đưa tay tới vòng đỏ (khiên cầm xa ~1.3m nên không che hết màn hình), hạ thấp để đỡ sóng đất,
vung chảo đúng lúc để phản đòn · đồ ăn = đưa xuống mép dưới và giữ · rồng = nắm rồi thả.

## Core loop
1. 4 lá bài = 4 món + 4 hình (không bao giờ có 2 hình dễ nhầm, luôn có ít nhất 1 món tấn công).
2. Vẽ hình → món đồ hiện trong tay (vẽ đẹp = mạnh 0.7×–1.2×), lá đó quay ra lá mới.
3. Dùng món đồ bằng cử động tay; đạn bay thật trong 3D (trọng lực, gió, tự tìm đường, va chạm nhau).
4. Nhìn đối thủ vẽ bùa trên không (lộ ý định) → kịp vẽ khiên, đưa khiên vào vòng đỏ báo chỗ đòn tới.

## Goal & fail state
Thắng: máu đối thủ về 0. Thua: máu mình về 0. Trận ~1–2 phút.

## MVP features (phase 1 — solo vs máy) ✅
- Nhận dạng $P (15 hình) + điểm vẽ đẹp; engine vật lý 3D có thể serialise + RNG có seed.
- 16 món, 9 kiểu dùng (ném/khiên/cung/súng/đập/cào/tia/ăn/thả), phản đòn, va chạm đạn, rồng giấy bắn được.
- Bot 4 độ khó + bù nhìn luyện tập: chơi đúng luật như người, vẽ lộ ý định, di chuyển né, đặt khiên theo quỹ đạo dự đoán.
- Sân 3D tự dựng (three.js/R3F, bloom): bầu trời, phố đêm, dây đèn, lồng đèn, nhân vật đối thủ riêng cho từng độ khó.
- 8 thời tiết/phân tâm hiển thị 3D (mưa, gió thổi lá + lệch nét + lệch đạn, sương mù, cúp điện, động đất, muỗi đập được, quảng cáo, mẹ gọi).

## Balance (bot vs người đứng im, trung vị 12 seed)
Dễ ~70s · Thường ~36s · Khó ~24s · Ác Mộng ~16s (người chơi biết đỡ/đánh sẽ lâu hơn nhiều).

## Out of scope / later phases
- **Phase 2 — Nhiều người:** mỗi người 1 điện thoại, phòng QR + WebRTC, host chạy engine, snapshot ~15Hz.
- **Phase 3 — Chiều sâu:** combo 2 món, Boss nhiều phase, mở khóa vũ khí, bộ vũ khí theo mùa, thử thách hằng ngày.
- **Phase 4 — Polish:** nhạc nền, haptics theo vũ khí, replay highlight, nhiều sân đấu.

## Avoid
- Tên/hình nhân vật siêu anh hùng thật, và tên/đồ hoạ/nhân vật của War of Wizards — chỉ mượn thể loại & cơ chế.

## Open questions (playtest)
- Bắt tay bằng camera sau khi tay kia cầm máy có thoải mái không? Ngưỡng vung để ném có cần nới?
- Khoảng cách khiên (1.3m) và kích thước hiển thị có dễ đỡ không?
- FPS trên máy tầm trung (MediaPipe + WebGL + bloom) — nếu thấp, tự hạ chất lượng.
