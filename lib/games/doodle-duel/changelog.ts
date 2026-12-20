// "Có gì mới" — release notes shown on the lobby, newest first.
// Add a new entry at the TOP every time a feature ships to staging.

export interface ReleaseNote {
  /** Increasing integer — the lobby remembers the last one you saw. */
  version: number
  date: string
  title: string
  emoji: string
  items: string[]
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: 113,
    date: '2026-12-20',
    title: '🍎 Sửa lỗi iPhone không hiện hình mẫu trên thẻ',
    emoji: '🍎',
    items: [
      'Trên iPhone, một số thẻ (vd. Gương Thần, Quạt Mo, Mèo Thần Tài) không hiện hình mẫu để vẽ. Nguyên nhân: hiệu ứng phát sáng dùng bộ lọc SVG, và Safari ẩn luôn hình khi thẻ được chia lại món mới ở cùng ô. Giờ hiệu ứng phát sáng được vẽ bằng nét mờ bên dưới, không dùng bộ lọc nữa — hiện đủ trên mọi máy.',
      'Hình gợi ý "vẽ thế nào" giữa màn hình cũng được sửa tương tự.',
    ],
  },
  {
    version: 112,
    date: '2026-12-20',
    title: '🔭 Tự tìm ống góc rộng 0.6x trên Android',
    emoji: '🔭',
    items: [
      'Sửa lỗi máy Android có ống 0.6x (vd. Redmi K70) vẫn báo "không hỗ trợ": trình duyệt Android không ghi tên ống ("camera2 2, facing back"), nên game giờ tự mở thử từng ống, bỏ qua ống macro / đo độ sâu và chọn ống góc rộng. Lần sau nhớ luôn, không phải dò lại.',
      'Kiểm tra camera có thêm danh sách "Thử từng ống của máy": bấm từng ống để xem ngay khung hình, chọn ống thấy rộng nhất. Ống bạn chọn sẽ được nhớ làm ống góc rộng.',
      'Nếu trình duyệt thật sự chỉ cho dùng ống chính, game nói rõ điều đó thay vì chỉ báo "không hỗ trợ".',
    ],
  },
  {
    version: 111,
    date: '2026-12-20',
    title: '📷 Dùng trọn khung hình camera + ô theo dõi tay',
    emoji: '📷',
    items: [
      'Camera không còn bị cắt (crop) gần nữa: game xin khung hình 4:3 đúng hình dạng cảm biến thay vì 16:9 / 60 khung hình (vốn cắt mất mép ảnh), nên thấy được tay ở rộng hơn hẳn.',
      'Ống 0.5x: sửa lỗi bị gần hơn ống thường. Game giờ tự thu phóng ra mức rộng nhất mà máy cho phép.',
      'Trong trận, toàn bộ khung hình camera được trải ra hết màn hình: chỗ nào camera còn thấy tay thì bàn tay vẽ trên màn hình vẫn nằm trong màn hình, không trôi ra ngoài.',
      'Ô theo dõi tay ở góc trên bên phải: ô vuông là khung camera, chấm là lòng bàn tay của bạn. Chấm ở giữa = tay ở giữa, tay lệch trái thì chấm lệch trái. Chấm xanh = chuẩn, vàng = đã chạm mép màn hình, đỏ = sắp ra khỏi camera, "?" = mất dấu tay.',
      'Kiểm tra camera hiện toàn bộ khung hình (không cắt), kèm kích thước khung hình và khung nét đứt cho biết phần nào ứng với màn hình trận.',
    ],
  },
  {
    version: 110,
    date: '2026-12-20',
    title: '✊ Cầm đồ như thật',
    emoji: '✊',
    items: [
      'Món đồ không còn "dính" vào tay nữa: các ngón tay tự khép lại ôm lấy món đồ, và món đồ xoay theo cổ tay.',
      'Mỗi món có cách cầm riêng: bóng nằm gọn trong lòng bàn tay, búa / gậy kẹo / súng nắm ở cán, phi tiêu kẹp giữa hai ngón, đồ ăn đặt trong lòng bàn tay; Chảo, Ô và Quạt Mo nắm ở cán hoặc thân.',
      'Khiên giờ được nắm bằng tay cầm phía sau: viền và tay cầm đặc, phần giữa trong suốt để bạn vẫn thấy đối thủ.',
      'Khi đang vẽ ngón tay duỗi ra như cũ; chuyển qua lại mượt trong khoảng 0,15 giây. Lối chơi và cân bằng không đổi.',
    ],
  },
  {
    version: 109,
    date: '2026-12-20',
    title: '⚖️ Thường: bot không chờ khiên nữa',
    emoji: '⚖️',
    items: [
      'Mức Thường là mức để tập: bot Thường không còn giữ đòn chờ khiên bạn tắt (chỉ Khó và Ác Mộng làm). Giơ khiên đúng lúc ở Thường dễ được đền đáp hơn.',
    ],
  },
  {
    version: 108,
    date: '2026-12-20',
    title: '⏳ Báo khi bot giữ đòn chờ khiên bạn tắt',
    emoji: '⏳',
    items: [
      'Khi bot quyết định giữ đòn chờ khiên của bạn hết giờ, góc màn hiện "⏳ … giữ đòn, chờ khiên bạn tắt — chuẩn bị né!" — đúng lúc để bấm nút né hoặc vẽ khiên mới.',
    ],
  },
  {
    version: 107,
    date: '2026-12-20',
    title: '☝️ Cam AR: đầu ngón tay vẽ nằm đúng trên nét',
    emoji: '☝️',
    items: [
      'Chơi bằng camera: trước đây bàn tay vẽ trên màn hình được thu nhỏ quanh lòng bàn tay nên đầu ngón trỏ nằm hụt khỏi nét vẽ một đoạn. Giờ lúc vẽ, tay thu nhỏ quanh đầu ngón — đầu ngón nằm đúng trên nét; thả bút là tay trượt êm về như cũ.',
    ],
  },
  {
    version: 106,
    date: '2026-12-20',
    title: '👑 Trùm né ít hơn',
    emoji: '👑',
    items: [
      'Từ khi có né, các Trùm (dùng não Khó ở pha sau) né nhiều quá nên khó hơn trước. Giờ Trùm chỉ né bằng một nửa bot cùng mức — độ khó trận Trùm về lại như trước khi có né (mô phỏng: người chơi trung bình thắng Trùm ~5% → ~6%, bot Ác Mộng vs Trùm Ác Mộng ~23% → ~27%).',
    ],
  },
  {
    version: 105,
    date: '2026-12-20',
    title: '💨 Nghiêng người & né sang trái/phải',
    emoji: '💨',
    items: [
      'Hai nút tròn ở mép màn bên tay không vẽ: nút trên né sang PHẢI, nút dưới né sang TRÁI. Bấm là nghiêng người rồi bước ngang ~1 m — vừa né chiêu vừa đổi chỗ. Bật "Tay trái" thì hai nút sang mép phải (trên vẫn là phải, dưới là trái). Máy tính: A/D hoặc ←/→.',
      'Né đúng lúc đối thủ ra đòn là đòn bay trượt — hiện "Né đẹp! 💨". Hồi chiêu 2,8 giây (vòng quanh nút). Đòn đuổi mạnh như Dép Tổ Ong vẫn khó né; né quá sớm thì bot giỏi sẽ ném đón đầu.',
      'Bot cũng biết né (Dễ ít, Ác Mộng nhiều) và nghiêng người trước khi bước để bạn đọc được. Đấu online: né của hai bên đồng bộ, thấy đối thủ nghiêng và lướt ngang trên màn mình.',
      'Camera nghiêng nhẹ theo bước né (giảm còn rất ít nếu bật giảm chuyển động), vẫn nhắm chuẩn và dùng được cùng con quay, màn ngang và phòng "Chỉ cam AR".',
    ],
  },
  {
    version: 104,
    date: '2026-12-20',
    title: '🛡️ Mẹo Đỡ Hoàn Hảo khi giơ khiên',
    emoji: '🛡️',
    items: [
      'Mấy lần đầu giơ khiên sẽ hiện mẹo ngắn: giơ ngay trước khi đòn tới (≤ 0,8 giây) để Đỡ Hoàn Hảo. Làm được 2 lần (hoặc đã xem 5 lần) là mẹo tự tắt.',
    ],
  },
  {
    version: 103,
    date: '2026-12-20',
    title: '✋ Màn ngang: bàn tay không còn trốn sau thẻ bài',
    emoji: '✋',
    items: [
      'Chơi màn ngang ở chế độ Cảm ứng, lúc nghỉ bàn tay giờ nằm ngay trên thanh máu (trước đây lặn hẳn sau hàng thẻ). Màn dọc giữ như cũ.',
    ],
  },
  {
    version: 102,
    date: '2026-12-20',
    title: '📖 Kho đồ ghi rõ món nào hết giờ',
    emoji: '📖',
    items: [
      'Mỗi món trong Kho đồ có thêm dòng "Trên tay": khiên ghi khoảng thời gian (vẽ đẹp thì lâu hơn), súng "tới khi hết đạn", Kính Laser "tới khi hết tia", còn lại "tới khi dùng".',
    ],
  },
  {
    version: 101,
    date: '2026-12-20',
    title: '🤖 Bot biết chờ khiên bạn hết giờ',
    emoji: '🤖',
    items: [
      'Vì giờ chỉ khiên mới hết giờ, bot Thường/Khó/Ác Mộng đôi khi giữ đòn, chờ khiên của bạn tắt rồi mới ném (bot Dễ thì không). Vòng sạc trên tay bot đầy chậm suốt lúc chờ — bạn thấy trước để né hoặc giơ khiên mới.',
      'Khiên của bạn vỡ sớm (hết lượt đỡ) thì bot đang chờ sẽ ra đòn ngay sau đó.',
      'Đã chạy lại mô phỏng 100 trận/mức: đọc thế rồi giơ khiên vẫn lợi hơn chỉ lao vào đánh ở mức Khó (35% so với 26%).',
    ],
  },
  {
    version: 100,
    date: '2026-12-20',
    title: '⏳ Đồ tấn công cầm tới khi dùng — chỉ khiên mới hết giờ',
    emoji: '⏳',
    items: [
      'Món tấn công (ném, cung, búa, vuốt…), đồ ăn và thú triệu hồi không còn tự biến mất sau 9 giây — cầm tới khi bạn dùng, vẽ món khác đè lên hoặc bấm "Bỏ".',
      'Súng hết đạn, Kính Laser hết thời gian bắn tia là hết; thú triệu hồi vẫn ở lại sân trong thời gian của nó.',
      'Chỉ đồ phòng thủ mới có hạn: thanh dưới món đang cầm và dòng "x lần đỡ · 4.2s" cho biết khiên còn bao lâu. Vẽ khiên càng đẹp càng lâu.',
      'Cân bằng: Khiên Sao và Chảo Nam Châm 7 → 6 giây. Giờ có thể giữ đòn chờ khiên đối thủ hết giờ rồi mới ném — và ngược lại, giơ khiên đúng lúc (Đỡ Hoàn Hảo) quan trọng hơn giơ sớm.',
    ],
  },
  {
    version: 99,
    date: '2026-12-20',
    title: '📷 Phòng "Chỉ vẽ bằng cam AR" + xoay để chọn mục tiêu',
    emoji: '📷',
    items: [
      'Đấu online: chủ phòng bật "📷 Chỉ vẽ bằng cam AR" trong mục Luật phòng — cả hai chỉ được vẽ, ném, đỡ bằng tay thật trước camera, chạm/vuốt màn hình không tính. Khách thấy rõ luật trước khi Sẵn sàng.',
      'Ai đang chọn Cảm ứng sẽ được mở camera khi bấm Sẵn sàng; không mở được camera thì có hướng dẫn và chủ phòng được báo để tắt luật. Các nút (tạm dừng, né, Bỏ…) vẫn bấm bình thường.',
      'Khi có nhiều đối thủ: xoay máy để nhắm — đối thủ gần giữa tầm nhìn nhất là mục tiêu, có mũi tên và vòng sáng trên đầu. Không dùng con quay thì chạm tên đối thủ để chọn.',
      'Đánh với một đối thủ vẫn y như cũ. Bản game cũ hơn vẫn vào phòng được (chỉ không dùng được luật mới).',
    ],
  },
  {
    version: 98,
    date: '2026-12-20',
    title: '🛡️ Khiên đáng dùng: Đỡ Hoàn Hảo',
    emoji: '🛡️',
    items: [
      'Đỡ Hoàn Hảo: giơ khiên ngay trước khi đòn tới (trong 0,8 giây) thì không mất lượt khiên, bùa hồi ngay và đòn bay bị bật lại mạnh ×1,5 — có chữ vàng "ĐỠ HOÀN HẢO! ✨", tiếng chuông và rung riêng.',
      'Khiên to hơn ~40% (Khiên Sao, Chảo, Ô…) nên chặn được cả đòn ném hơi lệch.',
      'Đọc thế đối thủ rồi giơ khiên giờ thắng nhiều hơn hẳn ở Khó (40% so với 28% chỉ lao vào đánh); giơ khiên quá sớm thì lợi ít hơn.',
      'Bot cũng biết nhìn bạn vung tay rồi giơ khiên đúng lúc (Khó/Ác Mộng hay làm hơn), và không còn giơ khiên vô ích khi không kịp.',
    ],
  },
  {
    version: 97,
    date: '2026-12-20',
    title: '🔄 Chơi màn ngang — sân đấu rộng, đẹp hơn',
    emoji: '🔄',
    items: [
      'Xoay ngang điện thoại là có góc nhìn toàn cảnh: tầm nhìn ngang 90°, không méo viền, đối thủ to rõ hơn ~1,6 lần so với trước khi cầm ngang.',
      'Xoay giữa trận cũng được: camera, bàn tay, nét vẽ và hướng ném tự khớp lại; con quay (gyro) tự căn thẳng sau khi xoay.',
      'Cam AR cầm ngang: sửa lỗi tay bị tính to gấp ~1,8 lần (tưởng đưa tay quá gần, dễ nhận nhầm thành chụm) — giờ ngang hay dọc đều nhận như nhau.',
      'Vuốt ném có lực như nhau dù dọc hay ngang. Sảnh màn ngang gọn: thanh "Vào trận" một hàng, thanh mục tự ẩn khi cuộn.',
      'Gợi ý nhỏ "Xoay ngang để nhìn rộng hơn" hiện một lần trên điện thoại (bấm ✕ để ẩn hẳn). Không khoá xoay màn hình.',
    ],
  },
  {
    version: 96,
    date: '2026-12-20',
    title: '⚡ Mở nhanh hơn, đánh mượt hơn',
    emoji: '⚡',
    items: [
      'Sảnh tải nhẹ hơn ~1/3 (303 → 203 kB): bảng tin, thống kê, luyện bùa, Leo Tháp và phần đấu online chỉ tải khi bạn mở.',
      'Sửa lỗi rò bộ nhớ: trước đây mỗi lần "Chơi lại" lại giữ thêm một khung 3D cũ, chơi lâu sẽ nặng dần — giờ không còn.',
      'Trong trận giảm gần một nửa việc vẽ lại không cần thiết; máy yếu tự hạ độ phân giải khi giật rồi nâng lại khi mượt.',
    ],
  },
  {
    version: 95,
    date: '2026-12-20',
    title: '✋ Tự chỉnh cỡ bàn tay — mặc định nhỏ gọn hơn',
    emoji: '✋',
    items: [
      'Cài đặt → Điều khiển → "✋ Cỡ bàn tay": kéo từ 60% đến 120%. Mặc định giờ là 80% — tay nhỏ hơn, sân đấu thoáng hơn.',
      'Chỉnh ngay trong trận ở menu ⏸ — đổi là thấy liền, không cần vào lại.',
      'Khi vẽ, đầu ngón trỏ vẫn nằm đúng dưới nét ở mọi cỡ tay; món đồ đang cầm cũng to nhỏ theo tay.',
    ],
  },
  {
    version: 94,
    date: '2026-12-20',
    title: '📱 Xoay nhìn quanh mượt, hết rung + HUD gọn mọi màn hình',
    emoji: '📱',
    items: [
      'Nhìn quanh bằng con quay (gyro): khử rung tay ~85%, camera cập nhật mỗi khung hình nên mượt cả trên màn 120Hz, không còn giật từng nấc.',
      'Đứng yên thì khung hình đứng yên; quay nhanh thì camera theo kịp ngay. Chạm mép góc quay thì dừng êm, "Nhìn thẳng lại" lướt về thay vì giật.',
      'Màn ngang: thông báo dồn sang trái (tối đa 2 cái), thẻ hướng dẫn gọn bên phải, không che bùa mờ hay đối thủ.',
      'Menu tạm dừng chia 2 cột khi màn thấp; nút kết quả gom một hàng; chữ nhỏ nhất 11px, số không còn nhảy chiều rộng.',
      'Combo không còn hiện hai lần; biểu tượng trạng thái có nhãn tiếng Việt; các nút nhỏ (tắt quảng cáo, Mẹ Gọi…) dễ bấm hơn.',
    ],
  },
  {
    version: 93,
    date: '2026-12-20',
    title: '🌦️ Tự chọn từng loại thời tiết & phân tâm',
    emoji: '🌦️',
    items: [
      'Cài đặt → Trong trận → "⚙️ Tuỳ chỉnh…": bật/tắt riêng từng loại — Mưa, Gió, Sương Mù, Cúp Điện, Động Đất, Bầy Muỗi, Quảng Cáo, Mẹ Gọi, Múa Lân, Đèn Trời, Kính Đóng Băng.',
      'Mỗi loại có mô tả ngắn và cách gỡ (🛡️) ngay bên dưới; có nút Tắt hết / Bật hết.',
      'Sự kiện và thử thách ngày vẫn giữ ít nhất một loại đặc trưng của nó (ví dụ Tết luôn có Múa Lân).',
      'Đấu online: theo cài đặt của chủ phòng, hai bên thấy cùng một thứ.',
    ],
  },
  {
    version: 92,
    date: '2026-12-20',
    title: '✍️ Vẽ bùa nhận chuẩn hơn, vung tay ăn hơn',
    emoji: '✍️',
    items: [
      'Vẽ đúng mà vẫn "hỏng" gần như không còn (1,2% → 0,2%); hình vẽ hơi nghiêng (tới ±24°), hơi to/hẹp, xoắn ốc vẽ ngược chiều đều được nhận.',
      'Nhấc tay giữa chừng một chút không bị mất nét. Vẽ cẩn thận thường được ≥85%; điểm % chỉ phụ thuộc nét vẽ của bạn, không đổi theo các thẻ khác trên tay.',
      'Vẽ bậy bạ giờ hầu như không ra chiêu (82% → 9%), và nếu lọt thì yếu hơn hẳn — vẽ cẩn thận luôn có lợi.',
      'Hai thẻ giống nhau không còn "nhảy qua lại" giữa hai món.',
      'Camera: ném bằng tay xoè mạnh bằng tay nắm; đập búa dễ nhận hơn mà hạ tay bình thường vẫn không bị tính là đập.',
    ],
  },
  {
    version: 91,
    date: '2026-12-20',
    title: '🪟 Mọi bảng bật lên dùng chung một kiểu',
    emoji: '🪟',
    items: [
      'Thiết lập trận, Thống kê, Có gì mới, chi tiết Kho đồ, Kiểm tra camera, Thẻ chiến binh, ảnh khoe kết quả… giờ cùng một kiểu: cùng tiêu đề, cùng nút ✕ to, nút chính luôn nằm dưới cùng.',
      'Vuốt thanh nắm xuống để đóng bảng; Esc chỉ đóng bảng trên cùng; mở bảng chồng bảng không bị lỗi cuộn.',
      'Bảng nào cũng có tiếng mở/đóng, giữ tiêu điểm đúng chỗ khi dùng bàn phím, và đổi màu đúng theo giao diện sáng/tối.',
      'Hỏi lại trước khi bỏ cuộc Leo Tháp giờ là hộp thoại rõ ràng.',
    ],
  },
  {
    version: 90,
    date: '2026-12-20',
    title: '⚖️ Cân bằng lại độ khó',
    emoji: '⚖️',
    items: [
      'Bot Khó nghĩ chậm hơn một chút, vẽ hỏng nhiều hơn, né chậm hơn và ít máu hơn (115 → 105) — trước đây gần như không thể thắng, giờ thắng được nếu chơi tốt.',
      'Bot Ác Mộng vẫn là thử thách khó nhất nhưng bớt "ăn gian" tốc độ: nghĩ chậm hơn, né chậm hơn, máu 135 → 125.',
      'Bot Dễ có thêm máu (90 → 100) để trận không kết thúc quá nhanh.',
      'Bom Mắm Tôm mạnh hơn (sát thương 8 → 11) — trước đây yếu nhất trong nhóm đòn tấn công.',
    ],
  },
  {
    version: 89,
    date: '2026-12-20',
    title: '🤝 Trận hòa ra hòa, đòn bay không che mắt',
    emoji: '🤝',
    items: [
      'Trận hòa giờ hiện 🤝 "HÒA!" với máu hai bên, có âm thanh riêng — không còn ghi "THUA RỒI…". Ảnh khoe kết quả cũng ghi HÒA.',
      'Hòa ở trận xếp hạng không mất điểm và vẫn giữ chuỗi thắng.',
      'Đòn bay tới sát mặt (nhất là Nón Lá) thu nhỏ dần rồi biến mất thay vì che kín màn hình — trúng hay đỡ vẫn tính như cũ.',
      'Màn kết quả khi xoay ngang điện thoại gọn hơn.',
    ],
  },
  {
    version: 88,
    date: '2026-12-20',
    title: '📷 Kiểm tra camera trước khi vào trận',
    emoji: '📷',
    items: [
      'Cài đặt → Điều khiển → "📷 Kiểm tra camera": xem trước camera với khung xương bàn tay, biết ngay máy có thấy tay không.',
      'Thanh khoảng cách nhắc "lại gần / ra xa", báo khi phòng quá tối hoặc ngược sáng.',
      'Thử 3 cử chỉ ☝️ chỉ (vẽ), ✊ nắm (xong), ✌️ chữ V (xoá) — làm đúng sẽ được tích ✓.',
      'Đổi ống kính 1x/0.5x, độ nhạy và tay trái ngay tại đó; bấm "Xong" là tắt camera.',
    ],
  },
  {
    version: 87,
    date: '2026-12-20',
    title: '✨ Tóm tắt cập nhật khi quay lại',
    emoji: '✨',
    items: [
      'Mở game sau một thời gian, bạn sẽ thấy bảng "Có gì mới từ lần trước" tóm tắt các bản cập nhật đã bỏ lỡ — chạm từng dòng để xem chi tiết, "Xem tất cả" để mở bảng Có gì mới.',
      'Chỉ hiện một lần cho mỗi bản, không hiện với người chơi mới.',
    ],
  },
  {
    version: 86,
    date: '2026-12-20',
    title: '🔥 Chuỗi ngày & quà mỗi ngày',
    emoji: '🔥',
    items: [
      'Thẻ "Chuỗi ngày" ở sảnh với lịch 7 ngày: ✓ ngày đã nhận, vòng sáng "hôm nay", ngày sau gạch đứt.',
      'Bấm "Nhận quà hôm nay" mỗi ngày: ngày 3 mở huy hiệu 🔥 Ba Ngày Liền, ngày 7 mở 🌟 Tròn Một Tuần.',
      'Lỡ một ngày trong tuần vẫn được giữ chuỗi (đóng băng chuỗi) — lỡ nhiều hơn thì "Bắt đầu lại nào!". Có lưu kỷ lục chuỗi dài nhất.',
    ],
  },
  {
    version: 85,
    date: '2026-12-20',
    title: '📤 Khoe kết quả trận',
    emoji: '📤',
    items: [
      'Màn kết quả có nút "📤 Khoe kết quả": tạo ảnh đẹp THẮNG / THUA / HÒA kèm đối thủ, sân, găng, thời gian, máu còn, sát thương, combo, nét hoàn hảo, vũ khí ruột và hạng.',
      'Gửi thẳng qua Zalo/Messenger nếu máy hỗ trợ; không thì có nút "Tải ảnh" và "Chép liên kết" để rủ bạn vào đấu.',
    ],
  },
  {
    version: 84,
    date: '2026-12-20',
    title: '👁️ Đối thủ và đòn bay nổi bật hơn',
    emoji: '👁️',
    items: [
      'Đối thủ có viền sáng riêng theo từng sân (xanh trên Sân Thượng, vàng ở Đêm Noel, viền mực tối ở Bãi Biển…) và bóng dưới chân — không còn bị lẫn vào nền.',
      'Cảnh xa mờ hơn một chút, đèn nhà cao tầng dịu lại để làn đấu là chỗ sáng nhất.',
      'Đòn bay có quầng sáng, chấm bóng dưới đất cho biết đường bay và độ cao, đòn nhắm vào bạn có vệt đuôi rõ hơn để dễ canh đỡ.',
    ],
  },
  {
    version: 83,
    date: '2026-12-20',
    title: '🔔 Sảnh có âm thanh & cảm giác bấm',
    emoji: '🔔',
    items: [
      'Bấm nút, chọn thẻ nghe "tách" nhẹ; bật/tắt công tắc có tiếng lên/xuống; mở/đóng bảng có tiếng vút; đeo găng có tiếng lấp lánh; bấm nút bị khoá kêu "bộp" (theo âm lượng và tắt tiếng của bạn).',
      'Nút và thẻ lún nhẹ khi bấm, bảng trượt lên mượt mà (tắt hiệu ứng nếu bạn chọn giảm chuyển động).',
      'Rung rất nhẹ khi bật/tắt, đeo găng, mở bảng (theo công tắc Rung).',
    ],
  },
  {
    version: 82,
    date: '2026-12-20',
    title: '📊 Bảng thống kê của bạn',
    emoji: '📊',
    items: [
      'Nút "📊 Thống kê của bạn" ở sảnh: số trận, tỉ lệ thắng, chuỗi thắng dài nhất, combo cao nhất, nét hoàn hảo, tổng sát thương.',
      'Phong độ 10 trận gần nhất (✓/✗), tiến độ lên hạng, tỉ lệ thắng theo từng đối thủ và 5 món bạn dùng nhiều nhất.',
    ],
  },
  {
    version: 81,
    date: '2026-12-20',
    title: '📳 Cài đặt nhanh trong trận + rung',
    emoji: '📳',
    items: [
      'Menu ⏸ Tạm dừng có Cài đặt nhanh: âm lượng hiệu ứng, nhạc nền, rung, độ nhạy tay (camera) hoặc tay trái (cảm ứng) — đổi là có hiệu lực ngay và được lưu lại.',
      'Rung theo trận đấu: bị trúng đòn rung mạnh nhẹ theo sát thương, đánh trúng "tách" một cái, đỡ được rung đôi, thắng / thua có kiểu rung riêng. Tắt được bằng công tắc "Rung".',
      'Nút "Toàn màn hình" trong menu tạm dừng (trên máy hỗ trợ).',
      'Sửa chữ bị cắt "…" trên điện thoại nhỏ: tên giai đoạn trùm, tên sân trong Thiết lập trận, nút găng/sân trên nút VÀO TRẬN.',
    ],
  },
  {
    version: 80,
    date: '2026-12-20',
    title: '💥 Số sát thương & combo dễ đọc hơn',
    emoji: '💥',
    items: [
      'Số sát thương có viền tối, đọc rõ trên mọi sân; đòn càng mạnh số càng to, hồi máu màu xanh có dấu "+".',
      'Đòn bị đỡ hiện "🛡 0 · Bị đỡ!", ném trượt hiện "Trượt!" ngay cạnh đối thủ.',
      'Huy hiệu combo ở góc trên (vd x2 +20%) với vòng đếm thời gian còn lại trước khi combo tắt — chuyển đỏ khi sắp hết.',
      'Độ giống hình bùa chia 4 mức có chữ và biểu tượng: Hoàn hảo / Tốt / Tạm / Hỏng.',
      'Thanh máu đối thủ loé sáng và rung nhẹ mỗi khi trúng đòn (tắt rung nếu bạn chọn giảm chuyển động).',
    ],
  },
  {
    version: 79,
    date: '2026-12-20',
    title: '🧤 Tủ găng mới: xem thử trước khi đeo',
    emoji: '🧤',
    items: [
      'Chạm một găng là xem thử ngay trên mô hình 3D — kể cả găng chưa mở — mà không đổi găng đang đeo. Muốn đổi thì bấm "🧤 Đeo găng này".',
      'Găng chưa mở ghi rõ cách mở kèm tiến độ (vd "Lên hạng Huyền Thoại 640/1000"); có dòng "🎯 Sắp mở" cho găng bạn gần có nhất.',
      'Ô găng hiện đúng màu găng, dấu 👑 huyền thoại, 🔒, và nhãn MỚI cho găng vừa mở.',
      'Kéo ngang để xoay găng, chọn tư thế Xoè / Nắm / Chỉ. Khung xem thử luôn nằm trên khi cuộn danh sách.',
    ],
  },
  {
    version: 78,
    date: '2026-12-20',
    title: '📸 Vào trận mượt hơn, hướng dẫn rõ hơn',
    emoji: '📸',
    items: [
      'Màn chờ vào trận mới: Bạn VS đối thủ, thanh % và các bước đang chuẩn bị, kèm 💡 mẹo hôm nay. Máy chậm sẽ có nút "Về sảnh". Không còn khoảng trắng khi bấm VÀO TRẬN.',
      'Trước khi xin quyền camera, game giải thích rõ: camera chỉ nhận dạng tay, xử lý ngay trên máy, không ghi hình. Có lựa chọn "Chơi bằng cảm ứng".',
      'Camera lỗi (bị chặn, không có camera, đang bận…) thì báo bằng tiếng Việt kèm các bước sửa, bấm một nút là chơi bằng cảm ứng ngay.',
      'Mất dấu tay sẽ có khung ✋ "Giơ tay…" và viền sáng nhẹ, không che thao tác.',
      'Hướng dẫn 4 bước Vẽ / Ném / Đỡ / Ăn có chip tiến độ, lời nhắc theo món đang cầm và "✓ Tuyệt!" khi làm đúng. Ngón tay mẫu vẽ thử hình bùa nếu bạn chưa vẽ sau 4 giây.',
    ],
  },
  {
    version: 77,
    date: '2026-12-20',
    title: '🔭 Góc nhìn thoáng hơn, tay nhỏ gọn',
    emoji: '🔭',
    items: [
      'Camera mở rộng hơn: thấy được nhiều sân đấu hơn, đối thủ lùi ra xa, nhìn trực quan và thoáng hơn.',
      'Bàn tay/găng nhỏ lại khoảng 30% nên không còn che đối thủ — tay vẫn nằm đúng dưới ngón tay bạn, cách chơi và sức mạnh không đổi.',
    ],
  },
  {
    version: 76,
    date: '2026-12-20',
    title: '🗼 Leo Tháp: bản đồ tầng & chọn bùa dễ hơn',
    emoji: '🗼',
    items: [
      'Bản đồ 7 tầng: tầng đã qua ✓, tầng đang leo, tầng trùm 👑, tầng kỷ lục 🚩.',
      'Thẻ đối thủ tầng kế: ai, kiểu đánh, máu bao nhiêu; tầng cuối có nhãn TRÙM CUỐI.',
      'Thẻ bùa to, ghi rõ hiệu quả bằng số và tổng sau khi cộng dồn (vd +32% → +52%). Chạm để chọn rồi bấm nút xác nhận — không lỡ tay vào trận nữa.',
      'Hiện bộ bùa đang có, thanh máu xem trước, và hỏi lại trước khi "Bỏ cuộc".',
      'Màn kết thúc có nút 🗼 Leo lại to rõ và nhãn KỶ LỤC MỚI khi phá kỷ lục thật.',
    ],
  },
  {
    version: 75,
    date: '2026-12-20',
    title: '📖 Kho đồ mới: tìm, lọc, xem chi tiết',
    emoji: '📖',
    items: [
      'Ô tìm kiếm gõ không dấu cũng ra ("cau lua", "khien"). Lọc theo Ném & bắn / Cận chiến / Khiên / Ăn uống / Triệu hồi / Hợp thể, hoặc chỉ món chưa dùng.',
      'Lưới 50 món gọn gàng: hình bùa, số lần đã dùng, món mới, món hợp thể chưa mở hiện "??? bí ẩn" kèm công thức.',
      'Chạm một món mở bảng chi tiết: hình bùa tự vẽ mẫu, chỉ số sát thương / tốc độ / hồi chiêu có thanh so sánh, hiệu ứng giải thích bằng lời dễ hiểu.',
      'Mục "Khắc chế bởi…" tự tính từ dữ liệu — chạm để xem món khắc chế.',
      'Nút tắt: 🔊 Nghe, ✏️ Luyện hình này, 🎯 Mang vào trận tập.',
    ],
  },
  {
    version: 74,
    date: '2026-12-20',
    title: '👥 Phòng đấu với bạn bè dễ vào hơn',
    emoji: '👥',
    items: [
      'Tách rõ "Tạo phòng mới" và "Vào phòng của bạn". Ô nhập mã tự viết hoa, bỏ ký tự thừa, dán cả link mời cũng tự lấy mã; có nút "Dán mã".',
      'Mã phòng to, có nút "Chép mã" và "Gửi link mời" (chia sẻ thẳng qua Zalo/Messenger nếu máy hỗ trợ).',
      'Thanh tiến trình Tạo phòng → Chờ bạn → Kết nối → Sẵn sàng, kèm đồng hồ và ping; biết đang nối trực tiếp hay qua máy chủ.',
      'Báo lỗi dễ hiểu kèm nút thử lại: không thấy phòng, phòng đầy, bạn đã rời, mất kết nối máy chủ, khác phiên bản.',
      'Mỗi người chơi hiện tên, găng và trạng thái sẵn sàng; rời phòng khi đang có bạn sẽ hỏi lại cho chắc.',
    ],
  },
  {
    version: 73,
    date: '2026-12-20',
    title: '🧤 Bao tay kín mu bàn tay, đẹp hơn',
    emoji: '🧤',
    items: [
      'Sửa lỗi lủng lỗ ở mu bàn tay: lòng bàn tay giờ là một khối liền, phồng nhẹ ở mu, mỏng dần về cổ tay và luồn vào trong ống tay — găng nào, tay trái hay tay phải cũng kín.',
      'Ngón tay thon dần tự nhiên thay vì như chuỗi hạt; khớp ngón là gờ tròn nằm trên mu tay (găng Đấu Sĩ có đinh tán nổi rõ).',
      'Thêm đường chỉ may dọc mép mu tay và cổ tay cho 16 găng; Tay Trần có móng tay.',
      'Găng Cung Trăng bớt chói, nhìn rõ hình bàn tay trong trận.',
    ],
  },
  {
    version: 72,
    date: '2026-12-20',
    title: '⏸ Tạm dừng & màn kết quả dễ dùng hơn',
    emoji: '⏸',
    items: [
      'Nút ✕ góc trên đổi thành ⏸ Tạm dừng — không còn lỡ tay thoát trận. Có "Tiếp tục" và "Thoát trận"; chuyển app hay bấm Esc cũng tự dừng.',
      'Màn kết quả: nút "Chơi lại" và "Về sảnh" luôn nằm dưới cùng, không phải cuộn. Thêm thời gian trận và máu còn lại; hạng, nhiệm vụ, thành tựu lên trước biểu đồ.',
      'Thông báo trong trận dời xuống ngay trên thanh máu, không che đối thủ và tâm ngắm nữa.',
      'Thẻ bùa nói rõ vì sao chưa dùng được (choáng, hồi chiêu, đang chia bài); hồi chiêu là thanh mỏng nên vẫn nhìn thấy hình bùa.',
      'Thanh máu: phần máu vừa mất còn vệt trắng một chút, dưới 30% chuyển đỏ, có vạch chia 1/4.',
      'Xoay ngang điện thoại: HUD dưới chia 2 cột, nhường chỗ cho sân đấu.',
    ],
  },
  {
    version: 71,
    date: '2026-12-20',
    title: '✨ Sảnh mới gọn và dễ dùng hơn',
    emoji: '✨',
    items: [
      'Người chơi cũ thấy ô tiêu đề gọn (số trận, % thắng, combo cao nhất) thay cho đoạn giới thiệu dài; người mới vẫn có hướng dẫn đầy đủ.',
      'Các nút nhỏ phía trên nút VÀO TRẬN bấm được: đổi đối thủ, sân, cách điều khiển ngay trong bảng "Thiết lập trận" — khỏi phải cuộn.',
      'Thanh nhảy mục có viền mờ báo còn mục bị khuất, mục đang xem tự cuộn vào giữa.',
      'Cài đặt chia nhóm Điều khiển / Âm thanh / Trong trận, công tắc to dễ bấm.',
      'Nhiệm vụ, thành tựu, trùm, Có gì mới, Luyện Vẽ dùng chung một kiểu thẻ: thanh tiến độ rõ, sao ★★☆, trạng thái xong / đang làm / chưa làm khác nhau rõ.',
      'Trùm hiện 3 giai đoạn bằng nhãn: ✓ đã phá / gục ở đây / chưa tới. Sửa lỗi số tiến độ thành tựu bị cắt mất.',
      'Chữ phụ sáng hơn, nút to ít nhất 44px, có viền khi dùng bàn phím.',
    ],
  },
  {
    version: 70,
    date: '2026-12-20',
    title: '🎯 Đọc được đòn của đối thủ',
    emoji: '🎯',
    items: [
      'Trước khi ném, đối thủ có vòng "lấy đà" trên đầu kèm hình món sắp tung ra — vòng chạy hết là đòn bay. Cam/đỏ là đòn đánh, xanh dương là khiên, xanh lá là đồ ăn.',
      'Tay đối thủ kéo ra sau, món đồ phình to và rung lên, phát sáng theo màu đòn, có tiếng vút lấy đà — đủ thời gian giơ khiên hoặc né.',
      'Bot dễ lấy đà lâu hơn (0,8–1,1 giây), bot Ác Mộng nhanh nhưng không bao giờ dưới 0,35 giây.',
    ],
  },
  {
    version: 69,
    date: '2026-12-20',
    title: '😵 Bị trúng đòn nghe khác nhau theo từng vũ khí',
    emoji: '😵',
    items: [
      'Trước đây trúng đòn gì cũng một tiếng "bụp". Giờ mỗi vũ khí của đối thủ có tiếng va chạm riêng sát tai, cộng phản ứng của bạn theo loại đòn: bị đốt (phừng + xèo + "á!"), bị tạt nước (ụp + hít hà), đóng băng (rắc + run cầm cập), bị đập ("hự"), bị chém (xoẹt + nhói), giật điện (rè rè), dính mắm tôm (oẹ), nổ sát tai (ầm + ù tai), bị mổ/chích, trúng phép (leng keng), trúng đồ mềm (bẹp).',
      'Đòn càng mạnh tiếng càng to và tiếng kêu càng trầm.',
    ],
  },
  {
    version: 68,
    date: '2026-12-20',
    title: '🎵 Nhạc riêng từng sân + sảnh gọn gàng',
    emoji: '🎵',
    items: [
      'Mỗi sân có "nhạc cụ" riêng: Phố Tết tiếng đàn tranh, Sân Trường kiểu chiptune, Đêm Noel chuông leng keng, Đêm Rằm sáo trúc, Biển marimba, Sân Thượng lo-fi…',
      'Tiếng thắng là kèn chiến thắng, thua là kèn "tò tí te" buồn; đếm ngược có tiếng "GO" rõ ràng. Khi có tiếng nổ lớn, nhạc nền tự nhỏ lại một chút cho nghe rõ.',
      'Sảnh có thanh nhảy nhanh: Chơi ngay · Nhiệm vụ · Trùm · Găng · Sân · Kho đồ · Thành tựu · Cài đặt. Danh sách dài (găng, sân, kho đồ, thành tựu) được thu gọn và nhớ trạng thái.',
      'Nút VÀO TRẬN ghi rõ sẽ dùng camera hay cảm ứng, găng và sân nào; sửa lỗi chọn Thử Thách Hôm Nay sau khi chọn trùm mà nút vẫn ghi "ĐẤU TRÙM". Các nút nhỏ được làm to hơn cho dễ bấm.',
    ],
  },
  {
    version: 67,
    date: '2026-12-20',
    title: '❤️‍🔥 Trận đấu dễ đọc hơn',
    emoji: '❤️‍🔥',
    items: [
      'Máu dưới 25%: viền màn hình đỏ dần và tim đập "thình thịch" nhanh hơn khi sắp gục.',
      'Số sát thương to/nhỏ theo độ mạnh; đòn từ 15 trở lên hiện "-18!" nổi bật. Nhiều số cùng lúc thì xếp chồng lên nhau, không đè nhau.',
      'Vẽ hỏng giờ nói rõ lý do: bài còn đang quay (không tính là vẽ hỏng), hoặc "hơi giống 🔥 … — vẽ to & rõ nét hơn". Chơi online cũng báo vì sao không vẽ được.',
      'Cùng một thông báo không lặp lại liên tục nữa. Rung màn hình tôn trọng chế độ giảm chuyển động.',
    ],
  },
  {
    version: 66,
    date: '2026-12-20',
    title: '💥 Mỗi món một kiểu nổ + thấy rõ hiệu ứng',
    emoji: '💥',
    items: [
      'Trúng đòn giờ văng đúng chất món đó: Bóng Nước tóe giọt nước, Trái Dừa văng mảnh gáo, Pháo Hoa rắc kim tuyến, Cầu Lửa tóe lửa kèm khói, Mắm Tôm bốc mùi, Cầu Tuyết vỡ băng… Khiên đỡ đòn cũng có kiểu riêng.',
      'Đối thủ hiện rõ đang bị gì: choáng (sao xoay trên đầu), lạnh cóng (phủ băng), ướt sũng (nhỏ nước), bốc mùi, ăn cay (lửa bên tai), tăng tốc, hồi máu. Hiệu ứng thu nhỏ lại ngay trước khi hết.',
      'Kho vũ khí ở sảnh có nút 🔊 Nghe để nghe tiếng riêng của từng món (công thức Hợp Thể chưa mở thì vẫn giấu).',
      'Cài đặt có thêm thanh 🎚️ Âm lượng hiệu ứng (0–100%), tách riêng với nhạc nền.',
    ],
  },
  {
    version: 65,
    date: '2026-12-20',
    title: '🔊 Mỗi món một âm thanh',
    emoji: '🔊',
    items: [
      'Cả 50 món giờ có bộ tiếng riêng cho 3 khoảnh khắc: lúc vẽ ra, lúc ném/bắn/vung (hoặc giơ khiên, ăn uống, thả sinh vật) và lúc trúng.',
      'Ví dụ: Cầu Lửa nổ lách tách, Bóng Nước "bụp" rồi tóe nước, Chảo Gang kêu "keng", Dép Tổ Ong "bốp", Ông Già Noel "hô hô" kèm chuông, Mèo Thần Tài "meo" rồi leng keng tiền.',
      'Đòn nặng (Búa Thần Sấm, Sầu Riêng, Trái Dừa, Pháo Lì Xì…) làm màn hình rung nhẹ và khựng lại một nhịp.',
      'Âm thanh đi qua bộ nén chung nên nhiều tiếng cùng lúc không bị rè; mỗi lần phát lệch cao độ một chút cho đỡ nhàm.',
    ],
  },
  {
    version: 64,
    date: '2026-12-20',
    title: '🧘 Phân tâm giờ được tính điểm',
    emoji: '🧘',
    items: [
      'Mỗi lần lau sạch kính đóng băng, thả hết đèn trời hay lì xì cho lân đều được ghi lại.',
      'Thành tựu mới 🧘 Tâm Bất Biến: xử lý 10 phân tâm. Nhiệm vụ ngày mới (★★): xử lý 2 phân tâm.',
    ],
  },
  {
    version: 63,
    date: '2026-12-20',
    title: 'Thử Thách Hôm Nay: 🎅 Đêm Giáng Sinh',
    emoji: '🎅',
    items: [
      'Luật ngày mới: Kẹo Gậy và Ông Già Noel ra gấp 3, hộp quà bí ẩn rơi thường xuyên hơn.',
      'Không bao giờ trùng ngày với "Mưa Quà" (cho đỡ ngập quà).',
    ],
  },
  {
    version: 62,
    date: '2026-12-20',
    title: 'Sửa bảng "Có gì mới"',
    emoji: '🛠️',
    items: [
      'Đã hơn 60 bản cập nhật nên dãy chấm phân trang tràn khỏi màn hình điện thoại — giờ chỉ hiện 7 chấm quanh trang đang xem, kèm số trang (vd 1/31).',
    ],
  },
  {
    version: 61,
    date: '2026-12-20',
    title: 'Hợp Thể mới: ☃️ Ông Già Tuyết',
    emoji: '☃️',
    items: [
      'Cầm 🎅 Ông Già Noel rồi vẽ ❄️ Cầu Tuyết (hoặc ngược lại) → ☃️ Ông Già Tuyết: 22 máu, sống 10 giây, ném cầu tuyết 5 sát thương mỗi 1.6 giây.',
      'Mỗi quả trúng làm đối thủ lạnh cóng 2.5 giây — bài quay chậm, vẽ chậm.',
    ],
  },
  {
    version: 60,
    date: '2026-12-20',
    title: '⛄ Người Tuyết Tập Đánh',
    emoji: '⛄',
    items: [
      'Luyện tập ở sân Đêm Noel giờ đánh với ⛄ Người Tuyết đội mũ chóp, quàng khăn đỏ, mũi cà rốt — thay cho bù nhìn bí ngô.',
    ],
  },
  {
    version: 59,
    date: '2026-12-20',
    title: 'Cân bằng: Kẹo Gậy',
    emoji: '⚖️',
    items: [
      '🍭 Kẹo Gậy: 6 → 5 sát thương mỗi nhát (vẫn choáng 0.6s). Sau 150 trận máy-máy, nó gây 1.4× trung bình món tấn công — giờ còn 1.2×.',
      'Ông Già Noel, Thỏ Ngọc, Rồng Giấy ngang nhau (≈21 sát thương/lần triệu hồi) — giữ nguyên.',
    ],
  },
  {
    version: 58,
    date: '2026-12-20',
    title: 'Phân tâm mới: ❄️ Kính Đóng Băng',
    emoji: '❄️',
    items: [
      'Khi bật Thời tiết & phân tâm, màn hình có thể đóng băng mờ đục trong 9 giây.',
      'Lấy tay (hoặc ngón tay) lau qua lại — sạch quá nửa là băng tan hết. Máy cũng bị chậm tay một chút.',
      'Sự kiện Giáng Sinh và Thử Thách Hôm Nay "Kỷ Băng Hà" giờ luôn có kính đóng băng.',
    ],
  },
  {
    version: 57,
    date: '2026-12-20',
    title: 'Thành tựu Giáng Sinh',
    emoji: '🍭',
    items: [
      '🎅 Ông Già Noel Bất Đắc Dĩ — vẽ Ông Già Noel 10 lần.',
      '🍭 Nghiện Kẹo Gậy — vẽ Kẹo Gậy 20 lần → mở găng huyền thoại 🍭 Găng Kẹo Gậy (len đỏ, đầu ngón trắng, tuyết rơi quanh tay).',
    ],
  },
  {
    version: 56,
    date: '2026-12-20',
    title: 'Nhiệm vụ Giáng Sinh',
    emoji: '🎄',
    items: [
      'Nhiệm vụ ngày mới: 🎄 Đấu 1 trận ở Đêm Noel (★) và 🎅 Vẽ 3 lần Kẹo Gậy hoặc Ông Già Noel (★★).',
    ],
  },
  {
    version: 55,
    date: '2026-12-20',
    title: '🎅 Gói Giáng Sinh',
    emoji: '🎅',
    items: [
      '🍭 Kẹo Gậy (vuốt dọc): chém nhanh 6 sát thương và làm đối thủ choáng 0.6 giây.',
      '🎅 Ông Già Noel (vẽ trái tim): triệu hồi ông già Noel bay sang ném hộp quà mỗi 1.6 giây (16 máu, 9 giây).',
      'Trong sự kiện Giáng Sinh, Kẹo Gậy và Ông Già Noel ra gấp 3.',
    ],
  },
  {
    version: 54,
    date: '2026-12-20',
    title: 'Phân tâm mới: 🏮 Thả Đèn Trời',
    emoji: '🏮',
    items: [
      'Khi bật Thời tiết & phân tâm, 6 chiếc đèn trời có thể bay lên che vùng vẽ trong 9 giây.',
      'Chạm từng đèn để thả đi — thả hết thì "ước gì được nấy" 🏮. Máy cũng bị chậm tay một chút cho công bằng.',
      'Thử Thách Hôm Nay "Đêm Trung Thu" và sự kiện Trung Thu luôn có đèn trời.',
    ],
  },
  {
    version: 53,
    date: '2026-12-20',
    title: '🎄 Sự kiện mùa',
    emoji: '🎄',
    items: [
      'Sảnh có thẻ sự kiện theo mùa, đếm ngược số ngày còn lại. Đang diễn ra: 🎄 Mùa Giáng Sinh (15–31/12) — đấu ở Đêm Noel, Cầu Tuyết / Tường Băng / Ca Cao ra gấp 3.',
      'Bấm 👑 Trùm mùa để chọn nhanh trùm của sự kiện (Giáng Sinh: ❄️ Nữ Hoàng Tuyết).',
      'Sắp tới: 🧧 Tết Nguyên Đán (20/1–25/2, có lân múa) và 🌕 Trung Thu (tháng 9, Đèn Ông Sao & Thỏ Ngọc).',
    ],
  },
  {
    version: 52,
    date: '2026-12-20',
    title: '😈 Trùm chế độ Ác Mộng',
    emoji: '😈',
    items: [
      'Hạ một trùm xong sẽ mở công tắc 😈 Ác Mộng cho trùm đó: trùm khôn hơn một bậc ở mọi giai đoạn (giai đoạn cuối chơi như máy Ác Mộng) và thêm 10% máu.',
      'Thẻ trùm hiện huy hiệu 😈×N số lần hạ ở Ác Mộng.',
      'Thành tựu mới: 😈 Ác Mộng Của Trùm (hạ 1 trùm) và 🌋 Không Ai Cản Nổi (hạ cả 7 trùm ở Ác Mộng).',
    ],
  },
  {
    version: 51,
    date: '2026-12-20',
    title: '📸 Thẻ Chiến Binh',
    emoji: '📸',
    items: [
      'Dưới bảng Hồ sơ & thành tựu có nút 📸 tạo thẻ chiến binh: ảnh dọc 1080×1350 với tên bạn, danh hiệu theo lối chơi, hạng, 6 chỉ số, món tủ và các huy hiệu mới nhất.',
      'Danh hiệu tự đặt theo thói quen: 🍳 Thánh Phản Đòn, ⚗️ Nhà Giả Kim, 🖋️ Thư Pháp Gia, 🧱 Bức Tường Thép, 🥢 Chiến Thần Ăn Uống…',
      'Bấm Chia sẻ để gửi thẳng qua Zalo / Messenger (điện thoại) hoặc tải ảnh về.',
    ],
  },
  {
    version: 50,
    date: '2026-12-20',
    title: '🌕 Trùm mới: Chị Hằng',
    emoji: '🌕',
    items: [
      'Chị Hằng từ cung trăng xuống sân Đêm Rằm cùng Thỏ Ngọc nhảy vòng quanh đầu (3 sao, 150 máu).',
      'Giai đoạn 1 thả 🌟 Đèn Ông Sao + 🪞 Gương Thần · giai đoạn 2 thả 🐰 Thỏ Ngọc · giai đoạn 3 trăng tròn: đánh mạnh hơn và hồi máu dần.',
      'Mẹo: vung 🍳 Chảo Gang phản đèn lại — đèn nảy khỏi khiên thường nên phải đỡ 2 lần.',
      'Hạ Chị Hằng để mở 🌕 Găng Cung Trăng (lụa trắng ngà, đầu ngón vàng, lấp lánh).',
    ],
  },
  {
    version: 49,
    date: '2026-12-20',
    title: '🌕 Sân mới: Đêm Rằm Trung Thu',
    emoji: '🌕',
    items: [
      'Sân đình dưới trăng rằm: cây đa có chú Cuội ngồi dưới gốc, đình làng mái cong, đèn ông sao trên cột tre, mâm cỗ bánh nướng & bưởi, đom đóm lập loè.',
      'Đoàn trẻ con 🌟 rước đèn đi ngang sân suốt trận.',
      '🎵 Nhạc nền riêng "Rước đèn tháng Tám".',
      '📜 Nhiệm vụ mới: đấu ở Đêm Rằm, vẽ 3 lần Đèn Ông Sao / Rước Đèn.',
    ],
  },
  {
    version: 48,
    date: '2026-12-20',
    title: '🥮 Gói Trung Thu',
    emoji: '🥮',
    items: [
      '🌟 Đèn Ông Sao (vẽ chữ S): đèn lượn chậm tự bám theo — bị khiên chặn thì nảy lên rồi lượn vào lần nữa, phải đỡ 2 lần hoặc vung chảo phản lại.',
      '🐰 Thỏ Ngọc (vẽ số 8 nằm): thỏ ngọc bay sang ném bánh trung thu, lì đòn hơn Rồng Giấy nhưng ném chậm hơn.',
      '⚗️ Hợp thể mới 🏮 Rước Đèn = Đèn Ông Sao + Pháo Hoa: đèn lồng to nảy khỏi khiên tới 2 lần.',
      '📅 Thử thách hôm nay có thể ra 🥮 Đêm Trung Thu: đèn và thỏ ra gấp 3, trăng tròn nên đồ bay bổng hơn.',
    ],
  },
  {
    version: 47,
    date: '2026-12-20',
    title: '🏆 Thành tựu tập luyện',
    emoji: '🏆',
    items: [
      'Thêm 🛡️ Thành Đồng Vách Sắt (⭐⭐⭐ Tập Đỡ Đòn) và 🎯 Bách Phát Bách Trúng (⭐⭐⭐ Tập Bắn Bia).',
      'Số đòn đỡ, phản đòn và sát thương trong hai bài tập giờ cũng được cộng vào hồ sơ & thành tựu (không tính là trận thắng).',
    ],
  },
  {
    version: 46,
    date: '2026-12-20',
    title: '🎯 Chế độ mới: Tập Bắn Bia',
    emoji: '🎯',
    items: [
      'Ngược lại với Tập Đỡ Đòn: 60 giây, bạn chỉ có vũ khí tấn công, 🛡️ Bù Nhìn Cầm Khiên chỉ biết đỡ và không bao giờ đánh lại.',
      'Nửa sau bù nhìn ⚡ giơ khiên nhanh hơn — đọc xem nó đang cầm gì rồi đánh vòng qua.',
      'Điểm = tổng sát thương: ⭐ 70 · ⭐⭐ 140 · ⭐⭐⭐ 210 (đo bằng mô phỏng: máy Khó trung bình ~150, Ác Mộng ~220). Kỷ lục lưu riêng.',
    ],
  },
  {
    version: 45,
    date: '2026-12-20',
    title: '⚖️ Tập Đỡ Đòn dễ thở hơn',
    emoji: '⚖️',
    items: [
      'Mô phỏng cho thấy cả máy Ác Mộng chỉ chặn được khoảng một nửa số đòn → hạ mốc sao: ⭐ 30%, ⭐⭐ 50%, ⭐⭐⭐ 70%.',
    ],
  },
  {
    version: 44,
    date: '2026-12-20',
    title: '🛡️ Chế độ mới: Tập Đỡ Đòn',
    emoji: '🛡️',
    items: [
      '60 giây đứng trước 🎯 Bù Nhìn Ném Đồ — nó chỉ biết ném, bắn, chém; bạn chỉ có bài phòng thủ (gương, khiên, chảo, nam châm…).',
      'Nửa sau bù nhìn ⚡ tăng tốc. Đỡ được +1 điểm, phản đòn hoặc hút dính +2 điểm.',
      'Chấm ⭐ theo tỉ lệ chặn trúng, lưu kỷ lục điểm cao nhất ngay trên sảnh.',
    ],
  },
  {
    version: 43,
    date: '2026-12-20',
    title: '⚖️ Cân bằng vũ khí',
    emoji: '⚖️',
    items: [
      'Mô phỏng 120 trận máy đấu máy với đủ 45 món: 🕶️ Kính Laser gây gần gấp đôi món tấn công trung bình → giảm từ 9 xuống 7 sát thương/giây.',
      '🔥 Quả Cầu Lửa bay nhanh hơn (15 → 17 m/s) nên dễ trúng hơn — món cơ bản không còn yếu nhất.',
    ],
  },
  {
    version: 42,
    date: '2026-12-20',
    title: '📜 Nhiệm vụ Tết',
    emoji: '📜',
    items: [
      'Thêm 4 nhiệm vụ hằng ngày: 🧨 đấu ở Phố Hoa Ngày Tết, 🐉 triệu hồi 2 lần, 🧧 vẽ 2 bao lì xì, 🏮 thắng ở Phố Tết.',
    ],
  },
  {
    version: 41,
    date: '2026-12-20',
    title: 'Phân tâm mới: 🦁 Múa Lân',
    emoji: '🦁',
    items: [
      'Khi bật Thời tiết & phân tâm, đoàn lân có thể nhảy vào sân, lắc lư qua lại che tầm nhìn trong 8 giây.',
      'Chạm vào lân để 🧧 lì xì — lân cúi chào rồi đi ngay.',
      'Luật ngày 🧧 Tết Đến Rồi giờ có cả múa lân. Pháo hoa ở Phố Tết tròn và sáng hơn.',
    ],
  },
  {
    version: 40,
    date: '2026-12-20',
    title: '📖 Sổ tay sưu tầm',
    emoji: '📖',
    items: [
      'Kho vũ khí ở sảnh giờ đếm bạn đã vẽ mỗi món bao nhiêu lần (×12…); món chưa vẽ lần nào sẽ mờ đi.',
      'Công thức Hợp Thể chưa khám phá hiện ❓ ??? — chỉ ghi gợi ý "cầm món A, vẽ món B". Hợp thể xong mới lộ tên và chỉ số.',
      'Thành tựu mới 📖 Bậc Thầy Hợp Thể: mở đủ mọi công thức.',
    ],
  },
  {
    version: 39,
    date: '2026-12-20',
    title: '⚗️ Hợp Thể Tết: Mèo Phát Lộc & Pháo Lì Xì',
    emoji: '🧨',
    items: [
      '😸 Mèo Phát Lộc = Mèo Thần Tài + Lì Xì: mèo vàng to khoẻ (28 máu), hồi 4 máu mỗi 1,5 giây trong 12 giây.',
      '🧨 Pháo Lì Xì = Pháo Hoa Tết + Lì Xì: tràng pháo đỏ nổ thành 7 tia lửa — khiên nhỏ gần như không đỡ hết.',
      'Táo Quân có sẵn Pháo Hoa và Lì Xì trong bộ bài — coi chừng ông hợp thể pháo!',
    ],
  },
  {
    version: 38,
    date: '2026-12-20',
    title: 'Triệu hồi mới: 🐱 Mèo Thần Tài',
    emoji: '🐱',
    items: [
      'Vẽ hình ngôi sao để gọi Mèo Thần Tài: mèo ngồi cạnh bạn, vẫy tay hồi 3 máu mỗi 1,5 giây trong 10 giây (≈18 máu).',
      'Mèo còn làm mồi nhử — đối thủ thường phải tốn đòn để hạ nó, đòn to bay lệch cũng có thể trúng mèo thay vì bạn.',
      'Thông báo triệu hồi giờ gọi đúng tên: 🐉 Rồng Giấy, 🐝 Tổ Ong hay 🐱 Mèo.',
    ],
  },
  {
    version: 37,
    date: '2026-12-20',
    title: 'Đấu trường mới: 🧨 Phố Hoa Ngày Tết',
    emoji: '🧨',
    items: [
      'Dãy phố cổ tường vàng mái ngói, đèn lồng đỏ và băng rôn "CHÚC MỪNG NĂM MỚI", hai cây mai vàng, câu đối đỏ, chồng bánh chưng — pháo hoa nổ liên tục trên trời.',
      'Nhạc nền riêng "Xuân đã về". Táo Quân giờ đánh ở đây khi bạn để đấu trường Ngẫu nhiên.',
    ],
  },
  {
    version: 36,
    date: '2026-12-20',
    title: 'Trùm mới: 🏮 Táo Quân',
    emoji: '🏮',
    items: [
      'Táo Quân đội mũ cánh chuồn, cá chép vàng bơi quanh đầu, đánh ở Chợ Đêm: dọn bếp cuối năm → cưỡi cá chép → báo cáo Ngọc Hoàng.',
      'Ông dùng Pháo Hoa Tết, Bánh Chưng (đỡ là hồi máu!) và Lì Xì — mẹo: Ná Thun xuyên khiên bánh chưng.',
      'Hạ Táo Quân để mở thành tựu 🏮 Tiễn Ông Táo và găng huyền thoại 🏮 Găng Cá Chép vảy vàng đỏ.',
    ],
  },
  {
    version: 35,
    date: '2026-12-20',
    title: '🧧 Gói vũ khí Tết',
    emoji: '🧧',
    items: [
      '🧧 Bao Lì Xì (vẽ hình tam giác): đưa lên miệng để mở bao — hên thì ra vũ khí Hợp Thể, lì xì to hồi 20 máu, hoặc tay nhanh như gió; xui thì… toàn tiền âm phủ 🤡.',
      '🟩 Bánh Chưng (vẽ chữ W): khiên vuông to đỡ được 2 đòn, mỗi lần đỡ được cắn một miếng hồi 5 máu.',
      'Thử Thách Hôm Nay có luật mới 🧧 Tết Đến Rồi: Lì Xì, Bánh Chưng và Pháo Hoa Tết ra gấp 3.',
    ],
  },
  {
    version: 34,
    date: '2026-12-20',
    title: '👑 Chế độ mới: Đại Chiến Trùm',
    emoji: '👑',
    items: [
      'Đánh liền 5 trùm: Bà Chủ Trọ → Thầy Giám Thị → Rồng Giấy → Nhà Giả Kim → Nữ Hoàng Tuyết.',
      'Bạn có 130 máu và mang máu qua từng trận — thắng một trùm được hồi một nửa số máu đã mất. Trùm chỉ còn 75% máu cho công bằng.',
      'Ghi lại kỷ lục trùm xa nhất và thời gian phá đảo nhanh nhất. Hạ đủ 5 trùm để mở thành tựu 👑 Bá Chủ Đấu Trường.',
    ],
  },
  {
    version: 33,
    date: '2026-12-20',
    title: 'Đấu trường mới: 🏫 Sân Trường Giờ Ra Chơi',
    emoji: '🏫',
    items: [
      'Sân xi măng trước dãy lớp học vàng mái ngói đỏ với bảng "TRƯỜNG VẼ PHÉP", cây phượng nở đỏ rực rơi cánh hoa, trống trường, ghế đá và tấm bảng đen vẽ sẵn các nét phép.',
      'Nhạc nền riêng "Giờ ra chơi" — nhịp nhanh, vui tươi.',
    ],
  },
  {
    version: 32,
    date: '2026-12-20',
    title: '📈 Bảng tổng kết trận',
    emoji: '📈',
    items: [
      'Hết trận giờ có đồ thị 📈 Diễn biến máu của bạn và đối thủ theo từng giây — chạm/rê lên đồ thị để xem máu tại thời điểm đó.',
      '📊 Sát thương theo vũ khí: 5 món gây đau nhất, chuyển qua lại giữa "Bạn gây ra" và "Bạn nhận" để biết mình hay dính đòn gì.',
      '💥 Đòn mạnh nhất của bạn trong trận cũng được ghi lại.',
    ],
  },
  {
    version: 31,
    date: '2026-12-20',
    title: 'Thử Thách mới + 🌸 Găng Hoa Xuân',
    emoji: '🌸',
    items: [
      'Thử Thách Hôm Nay có thêm 3 luật: 🎁 Mưa Quà (hộp quà ra gấp ~3 lần), 🥶 Kỷ Băng Hà (đồ mùa đông ra gấp 3), ⚗️ Lò Giả Kim (cầm món nào là bài hợp thể với nó ra liên tục).',
      'Găng tay huyền thoại mới 🌸 Găng Hoa Xuân: lụa hồng thêu hoa đào, cổ tay xanh ngọc, cánh hoa bay lả tả theo tay, mực vẽ màu hồng.',
      'Cách mở: hạ ❄️ Nữ Hoàng Tuyết ở Đấu Trùm (thành tựu 🌸 Xuân Về).',
    ],
  },
  {
    version: 30,
    date: '2026-12-20',
    title: 'Trùm mới: ❄️ Nữ Hoàng Tuyết + Hợp Thể băng',
    emoji: '👸',
    items: [
      'Đấu Trùm có thêm Nữ Hoàng Tuyết (3★, 165 máu) — đánh ở sân 🎄 Đêm Noel: Tuyết đầu mùa → Bão tuyết → Kỷ Băng Hà. Bà hay ném cầu tuyết, dựng tường băng và hợp thể vũ khí băng. Nhớ để dành ☕ Ca Cao Nóng!',
      'Hợp Thể mới: 🏹 Cung + ❄️ Cầu Tuyết = 🧊 Mũi Tên Băng (26 sát thương, lạnh cóng 6 giây). 🔫 Súng Nước + ❄️ Cầu Tuyết = 🌨️ Súng Bắn Băng (5 viên, mỗi viên làm lạnh cóng).',
      'Hộp Quà Bí Ẩn giờ cũng có thể cho ra 2 vũ khí băng mới. Thành tựu mới: 🌸 Xuân Về — hạ Nữ Hoàng Tuyết.',
    ],
  },
  {
    version: 29,
    date: '2026-12-20',
    title: 'Gói vũ khí Mùa Đông ❄️',
    emoji: '❄️',
    items: [
      '❄️ Cầu Tuyết (vẽ gạch ngang): ném nắm tuyết, trúng là đối thủ 🥶 lạnh cóng 5 giây — lá bài quay chậm gấp đôi, vẽ xong phải chờ lâu hơn.',
      '🧊 Tường Băng (vẽ dấu mũ ^): tấm băng to dễ đỡ nhưng chỉ chặn 1 đòn — ai đánh vào là bị lạnh cóng 4 giây.',
      '☕ Ca Cao Nóng (vẽ trái tim): hồi máu và xua tan choáng, bốc mùi, ướt sũng, lạnh cóng (giữ lại hiệu ứng tốt). Bot cũng biết uống khi bị dính hiệu ứng xấu.',
      'Khi bạn bị lạnh cóng, mép màn hình đóng băng xanh nhạt để dễ nhận biết.',
    ],
  },
  {
    version: 28,
    date: '2026-12-20',
    title: '🎁 Hộp Quà Bí Ẩn',
    emoji: '🎁',
    items: [
      'Thỉnh thoảng một hộp quà đỏ thắt nơ vàng bay lơ lửng giữa sân (khoảng 9 giây, nhấp nháy trước khi biến mất).',
      'Ném, bắn hoặc giương cung trúng hộp quà trước đối thủ → nhận ngay 1 vũ khí Hợp Thể ngẫu nhiên (☄️ ♨️ ⛈️ 🥘 🍲). Đồ ném vẫn bay tiếp nên không phí đòn.',
      'Vẩy tay về phía hộp quà là đồ ném tự nhắm vào quà. Bot cũng biết giật quà — bot càng khó càng hay giật.',
      'Nhiệm vụ mới "Giật 1 hộp quà" và thành tựu 🎁 Thợ Săn Quà (giật 10 hộp). Tắt được ở mục cài đặt: 🎁 Hộp quà bí ẩn.',
    ],
  },
  {
    version: 27,
    date: '2026-12-20',
    title: 'Quà Noel: ❄️ Găng Băng Giá',
    emoji: '❄️',
    items: [
      'Găng tay huyền thoại mới: pha lê băng trong veo, đầu ngón phát sáng xanh lạnh, cổ tay lông trắng, tuyết bay quanh tay, mực vẽ màu băng.',
      'Cách mở: thắng 1 trận (không tính luyện tập) ở đấu trường 🎄 Đêm Noel — thành tựu "Giáng Sinh An Lành".',
    ],
  },
  {
    version: 26,
    date: '2026-12-20',
    title: 'Đấu trường mới: 🎄 Đêm Noel',
    emoji: '🎄',
    items: [
      'Sân tuyết trắng giữa rừng thông, tuyết rơi lất phất, hai cây thông Noel đầy đèn với ngôi sao lấp lánh, hộp quà và hai ông người tuyết quàng khăn đỏ.',
      'Nhạc nền riêng "Chuông ngân đêm Noel" (Sol trưởng, 108 nhịp/phút) — vẫn tự dồn dập khi có người sắp gục.',
      'Cây thông đặt lệch sang hai bên để không lẫn với đối thủ và đường bay của đòn đánh.',
      'Chọn trong "Đấu trường" trên sảnh, hoặc để Ngẫu nhiên.',
    ],
  },
  {
    version: 25,
    date: '2026-12-20',
    title: 'Vũ khí mới: Trái Dừa, Diều Sáo, Quạt Mo',
    emoji: '🪁',
    items: [
      '🥥 Trái Dừa (vẽ gạch dọc |): ném vồng, nặng, rơi nhanh — 22 sát thương và choáng 0,9 giây.',
      '🪁 Diều Sáo (vẽ tam giác): bay chậm nhưng tự bám theo đối thủ — né không được, phải đỡ hoặc bắn rơi.',
      '🍃 Quạt Mo (vẽ chữ S): khiên to chặn được cả sóng đất ở mọi độ cao; phẩy quạt đúng lúc đòn tới thì không mất lượt đỡ ("PHẨY BAY!").',
      'Cân bằng sau mô phỏng: Diều Sáo 16 → 14 sát thương (bám mục tiêu nên quá chắc ăn).',
      'Kho vũ khí giờ có 29 món để chia + 5 món Hợp Thể.',
    ],
  },
  {
    version: 24,
    date: '2026-12-20',
    title: 'Chế độ tay trái',
    emoji: '🫲',
    items: [
      'Cài đặt mới "🫲 Tay trái": bàn tay ảo thành tay trái (lật gương đúng tư thế) và nghỉ ở góc dưới bên trái, không che đối thủ.',
      'Áp dụng cho mọi chế độ: đấu máy, Leo Tháp, Thử Thách, Đấu Trùm, online và luyện tập.',
      'Chơi bằng camera thì vẫn bám theo đúng bàn tay thật bạn đưa lên.',
    ],
  },
  {
    version: 23,
    date: '2026-12-20',
    title: 'Luyện tập: tự chọn bài',
    emoji: '🎯',
    items: [
      'Chọn đối thủ "Bù Nhìn Tập Đánh" → hiện bảng "🎯 Bài luyện tập": chọn tối đa 8 món muốn tập, trận tập chỉ chia những món đó.',
      'Nút công thức Hợp Thể (vd. ⚗️ 🔥+🎈→♨️) chọn sẵn hai món "bạn đôi" để tập hợp thể liên tục.',
      'Sửa lỗi: tay có hai lá cùng hình (vd. Quả Cầu Lửa và Bóng Nước đều là vòng tròn) thì vẽ bị báo "không nhận ra" — giờ nhận bình thường, và ưu tiên lá hợp thể được với món đang cầm.',
    ],
  },
  {
    version: 22,
    date: '2026-12-20',
    title: 'Trùm mới: ⚗️ Lão Giả Kim',
    emoji: '⚗️',
    items: [
      'Trùm thứ 4 (★★★, 160 máu): bậc thầy Hợp Thể — cầm một món là chờ vẽ thêm "bạn đôi" của nó. Nhìn dòng "đang vẽ" của lão để kịp giơ khiên!',
      'Giai đoạn 1 "Pha chế thử": cung + cầu lửa, chảo + nam châm. Giai đoạn 2 "Nồi hơi sôi": bom hơi nước, búa sấm mưa, hồi chiêu nhanh hơn.',
      'Giai đoạn 3 "Hòn Đá Triết Gia": mọi công thức, đòn mạnh hơn 10%, hồi 12 máu và tăng tốc 5 giây.',
      'Ngoại hình riêng: tóc bạc dựng ngược, kính bảo hộ đồng phát sáng, râu dài, áo choàng xanh ngọc.',
      'Thành tựu mới 💥 Nổ Phòng Thí Nghiệm (hạ Lão Giả Kim). "Dẹp Loạn Khu Phố" giờ là hạ 3 trùm khác nhau bất kỳ.',
    ],
  },
  {
    version: 21,
    date: '2026-12-20',
    title: 'Nhiệm vụ hằng ngày & Lịch sử trận',
    emoji: '📜',
    items: [
      'Bảng "📜 Nhiệm vụ hôm nay" trên sảnh: mỗi ngày 3 nhiệm vụ ★ / ★★ / ★★★ (vd. vẽ Hoàn hảo 4 lần, hợp thể 1 lần, thắng trong dưới 60 giây). Ai cũng nhận cùng bộ nhiệm vụ trong ngày.',
      'Xong cả 3 trong ngày → chuỗi 🔥 tăng; bỏ một ngày là chuỗi về 0. Nhiệm vụ vừa xong hiện ngay trong bảng kết quả trận.',
      'Găng tay huyền thoại mới 🖌️ Găng Mực Tàu (sơn mài đen, triện son đỏ, mực trắng): xong 15 nhiệm vụ để mở.',
      '🕘 Lịch sử 20 trận gần nhất: thắng/thua, chế độ, thời gian, máu còn, sát thương, nét Hoàn hảo, món dùng nhiều nhất và số lần hợp thể.',
      'Thành tựu mới: ⚗️ Giả Kim Tập Sự (hợp thể lần đầu), 🧪 Đại Giả Kim (25 lần), 📜 Chăm Chỉ Mỗi Ngày.',
    ],
  },
  {
    version: 20,
    date: '2026-12-20',
    title: 'Hợp Thể: nhập hai món làm một',
    emoji: '⚗️',
    items: [
      'Đang cầm một món, vẽ thêm lá bài "bạn đôi" của nó → hai món nhập làm một, mạnh hơn hẳn (giữ nét vẽ đẹp hơn trong hai lần vẽ).',
      '5 công thức: 🏹+🔥 ☄️ Mũi Tên Lửa (tự tìm mục tiêu) · 🔥+🎈 ♨️ Bom Hơi Nước (ướt sũng 7s) · 🔨+🔫 ⛈️ Búa Sấm Mưa (sóng rộng, choáng lâu) · 🍳+🧲 🥘 Chảo Nam Châm (hút đồ + phản đòn) · 🍜+🌶️ 🍲 Lẩu Phở Thập Cẩm.',
      'Lá bài hợp được sẽ nhấp nháy nhãn ⚗️; lá mới chia sau khi vẽ dễ ra "bạn đôi" của món đang cầm hơn (35%).',
      'Chơi cảm ứng: bấm "⚗️ Hợp" rồi vẽ (bình thường chạm màn hình là dùng vũ khí). Chơi bằng tay thật: cứ ☝️ vẽ tiếp.',
      'Bot cũng biết hợp thể theo đúng luật (Dễ 10% → Ác Mộng 90% khi có cơ hội) — để ý dòng "đang vẽ" của đối thủ!',
      'Danh sách công thức có trong Kho vũ khí trên sảnh.',
    ],
  },
  {
    version: 19,
    date: '2026-12-20',
    title: 'Luyện Vẽ: tập từng hình bùa',
    emoji: '✍️',
    items: [
      'Nút "✍️ Luyện Vẽ" trên sảnh: vẽ thử bất kỳ hình nào, chấm điểm y như trong trận (so với 4 lá bài trên tay), có nét mẫu mờ để tập theo.',
      'Vẽ sai thì báo "trông giống hình gì"; vẽ ra hình na ná mà trong trận vẫn ăn thì nhắc và trừ nửa điểm để sửa tật.',
      '🎯 Ôn 10 hình: tự chọn những hình bạn còn yếu, tổng kết số lần nhận ra, Hoàn hảo và sức mạnh trung bình.',
      'Bảng thành thạo 15 hình × 3 sao: ★ vẽ được · ★★ từng Hoàn hảo · ★★★ đều tay.',
      'Cân bằng: 🎈 Bóng Nước sát thương 7 → 10 (trước đó quá yếu so với các món khác).',
    ],
  },
  {
    version: 18,
    date: '2026-12-20',
    title: 'Đấu Trùm: 3 trùm, mỗi trùm 3 giai đoạn',
    emoji: '👑',
    items: [
      '🧹 Bà Chủ Trọ (★★): dép, chảo → tiền điện nước (bóng nước, súng nước, tổ ong) → CÚP NƯỚC! nổi điên tăng tốc.',
      '📏 Thầy Giám Thị (★★): cung, phi tiêu → ná thun xuyên khiên + nam châm hút đồ → "Hết giờ!" laser và gương phản đòn.',
      '🐲 Rồng Giấy Tết (★★★): pháo hoa → gọi rồng con → lẩu cay, hút máu khi đánh trúng.',
      'Thanh máu trùm có vạch chia giai đoạn; qua mỗi vạch trùm hét, đổi bộ bài, vòng lửa dưới chân to dần.',
      'Thành tựu mới: 👊 Trùm Cũng Phải Gục, 🏮 Dẹp Loạn Khu Phố (hạ cả 3 trùm). Thẻ trùm trên sảnh lưu số lượt, thời gian nhanh nhất và giai đoạn xa nhất.',
    ],
  },
  {
    version: 17,
    date: '2026-12-20',
    title: 'Thành tựu hạng & Găng Vương Miện',
    emoji: '🏆',
    items: [
      '3 thành tựu mới: 🥇 Ánh Vàng (lên Vàng), 💎 Kim Cương Bất Hoại (lên Kim Cương), 👑 Huyền Thoại Sống (lên Huyền Thoại).',
      'Lên Huyền Thoại mở khóa 👑 Găng Vương Miện — găng trắng ngà, đầu ngón mạ vàng, khớp nạm hồng ngọc, mực vẽ màu vàng.',
    ],
  },
  {
    version: 16,
    date: '2026-12-20',
    title: 'Nhạc nền theo đấu trường',
    emoji: '🎵',
    items: [
      'Mỗi sân một giai điệu tự sinh: 🌆 Hoàng hôn lo-fi, 🏮 Chợ đêm rộn ràng, 🏖️ Biển chiều chill, 🌲 Đồi thông sương sớm.',
      'Mỗi trận một đoạn nhạc khác; trống và bass dồn dập dần khi bạn hoặc đối thủ sắp gục.',
      'Bật/tắt riêng bằng "🎵 Nhạc nền" trong phần cài đặt (tắt Âm thanh là tắt luôn nhạc).',
    ],
  },
  {
    version: 15,
    date: '2026-12-20',
    title: 'Leo hạng: Đồng → Huyền Thoại',
    emoji: '👑',
    items: [
      'Thắng máy (Dễ → Ác Mộng) hoặc đấu online để nhận điểm hạng; 6 bậc 🥉 Đồng, 🥈 Bạc, 🥇 Vàng, 💠 Bạch Kim, 💎 Kim Cương, 👑 Huyền Thoại.',
      'Đối thủ càng khó càng nhiều điểm, thua mất ít hơn. Thắng còn nhiều máu và chuỗi thắng được cộng thêm.',
      'Đã lên bậc nào thì thua cũng không rớt khỏi bậc đó. Đánh đối thủ quá yếu so với hạng thì điểm giảm dần — nút "Hợp hạng" gợi ý đối thủ vừa sức.',
      'Hết trận thấy ngay +/− điểm và màn ăn mừng khi lên hạng.',
    ],
  },
  {
    version: 14,
    date: '2026-12-20',
    title: 'Gói vũ khí 3: Bóng nước, Ná thun, Nam châm, Lẩu Thái',
    emoji: '🧲',
    items: [
      '🎈 Bóng Nước (vẽ hình tròn): ném trúng làm đối thủ ướt sũng — 6 giây vẽ chậm hẳn (💦).',
      '🪀 Ná Thun (vẽ chữ V): kéo như cung, viên sỏi xuyên qua khiên (khiên mất 1 lần đỡ) rồi vẫn trúng, nhẹ hơn một chút.',
      '🧲 Nam Châm (vẽ trái tim): khiên hút dính đồ bị ném tới — món đó nằm luôn trong tay bạn, ném trả ngay!',
      '🌶️ Lẩu Thái Cay (vẽ xoắn ốc): hồi chút máu, 7 giây sau mọi đòn đánh đau hơn 30%.',
      'Nam châm chặn được sỏi ná thun nhưng không hút được; đạn của thú triệu hồi cũng không hút được.',
    ],
  },
  {
    version: 13,
    date: '2026-12-20',
    title: 'Hướng dẫn chơi tương tác',
    emoji: '📘',
    items: [
      'Nút "📘 Hướng dẫn chơi" trên sảnh: 4 bước tập với bù nhìn — vẽ bùa, ném, giơ khiên đỡ đòn, ăn bánh mì hồi máu.',
      'Mỗi bước tự đưa đúng lá bài cần dùng, bù nhìn báo trước rồi mới ném chậm để bạn tập đỡ.',
      'Lời hướng dẫn đổi theo cách chơi: cảm ứng hoặc tay thật qua camera.',
    ],
  },
  {
    version: 12,
    date: '2026-12-20',
    title: 'Biểu cảm khi đấu online',
    emoji: '🤝',
    items: [
      'Bấm 💬 cạnh huy hiệu kết nối để gửi nhanh: 👋 Chào, 😂 Haha, 😱 Ối dồi ôi, 🔥 Gắt, 🤝 GG, 😴 Nhanh lên coi.',
      'Đối thủ thấy bong bóng thoại ngay trên đầu nhân vật; mỗi 1,5 giây gửi được một lần.',
    ],
  },
  {
    version: 11,
    date: '2026-12-20',
    title: 'Mỗi đối thủ một tính cách',
    emoji: '💬',
    items: [
      '🦥 Lười Biếng "ăn no rồi tính" — hơi xước là lôi bánh mì ra ăn, hay giơ khiên.',
      '🤖 Rô-bốt Cục Súc "xả đạn" — mê súng nước và cung. 👹 Trùm Khu Phố mê búa sấm và vuốt sói.',
      '💀 Ác Mộng Mùa Thi "triệu hồi & phản đòn" — bị ném là giơ chảo / gương dội lại, khoái thả rồng.',
      'Đối thủ biết nói: mở màn, bị đánh đau, sắp thua, thắng/thua đều có câu riêng 💬.',
    ],
  },
  {
    version: 10,
    date: '2026-12-20',
    title: '3 đấu trường mới',
    emoji: '🏖️',
    items: [
      '🏮 Chợ Đêm — hàng quán mái sọc, đèn lồng, cổng neon nhấp nháy.',
      '🏖️ Bãi Biển Vũng Tàu — cát, dừa, dù che nắng, sóng vỗ, hải âu và ngọn hải đăng xa xa.',
      '🌲 Đồi Thông Đà Lạt — sàn gỗ, rừng thông, hoa cẩm tú cầu và sương sớm.',
      'Chọn đấu trường trên sảnh (hoặc Ngẫu nhiên). Đấu online và Thử Thách Hôm Nay: hai bên cùng một nơi.',
    ],
  },
  {
    version: 9,
    date: '2026-12-20',
    title: 'Thử Thách Hôm Nay',
    emoji: '📅',
    items: [
      'Mỗi ngày một thử thách mới, giống nhau trên mọi điện thoại: 1 đối thủ + 2 luật chơi biến tấu.',
      '12 luật biến tấu: Trọng Lực Mặt Trăng 🌙, Đêm Ma Cà Rồng 🧛, Lễ Hội Gà 🐔, Bão Về 🌪️, Kèo Dưới 🐭, Đòn Nặng 💥…',
      'Lưu số lượt thử, thời gian thắng nhanh nhất và chuỗi ngày thắng liên tiếp 🔥. Thêm 2 thành tựu Điểm Danh & Chuyên Cần.',
    ],
  },
  {
    version: 8,
    date: '2026-12-20',
    title: 'Hồ sơ, 19 thành tựu & găng huyền thoại',
    emoji: '🏆',
    items: [
      'Mỗi trận được ghi vào hồ sơ: số trận, tỉ lệ thắng, combo cao nhất — xem ở bảng "Hồ sơ & thành tựu" trên sảnh.',
      '19 thành tựu: thắng Ác Mộng, thắng không mất máu, 50 nét Hoàn hảo, phản đòn 25 lần, vẽ đủ mọi món, Thánh Gà…',
      'Mở khoá 3 găng huyền thoại: 🐲 Long Ngọc (thắng Ác Mộng), 🌌 Thiên Hà (50 nét Hoàn hảo), 🌃 Neon Sài Gòn (leo hết tháp).',
    ],
  },
  {
    version: 7,
    date: '2026-12-20',
    title: 'Chế độ Leo Tháp',
    emoji: '🗼',
    items: [
      '7 tầng đối thủ mạnh dần tới Trùm Cuối — máu mang sang tầng sau (hồi thêm 40 máu mỗi tầng).',
      'Qua mỗi tầng chọn 1 trong 3 lá bùa: Mũi Nhọn, Tay Nhanh, Quay Lẹ, Da Trâu, Đầu Bếp, Khiên Dày, Ma Cà Rồng, Ngủ Trưa.',
      'Lưu kỷ lục số tầng đã qua ngay trên sảnh.',
    ],
  },
  {
    version: 6,
    date: '2026-12-20',
    title: 'Gói vũ khí mới: 6 món, 4 cơ chế mới',
    emoji: '🎆',
    items: [
      '🎆 Pháo Hoa Tết — bay giữa đường nổ thành 5 tia lửa, khiên khó đỡ hết.',
      '🪃 Nón Lá Bay — ném trượt thì nón tự bay về tay. 🦐 Bom Mắm Tôm — to, dễ trúng, thối inh 7 giây.',
      '🪞 Gương Thần — đòn bay trúng gương là tự dội ngược, không cần vung. 🍜 Phở Bò — hồi máu từ từ.',
      '🐝 Tổ Ong Vò Vẽ — bầy ong chích liên tục, ít máu.',
      'Cân bằng: nhiều mảnh của một đòn (tia pháo, sóng vuốt) trúng cùng lúc chỉ tính 1 nấc combo.',
    ],
  },
  {
    version: 5,
    date: '2026-12-20',
    title: 'Đấu với bạn bè (online)',
    emoji: '👥',
    items: [
      'Mỗi người một điện thoại: tạo phòng → bạn quét QR / nhập mã 5 ký tự là vào.',
      'Kết nối trực tiếp P2P (WebRTC) giữa hai máy; mạng khó thì tự chuyển qua máy chủ.',
      'Hai bên đều đứng như người thật — cùng kích thước, cùng luật hồi chiêu; thấy bạn đang vẽ gì trên không.',
      'Đối thủ là phù thuỷ đội mũ, có huy hiệu P2P + độ trễ (ms), đấu lại một chạm.',
    ],
  },
  {
    version: 4,
    date: '2026-12-19',
    title: 'Hồi chiêu vẽ & vung vũ khí dễ hơn',
    emoji: '⏳',
    items: [
      'Món vừa hiện ra thì phải chờ mới vẽ món mới (tấn công 2s, khiên 1.5s, đồ ăn 3s, triệu hồi 4s) — máy cũng phải chờ như bạn.',
      'Ném / đập / cào lấy cú vung mạnh nhất, không cần thả tay. Vẫn nắm tay sau khi chốt nét? Cứ vung luôn.',
      'Camera: xòe tay vung cũng ném được. Ngắm tự chỉnh nhiều hơn, ngưỡng vung thấp hơn.',
      'Bảng "Có gì mới" này (có nút tắt nếu bạn không thích).',
    ],
  },
  {
    version: 3,
    date: '2026-12-19',
    title: 'Găng tay, tay mượt hơn, vẽ bằng cử chỉ',
    emoji: '🧤',
    items: [
      '9 đôi găng tay (Ma Thuật, Đấm Bốc, Rửa Chén, Vàng Ròng, Rô-bốt, Xương, Hỏa Diệm, Len Noel, Tay Trần) với xem trước 3D.',
      '☝️ một ngón để vẽ · ✊ nắm để chốt · ✌️ hai ngón để xoá nét hoặc bỏ món đang cầm.',
      'Lá bài đang giống sáng lên kèm %, vẽ ≥85% = Hoàn hảo (lá quay lại nhanh x2).',
      'Combo trúng liên tiếp +10% mỗi đòn, chậm hình khi phản đòn / KO.',
      'Tay mượt hơn (lọc One Euro), ống kính góc rộng 0.5x, chỉnh độ nhạy tay.',
    ],
  },
  {
    version: 2,
    date: '2026-12-19',
    title: 'Đấu phép 3D góc nhìn thứ nhất',
    emoji: '🪄',
    items: [
      'Sân đấu 3D tự dựng, camera chỉ bắt tay — không hiện hình camera.',
      'Món đồ cầm trong tay và dùng theo kiểu riêng: ném, khiên, cung, súng, búa, vuốt, laser, ăn, triệu hồi.',
      'Đối thủ vẽ bùa trên không cho bạn đọc ý đồ; vòng đỏ báo chỗ đòn sẽ tới.',
    ],
  },
  {
    version: 1,
    date: '2026-12-19',
    title: 'Ra mắt Doodle Duel',
    emoji: '🎉',
    items: ['Vẽ hình trên lá bài để ra vũ khí, đấu với máy 4 độ khó.', '8 kiểu thời tiết & phân tâm: mưa, gió, sương, cúp điện, động đất, muỗi, quảng cáo, mẹ gọi.'],
  },
]

export const LATEST_RELEASE = RELEASE_NOTES[0].version

/** One page of notes (newest first). */
export function releasePage(page: number, perPage: number): { notes: ReleaseNote[]; pages: number; page: number } {
  const pages = Math.max(1, Math.ceil(RELEASE_NOTES.length / perPage))
  const p = Math.max(0, Math.min(pages - 1, page))
  return { notes: RELEASE_NOTES.slice(p * perPage, p * perPage + perPage), pages, page: p }
}

/** The page dots to show: at most `size`, centred on the current page (so the row fits on a phone). */
export function pageWindow(page: number, pages: number, size = 7): number[] {
  const n = Math.min(size, pages)
  const start = Math.max(0, Math.min(pages - n, page - Math.floor(n / 2)))
  return Array.from({ length: n }, (_, i) => start + i)
}

/** How many releases came out after the one you last saw. */
export function unseenCount(lastSeen: number): number {
  return RELEASE_NOTES.filter((n) => n.version > lastSeen).length
}
