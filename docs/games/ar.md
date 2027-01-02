# AR

Slug: `ar` · Code: `lib/games/ar/`, `components/games/ar/`, `app/tools/games/ar/`

## In your words
> Tạo một feature mới trong game đó là AR, trong AR đó có thể chơi nhiều thể loại game khác nhau, kiểu như là chiến tranh
> trên bàn, đấu trên giấy, hay là xây nhà xung quanh chúng ta đi lại xung quanh nhà. Trước mắt tôi muốn test cái khó nhất
> là xây nhà xung quanh và đi lại xung quanh nhà.
>
> Phải thấy được cảnh vật thực tế và xây trên sàn nhà.

Danh sách game nằm ở `lib/games/ar/registry.ts`. Nhiệm vụ mỗi ngày: `daily.ts`, game chỉ gọi `mark(việc)`. Game nào chưa làm thì `soon: true`.

## Xây Nhà Quanh Mình (`xay-nha`), bản thử
Câu hỏi bản này phải trả lời: **quét giấy một lần, đi vòng quanh và nhìn lên nhìn xuống vài phút, nhà còn đứng đúng chỗ không?**

1. In tờ giấy (PDF từ trang game), đặt phẳng giữa sàn.
2. Quét: giữ giấy trong hình, đưa máy qua lại ít nhất 25 cm.
3. Xây: vòng tròn giữa màn hình là chỗ ngắm, nút Đặt / Phá (giữ để làm liên tục), Hoàn tác.
4. Nhìn lại tờ giấy: game báo lệch bao nhiêu cm rồi tự chỉnh. ⋯ → Chép kết quả để gửi số đo.

**Xây nhanh** (`build.ts`): Tường và Sàn là một lần giữ rồi lia (tối đa 24 khối mỗi cạnh, không đè khối cũ, không nhốt người chơi);
Đồ sẵn là các đồ nhỏ và 13 mẫu viết bằng lớp chữ, mặt trước quay về phía người chơi. Ban đêm: lớp tối phủ lên hình camera, khối sáng theo
khoảng cách tới đèn gần nhất. Nhà đã cất nằm ở `wv-ar-xay-nha-kho`.
**Đồ nhỏ** (`small-things.ts`): bàn, ghế, chậu hoa… là loại khối như mọi khối khác (`small: true` trong `BLOCKS`), chỉ khác hình, nên lưu,
gửi link, xây chung, hoàn tác không cần gì thêm. Nhìn bốn phía như nhau để khỏi phải nhớ hướng; mặt bàn cao đúng một khối để đồ đặt lên không lơ lửng.
**Theo bản vẽ** (`blueprint.ts`, `plan-panel.tsx`): 15 mẫu từ 32 tới 347 khối hiện mờ cạnh công trình đang có (mẫu đặt cách ra một ô), lấp từng lớp từ dưới lên.
Ngắm lệch một chút vẫn trúng, loại khối do bản vẽ chọn. Ngắm xuyên được qua phần đã xây, vì mái ở cao thì không ai thấy mặt trên để lấp ô giữa.
Bản vẽ chỉ hiện trên máy người mở, khối thì cả phòng thấy. Chơi một mình thì bản vẽ dở còn đó lần sau (`wv-ar-xay-nha-ban-ve`, kèm kỷ lục thời gian).
**Gửi nhà** (`house-link.ts`): cả căn nhà nằm trong link (`?nha=tên~cỡ~khung~khối`), nén theo đoạn giống nhau; dài quá 6000 ký tự thì báo là
quá lớn. Người nhận bấm Nhận nhà, căn đang xây được cất vào kho trước.
**Thu nhỏ** (`mini.ts`): căn nhà giữ nguyên, chỉ vị trí máy được nhân lên (cỡ khối / 2,8 cm) trước khi vẽ và ngắm, nên mọi cách xây đều dùng
được như thường. Bạn cùng phòng thấy người đang thu nhỏ như một người khổng lồ đứng ở xa.

**Nhà tự mọc** (`grow.ts`): từng lớp từ dưới lên, mỗi lớp đi một vòng quanh giữa nhà, 3 đến 14 giây tuỳ số khối để vừa một video 30 giây.
Chỉ thấy trên máy mình; ai trong phòng xây tiếp thì nhà hiện đủ ngay.
**Canh đêm** (`watch.ts`): đống lửa ở ô trống gần tờ giấy nhất, quái mọc lên ở rìa cách khoảng 4,5 m rồi tìm đường ngắn nhất tới lửa, tính
cả thời gian gặm tường (đá 12 giây, gỗ 6, lá 3). Khối không bao giờ mất. Ánh sáng ném xuyên được tường nhà mình: thứ đã xây chỉ có lợi.
Người giả, nhà trống / nhà mẫu / thêm 6 đèn: người mới qua đêm 3 / 4 / 9, người quen 5 / 6 / 11, người giỏi 10 / 11 / 14. Cùng phòng thì máy chủ phòng tính, gửi hình 10 lần một giây; khách
báo con nào mình ném trúng; thêm mỗi người canh thì quái đông thêm một nửa.
Từ đêm 3 có dơi: bay thẳng qua tường, sà xuống lửa từ trên. Mái che đủ 3 × 3 ô trên lửa giữ nó lại 12 giây (ván gỗ) tới 24 giây (đá), hở một ô là nó chui vào.
Người giả (`FOES.doi.share` 0 và 2): số đêm giữ được gần như không đổi, trừ người mới có đèn mà không có mái: 8 còn 5, có mái thì 7.
Giữ được đêm 3, 6, 10 thì mở khối đèn lồng, pha lê, đá sao (`GIFTS`): sáng như đèn, không mạnh hơn. Trong phòng, chủ mở menu thì đêm vẫn chạy; chủ quét lại thì đêm dừng và khách được báo.

