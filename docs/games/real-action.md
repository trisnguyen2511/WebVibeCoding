# Real Action

Slug: `real-action` · Code: `lib/games/real-action/`, `components/games/real-action/`, `app/tools/games/real-action/`

## In your words
> Trong feature game tôi muốn tạo mục game real action, đây là clip ý tưởng game từ nintendo switch, tôi muốn làm ra những game như
> clip, TV connect vào phòng, người chơi cầm điện thoại như chiếc điều khiển dùng cảm biến, hoặc... để lấy hành động bên ngoài để chơi

**Clip 1** (14 giây, "No skill required, just fast hands"): TV chia đôi, mỗi người một hình nộm. Đếm 3-2-1, hai người xoay tay thật nhanh để
quấn giấy từ hộp vào tay hình nộm. Hết giờ, thước đo độ dày cuộn giấy (28.7 mm và 30.0 mm), hạng nhất nhảy múa. Trước mỗi lượt có
hình dạy tư thế cầm, làm đúng thì hiện dấu ✓.

**Clip 2** (56 giây, Dr Kawashima "Birdwatching"): "Có bao nhiêu con chim?". Một nút +1, một nút Xong. Chim nhiều dần, nhỏ dần, có táo đỏ
và chim khác màu để đánh lừa. TV đếm lại từng con cho mọi người xem. Ai nhanh hơn thắng, sai bị cộng 6 giây.

Chọn sau khi đọc bản này: làm trước "2 game trong clip"; lên TV bằng "Trình duyệt trong TV".

> Trên TV có 2 bản bản máy nhẹ bản máy mạnh nha nếu bản máy mạnh kiểu như laptop có thể xử lý đồ hoạ tốt, rồi tôi sẽ tự cắm hdmi

> Tôi dùng điện thoại làm TV, tôi muốn điện thoại cũng xài được, khi tôi connect thì tôi thấy trên màn hình TV(điện thoại) có nhân vật
> nhưng điện thoại chơi game cứ hiển thị là Chưa thấy TV

"Ổn rồi đó, lene prod đi, cập nhật game liên tục cho tôi đến 12 giờ trưa nay / Ưu tiên thêm cải thiện UIUX hợp lý, tính năng / Trước hết cho người dùng chọn nhân vật / Xong thì thêm game hoặc feature mới / Có thể tham khảo nintendo switch game tương tự để làm nha"

"Đưa tôi gợi ý promot để cập nhật giao diện game đi, tôi muốn cải thiện giao diện đồ hoạ game"

"Đưa tôi mẫu demo sau khi apply hết đồ hoạ thử đi"

"Làm thêm phiên bản chikawa cho tôi đi cho tôi xem demo thử" (kèm một ảnh sticker; làm bộ nhân vật riêng cùng không khí, không vẽ lại Chiikawa)

"Nét vẽ mochi thì vẽ thử theo kiểu crayon đi"

"Mình muốn độ hoàn cao sửa lại đi, cảm giác như có lớp phủ ở trên xấu quá" (về bản crayon: hạt sáp phải nằm trong từng hình, không phủ lên cả khung)

"Cập nhật tất cả thành bản mochi luôn đi xoá hết bản cũ đi" / "Lưu ý là tất cả trong game trong real action nha"

"Cập nhật lại nét vẽ giống thế này cho tôi đưa tôi lại demo" (kèm hai hình chanh dây và cà rốt: sáp dày, viền cùng màu, tô chéo hở giấy, nền giấy trắng chấm bi) / "Thử cho màu sắc tương phản cao hơn thử đi" / "Nét tô màu kiểu giả và "sắt" quá thử làm cho mềm hơn cho tôi" (không vẽ vệt trắng nhọn, thẳng; lớp sáp phải cong, mép mờ, chỗ đậm chỗ nhạt) / "Hiện tôi thấy kiểu tô nét trừ trên phải quyệt xuống tôi muốn quệt theo trái kiểu đan xen X với nhau ấy, cập nhật thử cho tôi xem demo" (hai lớp sáp chéo nhau, chỗ giao đậm hơn) / "Ok cập nhật lại bản vẽ giống bản demo gần nhất đi" (đã duyệt nét này)

"Real action hãy caie thiện và cập nhật thêm game cho tôi, cải thiện cho đến 18h ngày hôm nay / Game nhảy dây tôi không nhảy được bị lỗi gì rồi đó"

