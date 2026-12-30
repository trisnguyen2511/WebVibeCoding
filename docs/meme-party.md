# Meme Khó Đỡ (`/tools/meme-party`)

Board game meme cho 2–8 người, mỗi người một điện thoại. Có thể mở thêm một màn hình khán giả (TV, laptop).

## Luật chơi

1. **Phòng chờ**: tạo phòng (mã 4 số, QR), chủ phòng chọn số lá mỗi người (2–12), số ván (1–20), gói meme, và bộ tình huống hoặc một kịch bản. Câu nào nhạt thì lúc chưa ai khoá bài, chủ phòng đổi được câu khác (`REROLL`, 2 lần mỗi ván). Tạo phòng xong bảng cài đặt tự mở. Kịch bản có 6 chương nên tối đa 6 ván. Ai cũng viết thêm được tối đa 3 tình huống của nhóm, những câu này được chơi trước.
2. **Phát bài**: đầu trận mỗi người một tay bài, trộn đều các gói đã chọn, không trùng lá với người khác. Gói nhỏ mà đông người thì mỗi người được ít lá lại, bằng nhau (`largestHand`). Mỗi trận được đổi cả bộ một lần. Tất cả bấm "Sẵn sàng!" thì vào ván. Lá đã đánh thì mất, ván sau đánh tiếp bài còn lại. Có người hết bài thì cả bàn được phát tay mới. Ai không ra bài ván đó thì vẫn giữ lá.
3. **Chọn bài**: cả bàn thấy cùng một tình huống, mỗi người vuốt qua lại tay bài rồi khoá một lá. Có nút tắt chữ dưới hình, tắt thì lúc giơ lên và trên TV cũng chỉ có hình. Mỗi trận được tự chế chữ cho 2 lá (`MAX_EDITS`). Còn người chưa khoá thì vẫn đổi được.
4. **Giơ bài**: người cuối khoá xong thì đếm 3-2-1, điện thoại hiện lá bài kín màn hình để giơ lên.
   Có vài ván đổi luật (tắt được trong cài đặt, `lib/meme-party/twists.ts`): từ ván 3, cứ cách một ván thì gặp một trong bốn kiểu là chuyền bài cho người kế bên, chớp nhoáng (20 giây, hết giờ máy tự khoá lá ở giữa), trật lất (lá càng không liên quan càng tốt) hoặc giấu mặt (từ 3 người, server chỉ gửi "Lá số n" cho tới khi vote xong). Ván cuối là chung kết. Trận dưới 3 ván thì không có. Mỗi người còn được tất tay một lần mỗi trận (`LOCK{bet}`): thắng ăn đôi cúp, không thắng mất 1 cúp nhưng không xuống dưới 0 (`score.ts`: `ledger`). Tất tay được giữ kín tới lúc kiểm phiếu.
5. **Vote**: tất cả bấm "Cười xong rồi" thì mở vote, không vote cho mình được. Nhiều phiếu nhất được một cúp (chung kết hai cúp), bằng phiếu thì cùng thắng.
   Kết quả không hiện liền mà kiểm từng phiếu (`score.ts`: `ballots`, `tallyMs`), phiếu quyết định nằm cuối. Bấm vào màn hình để bỏ qua.
6. **Tổng kết**: xếp theo số cúp rồi tới số phiếu, kèm danh hiệu vui và album cả trận. Chủ phòng quay được hình phạt vui cho người đội sổ (`DARE`, danh sách ở `mc.ts`). Số trận vô địch trong phòng được giữ qua các trận sau.

Ai xong trước thì hối được người chưa xong (lệnh `NUDGE`, mỗi người tối đa một lần trong 4 giây). Tiếng động nằm ở `use-sounds.ts`, TV và điện thoại dùng chung. Danh hiệu cuối trận ở `awardsFor`, người chơi nào cũng có ít nhất một cái.

Hai người thì không vote được, nên mỗi người chấm meme của người kia từ 1 tới 5.

Vào trễ thì ngồi coi tới ván sau, được phát số lá bằng với người khác. Tắt máy rồi vào lại vẫn còn chỗ, đổi máy thì nhập lại đúng tên cũ. Chủ phòng mất mạng quá 60 giây thì quyền chủ chuyển cho người khác.

## Code