Thú nuôi (`pets.ts`) chỉ có trên máy của người thả, không gửi cho bạn cùng phòng. Khối mới luôn thêm vào **cuối** danh sách `BLOCKS`.

### Xây chung (2–6 người)
Chủ phòng tạo phòng, khách vào bằng link, QR hoặc mã 5 ký tự. Mọi máy quét **cùng một tờ giấy** nên chung hệ toạ độ: chỉ gửi ô khối
và chỗ đứng, không gửi hình. Ở xa nhau cũng xây chung được nếu mỗi nơi có tờ giấy riêng.

- Máy chủ phòng giữ bản gốc và đánh số từng thay đổi (`rev`). Khách thấy khối của mình ngay, rồi chờ chủ phòng trả lời; hụt số nào thì
  xin lại cả công trình. Hai người tranh một ô: ai tới máy chủ phòng trước thì được.
- Chỉ chủ phòng đổi cỡ, dựng nhà mẫu, xoá hết. Công trình chung lưu trên máy chủ phòng, nhà riêng của khách giữ nguyên.
- Khách mất mạng quá 20 giây thì mất tên trong phòng, quay lại vẫn là người cũ. Chủ phòng tải lại trang thì phòng mở lại đúng mã.

**Chưa làm:** vật thật che khối ảo.

## Chiến Tranh Trên Bàn (`chien-tranh`)
> Gợi ý ý tưởng game như Age of War, Stick War Legacy, Epic Battle Simulator. → "Ok làm chiến tranh trên bàn thử đi"
> "Cải thiện tính năng lên đời và trải nghiệm chiều sâu cho game đi"
> "Cải thiện cân bằng game nữa cho tôi nha, nên làm chiều rộng rộng ra nữa nha, nên thêm lình khác nhau nữa nha, để cân bằng game"
> "Thêm tính năng kéo lính trên màn hình đến nơi mình muốn để lính đi đến đó theo chiến lược của người chơi"
> "Làm nhiều mỏ vàng xa xa để người chơi cạnh tranh nhau mỏ vàng nữa"
> "Cho map dài hơn đi tôi thấy gần nhau quá"

**Một câu:** mặt bàn thành chiến trường, bạn nuôi quân, lên đời, kéo lính đi tranh mỏ và tự ngắm nỏ để phá thành địch.

**Vòng chơi:** đào vàng và chiếm mỏ → mua quân khắc quân địch → kéo lính tới chỗ cần → chiến công ⭐: để dành lên đời hay tung tuyệt chiêu?
**Thắng:** thành địch sập. Sau 6 phút rưỡi cả hai thành tự sập dần, bên giữ nhiều mỏ hơn sập chậm hơn, nên trận nào cũng xong trong khoảng 9 phút.

- [x] Sân trên bàn (80 cm, 1,35 m, 2 m), thành vỡ dần theo máu, thợ mỏ, 3 lệnh, nỏ tự ngắm, máy 3 mức, phòng 2 người
- [x] 3 thời đại, mỗi thời có hình dáng, tuyệt chiêu và quân mới
- [x] Hình kiểu truyện tranh góc cạnh, viền đen; mỗi thời một bộ lính, thành, mặt đất, chân trời (khi Tắt nền)
- [x] 7 loại quân. Vòng chính: cận chiến > bắn xa > giáo > khổng lồ > cận chiến. Kỵ binh > bắn xa và công thành, giáo > kỵ binh
- [x] Kéo lính bằng ngón tay (cùng loại, hoặc giữ yên để lấy cả nhóm)
- [x] 4 mỏ vàng ngoài sân: 2 ở giữa, mỗi bên 1 mỏ gần hơn
- [x] Chỉnh sân bằng tay: nâng, hạ, xoay
- [x] 12 huy chương, đếm trên máy qua mọi trận
- [x] Nút bấm gọn một hàng, nút Bắn bên trái
- [x] Chụp ảnh: hình camera và hình game ghép lại, chỉ nằm trên máy cho tới khi người chơi gửi đi
- [x] Sinh tồn: từng đợt không dứt, trùm mỗi 7 đợt, kỷ lục trên máy
- [x] Thẻ thưởng khi sinh tồn (`war-cards.ts`): đợt 1 rồi cứ hai đợt chọn một trong ba thẻ, trùng thì mạnh thêm, tối đa 3
- [x] Cùng giữ thành: hai người trong phòng chung một thành và túi vàng, thay phiên chọn thẻ, mỗi lúc một người cầm quân, kỷ lục riêng
- [x] Trận hôm nay (`battleOf`): mỗi ngày một trong 10 luật lạ, áp cho cả hai bên, trên một bản đồ bất kỳ; mười ngày không lặp luật, đếm ngày thắng liền
- [x] Câu đố hôm nay: sinh từ ngày, ai cũng giống nhau, chuỗi ngày giải liên tiếp
- [x] Xếp quân: 8 câu đố có sao, đấu máy, đấu bạn (cùng số vàng, tự xếp đội hình rồi hai đạo quân đánh nhau tới người cuối)
- [x] Cảnh ăn mừng khi thắng
- [x] 6 bản đồ; câu đố hôm nay chỉ dùng 4 bản đồ đầu để câu đố cũ không đổi. Máy vừa đấu máy vừa, 8 trận mỗi bản đồ: giữa chừng 5,3–7,2 phút
- [x] Trận với máy chạy được ×2 (trong ⋯), tự về ×1 khi cầm quân
- [x] Chiến dịch 16 màn có sao, 5 trùm, 6 bản đồ, ba cách thắng (phá thành, giữ mỏ, thủ thành)
- [x] Chạm để chọn rồi chạm để đi, khoanh vòng, kéo nút mua lính và tuyệt chiêu ra sân, chạm địch để bắn
- [x] Cầm quân: tự tay chạy một người lính bằng cần gạt, có đòn mạnh hồi sau 7 giây (máy ngang sức: thắng khoảng 55–65%)
- [x] Hướng dẫn từng bước trong trận đầu, bảng thành tích cuối trận, chơi được khi cầm ngang
- [x] Nâng cấp bằng vàng: vũ khí, giáp, nỏ; vá thành