"Cải thiện game real action liên tục đi / Làm đến 15h chiueef nay"

"Game real action / Hãy cải thiện liên tục cho tôi / Làm liên tục cho đến 1h sáng mai"

"Làm thêm những game chơi đồng đội đi"

## Pitch
TV là sân khấu, điện thoại là tay cầm: cả nhà đứng dậy, vung tay thật và cười nhau.

## Controls
- **TV / laptop**: gõ địa chỉ web rồi `/tv`, chọn bản, hiện mã QR và mã phòng. Sau đó không cần chạm vào TV nữa.
  - Cả hai bản cùng một hình Mochi vẽ sáp màu, chỉ khác độ nét:
  - **Máy nhẹ**: cho trình duyệt có sẵn trong TV, TV box, điện thoại. Rộng tối đa 1600 điểm, nét vẽ đứng yên.
  - **Máy mạnh**: cho laptop cắm HDMI. Rộng tới 2560 điểm, nét sáp rung nhẹ, nhiều pháo giấy hơn.
- **Điện thoại (390px)**: quét QR, nhập tên, cho phép cảm biến một lần. Người vào đầu tiên chọn game và bấm bắt đầu.
- Trong lúc chơi, điện thoại chỉ có nút thật to, không cần nhìn xuống. Rung khi đếm ngược, khi đúng, khi hết giờ.
- Máy không có cảm biến (hoặc không cho phép): vuốt vòng tròn trên màn hình thay cho xoay tay.

## Core loop
1. TV dạy động tác bằng hình, từng người làm thử, đúng thì hiện ✓.
2. 3-2-1, chơi 10–60 giây.
3. TV công bố kết quả chậm rãi (đo giấy, đếm chim), xếp hạng, cộng điểm cả buổi.
4. Chơi lại hoặc đổi game, không phải quét lại QR.

## Goal & fail state
Mỗi lượt có hạng 1–4. Không ai bị loại giữa chừng. Chơi một mình thì đấu với kỷ lục của chính mình.

## MVP features
- [x] Phòng: TV + 1–4 điện thoại, QR, tự nối lại khi rớt mạng hoặc tắt màn hình
- [x] Tay cầm: đọc cảm biến, nhận ra động tác ngay trên điện thoại, chỉ gửi kết quả (số vòng, số lần bấm) lên TV
- [x] Bước thử động tác có dấu ✓ trước mỗi game
- [x] Game **Quấn Giấy** (clip 1)
- [x] Game **Đếm Chim** (clip 2)
- [x] Bảng điểm cả buổi
- [x] Hai bản hình trên TV: máy nhẹ và máy mạnh

After the MVP:

- [x] Chọn nhân vật: 8 con, không ai trùng ai, đổi được ở phòng chờ và bảng điểm
- [x] Đèn Xanh Đèn Đỏ: chạy tại chỗ khi đèn xanh, đứng im khi đèn đỏ; bị bắt thì lùi 8 bước. Điện thoại tự xét theo đồng hồ của nó, đèn tính từ cùng một `seed` nên mạng chậm không làm ai oan
- [x] Đập Niêu: niêu hiện ra thì vung tay đập, tổ ong thì nhịn; 5 hiệp, cộng thời gian phản xạ. Đập sớm hoặc trúng ong tính 2,6 giây, không đập tính 2 giây, nên đoán bừa luôn thiệt hơn
- [x] Toàn bộ hình là Mochi vẽ sáp màu: TV, điện thoại, trang giới thiệu. Hình 2D và 3D cũ đã xoá (xem lại trong git trước bản 1.138.0)
- [x] Bạn máy (`bots.ts`): tối đa 3, TV tự chơi, sức tự chỉnh theo người chơi (`trained`). Nhường chỗ khi có người vào, không giữ kỷ lục
- [x] Giải đấu: bốc thăm 4 game (`CUP_GAMES`), ưu tiên game chưa chơi, điểm riêng (`Player.cup`), tự sang game sau 14 giây, trao cúp ở cuối. Một mình thì có 2 bạn máy
- [x] Giải dài 7 game (`LONG_CUP_GAMES`); `drawCup` không xếp hai game Mạnh tay liền nhau khi còn game khác để xen vào.
- [x] Đã thử động tác của game nào thì cả buổi không phải thử lại (`Player.knows`), trừ khi có người mới
- [x] Đập Niêu học lực tay ở bước thử (`Flick.learn`): trẻ em vung nhẹ vẫn nhận, người lớn vung mạnh không bị nhận nhầm
- [x] Câu Cá (`fishing.ts`): cá cắn thì máy rung, giật cần trong lúc phao chìm, rồi xoay tay kéo cá lên. Đủ 3, 4 hoặc 5 con trước thì thắng. Mọi người gặp cùng một dãy cá (cùng `seed`), điện thoại tự xét
- [x] Rót Trà (`tea.ts`): điện thoại là bình trà, nghiêng máy để rót, nghiêng nhiều chảy nhanh, dựng thẳng 1 giây là xong ly. Lệch vạch ít ml nhất thì thắng, tràn bị cộng 60 ml. Cỡ khó có khăn che ly
- [x] Kéo Co (`rope.ts`): hai đội, giật tay đúng nhịp "hò… dô!" mới kéo được dây, lắc loạn không ăn thua. Hơn 3 cú chuẩn mỗi đầu người thì thắng, 45 giây chưa xong thì bên đang hơn thắng. Đội đổi sau mỗi ván, 3 người thì một mình chống hai, chơi một mình thì TV thêm một bạn máy
- [x] Người chọn game giữ nút một giây để dừng ván đang chơi; phòng chờ lắc máy hay chạm thì nhân vật nhảy trên TV (`hops`)
- [x] Nhạc nền tự soạn (`music.ts`): im lúc đèn đỏ, ở Đập Niêu và Kéo Co; tắt nhạc riêng với tắt tiếng
- [x] Hứng Quả (`fruit.ts`): nghiêng máy trái phải (`Roll`), rổ chạy theo, 38 giây quả rơi giống nhau cho mọi người. Rớt ít nhất thì thắng, hứng sâu tính 3 quả. iPhone tính chiều trọng lực ngược lại nên đảo dấu
- [x] Tải lại trang giữa trận: điện thoại báo `step` rỗng, TV gửi `Seat.turns`, `Pad` chơi tiếp từ đó; lực vung nhớ theo từng game trong `sessionStorage`
- [x] Bưng Phở (`tray.ts`): máy nằm phẳng (`Flat`, góc so với mặt phẳng ngang, lọc 0,3 giây để bước chân không làm rung), đếm bước như Đèn Xanh Đèn Đỏ. Nghiêng quá 27/22/17° là đổ, đứng yên ít nhất 1,2 giây chờ tô khác. Ngưỡng này chưa thử trên máy thật
- [x] Mochi Bảo (`orders.ts`): lệnh trái, phải, phẳng, vung trong 36 giây; không có chữ "Mochi bảo" là bẫy. Điểm là tổng thời gian phản xạ, chậm hoặc bị lừa cộng 3 giây. Hai lệnh đầu luôn thật, không quá 4 lệnh thật liên tiếp, không 3 bẫy liên tiếp. Người ra lệnh là con vật không ai chọn
- [x] Mochi Bảo đọc lệnh bằng giọng của máy (`voice.ts`, Web Speech): chỉ khi có giọng tiếng Việt, tắt theo nút "Tắt tiếng"
- [x] Nhảy Dây (`skip.ts`): cú nhảy là một cú đạp (đẩy máy lên ít nhất 0,55 m/s, đỉnh 13,5 m/s²) rồi máy nhẹ hẫng (dưới 6 m/s²) trong 190 ms; lúc rời đất là lúc hết đạp. Được sớm 360 ms tới trễ 150 ms (nút bấm: 110 ms). Hai dấu hiệu cách nhau dưới 500 ms là một cú nhảy, cú sau thay cú trước nếu dây chưa qua. Từ 5 lần trong một giây là lắc máy, không tính. Lúc chơi luôn có nút NHẢY!. Điểm là số lần vấp. Đã mô phỏng tay cầm cứng tới mềm, chưa thử trên máy thật
- [x] Đi Dây (`balance.ts`): sợi dây 20/28/36 m; người trên dây càng nghiêng càng đổ nhanh, gió (giống nhau cho mọi người) đẩy thêm; nghiêng máy về bên kia để giữ. Đổ hết là trượt chân, treo 1,7 giây rồi đi tiếp. Đi thẳng thì nhanh hơn. Ai qua trước thắng. Không có cảm biến: giữ nút Trái/Phải.
- [x] Bơm Bóng (`pump.ts`): 3/4/5 quả; mỗi cái lắc thêm 2,6 cm; mỗi quả nổ ở một cỡ khác nhau và run lên trước đó; ngừng tay 2,2 giây (hoặc bấm nút) là buộc. Điểm là số cm còn thiếu, nổ tính 60 cm. Một cỡ cố định luôn thua người biết nhìn bóng run.
- [x] Chuyền Bom (`bomb.ts`): 4/5/6 quả, mỗi quả cháy 8–15 giây; TV giữ quả bom vì mọi người phải thấy nó ở cùng một chỗ. Lắc 6/9/12 cái là văng sang người khác, từ ba người trở lên thì không bị ném trả ngay. Không nổ giữa không trung. Một mình thì có hai bạn máy vào chơi cùng. Ai dính ít nhất thắng.
- [x] Gõ Trống (`drum.ts`): bánh bao lăn theo điệu nhạc riêng của mình, chạm vòng tròn thì vung một cái (chuẩn: sớm 105 ms, muộn 150 ms), ổ bánh mì dài thì lắc liên tục. Hai cái gõ luôn cách nhau ít nhất hai bước (560 ms trở lên). Gõ bừa bị trừ điểm; tay đưa lên lại sau cú đánh thì không tính. Điểm là phần trăm đúng.
- [x] Nhớ Điệu (`dance.ts`): Mochi múa 3 đến 7 động tác (trái, phải, phẳng, vung), mỗi động tác một nốt nhạc, rồi mọi người làm lại từ trí nhớ; mỗi lượt dài thêm một. Sai cộng 2,5 giây; động tác chỉ lướt qua trên đường đi (dưới 420 ms) thì không tính sai. Nhân vật trên TV không múa theo để khỏi lộ bài. Sau cú vung, 350 ms không xét nghiêng vì tay đang giật về; nằm phẳng dùng bộ lọc nhanh (`Flat(0.15)`) chung với Mochi Bảo.
- [x] Ném Vòng (`ring.ts`): vịt bơi ngang hồ từ hai phía, giống nhau cho mọi người; mỗi con mỗi người quàng được một lần. Vòng bay 520 ms nên phải đón đầu; 850 ms mới có vòng mới. Hướng ngắm là độ nghiêng ngay trước cú vung (`Aim`, trung vị của 420–130 ms trước), vì vung tay làm độ nghiêng sai hẳn. Ngón tay: chạm chỗ nào trên thanh thì ném tới chỗ đó.
- [x] Húc Văng (`sumo.ts`): sân tròn trên mây, mỗi người đứng trên một quả bóng; nghiêng trái phải (`Roll`) và tới lui (`Pitch`, so với lúc bắt đầu) để lăn. TV giữ toàn bộ vật lý như Chuyền Bom (`Arena`, bước 10 ms). Văng thì 1,5 giây sau quay lại, được che 1,6 giây. Ai chạm trong 2,5 giây trước đó được tính "húc". Xếp theo số lần văng, rồi số lần húc văng người khác. Bé nặng hơn 1,7 lần. Một mình thì có 2 bạn máy.
- [x] Ru Ngủ (`lull.ts`): đung đưa máy để giữ kim trong vùng xanh, vùng xanh trượt giữa ru nhẹ, đều và mạnh. Điện thoại tự đo nhịp tay (`Rocking`: trung bình độ nhanh của cú nghiêng, tay run không tính). Mạnh quá là bé khóc, tụt giấc ngủ. Không rung máy lúc đang ru vì rung làm lệch cảm biến.
- [x] Chèo Thuyền (`raft.ts`): game đồng đội đầu tiên. Cả nhà chung một thuyền, thuyền đi theo độ nghiêng trung bình của mọi máy; nhặt hoa sen, né đá (đụng đá bằng hụt 3 bông). TV giữ vật lý (`Raft`, bước 10 ms). Cả đội cùng một kết quả 1 đến 3 sao, mỗi người được từng ấy điểm; không vào Giải đấu (`TOGETHER` trong `games.ts`).
- [x] Bốn game đồng đội, chung một khung (`crew.ts`): điện thoại chỉ gửi độ nghiêng và lúc vung tay gần nhất (`turns` là giây tính từ lúc bắt đầu, không phải số đếm), TV quyết định tất cả, chờ tin tới muộn tối đa 420 ms. Kết quả chung 1 đến 3 sao như Chèo Thuyền.
  - Đá Bóng (`soccer.ts`, hai đội): sân nhìn từ trên xuống, nghiêng máy để chạy, chạy vào bóng là sút, chạy nhanh thì sút mạnh. Đội trái sút sang phải. Chạm 3 bàn thì thắng, tối đa 100 giây. Một chọi hai thì người lẻ chạy nhanh hơn một chút. Góc sân bo tròn và bóng kẹt 6 giây thì về giữa sân.
  - Sổ sao đồng đội (`Show.book`, lưu cùng kỷ lục trên TV): giữ số sao cao nhất của từng game chung theo từng cỡ, tối đa 9 sao một game. Điện thoại hiện tổng ở mục Chơi đồng đội, trên từng game và sau mỗi ván có thêm sao. Cả đội không làm gì thì không được ghi.
  - Tâng Bóng (`keep.ts`): bóng bay rơi xuống đầu ai thì người đó vung tay tâng cho bạn khác. Vung sớm thì mỏi tay nửa giây, vẫy liên tục không bao giờ trúng. Cỡ 3 có hai bóng.
  - Đánh Quái (`beast.ts`): cả nhà đập cùng lúc (lệch dưới 240 ms) đau gấp đôi; quái phun kẹo thì nghiêng né, dính thì choáng, cú đập sau không tính. Máu tính theo tỉ lệ người đánh trúng nên mấy người cũng khó như nhau.
  - Tâm Đầu Ý Hợp (`mind.ts`): mỗi câu bốn món ở bốn phía, mọi người lặng lẽ nghiêng máy (hoặc chạm thẻ) về món nghĩ là cả nhà sẽ chọn. Trùng hết được 2 tim; lệch thì chọn lại giữa những món vừa được chọn, trùng được 1 tim. Điện thoại không bao giờ biết người khác đang chọn gì. Chơi một mình thì có bạn Mochi chơi cùng, nó liếc về món nó muốn.
  - Bút Chung (`sketch.ts`): một cây bút chung, một nửa nhà chỉ lái trái phải, nửa kia chỉ lái lên xuống (chơi một mình thì lái cả hai chiều), đi hết các chấm là xong một bức rồi đổi vai. Nét gần hình mẫu được nhiều tim hơn; giấy hút nhẹ bút về phía nét mẫu.
  - Ban Nhạc Mochi (`band.ts`): hai bài dân gian/cổ điển không còn bản quyền, nốt chia đều cho mọi người (không ai bị hai nốt sát nhau), nốt dài là của cả nhà, nốt không ai kịp thì TV chơi. Vung bừa bị trừ điểm; TV trễ đều thì tự bù
  - Bắt Ma (`ghosts.ts`): gác mái tối, mỗi người một đèn pin, hướng nghiêng = chỗ rọi. Hai đèn chụm vào một con bắt nhanh gấp ba, ma bự một đèn không đủ. Mức khó có dơi ngủ: rọi lâu thì nó bay lên, đèn tắt hết 1,6 giây. Một mình thì không có ma bự
  - Mê Cung Tối (`maze.ts`): TV chỉ sáng quanh ngọn đèn, bản đồ (cửa ra, hố) chỉ có trên điện thoại đồng đội. Một người cầm đèn nghiêng máy đi, người khác chỉ đường; qua mỗi mê cung đèn chuyển tay. Một mình: nhìn bản đồ 2,8 giây rồi tắt đèn
  - Bóng Chuyền Bãi Biển (`volley.ts`): hai đội, mỗi bên hai chạm, người này đỡ người kia đập; canh chuẩn cả hai thì bóng đi nhanh. Đánh qua lại càng lâu khoảng canh càng hẹp để ván nào cũng có điểm
  - Diễn Đi, Đoán Nào (`mime.ts`, từ trong `words.ts`): điện thoại hiện từ cho người diễn, người khác chọn 1 trong 4 từ. Đoán sai cả nhóm thì mất thêm thời gian nên bấm bừa không lợi; một mình thì Mochi tả trên TV. Không cần cảm biến
  - Phi Thuyền Hô Hào (`ship.ts`): việc của mỗi người hiện trên điện thoại của người khác (`CrewSays.orders`), phải hô cho nhau. Làm nhầm là kẹt cần một lúc nên thử bừa không được gì; một mình thì việc hiện trên TV
  - Kéo Cưa Lừa Xẻ (`saw.ts`): hai bên thay phiên giật tay theo nhịp bài đồng dao, càng lúc càng nhanh; kéo trật là kẹt cưa. Một mình thì Mochi ngồi đầu kia
  - Nghiêng Mâm (`platter.ts`): mâm nghiêng theo trung bình mọi người, lăn bi ăn kẹo, tránh lỗ; cấp khó lỗ chạy, rồi mâm không vành
  - Xếp Bánh (`tower.ts`): lần lượt thả bánh, lệch bị cắt bớt, thẳng tắp hai lần liền thì to lại. TV tự học xem từng người hay thả trễ bao nhiêu (`Lag`) để bù độ trễ của màn hình.
  - Đua Thuyền Rồng (`dragon.ts`): hai đội (`SIDED`, chia như Kéo Co). Đồng đội vung cùng lúc (lệch dưới 190 ms) thuyền mới lướt; ngồi một mình thì phải đều như đồng hồ; vung loạn không nhanh hơn. Có trong Giải đấu.
