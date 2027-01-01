# AR

Slug: `ar` · Code: `lib/games/ar/`, `components/games/ar/`, `app/tools/games/ar/`

## In your words
> Tạo một feature mới trong game đó là AR, trong AR đó có thể chơi nhiều thể loại game khác nhau, kiểu như là chiến tranh
> trên bàn, đấu trên giấy, hay là xây nhà xung quanh chúng ta đi lại xung quanh nhà. Trước mắt tôi muốn test cái khó nhất
> là xây nhà xung quanh và đi lại xung quanh nhà.
>
> Phải thấy được cảnh vật thực tế và xây trên sàn nhà.

Danh sách game nằm ở `lib/games/ar/registry.ts`. Game nào chưa làm thì `soon: true`.

## Xây Nhà Quanh Mình (`xay-nha`), bản thử
Câu hỏi bản này phải trả lời: **quét giấy một lần, đi vòng quanh và nhìn lên nhìn xuống vài phút, nhà còn đứng đúng chỗ không?**

1. In tờ giấy (PDF từ trang game), đặt phẳng giữa sàn.
2. Quét: giữ giấy trong hình, đưa máy qua lại ít nhất 25 cm.
3. Xây: vòng tròn giữa màn hình là chỗ ngắm, nút Đặt / Phá (giữ để làm liên tục), Hoàn tác.
4. Nhìn lại tờ giấy: game báo lệch bao nhiêu cm rồi tự chỉnh. ⋯ → Chép kết quả để gửi số đo.

### Xây chung (2–6 người)
Chủ phòng tạo phòng, khách vào bằng link, QR hoặc mã 5 ký tự. Mọi máy quét **cùng một tờ giấy** nên chung hệ toạ độ: chỉ gửi ô khối
và chỗ đứng, không gửi hình. Ở xa nhau cũng xây chung được nếu mỗi nơi có tờ giấy riêng.

- Máy chủ phòng giữ bản gốc và đánh số từng thay đổi (`rev`). Khách thấy khối của mình ngay, rồi chờ chủ phòng trả lời; hụt số nào thì
  xin lại cả công trình. Hai người tranh một ô: ai tới máy chủ phòng trước thì được.
- Chỉ chủ phòng đổi cỡ, dựng nhà mẫu, xoá hết. Công trình chung lưu trên máy chủ phòng, nhà riêng của khách giữ nguyên.
- Khách mất mạng quá 20 giây thì mất tên trong phòng, quay lại vẫn là người cũ. Chủ phòng tải lại trang thì phòng mở lại đúng mã.

**Chưa làm:** vật thật che khối ảo, Đấu Trên Giấy.

## Chiến Tranh Trên Bàn (`chien-tranh`), bản thử
> Gợi ý ý tưởng game như Age of War, Stick War Legacy, Epic Battle Simulator. → "Ok làm chiến tranh trên bàn thử đi"

**Một câu:** mặt bàn thành chiến trường, bạn nuôi quân, ra lệnh và tự ngắm nỏ bằng điện thoại để phá thành địch.

**Vòng chơi:** đào vàng → mua quân khắc quân địch → Thủ / Giữ / Tấn công → ngắm nỏ vào chỗ đông.
**Thắng:** thành địch sập. Sau 6 phút cả hai thành tự sập dần, nên trận nào cũng xong trước 8 phút.

- [x] Sân trên bàn (60 cm, 1 m, 1,5 m), hai thành vỡ dần theo máu
- [x] Thợ mỏ, 3 loại quân: kiếm > cung > khổng lồ > kiếm
- [x] 3 lệnh cho cả đội
- [x] Nỏ ngắm bằng điện thoại, bắt dính lính ở gần tâm ngắm
- [x] Đấu với máy, 3 mức
- [x] Đấu 2 người qua phòng

**Để sau (nếu bản thử vui):** lên đời (đồ đá → trung cổ → hiện đại), quân mới, Đại Chiến Mô Phỏng dùng lại lính và sân này.
**Câu hỏi bản này phải trả lời:** ngắm bằng điện thoại có vui không, trận có dài quá hay ngắn quá, máy yếu có giật không?

| File | Việc |
|---|---|
| `war.ts` | Luật, số liệu quân, ngắm nỏ. Thuần logic, 20 bước mỗi giây, đơn vị là "bước" (sân dài 20 bước) |
| `war-bot.ts` | Máy chơi: dùng đúng các lệnh của người chơi, khác nhau ở độ nhanh, độ chuẩn và tiền thu về |
| `war-room.ts` | `War` (đấu máy), `HostWar`, `GuestWar`. Trận chạy trên máy chủ phòng, khách nhận ảnh chụp cả sân 10 lần mỗi giây nên mất gói không sao |
| `war-scene.ts`, `war-figures.ts`, `war-sound.ts` | Vẽ sân, lính, thành, mảnh vỡ; tiếng tự tạo |