**Để sau:** Đại Chiến Mô Phỏng dùng lại lính và sân này, thêm thời Tương lai.
**Câu hỏi bản này phải trả lời:** kéo lính trên màn hình nhỏ có chính xác không, màn hình có quá nhiều nút không, lên đời có đủ "đã" không?

**Cân bằng** (máy tự đấu, 16 trận mỗi cách chơi): người mới thắng Dễ 14/16; người chơi bình thường thắng Vừa 14/16, Khó 2/16; người giỏi thắng
Khó 12/16. Không lên đời thì chỉ thắng Vừa 4/16. Người giỏi bỏ hẳn bất kỳ loại quân nào vẫn thắng Khó 8–16/16, nên không có loại bắt buộc. Chỉ mua
một loại quân thì thắng Khó nhiều nhất 5/16.

**Sinh tồn có thẻ** (người giả, 10 trận): chọn thẻ bừa thì bình thường trụ 21–30 đợt, giỏi 23–37; không lấy thẻ 16–23. Chỉ lấy một loại thẻ: 21–25 đợt, không thẻ nào áp đảo. Từ đợt 7 địch dai thêm 4,5% mỗi đợt. Mốc sao 6, 14, 22 đợt.

**Trận hôm nay** (người giả, 12 trận mỗi luật, rải trên 6 bản đồ): người mới thắng 0–8, người chơi bình thường 7–12, người giỏi 12/12. Mốc giờ và số lính mất lấy theo mức giữa của người giỏi.

**Câu đố xếp quân**: mốc 3 sao lấy từ máy dò 50 giây mỗi câu, tìm đội quân rẻ nhất vẫn thắng. Rẻ nhất tìm được: 240, 240, 240, 600, 420, 770, 840, 1865 vàng;
mốc 3 sao là 240, 240, 270, 630, 460, 820, 880, 1950. Ném hết vàng ra sân ngẫu nhiên (60 lần) thắng 33, 6, 30, 2, 48, 4, 0, 4 lần.
Lính trong kiểu này có giá riêng (`arrayCost`): mạnh gấp đôi thì đắt gấp đôi, vì được mua cả ba đời cùng lúc. Với giá thường thì toàn khổng lồ hay kỵ binh đời cuối
thắng 10–12/12; với giá riêng, không loại nào đứng một mình thắng quá 9/12 trước đội quân máy xếp cùng số vàng (600, 1200, 2000). Cùng một đội hình thì luôn ra cùng một kết quả.

**Câu đố hôm nay** (dò 30 giây, 12 ngày đầu): đội quân rẻ nhất tốn 49–78% số vàng của địch; bạn có 105%, mốc sao ở 95% và 85%.

**Chỉ mua một loại lính** (mức Vừa, 16 trận): máy giờ nhận ra khi hơn 75% quân đối phương cùng một loại (`onto`). Cận chiến 15 → 9, giáo 13 → 9, kỵ binh 10 → 7.
Chỉ mua cung vẫn 16/16 ở mức Vừa, nhưng chỉ 2/16 ở mức Khó. Người chơi bình thường: Dễ 16/16, Vừa 13/16, Khó 5/16.

**Chiến dịch** (người giả, 12 trận mỗi màn): người mới qua màn 1–3 gần như luôn, màn 4 khoảng 1/4, các màn sau ít khi; người chơi bình thường qua mọi
màn, khó nhất là màn 12 (3/12) và màn 7, 10 (4–5/12); người giỏi thắng 7–12/12, trung bình 1,1–3 sao.
Màn 13–16 (người giả, 12 trận): người chơi bình thường 12, 9, 9, 2/12; người giỏi 12, 10, 12, 8/12. Màn 14 đặt lính gác ở cả mỏ giữa thì không ai thắng nổi, nên đổi thành hai lính của mình giữ sẵn.