- [x] Hành trình đồng đội: một Giải đấu không ai thua (`Show.cup.trip`): chơi liền các game chung theo thứ tự bốc thăm, cộng sao của cả đội, hết thì cả đội có danh hiệu (`tripTitle`) và giấy khen. Đi một mình được, không thêm bạn máy.
- [x] Nút "Chơi đồng đội" trong danh sách game: lọc 6 game chơi chung hoặc chia 2 đội.
- [x] Điện thoại của người chọn: nhân vật, chế độ bé, bạn máy, nhường quyền gom thành một hàng nút (`Setup`), danh sách game thấy ngay.
- [x] Ai không được chọn game thì "Xin chơi game": TV ghi dưới tên, người chọn thấy nút vàng bấm là chơi luôn. Người chọn có thể nhường quyền chọn (`like`, `lead` trong `wire.ts`).
- [x] Màn kết quả có "Game khác bất kỳ": sang thẳng một game tối nay chưa chơi, cùng cỡ.
- [x] Lắc và chạy (`Stride`): mỗi lượt đi hoặc về là một cái, tối đa 6 cái mỗi giây; cái tới sớm được dồn sang sau chứ không bị bỏ, nên nhanh hơn không bao giờ được ít hơn.
- [x] Danh sách game chia loại (Mạnh tay, Khéo tay, Nhanh mắt), game mới có nhãn "Mới", "Chọn đại" ưu tiên game tối nay chưa chơi.
- [x] "Thử tay cầm" (`feel.tsx`) ở phòng chờ: điện thoại hiện đúng những gì nó cảm nhận; đổi lại từ ngón tay sang cảm biến cũng ở đây
- [x] Giải đấu chia 2 đội (`teamsOf`, `Show.cup.teams`): đủ 4 người, thiếu thì thêm bạn máy; bé và bạn máy chia đều. Điểm đội là tổng điểm từng người, Kéo Co đứng theo đội. Ván cuối của mọi giải nhân đôi điểm (`Show.double`)
- [x] Giấy khen (`award.tsx`): hết Giải đấu, mỗi điện thoại tự vẽ một ảnh 1080×1350 để gửi hoặc lưu, không gửi lên đâu cả
- [x] `gesture.tsx`: hình điện thoại cử động lúc thử; `titlesOf`: danh hiệu sau Giải đấu; nút "Chọn đại một game" (cỡ vừa, không trùng game vừa chơi)
- [x] Chế độ bé (`kid.ts`): bật theo từng điện thoại, chỉ đổi lúc không có ván. Điện thoại nới cho rổ, cá, nhịp, khay, bước; TV nới cho giờ đập, ml, số chim. Không lập kỷ lục
- [x] `tips.ts`: phòng chờ trên TV đổi dòng mỗi 7 giây, mẹo xen kẽ kỷ lục; màn hình thấp hơn 600px thì ẩn