| Chỗ | Việc |
| --- | --- |
| `lib/meme-party/engine.ts` | Toàn bộ luật, hàm thuần `(state, command) → state` |
| `lib/meme-party/view.ts` | Mỗi người được thấy gì (bài của người khác chỉ lộ từ lúc giơ bài), bảng điểm, danh hiệu |
| `lib/meme-party/service.ts`, `store.ts` | Đọc và ghi phòng, compare-and-swap theo `rev` |
| `lib/meme-party/cards.ts` | Bộ bài. Ảnh ở `public/meme-party/cards/<id>.webp` |
| `lib/meme-party/situations.ts` | 10 bộ × 24 câu, 10 kịch bản × 6 chương |
| `app/tools/meme-party/solo/page.tsx` | Chế meme một mình: chạy hết trên máy, không cần phòng |
| `lib/meme-party/mc.ts` (`QUIPS`) | Câu cà khịa nhanh, đi chung đường với emoji; màn hình nào có tiếng thì đọc to |
| `lib/meme-party/rank.ts` | Cấp độ duyên: 1 điểm mỗi ván đã chơi, 2 mỗi ván thắng, 5 khi vô địch. Chỉ lưu trên máy (`client.ts`: `noteMatch`) |
| `lib/meme-party/situations.ts` (`lineOfDay`) | Đề hôm nay: tính từ ngày, ai cũng gặp cùng một câu |
| `lib/meme-party/engine.ts` (`seatBot`) | Máy Đánh Đại: một thành viên có id `bot`, không có điện thoại, bốc bừa một lá khi mọi người khoá xong, không vote, không làm chủ phòng, nhường ghế khi phòng đủ 8 người (trừ lúc đang chơi dở). Hai người + máy: mỗi người chấm 1 tới 5 cho từng lá, điểm máy là trung bình làm tròn xuống |
| `lib/meme-party/engine.ts` (`mixLines`) | Ván Râu ông nọ: lúc giơ bài, chữ của các lá trên bàn xoay vòng, không lá nào giữ chữ của mình |
| `lib/meme-party/engine.ts` (`askerOf`) | Đứng chót ra đề: giữa hai ván, người cuối bảng được viết một câu, ván sau chơi đúng câu đó. Không có ở chế độ kịch bản và sau ván cuối |
| `lib/meme-party/news.ts` | Nhật báo Khó Đỡ: tin viết từ chuyện có thật trong trận, vẽ thành ảnh dọc (máy, gửi nhóm) và ngang (TV, 16 giây đầu tổng kết) |
| `lib/meme-party/search.ts` | Tìm lá theo chữ, có dấu hay không dấu đều được |
| `lib/meme-party/picture.ts`, `poster.ts` | Ảnh một ván và ảnh tổng kết cả trận, vẽ bằng canvas |
| `lib/meme-party/mc.ts` | Lời MC, câu hối người chọn chậm, tên gợi ý |
| `components/meme-party/` | Giao diện từng giai đoạn. `fan.tsx` là tay bài xoè để vuốt, `write.tsx` là chỗ chế chữ, `library.tsx` là kho meme mở từ trang đầu và từ cài đặt trận |
| `app/api/meme-party/` | `rooms`, `rooms/[code]`, `.../join`, `.../command` |

Client hỏi server mỗi 1,5 giây. Khi Supabase Realtime chạy thì có báo đổi tức thì và chỉ hỏi mỗi 4 giây. Emoji bay chỉ đi qua Realtime.

**Thêm một lá:** bỏ ảnh `.webp` (cạnh dài khoảng 480px) vào thư mục ảnh, thêm một dòng `c('id', nhóm, rộng/cao, 'chữ dưới ảnh')`. Nhóm là gói meme chủ phòng chọn được, khai báo ở `MEME_PACKS`: `vn` (meme Việt), `bua` (bựa), `meo`, `thu` (chuột và các con khác), `hinh` (hoạt hình), `qt` (quốc tế). Mỗi gói cần ít nhất 54 lá để 8 người vẫn có 6 lá.

## Database

Dùng lại bảng `meme_party_rooms` của migration `0020_meme_party.sql`, mỗi phòng một dòng JSON. Cần `SUPABASE_SERVICE_ROLE_KEY`. Các bảng thư viện meme cũ trong migration đó không còn được dùng.

Không có Supabase thì bản dev lưu phòng trong bộ nhớ. Ép chế độ này bằng `MEME_PARTY_STORE=memory`.

## Chạy thử

```bash
npx jest __tests__/meme-party
MEME_PARTY_STORE=memory npx next start -p 3100 &
PLAYERS=4 SHOTS=./e2e-shots npm run e2e:meme-party   # PLAYERS=2..8, STORY=1, HAND=2..12, ROUNDS=2..20, THEME=light, REALTIME=1 nếu có Supabase, OLD_TV=1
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
| sang765/VNMemeCollection | Không ghi |
| raiksha/meme-stash | Không ghi |
| SpaceGauchoDev/reactionImages | Không ghi |

Giấy phép của repo không đồng nghĩa với quyền dùng từng tấm ảnh. Nếu muốn mở app cho người lạ dùng rộng rãi thì nên thay các lá có mặt người thật.