| File | Việc |
|---|---|
| `war-stage.tsx` | Ghép màn chơi. `war-hand.tsx`: ngón tay trên sân; `war-hud.tsx`: các nút; `war-panels.tsx`: thẻ chờ, kết quả, menu, chỉnh sân |
| `war-lesson.ts` | Hướng dẫn trận đầu: mỗi lúc một câu, chỉ hiện khi làm được, làm rồi thì thôi |
| `war-array.tsx` | Xếp quân: đặt lính bằng ngón tay, nút chọn lính. Luật nằm trong `war.ts` (mode `quan`), câu đố trong `war-campaign.ts` |
| `war-medals.ts` | Đếm qua các trận (`wv-ar-huy-chuong`) và huy chương suy ra từ đó; đã có thì giữ luôn |
| `war-maps.ts` | Địa hình: vật cản hình tròn và rừng, đối xứng tâm cho công bằng; đường đi vòng (`way`) |
| `war-campaign.ts`, `war-missions.tsx` | 16 màn: mỗi màn là một `Setup` của `Battle` cộng hai mục tiêu lấy sao; lưu ở `wv-ar-chien-dich` |
| `war-names.ts` | Hình và mô tả ngắn của từng loại quân, dùng cho nút bấm và Sổ quân |
| `war.ts` | Luật, số liệu quân (`ROLES`, `EDGE`, `STRONGER`, `MINES`, `POWERS`), ngắm nỏ. Thuần logic, 20 bước mỗi giây, đơn vị là "bước" (hai thành cách nhau 26 bước) |
| `war-bot.ts` | Máy chơi: dùng đúng các lệnh của người chơi, khác nhau ở độ nhanh, độ chuẩn và tiền thu về |
| `war-room.ts` | `War` (đấu máy), `HostWar`, `GuestWar`. Trận chạy trên máy chủ phòng, khách nhận ảnh chụp cả sân 10 lần mỗi giây nên mất gói không sao |
| `war-scene.ts`, `war-sound.ts` | Vẽ trận: lính, đạn, khói lửa, cảnh lên đời; tiếng tự tạo |
| `facets.ts` | Bộ đồ nghề hình góc cạnh. Viền đen là chính hình đó lộn trong ra ngoài, phồng thêm chút, nằm chung một lưới nên không tốn thêm lượt vẽ. `Comic` là chất liệu duy nhất: ba nấc sáng, ba ngọn đèn lửa, sáng ngày (thấy phòng) hoặc đêm (Tắt nền). `LINE` là bề dày viền |
| `war-troops.ts`, `war-forts.ts`, `war-things.ts` | Lính ba thời; thành ghép từ từng mảnh, mảnh nào `stays` cao thì rơi trước; đạn, cờ, mỏ, lửa |
| `war-land.ts` | Mỗi nửa sân theo thời đại của bên đó; vật cản từng bản đồ; cảnh phía xa ban đêm |

**Viền và răng cưa.** Viền đủ dày để che bớt răng cưa khi người chơi chọn đồ hoạ Nhẹ. `public/games/ar/linh-*.webp` là ảnh chụp chính các hình lính (8 cột: thợ mỏ rồi `FIGHTERS`; 3 hàng: thời đại): đổi hình lính thì chụp lại.

Ý người chơi: "chi tiết hơn và góc cạnh hơn ở chỗ cần có, thấy rõ sự lên đời"; "kết hợp truyện tranh góc cạnh và đêm công thành, có viền đen nhẹ"; "kết hợp thêm thành trì khổng lồ"; "viền đậm hơn chút nữa để che răng cưa"; "phải bật khử răng cưa lên thôi, cho user setting ingame đồ hoạ game".


### Kết nối phòng (Chiến Tranh dùng trước, `lib/games/room-net.ts`, `room-socket.ts`)

Mọi máy vào **chung một socket** (kênh Supabase) và chơi được ngay qua đó, chừng nửa giây. Nối thẳng hai máy (WebRTC) là việc
làm sau lưng: có tin thật sự đi lọt qua đường thẳng thì mới chuyển sang, đứt thì 2 giây sau quay về socket, không báo mất mạng.
Tin quan trọng có số thứ tự, mất thì gửi lại, nên đổi đường không rơi tin nào. Tin nhanh (hình cả sân) chỉ giữ cái mới nhất.

- Chủ phòng chọn, lưu ở `wv-ar-duong-noi`, đổi được lúc đang đánh: **Tự chọn** (STUN, thử thưa dần), **Cùng Wi-Fi** (không hỏi máy chủ
  ngoài, cứ 3–6 giây thử lại), **Internet** (chỉ socket). Tìm nhau thì cách nào cũng cần Internet.
- Socket chết ngầm là chuyện thường trên điện thoại (sang Zalo gửi link, tắt màn hình): quay lại trang thì nối lại ngay, im quá lâu thì nối lại.
- Máy đứng hình mấy giây (đang mở camera) không tính là mất mạng. Khách gọi đi gọi lại tới khi chủ phòng trả lời, ai mở trước cũng được.
- Cả phòng gửi thưa dần theo số máy (`pace`) để không vượt 100 tin/giây của Supabase. Các game khác vẫn dùng `p2p.ts`.

### Quét nhanh (`quick`, Chiến Tranh dùng trước)

Giữ tờ giấy trong hình chừng nửa giây là vào trận, không phải đi ngang 25 cm. Cỡ của thế giới SLAM lúc đó mới là đoán: engine luôn bắt đầu với
máy ở độ cao 2 đơn vị, chia cho độ cao đo được so với tờ giấy là ra (đo trong phòng giả: sai dưới 15%). Còn thấy tờ giấy thì sai cỡ không lộ, vì chỗ
đặt sân được đo lại liên tục; người chơi nhúc nhích thì cỡ được sửa dần (`Anchoring.sure`), đo xong mới khoá. `scan-guide.tsx` vẽ khung, viền bám vào
tờ giấy và nói vì sao chưa đọc được (`snagOf`: tối, xa, thiếu một phần).

Hai bên phải cùng ở trong màn chơi và quét xong thì trận mới chạy; một người ra ngoài, quét lại hoặc rớt mạng thì trận chờ. Chỉnh số liệu
quân xong thì chạy `npx jest games-ar/war`: bài test giữ vòng khắc chế và thứ tự ba mức máy.

## Mới hôm nay (trang AR)
`today.ts` gom sáu thứ đổi theo ngày: bản vẽ hôm nay (`modelOfDay`, tính giờ), trận hôm nay, đêm hôm nay, sân gôn hôm nay, chuông domino hôm nay, câu đố xếp quân. Mỗi thứ mở thẳng bằng `?ngay`
(Chiến Tranh: `?ngay=tran` hoặc `?ngay=cau-do`). Game nào có thêm bài theo ngày thì thêm một dòng vào `newToday`. Chơi được ít nhất một bài thì khoe được cả ngày (`boastOf`).

