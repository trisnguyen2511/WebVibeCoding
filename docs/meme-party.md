# Meme Khó Đỡ (`/tools/meme-party`)

Board game meme cho 2–8 người, mỗi người một điện thoại. Có thể mở thêm một màn hình khán giả (TV, laptop).

## Luật chơi

1. **Phòng chờ**: tạo phòng (mã 4 số, QR), chọn 4/5/6 ván, chọn bộ tình huống hoặc một kịch bản. Ai cũng viết thêm được tối đa 3 tình huống của nhóm, những câu này được chơi trước.
2. **Phát bài**: mỗi ván mỗi người 6 lá mới, không trùng lá với người khác. Mỗi trận được đổi cả bộ một lần. Tất cả bấm "Sẵn sàng!" thì vào ván.
3. **Chọn bài**: cả bàn thấy cùng một tình huống, mỗi người khoá một lá. Còn người chưa khoá thì vẫn đổi được.
4. **Giơ bài**: người cuối khoá xong thì đếm 3-2-1, điện thoại hiện lá bài kín màn hình để giơ lên.
5. **Vote**: tất cả bấm "Cười xong rồi" thì mở vote, không vote cho mình được. Nhiều phiếu nhất thắng ván, bằng phiếu thì cùng thắng.
6. **Tổng kết**: xếp theo số ván thắng rồi tới số phiếu, kèm danh hiệu vui và album cả trận.

Hai người thì không vote được, nên mỗi người chấm meme của người kia từ 1 tới 5.

Vào trễ thì ngồi coi tới lần phát bài sau. Tắt máy rồi vào lại vẫn còn chỗ, đổi máy thì nhập lại đúng tên cũ. Chủ phòng mất mạng quá 60 giây thì quyền chủ chuyển cho người khác.

## Code

| Chỗ | Việc |
| --- | --- |
| `lib/meme-party/engine.ts` | Toàn bộ luật, hàm thuần `(state, command) → state` |
| `lib/meme-party/view.ts` | Mỗi người được thấy gì (bài của người khác chỉ lộ từ lúc giơ bài), bảng điểm, danh hiệu |
| `lib/meme-party/service.ts`, `store.ts` | Đọc và ghi phòng, compare-and-swap theo `rev` |
| `lib/meme-party/cards.ts` | Bộ bài. Ảnh ở `public/meme-party/cards/<id>.webp` |
| `lib/meme-party/situations.ts` | 5 bộ × 24 câu, 5 kịch bản × 6 chương |
| `lib/meme-party/mc.ts` | Lời MC, câu hối người chọn chậm, tên gợi ý |
| `components/meme-party/` | Giao diện từng giai đoạn |
| `app/api/meme-party/` | `rooms`, `rooms/[code]`, `.../join`, `.../command` |

Client hỏi server mỗi 1,5 giây. Khi Supabase Realtime chạy thì có báo đổi tức thì và chỉ hỏi mỗi 4 giây. Emoji bay chỉ đi qua Realtime.

**Thêm một lá:** bỏ ảnh `.webp` (cạnh dài khoảng 480px) vào thư mục ảnh, thêm một dòng `c('id', nhóm, rộng/cao, 'chữ dưới ảnh')`. Nhóm: `vn` (meme Việt), `hot` (mèo, chuột, reaction đang phổ biến), `qt` (quốc tế).

## Database

Dùng lại bảng `meme_party_rooms` của migration `0020_meme_party.sql`, mỗi phòng một dòng JSON. Cần `SUPABASE_SERVICE_ROLE_KEY`. Các bảng thư viện meme cũ trong migration đó không còn được dùng.

Không có Supabase thì bản dev lưu phòng trong bộ nhớ. Ép chế độ này bằng `MEME_PARTY_STORE=memory`.

## Chạy thử

```bash
npx jest __tests__/meme-party
MEME_PARTY_STORE=memory npx next start -p 3100 &
PLAYERS=4 SHOTS=./e2e-shots npm run e2e:meme-party   # PLAYERS=2..8, STORY=1, THEME=light, REALTIME=1 nếu có Supabase, OLD_TV=1
```

## Nguồn ảnh

Ảnh là meme có sẵn trên mạng, bản quyền thuộc về chủ gốc của từng ảnh. Chỉ hợp để chơi riêng, không bán và không quảng cáo. Ảnh được gom từ các repo công khai:

| Repo | Giấy phép của repo |
| --- | --- |
| jacebrowning/memegen | MIT (phần code) |
| slimulv1/ZENE-discord-bot | PolyForm Noncommercial |
| QinZinn/Memtion | MIT |
| Hieuvo1227/its-giving-cat | MIT |
| Kifuca/cat-meme-studio | MIT, không gồm ảnh; ảnh chỉ dùng cá nhân, phi thương mại |
| paopoi365/kho-meme | Không ghi |

Giấy phép của repo không đồng nghĩa với quyền dùng từng tấm ảnh. Nếu muốn mở app cho người lạ dùng rộng rãi thì nên thay các lá có mặt người thật.
