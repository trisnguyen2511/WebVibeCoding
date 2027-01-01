# Chộp Màu (`/tools/chop-mau`)

Game phản xạ cho 2–8 người, mỗi người một điện thoại. Tất cả điện thoại đặt ngửa trên bàn và cùng là bàn chơi.

## Luật chơi

1. **Phòng chờ**: một người tạo phòng (mã 4 số, QR), những người khác vào bằng mã hoặc link. Mỗi người được một màu và một hình riêng (`COLORS`), đổi được sang màu còn trống. Chủ phòng chọn 30, 45, 60 hoặc 90 giây, bật tắt ô ×2 và ô nhiễu.
2. **Đếm ngược**: chủ phòng bấm Bắt đầu, mọi máy hiện màu của chủ máy và đếm 5 giây để cả nhóm đặt máy lên bàn.
3. **Chơi**: mỗi màu hiện trên đúng một máy. Chạm trúng thì màu đó được 1 điểm (ô ×2 được 2 điểm) rồi nhảy sang máy khác. Không ai chạm trong 5 giây thì màu tự nhảy, không có điểm. Máy không biết ngón tay của ai, nên chạm vào màu nào thì màu đó được điểm: chạm nhầm màu người khác là tặng điểm cho họ.
4. **Hết giờ**: mọi máy hiện bảng xếp hạng. Bằng điểm thì đồng hạng. Phòng nhớ số ván mỗi người đã thắng.

Ô nhiễu xám chỉ hiện trên từng máy để đánh lừa mắt, chạm vào không được gì.

**Máy phụ**: ai có máy dư thì mở link phòng trên máy đó và bấm Làm máy phụ (không cần tên). Máy phụ nằm trong `extras` của phòng, không có màu và không có trong bảng xếp hạng, nhưng vào `seats` của ván nên màu nhảy tới được. Tối đa 8 máy phụ (`MAX_EXTRAS`), ván vẫn cần ít nhất 2 người chơi. Giữa hai ván, một máy đổi qua lại giữa người chơi và máy phụ được (`join`); chủ phòng luôn là người chơi.

Vào trễ thì ngồi xem tới ván sau. Tải lại trang vẫn giữ chỗ. Chủ phòng đóng tab thì phòng đóng. Máy nào im lặng quá 3,5 giây thì không nhận màu nữa, màu đang kẹt trên máy đó được các máy khác kéo về.

## Code

| Chỗ | Việc |
| --- | --- |
| `lib/chop-mau/core.ts` | Toàn bộ luật, hàm thuần: màu nhảy đi đâu, điểm, xếp hạng, phòng, kiểm tra dữ liệu nhận về |
| `lib/chop-mau/engine.ts` | Phần của một máy trong phòng: đồng hồ, tin nhắn, máy chủ phòng quyết định ai vào và chốt điểm |
| `lib/chop-mau/net.ts` | Kênh nói chuyện của một phòng: Supabase Realtime broadcast, không có thì BroadcastChannel giữa các tab |
| `lib/chop-mau/client.ts` | Tên và tiếng lưu ở localStorage (`wv-chop-mau`), id và chỗ ngồi lưu theo tab ở sessionStorage |
| `lib/chop-mau/sound.ts` | Tiếng bíp tự tổng hợp, mỗi màu một nốt |
| `components/chop-mau/` | `lobby.tsx` phòng chờ, `table.tsx` màn chơi phủ kín màn hình, `result.tsx` bảng xếp hạng |

Game không có server và không có bảng nào trong database. Các máy nói chuyện thẳng với nhau qua một kênh broadcast tên `chop-mau-<mã phòng>`.

Trạng thái của một màu là `{ n, s, at, x2 }`: số lần đã nhảy, điểm, đang ở máy nào, có phải ô ×2 không. Chỉ máy đang giữ màu mới cho nó nhảy, nên hai bản ghi khác nhau luôn gộp được bằng luật "bản đi xa hơn thắng" (`newer`). Mỗi giây mỗi máy gửi lại cả bảng của mình, nên rớt một tin nhắn cũng tự lành.

Mỗi máy tự chạy đồng hồ của mình từ lúc nhận tin "còn bao nhiêu mili giây" của chủ phòng, không so giờ hệ thống giữa các máy.

## Chạy thử

```bash
npx jest __tests__/chop-mau
npx next start -p 3100 &
PLAYERS=4 EXTRAS=2 SHOTS=./e2e-shots npm run e2e:chop-mau   # PLAYERS=2..8, EXTRAS=0..8 máy phụ, THEME=light
```

Không có `NEXT_PUBLIC_SUPABASE_*` thì các máy chỉ là các tab của cùng một trình duyệt. Mỗi tab là một người chơi.