## Cách hoạt động
| File | Việc |
|---|---|
| `mat.ts` | Tờ giấy: 6 mã, vị trí, PDF. **Đổi gì ở đây là mọi tờ đã in thành vô dụng** |
| `detect.ts`, `pose.ts`, `tracker.ts` | Ảnh xám → mã → máy đang ở đâu so với tờ giấy; tự học tiêu cự. Chạy trong `tracker.worker.ts` |
| `engine.ts` | Nơi duy nhất biết tới 8th Wall XR Engine (SLAM). Trả ra `Frame` trong hệ toạ độ của tờ giấy |
| `anchor.ts` | Ghép thế giới SLAM (gốc, hướng, tỉ lệ bất kỳ, trôi dần) vào thế giới tờ giấy; đo và sửa độ lệch; `Bridge` chặn những cú engine tự nhảy mấy mét. Bước cuối (`polish`) dời tờ giấy cho tới khi các góc mã rơi đúng chỗ đã thấy trên nhiều ảnh cùng lúc |
| `rates.ts` | Số hình mỗi giây của camera và game do người chơi chọn. `Filming` trong `pace.ts` quyết định khi nào máy không kham nổi 60 |
| `world.ts` | Khối, ngắm khối, nhà mẫu, lưu máy (`wv-ar-xay-nha`) |
| `scene.ts`, `textures.ts` | Xây Nhà: khối đất nặn bo tròn đè lên hình camera; khối mới đặt thì lún rồi nảy, tung chút bụi (tắt khi máy bật giảm chuyển động) |
| `dough.ts`, `boxes.ts` | Đất nặn cho mọi game trừ Chiến Tranh: `tone` đổi màu nào cũng thành màu đất, `dough` là chất liệu, `boxes` nặn cục bo tròn, viên (`cau`), trụ (`tru`), viên dài (`vien`), phiến (`tam`) |
| `clay.tsx`, `clay.css` | Giao diện đất nặn màu kem. Trang nào bọc trong `<Clay>` mới có; Chiến Tranh không bọc nên vẫn là kính tối, dù dùng chung màn camera |
| `site.ts` | Một công trình và các thay đổi; màn chơi chỉ biết cái này, nên xây một mình và xây chung là một game |
| `room.ts`, `seat.ts`, `caller.ts` | `HostSite` / `GuestSite` nói chuyện qua `lib/games/p2p.ts`; tên, mã phòng, vào lại sau khi tải trang; `Caller` là đường dây của khách, tự gọi lại khi đứt |
| `graphics.ts` | Đồ hoạ Nhẹ / Đẹp / Nét nhất, chung cho mọi game: khử răng cưa và số điểm ảnh. Bật tắt khử răng cưa phải thay canvas, nên `useCamera` dựng lại `View` mà không đụng tới phiên camera |
| `sky.ts`, `backdrop.ts` | Tắt nền: một lớp trời đêm (shader) nằm giữa hình camera và game, có trong Tuỳ chọn của mọi game; quét giấy thì ẩn, mất bám thì mờ đi; ảnh và video lấy lớp này thay hình camera |
| `camera.tsx`, `view.ts`, `lobby.tsx` | Phần mọi game AR dùng chung: màn camera và quét giấy, nhìn qua ống kính điện thoại, trang chờ và phòng |
| `steady.ts` | Chống rung: gần như đứng yên thì lấy trung bình dài, đang di chuyển thì thả ra để nhà không bị kéo lê |
| `pace.ts` | Máy chậm thì giảm độ nét lớp khối; giảm mà không nhanh hơn thì trả lại |

**Đất nặn.** Ý người chơi: "Chốt đất nặng cho tất cả game đi", rồi "Chiến tranh giữ lại chứ". Ánh sáng nằm trong chính chất liệu, tính ở
các đỉnh nên nhẹ gần bằng bản phẳng cũ; mức Nét nhất mới tính từng điểm ảnh. Ảnh ở `public/games/ar/` chụp từ cảnh thật: đổi hình thì chụp lại.
Bảng nút trong màn camera được `clay.css` nhận ra qua lớp `bg-black/…`: thêm bảng mới theo đúng lối cũ thì tự có dáng đất nặn.

**Mượt trước, đẹp sau.** Ánh sáng sơn sẵn lên mặt khối, bóng chỉ đổ xuống sàn, không vẽ lại khi camera
chưa có hình mới. Lấy ảnh từ GPU về để đọc giấy làm cả máy phải chờ, nên chỉ lấy vài lần mỗi giây (`READ_EVERY`). Hình phòng
không thể mượt hơn camera, nên game xin camera 60 hình/giây ngay từ đầu; máy chậm thì tự lùi về 30 và nhớ 3 ngày. Game tự giữ nhịp vẽ
(`ownRunLoop: false`), nên giới hạn 30 hay 60 thì hình camera và sân vẫn đi cùng nhau.

**Nằm sát bàn.** Một ảnh nói rất đúng tờ giấy ở đâu *trên màn hình*, nhưng nói kém về khoảng cách và độ nghiêng. Bản cũ ghép theo vị trí
camera nên sân lơ lửng. Đo bằng điện thoại mô phỏng (bàn nghiêng 1,2°, tiêu cự engine sai 3%): lệch ở tờ giấy 17 mm → 2 mm, ở mép sân
35 mm → 3 mm. Ba điều phải giữ: vẽ bằng **cùng tiêu cự** với lúc đọc giấy (`zoom`), tin độ nghiêng của bàn (`ON_TABLE`) nhưng tin phương
thẳng đứng hơn khi chơi trên sàn (`ON_FLOOR`, vì nhà cao mấy mét), và bóng đậm nhất đúng ở mép sân (`shade`).