Hai bên phải cùng ở trong màn chơi và quét xong thì trận mới chạy; một người ra ngoài, quét lại hoặc rớt mạng thì trận chờ. Chỉnh số liệu
quân xong thì chạy `npx jest games-ar/war`: bài test giữ vòng khắc chế và thứ tự ba mức máy.

## Cách hoạt động
| File | Việc |
|---|---|
| `mat.ts` | Tờ giấy: 6 mã, vị trí, PDF. **Đổi gì ở đây là mọi tờ đã in thành vô dụng** |
| `detect.ts`, `pose.ts`, `tracker.ts` | Ảnh xám → mã → máy đang ở đâu so với tờ giấy; tự học tiêu cự. Chạy trong `tracker.worker.ts` |
| `engine.ts` | Nơi duy nhất biết tới 8th Wall XR Engine (SLAM). Trả ra `Frame` trong hệ toạ độ của tờ giấy |
| `anchor.ts` | Ghép thế giới SLAM (gốc, hướng, tỉ lệ bất kỳ, trôi dần) vào thế giới tờ giấy; đo và sửa độ lệch; `Bridge` chặn những cú engine tự nhảy mấy mét |
| `world.ts` | Khối, ngắm khối, nhà mẫu, lưu máy (`wv-ar-xay-nha`) |
| `scene.ts`, `textures.ts` | Vẽ khối đè lên hình camera bằng three.js |
| `site.ts` | Một công trình và các thay đổi; màn chơi chỉ biết cái này, nên xây một mình và xây chung là một game |
| `room.ts`, `seat.ts`, `caller.ts` | `HostSite` / `GuestSite` nói chuyện qua `lib/games/p2p.ts`; tên, mã phòng, vào lại sau khi tải trang; `Caller` là đường dây của khách, tự gọi lại khi đứt |
| `camera.tsx`, `view.ts`, `lobby.tsx` | Phần mọi game AR dùng chung: màn camera và quét giấy, nhìn qua ống kính điện thoại, trang chờ và phòng |
| `steady.ts` | Chống rung: gần như đứng yên thì lấy trung bình dài, đang di chuyển thì thả ra để nhà không bị kéo lê |
| `pace.ts` | Máy chậm thì giảm độ nét lớp khối; giảm mà không nhanh hơn thì trả lại |

**Mượt trước, đẹp sau.** Ánh sáng sơn sẵn lên mặt khối, bóng chỉ đổ xuống sàn, không khử răng cưa, không vẽ lại khi camera
chưa có hình mới. Lấy ảnh từ GPU về để đọc giấy làm cả máy phải chờ, nên chỉ lấy vài lần mỗi giây (`READ_EVERY`). Hình phòng
không thể mượt hơn camera: mặc định 30 hình/giây, nút trong Tuỳ chọn xin 60.

Hệ toạ độ chung: mét, gốc ở tâm tờ giấy, X sang phải và Z xuống dưới theo trang giấy, Y lên trời. Nhiều máy quét cùng một tờ
giấy thì cùng hệ này, nên khi xây chung chỉ cần gửi ô khối.

## XR Engine
`public/noprecache/xr8/` là `@8thwall/engine-binary` 1.0.0 (`xr.js`, `xr-slam.js`), giữ nguyên bản, mã đóng, miễn phí, của
Niantic Spatial. Giấy phép đi kèm buộc ghi nguồn (cuối trang game), cấm sửa hoặc dịch ngược, và hãng được chấm dứt sau khi báo
trước 5 ngày. Cần quyền camera và cảm biến chuyển động; trên iPhone phải xin trong chính cú chạm của người dùng.

## Kiểm thử
- `npx jest __tests__/games-ar`: camera giả nhìn tờ giấy từ chỗ biết trước, ghép toạ độ, ngắm khối.
- `npm run e2e:ar`: chơi thật bằng engine thật trong phòng giả (`e2e/ar-room.js`). Máy không có GPU chỉ được khoảng 7 hình/giây,
  engine hụt khi camera đi nhanh, nên mặc định đi chậm 2 lần (`SLOW=2`); số độ lệch in ra để tham khảo, không phải số của điện thoại.
- `npm run e2e:ar-together`: hai điện thoại giả trong hai tab, xây chung bằng engine thật và WebRTC thật. Chưa có Supabase thì tìm nhau qua
  BroadcastChannel; đường vòng qua Supabase chỉ thử được trên staging.
- `npm run e2e:ar-war`: đánh một trận với máy, rồi hai điện thoại giả đấu nhau (`WHO=one` hoặc `WHO=two` để chạy một nửa).