## Out of scope / later phases
- Dùng camera điện thoại đọc cả người, chơi khác nhà, hơn 4 người

## Avoid
- Mochi là bộ nhân vật tự nghĩ ra: không vẽ lại Chiikawa hay nhân vật có bản quyền nào
- Không lấy hình, nhân vật, âm thanh của Nintendo: chỉ dùng luật chơi, tự vẽ lại toàn bộ

## Build order
1. Nhận động tác xoay tay cho đúng và công bằng giữa các máy (khó nhất, chưa ai kiểm chứng)
2. Phòng và tay cầm
3. Quấn Giấy
4. Đếm Chim, bảng điểm

## How it fits together
| Phần | Ở đâu |
|---|---|
| Đếm vòng xoay từ cảm biến, vuốt tròn thay thế | `lib/games/real-action/spin.ts`, `motion.ts` |
| Luật, điểm, các bước của một ván (chạy trên TV) | `show.ts`, `games.ts`, `birds.ts`, `pace.ts` |
| Phòng: TV làm chủ, tin nhắn lặp lại toàn bộ trạng thái nên mất tin không sao | `room.ts`, `wire.ts`, trên `lib/games/p2p.ts` |
| Luật riêng từng game, dùng chung cho TV và điện thoại | `lights.ts`, `pots.ts`, `fishing.ts`, `tea.ts`, `rope.ts`, `fruit.ts`, `tray.ts`, `keep.ts`, `beast.ts`, `tower.ts`, `dragon.ts` |
| Bạn máy | `bots.ts` |
| Tay cầm trên điện thoại | `pad.ts`, `components/games/real-action/phone.tsx` |
| Hình: bố cục và góc máy, chữ | `look.ts`, `hud.ts`, `fonts.ts` |
| Bút sáp, 8 Mochi, đồ vật, sân khấu | `mochi/crayon.ts`, `friends.ts`, `things.ts`, `stage.ts`, `crew.ts` (game đồng đội) |