Hệ toạ độ chung: mét, gốc ở tâm tờ giấy, X sang phải và Z xuống dưới theo trang giấy, Y lên trời. Nhiều máy quét cùng một tờ
giấy thì cùng hệ này, nên khi xây chung chỉ cần gửi ô khối.

### Tờ giấy trên màn hình máy khác (`mat.ts`, `paper.tsx`)
> "Ở không có máy in hiện trên máy khác khi mở lên thì không cho auto tắt màn hình nha"

`/tools/games/ar?giay` mở thẳng tờ giấy; trang nào cũng có mã QR dẫn tới đó. Màn hình được giữ sáng, máy nào không cho thì có lời nhắc.
Màn hình nhỏ hơn A4 nhiều, nên tờ trên điện thoại và trên máy tính bảng có **bộ mã riêng** (`SHEETS`): máy chơi đọc mã là biết tờ đang nhìn
to bằng mấy phần A4, và sân giữ đúng cỡ. Trình duyệt không cho biết một điểm ảnh dài bao nhiêu milimét, nên `sheetFor` đoán theo loại máy
(sai chừng 5%, màn hình quá ngắn thì tới 15%). Cả phòng nhìn chung một tờ nên sai số này như nhau trên mọi máy. Ba bộ mã là hợp đồng, như tờ đã in.

### Không có tờ giấy (`free.ts`)
Ở màn quét, bấm "Không có tờ giấy?": máy hỏi engine các điểm nó thấy quanh vòng tròn (`hitTest`, 25 chỗ, 4 lần/giây), lấy độ cao của
số đông làm mặt bàn, rồi đặt sân ở chỗ vòng tròn chỉ. Engine không biết kích thước thật, nên lấy khoảng cách cầm máy thường gặp
(bàn 65 cm, sàn 1,3 m) và cho người chơi chỉnh cỡ, độ cao, hướng. Không có gì để sửa lệch về sau, nên đi xa vẫn kém tờ giấy.
Chơi cùng phòng ngoài đời vẫn cần giấy, vì chỉ nó cho hai máy biết đang nhìn cùng một chỗ. Ở xa nhau thì không cần.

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

## Đấu Trên Giấy (`dau-giay`)
> "kiểu như là chiến tranh trên bàn, đấu trên giấy, hay là xây nhà xung quanh chúng ta"

**Một câu:** thú giấy đứng lên từ tờ A4 rồi đẩy nhau rơi xuống khay mực; bị đánh càng nhiều thì bay càng xa.

**Điều khiển:** ngón trái đặt đâu cũng được ở nửa trái (theo hướng nhìn của người chơi), nút Đánh (giữ để tụ lực), nút Lướt (né được đòn).
**Vòng chơi:** áp sát → đánh cho phần trăm tăng → tụ lực hất khỏi mép → nhặt đồ, tránh mép giấy sắp bị xé.
**Thắng:** còn lại cuối cùng, mỗi con 3 mạng. Từ giây 35 mép giấy bị xé dần nên trận nào cũng xong trong khoảng một phút.

- [x] 6 con thú (nhanh, nặng, lướt xa, tay dài, tụ lực nhanh, nặng nhất), 5 món đồ, giấy xé dần
- [x] 4 mặt sân: giấy trắng, giấy dầu (trơn), quạt thổi (gió đổi chiều mỗi 9 giây), mưa đồ. Chỉ ở luật đẩy nhau, bóng giấy luôn là giấy trắng
- [x] Leo thang 20 trận có sao (số mạng còn lại), trận 11–15 mỗi trận một mặt sân, 16–20 gặp mèo và voi, đấu tự do với 1–3 máy, 3 mức
- [x] Phòng 2–4 người, thêm máy cho vui; máy chơi thay người rời phòng
- [x] Ba cỡ sân: như tờ giấy, gấp rưỡi, trải ra sàn
- [x] Bóng giấy: hai gôn ở hai đầu tờ giấy, 1 đấu 1 hoặc 2 đấu 2, 5 bàn hoặc 2 phút, hoà thì đá tới khi có bàn (tối đa 3 phút)
- [x] Nút bên trái cho người thuận tay trái (`wv-ar-dau-giay-tay`)

| File | Việc |
|---|---|
| `duel.ts` | Luật, chạy 60 bước mỗi giây, không hình không mạng |
| `duel-bot.ts` | Máy chơi, lái bằng cùng cần và nút như người |
| `duel-ladder.ts` | 20 trận leo thang và sao (`wv-ar-dau-giay-sao`) |
| `duel-room.ts` | Đồng hồ và phòng. Máy chủ phòng chạy trận; máy khách chạy trước bản sao với cần của mình, mỗi hình từ chủ phòng chỉnh lại rồi chạy lại phần chưa được xác nhận |
| `duel-scene.ts`, `duel-figures.ts` | Cảnh vẽ |

**Cân bằng đo được** (40 trận mỗi cặp, máy mức Vừa): mỗi con thắng con khác 14–28 trên 40; Khó thắng Vừa 39/40, Vừa thắng Dễ 37/40; 6 con (2.400 trận, máy Vừa): thắng từ 48% (mèo, voi, thỏ) tới 55% (gấu); trận hai người dài 25–50 giây ở mức Vừa, khoảng chín phần mười số lần rơi là do bị đánh.

