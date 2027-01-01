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

**Chưa làm:** hai máy cùng xây, vật thật che khối ảo, Chiến Tranh Trên Bàn, Đấu Trên Giấy.

## Cách hoạt động
| File | Việc |
|---|---|
| `mat.ts` | Tờ giấy: 6 mã, vị trí, PDF. **Đổi gì ở đây là mọi tờ đã in thành vô dụng** |
| `detect.ts`, `pose.ts`, `tracker.ts` | Ảnh xám → mã → máy đang ở đâu so với tờ giấy; tự học tiêu cự. Chạy trong `tracker.worker.ts` |
| `engine.ts` | Nơi duy nhất biết tới 8th Wall XR Engine (SLAM). Trả ra `Frame` trong hệ toạ độ của tờ giấy |
| `anchor.ts` | Ghép thế giới SLAM (gốc, hướng, tỉ lệ bất kỳ, trôi dần) vào thế giới tờ giấy; đo và sửa độ lệch; `Bridge` chặn những cú engine tự nhảy mấy mét |
| `world.ts` | Khối, ngắm khối, nhà mẫu, lưu máy (`wv-ar-xay-nha`) |
| `scene.ts`, `textures.ts` | Vẽ khối đè lên hình camera bằng three.js |
| `pace.ts` | Máy chậm thì giảm độ nét lớp khối; giảm mà không nhanh hơn thì trả lại |

**Mượt trước, đẹp sau.** Ánh sáng sơn sẵn lên mặt khối, bóng chỉ đổ xuống sàn, không khử răng cưa, không vẽ lại khi camera
chưa có hình mới. Lấy ảnh từ GPU về để đọc giấy làm cả máy phải chờ, nên chỉ lấy vài lần mỗi giây (`READ_EVERY`). Hình phòng
không thể mượt hơn camera: mặc định 30 hình/giây, nút trong Tuỳ chọn xin 60.

Hệ toạ độ chung: mét, gốc ở tâm tờ giấy, X sang phải và Z xuống dưới theo trang giấy, Y lên trời. Nhiều máy quét cùng một tờ
giấy thì cùng hệ này, nên khi làm chơi chung chỉ cần gửi ô khối.

## XR Engine
`public/noprecache/xr8/` là `@8thwall/engine-binary` 1.0.0 (`xr.js`, `xr-slam.js`), giữ nguyên bản, mã đóng, miễn phí, của
Niantic Spatial. Giấy phép đi kèm buộc ghi nguồn (cuối trang game), cấm sửa hoặc dịch ngược, và hãng được chấm dứt sau khi báo
trước 5 ngày. Cần quyền camera và cảm biến chuyển động; trên iPhone phải xin trong chính cú chạm của người dùng.

## Kiểm thử
- `npx jest __tests__/games-ar`: camera giả nhìn tờ giấy từ chỗ biết trước, ghép toạ độ, ngắm khối.
- `npm run e2e:ar`: chơi thật bằng engine thật trong phòng giả (`e2e/ar-room.js`). Máy không có GPU chỉ được khoảng 7 hình/giây,
  engine hụt khi camera đi nhanh, nên mặc định đi chậm 2 lần (`SLOW=2`); số độ lệch in ra để tham khảo, không phải số của điện thoại.