TV cũ: trình duyệt Chrome 79, không có WebRTC, vẫn phải chạy được bản nhẹ. Vì vậy `next.config.js` dịch lại thư viện Supabase, còn
`p2p.ts` đi thẳng đường vòng qua Supabase khi máy không có WebRTC. Trong phần 2D đừng dùng CSS mới (`gap` của flex, `inset`, `dvh`).

Hình sáp màu phải nhẹ: cái gì chuyển động thì vẽ một lần cho mỗi dáng rồi chỉ dán lại (`baked`, `spot`), phông nền vẽ một lần (`still`).
Chất sáp là các tấm độ dày tính sẵn từ nhiễu kéo dài (`rubbed` cho chiều / và \\, `grain` cho viền, trong `crayon.ts`), nhuộm theo màu một lần rồi dùng lại. Nền là giấy trắng chấm bi (`sky`, `PAGE`/`DOTS`). Màu đi qua `vivid`, viền qua `deep`.
Hạt sáp nằm trong từng hình; đừng phủ một lớp hạt lên cả khung, người dùng đã chê là xấu.

Điện thoại cũng làm TV được, dọc hay ngang (`isTall` trong `look.ts`). Hai điện thoại thường không nối thẳng với nhau được: sau 5 giây
thì đi đường vòng qua Supabase. Tay cầm chỉ cúp máy khi đường đã thông mà TV im 6 giây, đừng tính từ lúc bắt đầu gọi.
Phòng sống lâu hơn bản hình: đổi máy nhẹ/máy mạnh không được mở lại phòng, vì Supabase trả lại đúng kênh đang đóng.

## How to test
- `npx jest __tests__/games-real-action`
- `npm run build && npx next start -p 3100`, rồi `MODE=nhe npm run e2e:real-action` và `MODE=manh npm run e2e:real-action`

## Answered
- Lắc bừa có ăn gian được không? Trong mô phỏng thì không: chỉ chuyển động đủ tròn mới được tính vòng.
- Trình duyệt trong TV có mượt không? Chrome 79 không GPU trên máy tính: khoảng 55–60 hình/giây. Chưa thử trên TV thật.

## Open questions
- Xoay tay thật có đếm đúng vòng trên cả iPhone lẫn Android không? Mới thử bằng cảm biến giả lập.
- Xếp Bánh, Đánh Quái: trên TV thật (trễ hình 50 đến 150 ms) canh có công bằng không? `Lag` mới thử bằng mô phỏng.
- Đập Niêu: ngưỡng vung tay (`SWING` trong `stride.ts`) có hợp với tay trẻ em và với nhiều loại điện thoại không?