**Mặt sân** (48 lượt thắng chia cho 4 con, máy Vừa): giấy trắng 22–26, quạt thổi 22–26, mưa đồ 18–30, giấy dầu 15–32 (thỏ nhẹ nên thiệt, rồng tay dài nên lợi). Với 6 con: giấy dầu 41–61%, quạt 46–51%, mưa đồ 45–57%, bóng giấy 41–61%.

**Bóng giấy** dùng chung `duel.ts` với `sport: 'bong'`: số chẵn một đội, số lẻ một đội, không ai rơi, không xé giấy, mỗi con có lực sút riêng (`kick`).
Đo 20 trận mỗi cặp, mỗi bên sân, máy Vừa: thỏ thắng 62/120, ếch 69, rồng 55, gấu 54. Khó thắng Vừa 26/30, Vừa thắng Dễ 29/30. Trận 1 đấu 1 dài khoảng 1 phút, 2 đấu 2 gần 2 phút.

## Gôn Quanh Phòng (`gon`)
Tự thêm đêm 1/1/2027 theo lời nhắn "tự cải thiện và phát triển game tiếp… hãy làm tôi bất ngờ".

**Một câu:** sân gôn mini 24 lỗ hiện trên bàn hoặc giữa sàn nhà, kéo ngón tay như ná để đánh.

**Điều khiển:** đặt ngón ở đâu cũng được, kéo ra sau rồi thả; hướng tính theo chỗ người chơi đang đứng nhìn. Kéo về chỗ cũ là huỷ.
**Vòng chơi:** ngắm (có chấm báo đường lăn tới lần bật thứ hai) → đánh → đi tới chỗ bóng, ngắm lại → vào lỗ.
**Thắng:** ít gậy. Dưới chuẩn 3 sao, đúng chuẩn 2 sao, xong là 1 sao. Tối đa 10 gậy một lỗ, rơi nước thêm 1 gậy.

- [x] 4 sân, mỗi sân 6 lỗ (sân cuối, Nhà Máy, lỗ nào cũng có thứ chuyển động), mở dần từng lỗ; 3 cỡ: trên bàn, trên sàn, cả phòng
- [x] Chuyền máy 2–4 người, bảng điểm
- [x] Mỗi người một máy, tới 6 người, cùng đánh một lỗ. Bóng không chạm nhau nên máy nào tự lăn bóng máy đó
- [x] Sân hôm nay: 3 lỗ sinh từ ngày trên máy, máy nào cũng ra lỗ giống nhau, chơi được cả trong phòng; đủ ba lỗ thì khoe số gậy, link `?ngay` mở thẳng
- [x] Tự vẽ sân (7×11 ô, tối đa 12 lỗ), máy đánh thử rồi mới lưu, gửi bằng link `?san=`

| File | Việc |
|---|---|
| `golf.ts` | Luật bóng lăn, 120 bước mỗi giây, đơn vị là ô |
| `golf-holes.ts` | 24 lỗ viết bằng chữ, mỗi chữ một ô. Thêm lỗ: thêm vào đây, test tự kiểm tra |
| `golf-day.ts` | Sân hôm nay: ghép 2–3 đoạn chướng ngại (dễ và khó) theo ngày. Thêm đoạn mới thì sân của mọi ngày đổi theo. Máy đánh thử 378 ngày: lỗ nào cũng xong, nhiều nhất hơn chuẩn 1 gậy |
| `golf-round.ts` | Lượt, gậy, kỷ lục (`wv-ar-gon-gay`), cỡ sân và tên (`wv-ar-gon`) |
| `golf-own.ts`, `golf-editor.tsx` | Lỗ tự vẽ: cọ vẽ, lưu (`wv-ar-gon-san`), mã trong link |
| `golf-solve.ts` | Máy đánh thử: có vào được không, mấy gậy |
| `golf-room.ts` | Chơi mỗi người một máy: chủ phòng giữ điểm và cho sang lỗ. Vắng mặt thì lỗ đó tính chuẩn cộng 2 |
| `golf-scene.ts`, `golf-figures.ts`, `golf-map.tsx` | Cảnh vẽ và bản đồ |

**Kiểm tra được:** `golf-solve.ts` tự đánh thử từng lỗ. Cả 24 lỗ đều xong trong số gậy chuẩn hoặc ít hơn, và đánh hết sức 60 hướng ở mỗi lỗ không lần nào bóng lọt ra ngoài.

## Săn Ma Quanh Phòng (`san-ma`)
**Một câu:** phòng bạn tối đi, ma bay quanh bốn phía, điện thoại vừa là đèn pin vừa là máy hút ma.

Game này hợp với ý "nhìn tờ giấy một lần thôi, sau đó nhìn lên trời, nhìn xuống đất": quét xong là không cần tờ giấy nữa.

**Điều khiển:** lia máy để ngắm, giữ ngón tay bất kỳ đâu để hút. Né cục nhầy bằng cách bước sang bên.
**Vòng chơi:** tìm ma (mũi tên, tiếng cười bên trái hay bên phải) → giữ ma trong vòng tròn mà hút → thả tay trước khi máy nóng → né hoặc hút cục nhầy.
**Thắng:** hút hết các đợt của đêm. **Thua:** hết 3 tim (chơi chung: cả nhóm hết tim).

- [x] 10 loại ma, mỗi loại một cách đối phó (ma kẹo dẻo tách làm hai, ma ninja lẻn ra sau lưng khi bị nhìn); ma đỏ lên 1,3 giây rồi mới ném nhầy
- [x] Đêm hôm nay (`dayNight` trong `ghost-nights.ts`): mỗi ngày một loại ma có mặt ở mọi đợt, sao chỉ giữ của hôm nay (`wv-ar-san-ma-ngay`)
- [x] 15 đêm có sao (số tim còn lại), Đêm không ngủ có kỷ lục
- [x] Đêm không ngủ: cứ 3 đợt có ba món đồ lơ lửng hiện ra, hút món nào thì cả nhóm giữ món đó tới hết đêm (`ghost-gear.ts`, 9 món)
- [x] Sổ tay săn ma, ghi loại ma đã bắt
- [x] Tới 4 người một phòng: máy chủ phòng giữ bầy ma, khách chỉ gửi chỗ đứng, hướng máy và có đang hút không
- [x] Phòng tối, tắt được cho ai đang ngồi trong tối

**Cân bằng** (`__tests__/helpers/ghost-player.ts` là người chơi giả lập với tay quay chậm, phản xạ trễ, tay run), 20 ván mỗi đêm:
người mới thắng hết 5 đêm đầu, 14/20 ở đêm 9, 8/20 ở đêm 10; người quen tay thắng từ 19/20. Đêm 11–15: người mới 20, 20, 17, 17, 9/20; người quen tay 18/20 ở đêm 15. Đêm không ngủ (có đồ, ma lì thêm 14% mỗi đợt từ đợt 7): người mới tới đợt 9,
người quen tay đợt 17, người giỏi đợt 24, dài 2–12 phút. Áo mưa chỉ giữ được một cái: hai cái thì gần như không bao giờ trúng nhầy. Nó đỡ một cục mỗi hai đợt (một mình nó: trung bình đợt 15,4, hai cái của món khác: 12–14).

## Domino Quanh Phòng (`domino`)
**Một câu:** vuốt tới đâu domino mọc tới đó, đẩy một cái đổ cả hàng theo điệu nhạc.

**Điều khiển:** cả màn hình là mặt sàn. Chạm rồi vuốt để rải; giữ yên ngón tay mà đi thì hàng domino mọc theo chỗ máy nhìn. Nút Đẩy to ở giữa.
**Vòng chơi:** rải → đẩy → xem chỗ nào hở → dựng lại và nối tiếp.
**Thắng (thử thách):** rung hết chuông, không vỡ bình hoa. **Sao:** càng ít quân càng nhiều sao.

- [x] Vật lý riêng, bước cố định 1/120 giây (`domino.ts`): quân này nghiêng chạm quân kia thì truyền đà; đứng nghiêng quá thì không đổ
- [x] Bút vẽ không bao giờ bẻ gắt hơn mức đổ được: vẽ kiểu gì cũng đổ tới quân cuối
- [x] Nối dài từ quân cuối, rẽ nhánh từ giữa hàng; bóng lăn qua vũng nước, tự lái nhẹ về quân gần hướng lăn
- [x] 15 thử thách, mỗi thử thách kèm một lời giải (`way`) dùng cho gợi ý, máy làm mẫu và kiểm thử (phải được 3 sao)
- [x] Thử thách hôm nay (`domino-daily.ts`): máy bày, tự tìm đường, tự đẩy thử; bài nào máy không giải được hoặc quá thẳng thì bỏ
- [x] Tranh domino (`domino-art.ts`): gõ tới 10 chữ có dấu, hoặc 5 hình sẵn, chạm một cái dựng cả mảng. Hàng trên cùng đứng chéo 45° nên một cú đẩy chạy dọc hàng và kéo đổ từng cột. Đặt hết hoặc không đặt gì, tối đa 400 quân (NGUYỄN = 374)
- [x] Giấu hình: mặt trước quân màu trắng, đổ xuống mới lộ; bản đồ nhỏ và link quà không tiết lộ
- [x] Nhạc: mỗi quân đổ là một nốt, các bài đều đã hết hạn bản quyền
- [x] Xếp tự do tới 400 quân, lưu trên máy, gửi bằng link (6 ký tự mỗi quân)
- [x] Tới 6 người cùng rải trong một phòng, mỗi người một màu: sàn của chủ phòng là sàn thật, mỗi giây so mã kiểm tra để bù tin bị mất, ai đẩy thì hàng đổ trên mọi máy

## Pháo Hoa Quanh Phòng (`phao-hoa`)
**Một câu:** chạm là pháo hoa nổ ngay trong phòng, lời chúc của bạn nở thành chữ trên trời.

Không có thắng thua: đồ chơi để quay video và gửi cho nhau.

- [x] 11 loại pháo (hoa mai, ngôi sao, mặt cười, cá chép, cầu vồng vẽ bằng một nét, luôn quay về người xem); chạm lên trời thì nổ ở đó, chạm xuống sàn thì bay lên từ đó, giữ ngón tay thì bắn liên tục
- [x] Màn trình diễn khoảng 40 giây (`showOf`), đặt trước mặt người xem, lời chúc nổ lần lượt từng nhóm chữ
- [x] Đếm ngược 10…1 bằng số trên trời rồi nổ cả loạt, sau đó tới lời chúc. Hẹn được lúc 0 giờ theo đồng hồ của máy: số 10 bay lên 11,05 giây trước nửa đêm để đúng 0 giờ thì nổ
- [x] Gửi màn bằng link (`?loi=`), lời chúc sửa được ngay trong game
- [x] Mỗi tia lửa bay theo công thức trên chip đồ hoạ: mỗi lần nổ chỉ ghi một lần, máy yếu vẫn mượt
- [x] Nhiều người cùng bắn trong một phòng (`fireworks-room.ts`): máy nào bắn thì báo cho cả phòng, cỡ pháo theo chủ phòng
