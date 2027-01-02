// Single source of truth for the app version and its release notes.
//
// Shipping a new version = add ONE entry at the top of RELEASES (and the same
// number in package.json — a test keeps the two in step). Everything else
// (header badge, "Có gì mới" block, Settings, update toast) reads from here.
//
// Keep notes short but complete: one line per change, written for the person
// using the app, no implementation details.

export type ChangeKind = 'new' | 'improve' | 'fix'

export interface Change {
  kind: ChangeKind
  text: string
}

export interface Release {
  /** Semver: feature → minor, fixes only → patch. */
  version: string
  /** YYYY-MM-DD */
  date: string
  title: string
  changes: Change[]
}

const n = (text: string): Change => ({ kind: 'new', text })
const i = (text: string): Change => ({ kind: 'improve', text })
const f = (text: string): Change => ({ kind: 'fix', text })

/** Newest first. */
export const RELEASES: Release[] = [
  {
    version: '1.171.0',
    date: '2027-01-02',
    title: 'Real Action: Ban Nhạc Mochi và Bắt Ma',
    changes: [
      n('Ban Nhạc Mochi: mỗi người một nhạc cụ, chơi chung một bài, ai lỡ nhịp thì bài thủng một nốt'),
      i('Hành trình đồng đội có thêm chuyến đi xa 8 game, không game nào lặp lại'),
      n('Bắt Ma: mỗi người một đèn pin rọi gác mái tối, hai đèn chụm lại thì bắt nhanh gấp ba'),
    ],
  },
  {
    version: '1.170.0',
    date: '2027-01-02',
    title: 'Real Action: Mê Cung Tối và Bóng Chuyền Bãi Biển',
    changes: [
      n('Mê Cung Tối: TV tối om, bản đồ nằm trên điện thoại đồng đội, chỉ đường cho người cầm đèn'),
      n('Bóng Chuyền Bãi Biển: hai đội qua lưới, người này đỡ, đồng đội đập, đúng lúc thì bóng càng nhanh'),
    ],
  },
  {
    version: '1.169.0',
    date: '2027-01-02',
    title: 'Real Action: 8 game đồng đội mới và Hành trình đồng đội',
    changes: [
      n('Tâng Bóng: cả nhà giữ bóng bay không chạm đất, bóng tới đầu ai người đó vung tay'),
      n('Đánh Quái: cùng đập một lúc thì quái đau gấp đôi, quái phun kẹo thì nghiêng né'),
      n('Xếp Bánh: thay phiên thả bánh xây chung một tháp, lệch là bị cắt bớt'),
      n('Diễn Đi, Đoán Nào: điện thoại hiện từ bí mật cho một người diễn, cả nhà đoán trên máy mình'),
      n('Phi Thuyền Hô Hào: việc của bạn hiện trên máy người khác, phải hô cho nhau mới lái được'),
      n('Kéo Cưa Lừa Xẻ: hai bên chung một cái cưa, thay phiên kéo đúng nhịp, mỗi lúc một nhanh'),
      n('Nghiêng Mâm: cả nhà cùng nghiêng một cái mâm, lăn bi ăn kẹo mà không lọt lỗ'),
      n('Đua Thuyền Rồng: hai đội đua nhau, chèo cùng lúc với đồng đội thì thuyền mới lướt'),
      n('Hành trình đồng đội: cả nhà chơi liền các game chung, xem gom được bao nhiêu trên 12 sao'),
      n('Nút "Chơi đồng đội" trong danh sách game, lọc ra những game chơi chung'),
    ],
  },
  {
    version: '1.168.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: vào phòng nhanh, quét giấy dễ',
    changes: [
      i('Vào phòng chơi với bạn gần như ngay lập tức, hết kẹt ở chữ đang vào phòng'),
      i('Sang app khác hay tắt màn hình rồi quay lại thì tự nối lại'),
      n('Chọn kết nối Tự chọn, Cùng Wi-Fi hoặc Internet, và thấy ngay nhanh chậm ra sao'),
      i('Quét giấy như quét mã QR: giữ yên một giây là vào trận, không phải đi qua đi lại'),
      n('Quét chưa được thì nói rõ vì sao: tối, xa hay thiếu tờ giấy'),
    ],
  },
  {
    version: '1.167.1',
    date: '2027-01-02',
    title: 'Real Action: phần tập',
    changes: [
      f('Người tập xong cuối cùng cũng kịp thấy "Chuẩn rồi!" trước khi TV đếm ngược'),
    ],
  },
  {
    version: '1.167.0',
    date: '2027-01-02',
    title: 'Xây Nhà: bản vẽ hôm nay',
    changes: [
      n('Mỗi ngày một bản vẽ, ai cũng cùng mẫu, thi xem ai xây nhanh. Có trong mục Mới hôm nay'),
      i('Trang Xây Nhà hiện ra nhanh hơn: phần 3D tải sau, trang không phải chờ'),
      f('Chiến Tranh: giá lính ba chữ số không còn bị cắt trên máy nhỏ cầm ngang'),
    ],
  },
  {
    version: '1.166.0',
    date: '2027-01-02',
    title: 'AR: thêm bản vẽ, khoe kết quả ngày',
    changes: [
      n('Xây Nhà thêm 5 bản vẽ: vịt vàng, rô-bốt, nhà sàn, cối xay gió và Khuê Văn Các'),
      n('Mục Mới hôm nay có nút khoe: gửi cả ngày của bạn cho bạn bè trong một tin nhắn'),
      f('Xây Nhà cầm ngang: ba nút bên trái không còn đè lên nhau, hàng khối không che tâm ngắm'),
      f('Chiến Tranh cầm ngang trên máy nhỏ: nút Tấn công không còn nằm dưới nút tuyệt chiêu'),
    ],
  },
  {
    version: '1.165.0',
    date: '2027-01-02',
    title: 'AR: mới hôm nay',
    changes: [
      n('Trang AR có mục Mới hôm nay: trận lạ, đêm ma, ba lỗ gôn, chuông domino, câu đố, bấm là vào thẳng'),
      n('Săn Ma có đêm hôm nay: mỗi ngày một loại ma làm chủ, ai cũng gặp cùng một bầy'),
      i('Xây theo bản vẽ mượt hơn khi giữ nút Xây, và không che tâm ngắm khi cầm máy ngang'),
      f('Xây Nhà: bản vẽ dở không còn mất khi xây xong ở phòng bạn, không đè lên nhà mới mở'),
      f('Pháo Hoa: về trễ sau 0 giờ thì không đếm ngược nữa; Gôn, Domino tự đổi bài khi sang ngày mới'),
    ],
  },
  {
    version: '1.164.0',
    date: '2027-01-02',
    title: 'Chiến Tranh: trận hôm nay',
    changes: [
      n('Mỗi ngày một trận với luật lạ, áp cho cả hai bên: vàng gấp đôi, cấm cung, viện binh...'),
      n('Ai cũng gặp cùng một trận, có sao và đếm số ngày thắng liền. Nằm đầu mục Chiến dịch'),
    ],
  },
  {
    version: '1.163.0',
    date: '2027-01-02',
    title: 'Thú giấy mới, thử thách domino mới',
    changes: [
      n('Đấu Trên Giấy có Mèo: tụ lực nhanh gần gấp đôi, nhưng mình nhẹ nên dễ bay'),
      n('Và Voi: nặng nhất, vòi dài, đi chậm'),
      n('Leo thang thêm trận 16 tới 20, trận cuối gặp rồng vua và voi chúa trên giấy dầu'),
      n('Domino thêm thử thách 11 tới 15: hai con sông, ốc sên, người gác cổng, đại nhạc hội'),
    ],
  },
  {
    version: '1.162.0',
    date: '2027-01-02',
    title: 'Real Action: Chèo Thuyền và Ru Ngủ',
    changes: [
      n('Chèo Thuyền: cả nhà chung một đội, cùng nghiêng máy lái thuyền hái hoa sen, né đá'),
      n('Ru Ngủ: đung đưa máy qua lại đúng nhịp cho bé ngủ, mạnh tay quá là bé khóc'),
      n('Ai cũng xin chơi được game mình thích: TV và người chọn game thấy ngay, bấm là chơi'),
      n('Người đang chọn game có thể nhường quyền chọn cho bạn khác'),
      i('Điện thoại chọn game gọn hơn: cài đặt gom thành một hàng, game mới nằm trên đầu'),
      f('Màn kết quả: dòng kỷ lục không còn đè lên nhân vật đang nhảy'),
    ],
  },
  {
    version: '1.161.0',
    date: '2027-01-02',
    title: 'Săn Ma: thêm 5 đêm, 3 loại ma',
    changes: [
      n('Ma kẹo dẻo: hút được thì nó tách làm hai ma con, phải hút tiếp cả hai'),
      n('Ma ninja: bạn nhìn là nó lẻn ra sau lưng, quay nhanh hơn nó mới bắt được'),
      n('Đêm 11 tới 15, đêm cuối có ma chúa dẫn cả nhà tới'),
      i('Hàng nút Pháo Hoa gọn lại, không còn xuống dòng'),
    ],
  },
  {
    version: '1.160.0',
    date: '2027-01-02',
    title: 'Xây Nhà: xây theo bản vẽ',
    changes: [
      n('Nút 📐 Bản vẽ: chọn một trong 10 mẫu, hình mờ hiện giữa phòng, đi quanh lấp từng lớp'),
      n('Có Chùa Một Cột, Tháp Rùa, thuyền buồm, tên lửa, mèo, xe buýt, lâu đài…'),
      n('Xây dở thì lần sau vào xây tiếp, xong có ghi thời gian nhanh nhất'),
    ],
  },
  {
    version: '1.159.0',
    date: '2027-01-02',
    title: 'Gôn: sân hôm nay',
    changes: [
      n('Mỗi ngày ba lỗ mới tự sinh, ai mở máy cũng được sân giống nhau, chơi trong phòng cũng được'),
      n('Xong cả ba lỗ thì khoe số gậy, bạn bè bấm link là vào đúng sân đó'),
    ],
  },
  {
    version: '1.158.0',
    date: '2027-01-02',
    title: 'Pháo Hoa: đếm ngược đón Tết',
    changes: [
      n('Nút 3·2·1: số từ 10 đếm ngược trên trời rồi cả trời cùng nổ, tiếp theo là lời chúc của bạn'),
      n('Hẹn đếm ngược đúng 0 giờ trong Tuỳ chọn, để máy mở là tự chạy'),
      n('5 loại pháo mới: hoa mai, ngôi sao, mặt cười, cá chép, cầu vồng'),
      f('Domino: gõ chữ xong chạm ra ngoài thì bàn phím tự cất'),
    ],
  },
  {
    version: '1.157.0',
    date: '2027-01-02',
    title: 'Real Action: Húc Văng, Ném Vòng, Nhớ Điệu',
    changes: [
      n('Húc Văng: đứng trên quả bóng, nghiêng máy bốn phía để lăn, húc bạn khác văng khỏi sân'),
      n('Ném Vòng: nghiêng máy để ngắm, vung tay ném vòng vào cổ vịt đang bơi ngang hồ'),
      n('Nhớ Điệu: Mochi múa mẫu, bạn nhớ rồi làm lại đúng thứ tự; mỗi lượt dài thêm một động tác'),
      n('Giải đấu có giải dài 7 game, và không còn xếp hai game mạnh tay liền nhau'),
      n('Màn kết quả có nút "Game khác bất kỳ" để chơi nối tiếp luôn'),
      f('Mochi Bảo: đặt máy nằm phẳng được nhận nhanh gấp đôi'),
    ],
  },
  {
    version: '1.156.0',
    date: '2027-01-02',
    title: 'Domino: viết chữ và xếp tranh',
    changes: [
      n('Gõ tên hay lời nhắn có dấu, chạm sàn là cả chữ dựng lên, đẩy một cái đổ hết như làn sóng'),
      n('5 bức tranh: trái tim, mặt cười, cờ đỏ sao vàng, mèo, hoa mai'),
      n('Giấu hình: quân nào cũng trắng, đổ xuống mới lộ. Gửi link cho bạn bè thành lời nhắn bí mật'),
    ],
  },
  {
    version: '1.155.0',
    date: '2027-01-02',
    title: 'Đấu Trên Giấy: mặt sân mới',
    changes: [
      n('3 mặt sân có luật riêng: giấy dầu trơn tuột, quạt thổi đổi chiều, mưa đồ'),
      n('5 trận leo thang mới trên các mặt sân đó, trận cuối là Rồng bão'),
    ],
  },
  {
    version: '1.154.0',
    date: '2027-01-02',
    title: 'Săn Ma: đồ nghề cho Đêm không ngủ',
    changes: [
      n('Cứ qua 3 đợt có ba món đồ hiện ra trước mặt, hút món nào thì được món đó'),
      n('9 món: động cơ khoẻ, loa to, áo mưa, tia lan, keo dính… nhặt trùng thì mạnh thêm'),
      n('Chơi chung thì cả nhóm cùng dùng, Bình tim đỡ được bạn đã gục đứng dậy'),
    ],
  },
  {
    version: '1.153.0',
    date: '2027-01-02',
    title: 'Gôn: Sân Nhà Máy',
    changes: [
      n('Sân thứ tư với 6 lỗ mới: băng chuyền, kim đồng hồ, thang máy, bánh răng, ba cánh cổng, dây chuyền'),
    ],
  },
  {
    version: '1.152.0',
    date: '2027-01-02',
    title: 'Xây Nhà: bày biện trong nhà',
    changes: [
      n('11 món đồ nhỏ trong mục Đồ sẵn: bàn tròn, ghế đôn, chậu hoa, chậu mai, chậu đào, hộp quà, bánh kem…'),
      n('Nến đặt lên bàn được, ban đêm sáng như đèn'),
      n('Hai góc bày sẵn: Góc Tết và Tiệc trà'),
    ],
  },
  {
    version: '1.151.0',
    date: '2027-01-02',
    title: 'Game AR: điện thoại thứ hai làm tờ giấy',
    changes: [
      n('Không có máy in: quét mã QR bằng máy thứ hai là tờ giấy hiện lên ngay'),
      i('Tờ giấy nằm trên điện thoại hay máy tính bảng thì sân chơi vẫn to như dùng giấy A4, không bị thu nhỏ'),
    ],
  },
  {
    version: '1.150.0',
    date: '2027-01-02',
    title: 'Real Action: Gõ Trống và danh sách game gọn hơn',
    changes: [
      n('Gõ Trống: bánh lăn theo nhạc, chạm vòng tròn thì vung tay gõ, bánh mì dài thì lắc liên tục'),
      f('Lắc hoặc chạy thật nhanh không còn bị đếm thiếu: càng nhanh càng được nhiều'),
      i('Chọn game theo loại: Mạnh tay, Khéo tay, Nhanh mắt; game mới có nhãn riêng'),
      i('Chọn đại một game: ưu tiên game tối nay chưa chơi'),
    ],
  },
  {
    version: '1.149.0',
    date: '2027-01-02',
    title: 'Real Action: thêm 3 game mới',
    changes: [
      n('Đi Dây: nghiêng điện thoại giữ thăng bằng để đi hết sợi dây, gió thổi là lảo đảo'),
      n('Bơm Bóng: lắc máy bơm bóng thật to rồi buộc lại trước khi nổ'),
      n('Chuyền Bom: bom rơi trúng ai thì lắc thật nhanh cho văng sang người khác'),
    ],
  },
  {
    version: '1.148.4',
    date: '2027-01-02',
    title: 'Real Action: sửa Nhảy Dây',
    changes: [
      f('Nhảy Dây nhận cả cú nhảy nhỏ và tay cầm mềm, không còn tính vấp oan sau khi tiếp đất'),
      n('Nhảy Dây luôn có nút NHẢY! trong lúc chơi, phòng khi máy không nhận cảm biến'),
    ],
  },
  {
    version: '1.148.3',
    date: '2027-01-02',
    title: 'Game AR: tờ giấy trên máy khác không tự tắt',
    changes: [
      f('Hiện tờ giấy trên máy khác: màn hình luôn sáng; máy nào không cho thì có lời nhắc'),
    ],
  },
  {
    version: '1.148.2',
    date: '2027-01-02',
    title: 'Real Action: điện thoại làm TV gọn hơn',
    changes: [
      f('Điện thoại nằm ngang làm TV: phòng chờ hiện đủ mã QR, mã phòng và các nút, không phải cuộn'),
    ],
  },
  {
    version: '1.148.1',
    date: '2027-01-02',
    title: 'Real Action: Nhảy Dây công bằng hơn',
    changes: [
      f('Nhảy Dây phân biệt nhún gối với nhảy thật: nhún lấy đà không mất lượt, lò cò bừa thì vẫn vấp'),
      i('Trang Real Action dùng chung nền giấy chấm với trong game'),
      f('Mochi Bảo: chữ xếp hạng không còn che mặt nhân vật đang nhảy mừng'),
    ],
  },
  {
    version: '1.148.0',
    date: '2027-01-02',
    title: 'Real Action: nét sáp mới, 2 game mới, đấu đội',
    changes: [
      i('Hình vẽ lại bằng nét sáp đậm trên giấy chấm: viền dày, tô đan chéo, màu rõ hơn trên TV'),
      n('Game mới Nhảy Dây: cả nhà nhảy thật qua một sợi dây dài, dây quay nhanh dần và biết lừa'),
      n('Game mới Mochi Bảo: TV ra lệnh, làm theo thật nhanh; lệnh thiếu chữ "Mochi bảo" là bẫy'),
      n('Mochi Bảo đọc lệnh thành tiếng khi TV có giọng tiếng Việt, bé chưa biết chữ cũng chơi được'),
      n('Mục "Thử tay cầm" ở phòng chờ: xem máy có nhận ra bạn nghiêng, vung, nhảy, bước không'),
      n('Giải đấu chia được 2 đội: bốc thăm 2 người một đội, thiếu người thì bạn máy vào'),
      n('Ván cuối của Giải đấu nhân đôi điểm, thua xa vẫn lật được'),
      n('Hết Giải đấu, bấm "Nhận giấy khen" để lưu hay gửi ảnh có nhân vật, danh hiệu và điểm của bạn'),
      i('Sau mỗi ván, điện thoại cho biết mình đang hạng mấy hay đội mình được bao nhiêu điểm'),
    ],
  },
  {
    version: '1.147.0',
    date: '2027-01-02',
    title: 'Real Action: Hứng Quả, Bưng Phở và Chế độ bé',
    changes: [
      n('Game mới Hứng Quả: nghiêng máy trái phải, nhân vật đội rổ chạy theo hứng quả, né sâu rơi'),
      n('Game mới Bưng Phở: đặt máy nằm phẳng như khay, bước tại chỗ thật nhanh mà đừng làm đổ tô'),
      n('Chế độ bé: bật trên điện thoại của bé để được nới tay ở cả 9 game, chơi ngang người lớn'),
      n('Lúc thử động tác, điện thoại có hình minh hoạ cách cầm và cách vung cho từng game'),
      n('Hết Giải đấu, mỗi người nhận một danh hiệu theo game mình chơi giỏi nhất, như Mắt đại bàng'),
      n('Nút "Chọn đại một game"; phòng chờ trên TV lần lượt kể kỷ lục và vài mẹo'),
      i('Lỡ tải lại trang giữa trận thì chơi tiếp từ chỗ cũ, người chọn game vẫn bấm được nút'),
      i('Có bạn máy chơi cùng thì điện thoại thật không còn bị chậm trên TV không có WebRTC'),
      i('Lực vung tay học riêng cho từng game, vung mạnh ở Đập Niêu không làm khó Câu Cá nữa'),
      i('iPhone kêu bíp cả khi gạt im lặng và sau cuộc gọi; thử rót trà không còn bị kẹt'),
    ],
  },
  {
    version: '1.146.0',
    date: '2027-01-02',
    title: 'Game AR khoác áo đất nặn',
    changes: [
      i('Xây Nhà, Gôn, Săn Ma, Đấu Trên Giấy, Domino nặn lại bằng đất: bo tròn, màu ấm, bóng mềm'),
      i('Nút và bảng của các game này và trang AR màu kem, bo tròn, dễ bấm; trời tối thì đổi sang tím dịu'),
      n('Xây Nhà: đặt khối thì khối lún rồi nảy nhẹ, tung chút bụi; phá khối thì rơi vụn đất'),
      i('Ảnh giới thiệu trên trang AR chụp lại theo hình mới'),
    ],
  },
  {
    version: '1.144.0',
    date: '2027-01-02',
    title: 'Real Action: nhạc nền, dừng ván giữa chừng',
    changes: [
      n('Người chọn game dừng được ván đang chơi: giữ nút "Giữ để dừng" một giây'),
      n('TV có nhạc nền tự soạn, riêng Đèn Xanh Đèn Đỏ thì nhạc tắt đúng lúc đèn đỏ. Có nút Tắt nhạc'),
      n('Ở phòng chờ và bảng điểm, lắc điện thoại hoặc chạm vào nhân vật là nó nhảy lên trên TV'),
    ],
  },
  {
    version: '1.143.0',
    date: '2027-01-02',
    title: 'Real Action: giải đấu gọn hơn, thấy kỷ lục',
    changes: [
      i('Giải đấu bốc thăm 4 game, khoảng 6 phút là xong, giải sau ưu tiên game chưa chơi'),
      n('Mở một game trong danh sách là thấy kỷ lục của từng cỡ và ai đang giữ'),
      n('iPhone không rung được trên trang web thì giờ kêu bíp thay cho rung'),
      i('Bạn máy vào kéo co giúp khi bạn chơi một mình sẽ tự về lúc đổi game'),
    ],
  },
  {
    version: '1.142.0',
    date: '2027-01-02',
    title: 'Real Action: game mới Kéo Co',
    changes: [
      n('Game mới Kéo Co: chia hai đội, nghe "hò… dô!" rồi giật tay đúng chữ "dô" để kéo dây về phía mình'),
      n('Giật lệch nhịp thì dây không nhúc nhích, đội thua ngã xuống bùn. Chơi một mình có bạn máy kéo cùng'),
      i('Nhiều người cùng hạng nhất thì TV đọc tên cả nhóm, chỉ hoà thật mới ghi "Hoà nhau!"'),
    ],
  },
  {
    version: '1.141.0',
    date: '2027-01-02',
    title: 'Real Action: game mới Rót Trà',
    changes: [
      n('Game mới Rót Trà: điện thoại là bình trà, nghiêng máy để rót, tới vạch đỏ thì dựng thẳng lại'),
      n('Ai rót lệch ít nhất thì thắng, rót tràn ly bị cộng thêm 60 ml. Cỡ khó có khăn che mất ly'),
      i('Bảng kết quả trên điện thoại ghi thêm tổng điểm của bạn ở Đếm Chim, Đập Niêu và Rót Trà'),
    ],
  },
  {
    version: '1.140.0',
    date: '2027-01-02',
    title: 'Real Action: game mới Câu Cá',
    changes: [
      n('Game mới Câu Cá: cá cắn thì điện thoại rung, giật cần thật nhanh rồi xoay tay quay dây kéo cá lên'),
      n('Ai câu đủ cá trước thì thắng: 3, 4 hoặc 5 con. Cỡ khó có cá chỉ rỉa mồi để lừa bạn giật sớm'),
      i('Danh sách game trên điện thoại gọn lại, chạm vào game nào thì mở ra chọn cỡ của game đó'),
    ],
  },
  {
    version: '1.139.0',
    date: '2027-01-02',
    title: 'Real Action: bạn máy và giải đấu',
    changes: [
      n('Bạn máy: chơi một mình vẫn có đối thủ, thêm tối đa 3 bạn, sức tự chỉnh cho vừa với bạn'),
      n('Giải đấu: chơi lần lượt mọi game, TV tự sang game tiếp theo, ai nhiều điểm nhất thì nâng cúp'),
      i('Đã thử động tác một lần thì cả buổi không phải thử lại'),
      i('Đập Niêu tự học lực tay của từng người ở bước thử, trẻ em vung nhẹ vẫn nhận'),
    ],
  },
  {
    version: '1.138.0',
    date: '2027-01-02',
    title: 'Real Action: thế giới Mochi vẽ sáp màu, game mới Đập Niêu',
    changes: [
      n('Toàn bộ Real Action vẽ lại kiểu sáp màu: 8 bạn Mochi, sân chơi, tay cầm và trang giới thiệu'),
      n('Game mới Đập Niêu: niêu đất hiện ra thì vung tay đập thật nhanh, ai phản xạ nhanh hơn thì thắng'),
      n('Mức khó của Đập Niêu có tổ ong để lừa: đập nhầm hoặc đập sớm là bị phạt'),
      n('Bảng điểm là bục bánh kem, ai thắng đứng tầng cao nhất'),
      i('Máy nhẹ và máy mạnh giờ cùng một hình; máy mạnh nét hơn và nét vẽ rung nhẹ như phim vẽ tay'),
      i('Máy không nhận cảm biến vẫn chơi được Đập Niêu bằng cách chạm màn hình'),
    ],
  },
  {
    version: '1.137.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: thành trì khổng lồ',
    changes: [
      n('Toàn bộ lính, thành và sân được vẽ lại kiểu truyện tranh góc cạnh, có viền đen'),
      n('Ba thành trì khổng lồ: núi đá cổng đầu lâu, lâu đài tháp nhọn, pháo đài có đài chỉ huy'),
      n('Lên đời: thành mới trồi lên trong cột sáng, mặt đất bên bạn đổi theo thời đại'),
      n('Tắt nền thì sau trận là núi lửa, núi tuyết hoặc thành phố lên đèn, tuỳ thời đại của bạn'),
      n('Mưa đá rực lửa, mưa tên cháy, bom nổ khói; thành sắp sập thì bốc cháy'),
      n('Tuỳ chọn của mọi game AR có Đồ hoạ game: Nhẹ, Đẹp (có khử răng cưa), Nét nhất'),
      i('Thành của bạn tự mờ đi khi đứng chắn giữa mắt bạn và trận đánh'),
      i('Nút mua lính có hình đúng người lính; thanh thời đại cho biết sắp lên đời chưa'),
      i('Hai đội đổi sang đỏ và xanh tươi hơn cho dễ phân biệt'),
    ],
  },
  {
    version: '1.136.0',
    date: '2027-01-02',
    title: 'Real Action: chọn nhân vật và game Đèn Xanh Đèn Đỏ',
    changes: [
      n('Game mới Đèn Xanh Đèn Đỏ: đèn xanh thì chạy tại chỗ, đèn đỏ đứng im, nhúc nhích là lùi 8 bước'),
      n('Chọn nhân vật lúc vào phòng, đổi lại được ở phòng chờ. Con nào có người lấy thì hiện tên người đó'),
      n('Thêm 4 nhân vật: Thỏ, Gấu Trúc, Gà Con và Khỉ, tổng cộng 8 con'),
      i('Máy nhớ nhân vật của bạn cho lần sau'),
      i('Đếm Chim: bấm bừa ở vòng đông không còn lợi hơn đếm thật'),
    ],
  },
  {
    version: '1.135.0',
    date: '2027-01-02',
    title: 'Real Action: điện thoại cũng làm TV được',
    changes: [
      f('Tay cầm không còn kẹt ở "Chưa thấy TV" khi TV đã hiện nhân vật, và nối nhanh hơn'),
      n('Dùng điện thoại hay máy tính bảng làm TV, cầm dọc hay ngang đều vừa màn hình'),
      f('Đổi giữa Máy nhẹ và Máy mạnh không còn làm rớt phòng'),
      f('Bản 3D: nhìn từ xa vẫn thấy rõ các lớp giấy trên cuộn'),
    ],
  },
  {
    version: '1.134.0',
    date: '2027-01-02',
    title: 'Game mới: Real Action, TV là sân khấu, điện thoại là tay cầm',
    changes: [
      n('Trên TV, gõ địa chỉ web rồi thêm /tv. Điện thoại quét mã QR là vào chơi, từ 1 đến 4 người'),
      n('Quấn Giấy: cầm chắc điện thoại, xoay tròn tay thật nhanh để quấn hết cuộn giấy trước'),
      n('Đếm Chim: có bao nhiêu con chim thì bấm bấy nhiêu lần, sai bị cộng 6 giây'),
      n('Hai bản hình cho TV: Máy nhẹ cho trình duyệt trong TV, Máy mạnh hình 3D cho laptop cắm HDMI'),
      n('Máy không có cảm biến thì vuốt vòng tròn trên màn hình thay cho xoay tay'),
    ],
  },
  {
    version: '1.133.0',
    date: '2027-01-02',
    title: 'Game AR: tắt nền, chơi giữa trời đêm',
    changes: [
      n('Tuỳ chọn của mọi game AR có nút Tắt nền camera: chỉ còn sân chơi giữa trời đêm'),
      n('Trời có sao, trăng, dãy núi ở chân trời, xoay theo đúng hướng máy; ảnh và video cũng vậy'),
      n('Máy nhớ lựa chọn cho lần sau; lúc quét tờ giấy thì vẫn thấy căn phòng'),
    ],
  },
  {
    version: '1.132.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: vùng đất mới',
    changes: [
      n('Chiến dịch có chương 4 với 4 màn mới, trong đó có đêm bão tuyết và hai pho tượng thức giấc'),
      n('Đồi tuyết: rừng thông phủ tuyết giữa đường làm chậm quân, đá che trước thành'),
      n('Sa mạc: phế tích rải rác, chỗ nào cũng có lối vòng ra sau lưng địch'),
      n('Huy chương Nhà thám hiểm cho ai qua hết 4 màn mới'),
    ],
  },
  {
    version: '1.131.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: trận với máy chạy nhanh gấp đôi',
    changes: [
      n('Trong trận với máy, ⋯ → Tốc độ trận: nhanh ×2, dùng được cho Sinh tồn và Chiến dịch'),
      i('Lúc tự tay cầm một người lính thì trận tự về tốc độ thường'),
    ],
  },
  {
    version: '1.130.0',
    date: '2027-01-02',
    title: 'Xây Nhà: dơi đêm, giờ thì phải có nóc nhà',
    changes: [
      n('Canh đêm: từ đêm 3 có dơi bay qua tường, phải ngước lên mà ném'),
      n('Lợp mái 3 × 3 trên đống lửa thì dơi bị chặn lại, hở một ô là nó chui vào'),
      n('Đồ sẵn có thêm Mái che: chạm một cái là lợp xong'),
    ],
  },
  {
    version: '1.129.0',
    date: '2027-01-02',
    title: 'Xây Nhà: ban ngày xây, ban đêm giữ lửa',
    changes: [
      n('Xây Nhà, nút Canh đêm: quái bò ra từ bóng tối, chạm vào chúng để giữ đống lửa không tắt'),
      n('Tường nhà bạn chặn chúng thật: chúng đi vòng tìm cửa, hoặc gặm tường, đá thì gặm lâu hơn gỗ'),
      n('Thắp đèn ngoài tường thì chúng chậm và yếu dần, nuôi chó thì chó cắn giúp'),
      n('Xây chung thì cả phòng cùng canh một đống lửa, càng đông người quái càng đông'),
      n('Qua đêm 3, 6, 10 thì mở khối phát sáng mới: đèn lồng, pha lê, đá sao'),
      i('Đêm sau đông hơn đêm trước; nhà của bạn không mất khối nào'),
    ],
  },
  {
    version: '1.128.0',
    date: '2027-01-02',
    title: 'Sinh tồn có thẻ thưởng, và hai người cùng giữ một thành',
    changes: [
      n('Chiến Tranh Trên Bàn, Sinh tồn: cứ hai đợt được chọn một trong ba thẻ thưởng'),
      n('14 loại thẻ: lính hồi máu, đá rơi báo thù, tân binh tới giúp, nỏ nạp nhanh…'),
      n('Cùng giữ thành: hai điện thoại chung một thành, chung vàng, thay phiên chọn thẻ'),
      n('Lấy lại thẻ cũ thì mạnh thêm, tối đa ba lần; hết trận xem lại bộ thẻ của mình'),
      i('Sinh tồn: quân địch dai dần về sau, để bộ thẻ mạnh vẫn có đối thủ'),
    ],
  },
  {
    version: '1.127.0',
    date: '2027-01-02',
    title: 'Xem căn nhà tự mọc lên trong phòng',
    changes: [
      n('Xây Nhà: bấm Xem nhà tự mọc, từng khối rơi vào chỗ theo điệu nhạc cho tới nóc'),
      n('Quay nhà tự mọc: nhà vừa xong là có video để gửi bạn bè'),
      n('Nhiệm vụ hôm nay có thêm việc cho Cầm quân ở Chiến Tranh Trên Bàn'),
      n('Nhà bạn bè gửi qua link cũng tự mọc lên khi bạn mở lần đầu'),
      i('Các game mượt hơn: không còn khựng một nhịp khi hiệu ứng hiện ra lần đầu'),
      f('Xây Nhà: ảnh và video có lúc thiếu mất căn nhà'),
      f('Gôn: xem máy đánh mẫu xong, quả bóng hiện lại để bạn đánh'),
      f('Săn Ma: máy hút không còn tự chạy khi sang đêm mới'),
      f('Chiến Tranh Trên Bàn: vòng ngắm không còn kẹt lại khi trận kết thúc giữa lúc đang kéo'),
      f('Xây chung: khách dựng mảng tường hay sàn lớn không còn bị mất bớt khối'),
      f('Mở nhà từ kho rồi vẫn bấm Hoàn tác để lấy lại nhà cũ được'),
      f('Thú nuôi thả xa tờ giấy cũng biết đi'),
      f('Mạng chập chờn lúc vào game: có thông báo thử lại thay vì đứng mãi ở 0%'),
      f('Săn Ma: chủ phòng tải lại trang thì bạn bè không còn bị đứng hình'),
      f('Gôn: rớt mạng rồi vào lại vẫn giữ điểm các lỗ đã đánh'),
      f('Gôn: sân tự vẽ dày cọc nảy không còn làm bóng bay xuyên tường'),
      f('Đấu Trên Giấy: ai bỏ ra ngoài quá 15 giây thì máy đánh thay tới khi họ vào lại'),
      f('Sinh tồn và Đêm không ngủ: thoát giữa chừng vẫn lưu kỷ lục'),
      f('Xếp quân: sang câu đố tiếp theo luôn chọn sẵn đúng loại lính được dùng'),
    ],
  },
  {
    version: '1.126.0',
    date: '2027-01-02',
    title: 'Tự tay cầm một người lính ra trận',
    changes: [
      n('Chiến Tranh Trên Bàn: chạm một lính, bấm Cầm quân rồi dùng cần gạt tự chạy, tự đánh'),
      n('Nút Ra đòn: chém trúng mọi kẻ địch đứng quanh, cung và xe thì bắn một phát thật mạnh'),
      n('Đếm số địch tự tay hạ, thêm hai huy chương, lính ngã thì cầm tiếp ngay lính gần nhất'),
      i('Trang AR ghi rõ mỗi game chơi được mấy người, chơi trên bàn hay quanh cả phòng'),
      n('Đấu với bạn cũng cầm được, lính do người chơi cầm có vòng sáng và mũi tên trên đầu'),
      f('iPhone đời cũ (iOS 15) không còn bị văng khi chơi AR cùng bạn bè'),
    ],
  },
  {
    version: '1.125.0',
    date: '2027-01-02',
    title: 'Có cuộc gọi cũng không mất ván',
    changes: [
      n('Pháo hoa: tạo phòng tới sáu người, ai bắn quả nào cả phòng đều thấy nổ đúng chỗ đó'),
      n('Pháo hoa: nút "Quay cả màn", một chạm là có video trọn màn để gửi bạn bè'),
      f('Camera bị cuộc gọi hay app khác lấy mất: game báo và mở lại được, ván đang chơi còn nguyên'),
      f('Chuyển sang app khác rồi quay lại thì tiếng có lại'),
      i('Vào game nhanh hơn: bộ bám không gian tải sẵn lúc bạn còn đang xem trang, và giữ lại lâu hơn'),
      i('Trang game gọn hơn: chơi rồi thì phần hướng dẫn in giấy thu thành một dòng'),
    ],
  },
  {
    version: '1.124.0',
    date: '2027-01-02',
    title: 'Chúc mừng năm mới: Pháo Hoa Quanh Phòng',
    changes: [
      n('Game AR mới: chạm lên trời là pháo hoa nổ ngay trong phòng, sáu loại pháo, ba cỡ bàn, phòng, sân'),
      n('Lời chúc bạn gõ nở thành chữ trên trời, có dấu tiếng Việt'),
      n('Gửi cả màn trình diễn bằng link: bạn bè mở lên xem ngay trong phòng mình'),
    ],
  },
  {
    version: '1.123.0',
    date: '2027-01-02',
    title: 'Domino: thử thách mỗi ngày',
    changes: [
      n('Mỗi ngày một thử thách domino mới, ai cũng giống nhau, máy đã tự giải trước nên chắc chắn làm được'),
    ],
  },
  {
    version: '1.122.0',
    date: '2027-01-02',
    title: 'Quay video trong game AR',
    changes: [
      n('Giữ nút 📷 để quay video 30 giây cả căn phòng lẫn game, có tiếng game, rồi gửi bạn bè'),
      n('Quay được ở cả sáu game AR, cũng có trong mục Tuỳ chọn. Không thu tiếng trong phòng bạn'),
      i('Domino khi xoay ngang máy: nút gọn lại, chừa nhiều sàn hơn để xếp'),
    ],
  },
  {
    version: '1.121.0',
    date: '2027-01-02',
    title: 'Nhiệm vụ AR mỗi ngày',
    changes: [
      n('Trang AR có ba nhiệm vụ nhỏ mỗi ngày, mỗi cái ở một game, xong cả ba được 3 sao mở mũ'),
      n('Đếm số ngày liền làm xong; xong nhiệm vụ nào thì báo ngay trong game'),
    ],
  },
  {
    version: '1.120.0',
    date: '2027-01-02',
    title: 'Xếp domino cùng bạn bè',
    changes: [
      n('Phòng domino tới sáu người: rải cùng lúc, mỗi người một màu, thấy ngón tay của nhau'),
      n('Ai bấm Đẩy thì hàng đổ trên mọi máy, kèm bảng ai xếp bao nhiêu quân'),
    ],
  },
  {
    version: '1.119.0',
    date: '2027-01-02',
    title: 'Game AR mới: Domino Quanh Phòng',
    changes: [
      n('Vuốt ngón tay trên sàn là domino mọc theo, giữ yên rồi đi quanh phòng thì mọc theo bước chân'),
      n('Đẩy một cái đổ cả hàng, mỗi quân là một nốt nhạc: 4 bài và chế độ ngẫu hứng'),
      n('10 thử thách rung chuông: tường, vũng nước, bóng lăn, bình hoa dễ vỡ. Có gợi ý và máy làm mẫu'),
      n('Xếp tự do tới 400 quân, chạm một cái có trái tim, xoắn ốc, con sóng, bông hoa'),
      n('Gửi hàng domino cho bạn bè bằng link. Ba cỡ quân: 5 cm, 13 cm và 34 cm'),
    ],
  },
  {
    version: '1.118.0',
    date: '2027-01-02',
    title: 'Xây Nhà: thu nhỏ lên bàn, gửi nhà cho bạn bè',
    changes: [
      n('Nút Thu nhỏ: cả căn nhà thành mô hình trên bàn, ngồi một chỗ mà xây'),
      n('Nút Gửi trong kho nhà: bạn bè mở link là dựng được đúng căn nhà đó ở phòng mình'),
      i('Kho nhà có hình từng căn'),
      n('Xếp quân: nút tua nhanh ×2 khi ngồi xem hai đội đánh nhau'),
      n('Bấm Vào trong nhà: mô hình lớn dần lên quanh bạn, đúng kích thước thật'),
    ],
  },
  {
    version: '1.117.0',
    date: '2027-01-02',
    title: 'Mũ cho thú giấy',
    changes: [
      n('Đấu Trên Giấy: 8 chiếc mũ cho thú, từ nón lá tới vương miện, bạn cùng phòng cũng nhìn thấy'),
      n('Mũ mở dần theo tổng số sao bạn có ở mọi game AR'),
      i('Các trận khó của Leo thang: đối thủ cũng đội mũ riêng'),
      n('Gôn: chủ phòng chọn được sân tự vẽ, cả phòng cùng đánh những lỗ bạn vẽ'),
    ],
  },
  {
    version: '1.116.0',
    date: '2027-01-02',
    title: 'Chơi AR không cần in giấy',
    changes: [
      n('Cả năm game AR: không có tờ giấy thì nhắm vào mặt bàn hay sàn nhà rồi bấm Đặt ở đây'),
      n('Đặt xong chỉnh được to nhỏ, cao thấp, xoay. Game đứng chờ trong lúc bạn chỉnh'),
      i('Tờ giấy vẫn giúp đứng yên hơn, và vẫn cần khi bạn bè chơi chung một phòng ngoài đời'),
    ],
  },
  {
    version: '1.115.0',
    date: '2027-01-02',
    title: 'Game AR mới: Săn Ma Quanh Phòng',
    changes: [
      n('Săn Ma Quanh Phòng: phòng bạn tối đi, ma bay quanh bốn phía, lia máy tìm rồi giữ tay để hút'),
      n('Quét tờ giấy một lần rồi cứ nhìn quanh, nhìn lên, nhìn xuống, không cần thấy nó nữa'),
      n('7 loại ma: ma nhát trốn khi bị nhìn, ma tàng hình chỉ hiện khi rọi trúng, ma chúa ném ba cục nhầy'),
      n('10 đêm có sao, thêm Đêm không ngủ để phá kỷ lục'),
      n('Săn chung tới 4 người, mỗi người một máy, hai máy cùng hút một con thì nhanh gấp đôi'),
      n('Sổ tay săn ma ghi lại từng loại ma bạn đã bắt'),
      i('Gôn: bãi cỏ phủ lên tờ giấy, sân trông liền một khối với mặt bàn'),
    ],
  },
  {
    version: '1.114.0',
    date: '2027-01-02',
    title: 'Trang game AR mới',
    changes: [
      i('Trang AR có ảnh thật của từng game, và cho biết bạn đang chơi tới đâu'),
      i('Tải tờ giấy định vị ngay ở trang AR, một tờ dùng cho cả bốn game'),
    ],
  },
  {
    version: '1.113.0',
    date: '2027-01-02',
    title: 'Tự vẽ sân gôn',
    changes: [
      n('Gôn Quanh Phòng: tự vẽ lỗ bằng ngón tay, có tường, nước, cát, băng, dốc, hầm, cối xay'),
      n('Máy tự đánh thử lỗ bạn vẽ để tính số gậy chuẩn, và báo nếu không có đường vào'),
      n('Gửi link lỗ tự vẽ để thách bạn bè'),
      n('Bí một lỗ thì bấm Xem máy đánh mẫu'),
    ],
  },
  {
    version: '1.112.0',
    date: '2027-01-02',
    title: 'Game AR mới: Gôn Quanh Phòng',
    changes: [
      n('Gôn Quanh Phòng: sân gôn mini hiện trên bàn, trên sàn, hoặc to bằng cả phòng'),
      n('18 lỗ trên 3 sân: bãi cát, hồ nước, cối xay, dốc, băng trơn, đường hầm, khối trượt'),
      n('Kéo ngón tay ra sau rồi thả để đánh, các chấm cho biết bóng sẽ lăn đi đâu'),
      n('Chơi một mình lấy sao, hoặc chuyền máy cho nhau tới 4 người'),
      n('Mỗi người một máy: tới 6 người cùng đánh một lỗ, thấy bóng của nhau lăn'),
    ],
  },
  {
    version: '1.111.0',
    date: '2027-01-02',
    title: 'Đấu Trên Giấy: thêm chế độ Bóng giấy',
    changes: [
      n('Bóng giấy: húc quả bóng giấy vào gôn hai đầu tờ A4, được 5 bàn trước là thắng'),
      n('Đá với máy một đấu một hoặc hai đấu hai, hoặc mời bạn vào phòng đá chung'),
      n('Người thuận tay trái đổi được nút Đánh sang bên trái trong Tuỳ chọn'),
    ],
  },
  {
    version: '1.110.0',
    date: '2027-01-02',
    title: 'Xây Nhà Quanh Mình: xây nhanh, thú nuôi và ban đêm',
    changes: [
      n('Nút Tường và Sàn: giữ Đặt ở góc đầu, lia máy tới góc cuối rồi thả là xong cả mảng'),
      n('10 món dựng sẵn đặt một chạm: cây, cầu thang, bàn ghế, sofa, giường, hồ nước, tháp, nhà nhỏ'),
      n('Nuôi mèo, chó, gà, thỏ: tự đi lại trong nhà, trèo lên khối, lại gần nhìn thì nó mừng'),
      n('6 loại khối mới: nước, len đỏ, len vàng, len xanh, than, vàng'),
      n('Ban đêm: cả phòng tối lại, đèn bạn đặt sẽ sáng lên'),
      n('Cất tới 8 căn nhà trên máy, lúc nào cũng mở lại được'),
      i('Hoàn tác lấy lại cả mảng vừa xây trong một lần bấm'),
    ],
  },
  {
    version: '1.109.0',
    date: '2027-01-02',
    title: 'Game AR mới: Đấu Trên Giấy',
    changes: [
      n('Thú giấy đứng lên từ tờ A4, đẩy nhau rơi khỏi mép. Càng bị thương càng bay xa'),
      n('4 con thú với lối đánh riêng, 5 món đồ rơi xuống, mép giấy bị xé dần'),
      n('Leo thang 10 trận có sao, hoặc đấu tự do với 1 tới 3 máy'),
      n('Đấu 2 tới 4 người, mỗi người một điện thoại, cùng quét một tờ giấy'),
      i('Chiến Tranh Trên Bàn: phần cách chơi viết gọn lại'),
    ],
  },
  {
    version: '1.108.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: huy chương và nút bấm theo ý bạn',
    changes: [
      n('12 huy chương: hạ trùm, thắng không mất lính nào, trụ tới đợt 20, giải câu đố 7 ngày liền'),
      n('Trong Tuỳ chọn: nút mua lính gọn thành một hàng để thấy sân rộng hơn'),
      n('Trong Tuỳ chọn: chuyển nút Bắn sang bên trái cho người thuận tay trái'),
    ],
  },
  {
    version: '1.107.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: Sinh tồn và câu đố mỗi ngày',
    changes: [
      n('Sinh tồn: từng đợt quân kéo tới, đợt sau đông hơn đợt trước, bảy đợt lại có một trùm. Đua kỷ lục'),
      n('Câu đố hôm nay: mỗi ngày một đội quân mới, ai cũng giống nhau, giải liên tiếp để giữ chuỗi ngày'),
      n('Nút chụp ảnh trong cả hai game AR: trận đấu hay căn nhà nằm ngay trên cảnh thật, lưu hoặc gửi bạn'),
      i('Máy mức Vừa nhận ra khi bạn chỉ dùng một loại lính và sẽ tìm cách khắc'),
      i('Mỗi bản đồ có màu cỏ riêng. Sân Xếp quân gọn hơn, không còn vòng mỏ vàng'),
    ],
  },
  {
    version: '1.106.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: Xếp quân',
    changes: [
      n('Kiểu chơi Xếp quân: đặt lính lên bàn bằng ngón tay, bấm Đánh rồi xem hai đạo quân lao vào nhau'),
      n('Tám câu đố: quân địch đứng sẵn, dùng càng ít vàng để thắng thì càng nhiều sao'),
      n('Xếp quân đấu với máy hoặc với bạn: cùng số vàng, không ai thấy đội hình của ai cho tới lúc đánh'),
      i('Thắng trận thì lính nhảy mừng và có pháo hoa'),
    ],
  },
  {
    version: '1.105.0',
    date: '2027-01-02',
    title: 'Chiến Tranh Trên Bàn: chiến dịch 12 màn',
    changes: [
      n('Chiến dịch 12 màn qua ba thời đại, mỗi màn một cách chơi riêng và có 3 sao để lấy'),
      n('Ba con trùm: ma mút chúa, vua khổng lồ và rô-bốt thống soái'),
      n('Bốn bản đồ: đồng cỏ, hồ lớn, đèo đá, rừng thưa. Lính tự đi vòng, vào rừng thì khó trúng tên'),
      n('Cách thắng mới: giữ mỏ để được 200 điểm trước, chọn được cả khi đấu với bạn'),
      f('Camera quay lệch nhịp thì sân về lại đúng tờ giấy nhanh hơn nhiều'),
      i('Vẽ nhẹ hơn khi nhiều lính'),
    ],
  },
  {
    version: '1.104.0',
    date: '2027-01-02',
    title: 'AR: sân nằm sát mặt bàn, điều khiển dễ hơn',
    changes: [
      i('Sân và nhà bám sát tờ giấy, hết lơ lửng khi đi quanh bàn, kể cả khi bàn hơi nghiêng'),
      i('Sân mỏng hơn, bóng ôm theo mép sân'),
      n('Chiến Tranh Trên Bàn: nút Chỉnh sân trong Tuỳ chọn để tự nâng, hạ từng 5 mm và xoay sân'),
      n('Chạm lính rồi chạm chỗ muốn đến, khoanh vòng để chọn cả nhóm, chạm địch để bắn nỏ'),
      n('Kéo nút mua lính ra sân thì lính ra lò chạy thẳng tới đó. Tuyệt chiêu cũng kéo ra sân để ngắm được'),
      n('Hướng dẫn từng bước ngay trong trận đầu, và bảng thành tích cuối trận'),
      i('Chơi được khi xoay ngang điện thoại'),
      n('Chọn số hình mỗi giây cho camera và game. Tự chọn là mức cao nhất mà máy theo kịp'),
    ],
  },
  {
    version: '1.103.0',
    date: '2027-01-01',
    title: 'Chiến Tranh Trên Bàn: sân dài hơn',
    changes: [
      i('Hai thành cách nhau xa hơn gần một nửa, lính vẫn to như cũ. Sân dài 80 cm, 1,35 m hoặc 2 m'),
      i('Lúc Giữ, hai đội đứng ngoài tầm cung của nhau. Chưa gặp địch thì lính chạy nhanh hơn'),
      n('Khi thành tự sập, bên giữ nhiều mỏ vàng hơn sẽ sập chậm hơn'),
      f('Máy không còn đứng yên khi đã đầy quân, hết cảnh hai bên nhìn nhau tới hoà'),
    ],
  },
  {
    version: '1.102.0',
    date: '2027-01-01',
    title: 'Chiến Tranh Trên Bàn: lên đời, kéo lính, tranh mỏ vàng',
    changes: [
      n('Lên đời từ Đồ đá tới Trung cổ rồi Hiện đại: lính, thành và nỏ đổi hẳn hình dáng, mạnh hơn'),
      n('Chạm vào lính rồi kéo tới chỗ bạn muốn, giữ yên nửa giây để kéo cả nhóm'),
      n('Bốn mỏ vàng ngoài sân để hai bên tranh nhau, giữ được thì có thêm vàng và chiến công'),
      n('Bốn loại quân mới: lính giáo, kỵ binh, máy công thành và quân y'),
      n('Tuyệt chiêu mỗi thời: Mưa đá, Mưa tên, Không kích. Nhấn giữ để ngắm, thả tay để đánh'),
      n('Dùng vàng nâng vũ khí, giáp, nỏ hoặc vá thành'),
      i('Sân rộng ngang hơn và cân bằng lại toàn bộ, loại quân nào cũng có quân khắc nó'),
      i('Thêm Sổ quân ở trang chờ: ai thắng ai, thời nào mở quân nào'),
    ],
  },
  {
    version: '1.101.0',
    date: '2027-01-01',
    title: 'Game mới: AR Chiến Tranh Trên Bàn',
    changes: [
      n('Chiến Tranh Trên Bàn: sân cỏ, hai thành và lính tí hon đánh nhau ngay trên bàn của bạn'),
      n('Đào vàng, mua lính kiếm, lính cung, khổng lồ, ra lệnh Thủ, Giữ hoặc Tấn công'),
      n('Tự ngắm nỏ bằng điện thoại: đi vòng quanh bàn hay cúi xuống để tìm góc bắn'),
      n('Đấu với máy (Dễ, Vừa, Khó) hoặc hai người, mỗi người một điện thoại'),
      n('Dùng chung tờ giấy với Xây Nhà, sân dài 60 cm, 1 m hoặc 1,5 m'),
    ],
  },
  {
    version: '1.100.1',
    date: '2027-01-01',
    title: 'AR Xây Nhà: để yên máy thì nhà đứng yên',
    changes: [
      f('Giữ yên máy thì khối bớt rung hẳn; xoay hay bước đi thì nhà vẫn theo kịp'),
      f('Nhìn lại tờ giấy thì nhà lệch vài cm được chỉnh từ từ, không giật về chỗ'),
      f('Khối mờ đang ngắm không còn nhảy qua lại giữa hai ô khi tay hơi run'),
      i('Viền khối mịn hơn'),
    ],
  },
  {
    version: '1.100.0',
    date: '2027-01-01',
    title: 'AR Xây Nhà: xây chung với bạn bè',
    changes: [
      n('Xây chung tối đa 6 người: tạo phòng, gửi link, QR hoặc mã, mỗi người một điện thoại'),
      n('Cả nhóm quét cùng một tờ giấy là thấy chung một căn nhà, ai đặt hay phá khối mọi máy đều thấy'),
      n('Mỗi người một màu, tên nổi ngay chỗ họ đang đứng và khung màu ở ô họ đang ngắm'),
      n('Mất mạng vẫn xây tiếp được, nối lại là tự khớp; Hoàn tác chỉ gỡ khối của chính bạn'),
      i('Nhà chung lưu trên máy chủ phòng; chỉ chủ phòng đổi cỡ khối, đặt nhà mẫu và xoá hết'),
    ],
  },
  {
    version: '1.99.0',
    date: '2027-01-01',
    title: 'AR Xây Nhà: chạy mượt hơn',
    changes: [
      i('Vẽ nhẹ hơn nhiều để lia máy mượt hơn; khối bớt nét hơn một chút và không còn đổ bóng lên nhau'),
      i('Máy nào vẫn chậm thì game tự giảm độ nét để giữ độ mượt'),
      n('Tuỳ chọn có nút Camera 60 hình/giây (thử nghiệm), hiện trên máy có camera quay được 60 hình'),
      i('Chép kết quả có thêm số hình/giây của màn hình và camera'),
    ],
  },
  {
    version: '1.98.0',
    date: '2027-01-01',
    title: 'AR: xây nhà khối ngay trong phòng bạn (bản thử)',
    changes: [
      n('Mục AR trong Games: game chơi ngay trong phòng bạn, nhìn qua camera điện thoại'),
      n('Xây Nhà Quanh Mình: quét tờ giấy đặt giữa sàn một lần, xây nhà khối rồi đi vòng quanh nhà'),
      n('12 loại khối, cạnh từ 10 cm đến 1 m, có nhà mẫu chưa nóc; công trình tự lưu trên máy'),
      n('Nhìn lại tờ giấy thì game báo nhà đã lệch bao nhiêu rồi tự chỉnh về đúng chỗ'),
    ],
  },
  {
    version: '1.97.0',
    date: '2027-01-01',
    title: 'Chộp Màu: thêm máy phụ lên bàn',
    changes: [
      n('Chộp Màu: ai có máy dư thì cho vào làm máy phụ, không có màu, chỉ thêm chỗ cho màu nhảy tới'),
      n('Mở link phòng trên máy dư rồi bấm Làm máy phụ, không cần nhập tên; tối đa 8 máy phụ mỗi phòng'),
      n('Trong phòng chờ, đổi qua lại giữa người chơi và máy phụ được; chủ phòng bỏ được máy phụ khỏi bàn'),
      i('Máy phụ không có trong bảng xếp hạng; ván vẫn cần ít nhất 2 người chơi'),
    ],
  },
  {
    version: '1.96.0',
    date: '2026-12-31',
    title: 'Chộp Màu: cả nhóm đặt điện thoại lên bàn',
    changes: [
      n('Chộp Màu trong Board Games: 2–8 người, mỗi người một máy, vào phòng bằng mã 4 số hoặc quét QR'),
      n('Mỗi người một màu và một hình riêng, đổi được sang màu còn trống trước khi chơi'),
      n('Chủ phòng bấm Bắt đầu, mọi máy cùng đếm ngược 5 giây để cả nhóm đặt điện thoại lên bàn'),
      n('Màu của bạn hiện trên một máy bất kỳ: chạm trúng được 1 điểm rồi màu nhảy ngay sang máy khác'),
      n('Thỉnh thoảng có ô ×2 được 2 điểm và ô nhiễu xám gây rối, chủ phòng tắt được cả hai'),
      n('Chọn ván 30, 45, 60 hoặc 90 giây; hết giờ mọi máy cùng hiện bảng xếp hạng và người thắng'),
      n('Chơi ván nữa ngay, phòng nhớ số ván mỗi người đã thắng; ai vào trễ thì chơi từ ván sau'),
    ],
  },
  {
    version: '1.95.0',
    date: '2026-12-31',
    title: 'Ô tìm kiếm đọc cron và ngày tốt, vá lỗi sau khi dùng thử lại',
    changes: [
      n('Ô tìm kiếm đọc biểu thức cron: gõ 30 8 * * 1-5 là ra câu tiếng Việt và lần chạy tới'),
      n('Gõ ngày tốt tháng 2 hay ngày tốt khai trương tháng 2 để có ngay ba ngày đẹp đầu tháng'),
      n('Gõ tên giả hoặc sđt giả để lấy nhanh một họ tên, một số di động bịa khi test form'),
      f('Trang chủ: để máy mở qua nửa đêm, dòng ngày hôm nay tự sang ngày mới'),
      f('Lô Tô: hàng số trúng trong khung KINH nằm gọn một dòng trên điện thoại'),
      f('Hash: nút HMAC trên điện thoại không còn bị xuống hai dòng'),
      f('Ghép PDF: dòng Đã tạo không còn hiện dung lượng cũ sau khi đổi tuỳ chọn'),
      f('JWT: token bị bỏ trống chữ ký không còn bị ghi nhầm là alg: none'),
    ],
  },
  {
    version: '1.94.0',
    date: '2026-12-31',
    title: 'Ghép ảnh thành PDF, mã 2FA cho khoá test',
    changes: [
      n('Image Tools: ghép nhiều ảnh thành một file PDF ngay trên máy: hai mặt CCCD, đơn đã ký, hoá đơn'),
      n('Sắp lại thứ tự trang, xoay từng ảnh 90°, xem trước từng trang trên khổ giấy đã chọn'),
      n('Chọn khổ A4 dọc, A4 ngang, theo từng ảnh hoặc vừa khít ảnh; lề không, hẹp, vừa'),
      n('Giới hạn dung lượng file PDF 1, 2, 5 MB hoặc tự nhập: ảnh nặng được nén cho vừa'),
      n('Mật Khẩu: xem mã 2FA (TOTP) của khoá test ngay trên trang, khỏi mở ứng dụng xác thực'),
      n('Dán link otpauth:// là tự điền thuật toán, số chữ số và chu kỳ; có mã trước và mã kế tiếp'),
      n('Tạo khoá test sinh khoá ngẫu nhiên kèm mã QR; khoá 2FA không lưu vào máy và không gửi đi'),
    ],
  },
  {
    version: '1.93.0',
    date: '2026-12-31',
    title: 'Ký tham số như cổng thanh toán, kiểm tra chữ ký JWT',
    changes: [
      n('Hash: kiểu Ký tham số, dán JSON, query string hay các dòng key=value để ký như cổng thanh toán'),
      n('Hash: thấy đúng chuỗi ký kèm số byte, copy để so với log bên kia'),
      n('Hash: chọn thứ tự tham số, trường bỏ ra, bỏ giá trị rỗng, URL-encode, dấu nối, chỉ nối giá trị'),
      n('Hash: dữ liệu có sẵn chữ ký thì tự đối chiếu, báo khớp thuật toán nào và viết dạng gì'),
      n('Encode: JWT kiểm tra được chữ ký HS256, HS384, HS512 bằng khoá bí mật, báo đúng hay sai'),
      n('Encode: tạo JWT để test, sửa header và payload, đặt hạn 5 phút, 1 giờ, 1 ngày rồi ký'),
      i('Encode: JWT không chữ ký và loại cần public key (RS, ES, PS) có lời giải thích rõ'),
    ],
  },
  {
    version: '1.92.0',
    date: '2026-12-31',
    title: 'Góc Tết trên trang chủ',
    changes: [
      n('Trang chủ có Góc Tết: Bầu Cua, Lô Tô, Bốc Lì Xì, chọn ngày tốt, lịch nghỉ Tết, nghỉ phép, chia tiền'),
      n('Góc Tết tự hiện từ 45 ngày trước Tết đến rằm tháng Giêng, kèm đếm ngược tới mùng 1'),
      n('Bấm ✕ để ẩn Góc Tết cho mùa Tết này; tắt Hiệu ứng ngày lễ trong Cài đặt cũng ẩn luôn'),
    ],
  },
  {
    version: '1.91.0',
    date: '2026-12-31',
    title: 'Ba công cụ mới cho dev: Dữ Liệu Mẫu, Cron, cURL',
    changes: [
      n('Dữ Liệu Mẫu: tạo dữ liệu test kiểu Việt Nam gồm họ tên, SĐT, email, địa chỉ, công ty, số tiền'),
      n('Dữ Liệu Mẫu: 4 mẫu một chạm là Khách hàng, Giao dịch thanh toán, Nhân viên, Đơn hàng'),
      n('Dữ Liệu Mẫu: xuất JSON, CSV, SQL INSERT, TSV; cùng seed ra cùng dữ liệu, có link gửi đồng nghiệp'),
      n('Cron: dán biểu thức, đọc ra một câu tiếng Việt và giải thích từng ô phút, giờ, ngày, tháng, thứ'),
      n('Cron: xem 10 lần chạy kế tiếp theo giờ máy bạn và một múi giờ khác, kèm còn bao lâu'),
      n('Cron: dựng nhanh bằng lịch mẫu hoặc chọn giờ và các thứ trong tuần; báo rõ ô nào sai'),
      n('cURL: dán lệnh curl, kể cả Copy as cURL từ Chrome, Firefox, để xem URL, header, cookie, body'),
      n('cURL: đổi sang fetch, axios, Python, Go, PHP, Java, hoặc viết lại lệnh curl cho gọn'),
      n('cURL: tự che token, cookie, API key, mật khẩu để dán vào ticket; lệnh không được gửi đi hay lưu lại'),
    ],
  },
  {
    version: '1.90.0',
    date: '2026-12-31',
    title: 'Bốc Lì Xì, chọn ngày tốt trong Lịch Âm',
    changes: [
      n('Bốc Lì Xì trong Board Games: khay lì xì Tết trên một máy, chuyền tay nhau, mỗi người bốc một bao'),
      n('Tự xếp khay theo số bao và mệnh giá, hoặc chia ngẫu nhiên một tổng tiền, tổng luôn khớp'),
      n('Mở bao là thấy số tiền, lời chúc Tết và tiếng chuông nhẹ; bấm nhầm thì chủ nhà hoàn tác'),
      n('Bảng tổng kết ai được bao nhiêu, 👑 cho người hên nhất, copy kết quả gửi nhóm chat'),
      n('Lịch Âm: tab Chọn ngày tìm ngày hoàng đạo cho khai trương, cưới hỏi, động thổ, chuyển nhà, xuất hành'),
      n('Lọc bỏ ngày Tam nương, Nguyệt kỵ, chỉ cuối tuần, hoặc chỉ ngày có trực hợp việc định làm'),
      n('Mỗi ngày đẹp có giờ hoàng đạo, đếm ngược, Copy gửi cả nhà và Lưu nhắc'),
      i('Lịch tháng đánh dấu ✦ ngày hoàng đạo; ngày đang chọn ghi rõ tên thần, trực, Tam nương, Nguyệt kỵ'),
    ],
  },
  {
    version: '1.89.0',
    date: '2026-12-31',
    title: 'Lô Tô ngày Tết',
    changes: [
      n('Lô Tô trong Board Games: một máy kêu số, mỗi người một tờ dò trên điện thoại'),
      n('Người kêu: số to giữa màn hình, bảng 90 số, tự kêu mỗi 5, 8, 12 giây, lùi số kêu nhầm'),
      n('Đọc số thành tiếng Việt với lời rao vui kiểu hội chợ; có thể chỉ đọc số hoặc tắt tiếng'),
      n('Tờ dò đúng kiểu giấy: 3 hàng 9 cột, chạm để dò, đủ một hàng là hiện KINH kèm hàng số'),
      n('Có người hô Kinh: nhập số vé, máy hiện lại đúng tờ dò và báo kinh thật hay kinh nhầm'),
      n('Mời người chơi bằng mã QR hoặc mã phòng 4 ký tự; tải lại trang giữa ván không mất gì'),
      f('Chia Tiền: số tiền từng người từ trăm triệu trở lên không còn tràn khỏi khung trên điện thoại'),
      f('Markdown: số tiền trong bảng không còn bị ngắt đôi trên điện thoại, cả bản xem và file .html'),
      f('Lucky Wheel: toàn màn hình trên điện thoại, bốc nhiều giải không còn che mất phần trên bánh xe'),
      f('Trang báo lỗi không còn hiện số phiên bản khi bạn đã tắt hiện thông tin phiên bản'),
    ],
  },
  {
    version: '1.88.0',
    date: '2026-12-31',
    title: 'Chúc mừng năm mới, Tính Lương so sánh hai mức lương',
    changes: [
      n('Trang chủ chúc mừng năm mới vào 1/1 và mùng 1–3 Tết, kèm một màn pháo hoa ngắn'),
      n('Đêm 31/12 và đêm giao thừa: đếm ngược từng giây từ 18:00, đúng 0 giờ tự bắn pháo hoa'),
      n('Chạm vào lời chúc để bắn pháo hoa lần nữa; Cài đặt có công tắc Hiệu ứng ngày lễ'),
      n('Tính Lương: so sánh hai mức lương cạnh nhau, chênh bao nhiêu mỗi tháng và cả năm'),
      n('Tính Lương: bấm +5%, +10%, +15%, +20% hoặc tự nhập để xem tăng lương về túi được bao nhiêu'),
      n('Tính Lương: xem cả năm có tháng 13, thưởng Tết: tổng thực nhận, thuế, bảo hiểm, công ty chi'),
      n('Tính Lương: lương theo ngày và theo giờ, 22 hoặc 26 ngày công, để báo giá khi làm tự do'),
      n('Tính Lương: Copy tóm tắt để gửi qua chat, Copy link mở lại đúng mọi con số đã nhập'),
    ],
  },
  {
    version: '1.87.0',
    date: '2026-12-31',
    title: 'Ẩn thông tin phiên bản theo mặc định',
    changes: [
      n('Cài đặt có công tắc Hiện thông tin phiên bản, mặc định tắt'),
      i('Khi tắt: trang chủ không còn số phiên bản và khối Có gì mới, thông báo có bản mới không kèm số'),
    ],
  },
  {
    version: '1.86.1',
    date: '2026-12-30',
    title: 'Bầu Cua: bàn đông người',
    changes: [
      f('Bầu Cua: bàn 8 người thì tên xếp một hàng vuốt ngang, nút Lắc nằm ngay màn hình đầu trên điện thoại'),
    ],
  },
  {
    version: '1.86.0',
    date: '2026-12-30',
    title: 'Bầu Cua ngày Tết',
    changes: [
      n('Bầu Cua trong Board Games: 2–8 người chơi chung một máy, chỉ tính xu cho vui, không tiền thật'),
      n('Bấm vào hình để đặt thẻ xu 5, 10, 20, 50; giữ lâu hoặc bật Rút để lấy lại; thấy rõ ai đặt hình nào'),
      n('Lắc bát có tiếng lắc và tiếng mở bát, tắt được; có thể bật lắc máy để lắc bát trên điện thoại'),
      n('Tự tính thắng thua từng người sau mỗi ván, hình trúng sáng lên; có nhà cái hoặc chơi với làng'),
      n('Giữ nguyên cược để đặt lại như ván trước; hết xu thì chủ nhà cho mượn 50 xu để chơi tiếp'),
      n('Lịch sử 20 ván gần nhất và con nào ra nhiều nhất; ván đang chơi được lưu lại'),
    ],
  },
  {
    version: '1.85.0',
    date: '2026-12-30',
    title: 'Chia Tiền: chia không đều, phí và VAT, nhắc nợ, ảnh tổng kết',
    changes: [
      n('Chia Tiền: chia không đều theo phần (An 2 phần, Bình 1 phần) hoặc gõ số tiền riêng cho vài người'),
      n('Thấy ngay mỗi người phải trả bao nhiêu cho khoản đó; số tiền riêng vượt tổng thì không lưu được'),
      n('Thêm phí phục vụ, VAT, giảm giá vào khoản chi, hiện rõ 450.000 + 5% + 8% = 510.300đ'),
      n('Nút Copy lời nhắn ở từng lượt chuyển: lời nhắc nợ lịch sự, kèm số tài khoản người nhận nếu có'),
      n('Ảnh tổng kết: một tấm ảnh gồm tổng chi, phần từng người, ai trả ai, để gửi nhóm'),
      i('Copy tất cả gom tài khoản nhận thành một mục riêng; danh sách Ai trả ai gọn hơn trên điện thoại'),
      i('Bản chia sẻ chỉ xem cũng copy được lời nhắn và lưu ảnh tổng kết'),
    ],
  },
  {
    version: '1.84.0',
    date: '2026-12-30',
    title: 'So Sánh Văn Bản: xem cạnh nhau, nhảy tới chỗ khác, tải patch',
    changes: [
      n('So Sánh Văn Bản: xem hai bản cạnh nhau trên màn hình rộng, điện thoại vẫn một cột'),
      n('Nút ↑ ↓ nhảy tới chỗ khác kế tiếp, có đếm kiểu 3/12 và luôn nằm trên đầu khi cuộn'),
      n('Thống kê số dòng thêm, bớt, giống nhau và phần trăm giống nhau của hai bản'),
      n('Tải file .patch; nút Dán cho từng bản; bỏ qua dòng trống; sắp xếp dòng trước khi so'),
      i('Chỉ hiện chỗ khác bật, tắt được; gõ vẫn mượt khi mỗi bản dài 5.000 dòng'),
      f('Patch luôn đúng nguyên văn hai bản, kể cả file rỗng và dòng cuối không xuống dòng'),
      f('So Sánh Văn Bản từ chối file ảnh, PDF, file nén thay vì hiện ký tự rác'),
      f('Nút Back, tìm kiếm, cài đặt ở đầu mọi tool to hơn, dễ bấm trên điện thoại'),
      f('Cài đặt, Task Queue, Ma Sói: mấy nút nhỏ được nới ra cho dễ bấm'),
    ],
  },
  {
    version: '1.83.1',
    date: '2026-12-30',
    title: 'Vá nhỏ sau khi dùng thử lại',
    changes: [
      f('Image Tools: ảnh PNG đã đủ nhẹ thì giữ nguyên PNG khi đặt giới hạn dung lượng, không đổi sang JPEG'),
      f('Mã QR: mã chứa ký tự đảo chiều chữ không còn được hiện thành link bấm được'),
    ],
  },
  {
    version: '1.83.0',
    date: '2026-12-30',
    title: 'Lucky Wheel chia đội, Mã QR thêm loại mã và lịch sử quét',
    changes: [
      n('Lucky Wheel: Chia đội theo số đội hoặc số người mỗi đội, chia lại, copy kết quả gửi nhóm'),
      n('Lucky Wheel: bốc nhiều mục một lượt, tới 20 tên không trùng, có giải nhất, nhì, ba'),
      n('Lucky Wheel: viết Phở x3 để mục đó dễ trúng gấp 3; có cột % khả năng trúng'),
      n('Lucky Wheel: Copy link danh sách, bạn bè mở là có vòng quay giống hệt'),
      n('Lucky Wheel: chế độ toàn màn hình để chiếu TV; nút tắt, bật tiếng được nhớ'),
      f('Lucky Wheel: hai ô cạnh nhau không còn trùng màu khi số mục là 13, 25, 37'),
      n('Mã QR: thêm mã gọi điện, SMS, email, vị trí bản đồ, sự kiện lịch'),
      n('Mã QR: chọn màu chắc chắn quét được, cỡ ảnh, mức sửa lỗi, viền, dòng chữ dưới mã'),
      n('Mã QR: dán mỗi dòng một mã để tạo hàng loạt, lưu ZIP hoặc in trên một trang'),
      n('Mã QR: nhớ 20 mã đã quét gần nhất trên máy; nhận ra số điện thoại, SMS, email, vị trí, sự kiện'),
      f('Mã QR: ảnh PNG lưu trên điện thoại đúng cỡ đã chọn, không còn to gấp 2–3 lần'),
    ],
  },
  {
    version: '1.82.0',
    date: '2026-12-30',
    title: 'Lịch Âm: nghỉ lễ và xin nghỉ phép ngày nào lợi nhất',
    changes: [
      n('Lịch Âm: tab Nghỉ lễ, lịch nghỉ lễ có lương từng năm kèm nghỉ bù, ngày âm và đếm ngược'),
      n('Lịch Âm: tab Nghỉ phép, chọn số ngày phép là biết nên xin ngày nào để nghỉ liền dài nhất'),
      n('Ví dụ xin 2 ngày 11 và 12/02/2027 là nghỉ Tết liền 11 ngày; có kế hoạch cho cả năm'),
      n('Copy sẵn lời xin nghỉ gửi sếp, có cả ngày đi làm lại; lưu kỳ nghỉ vào Ngày cần nhớ'),
      n('Lưới tháng ghi rõ Lễ, Bù và Phép; xuất sang lịch điện thoại kèm được các kỳ nghỉ lễ'),
      n('Chọn tuần làm 5 hay 6 ngày, nghỉ bù và gợi ý xin phép tính theo đó'),
      n('Ô tìm kiếm: gõ nghỉ tết, nghỉ lễ, nghỉ phép 3 ngày là có câu trả lời'),
      i('Năm từ 2028 ghi rõ dự kiến cho Tết và Quốc khánh vì chưa có thông báo'),
      f('Ngày & Giờ: lịch nghỉ Tết 2025 đúng là thứ Hai 27/01 đến thứ Sáu 31/01'),
      f('Lịch Âm: tên ngày cần nhớ dài không còn bị cắt cụt trên điện thoại'),
    ],
  },
  {
    version: '1.81.0',
    date: '2026-12-30',
    title: 'Meme Khó Đỡ thêm bộ Dân IT, vá lỗi trên điện thoại',
    changes: [
      n('Meme Khó Đỡ: bộ tình huống Dân IT khó đỡ và Tiền bạc phân minh, mỗi bộ 24 câu'),
      n('Meme Khó Đỡ: kịch bản Deploy chiều thứ Sáu và Tất niên công ty'),
      n('Hộp tìm nhanh trong mỗi tool có sẵn vài câu gõ thử để bấm'),
      f('Chia Tiền: tên người dài không còn làm cả trang bị kéo ngang trên điện thoại'),
      f('Timeline: tên dự án dài không còn làm danh sách bị kéo ngang trên điện thoại'),
      f('Tính Lương: ô Thời điểm hiện đủ chữ trên điện thoại, không còn bị cắt'),
      f('Trang chủ và các tool không còn bị trắng trang khi dữ liệu lưu trong máy bị hỏng'),
      f('Timeline, Task Queue: mở lại được khi dữ liệu lưu trong máy hoặc file nhập bị lỗi'),
      f('Ma Sói: không còn tự nhảy vào phòng online cũ khi phiên lưu trong máy bị hỏng'),
    ],
  },
  {
    version: '1.80.0',
    date: '2026-12-30',
    title: 'JSON Tools làm lại, công cụ Văn Bản',
    changes: [
      n('JSON Tools làm lại: một ô nhập dùng chung cho Format, Cây, Lọc, Đổi, Diff; giao diện tiếng Việt'),
      n('JSON: báo lỗi đúng dòng, cột, kèm dòng bị lỗi và nút nhảy tới chỗ lỗi'),
      n('JSON: nút Sửa JSON lỗi cho dấu phẩy thừa, nháy đơn, khoá thiếu nháy, chú thích, True/None'),
      n('JSON: dán cả dòng log vẫn sửa được; bung JSON nằm trong chuỗi thành object thật'),
      n('JSON: tab Cây mở, thu gọn, tìm không cần gõ dấu, chạm một dòng để copy đường dẫn hay giá trị'),
      n('JSON: tab Lọc, gõ data.items[*].id để lấy riêng một phần'),
      n('JSON: tab Đổi sang interface TypeScript, YAML, CSV, query string; copy và tải về'),
      i('JSON: thụt lề 2, 4, Tab; sắp khoá A→Z; mở file, thả file; Diff bỏ qua thứ tự khoá'),
      i('JSON 1 MB không còn làm đơ trang; nội dung đang dán còn nguyên khi đổi tab hoặc tải lại'),
      f('JSON: ID 19 chữ số, 1.0 và khoá trùng giữ nguyên ở mọi tab'),
      n('Công cụ mới Văn Bản: bỏ dấu tiếng Việt, đổi hoa thường, tạo slug, snake_case, camelCase'),
      n('Văn Bản: sắp xếp dòng, bỏ dòng trùng, dòng trống, gộp và tách dòng, đếm ký tự, từ, byte'),
      n('Văn Bản: đọc số tiền thành chữ để viết hoá đơn, hợp đồng; gõ 1.250.000 bằng chữ ở ô tìm kiếm'),
    ],
  },
  {
    version: '1.79.0',
    date: '2026-12-30',
    title: 'Regex có thư viện mẫu, Encode nhận dạng khi dán, Múi giờ',
    changes: [
      n('Regex: thư viện 25 mẫu có sẵn như số di động, CCCD, mã số thuế, biển số, số tiền, ngày giờ'),
      n('Regex: giải thích mẫu, tách regex thành từng phần và nói rõ mỗi phần nghĩa là gì'),
      n('Regex: xuất code JavaScript, Python, Go, Java, PHP kèm lưu ý chỗ khác nhau'),
      n('Regex: nhớ mẫu và văn bản thử lần trước; nút Copy link để gửi mẫu cho người khác'),
      i('Regex: bảng kết quả có vị trí và từng nhóm; mỗi cờ có tên dễ hiểu; giao diện tiếng Việt'),
      n('Encode: thêm Hex, HTML entity, Unicode escape và Base64URL, đọc đúng tiếng Việt và emoji'),
      n('Encode: dán vào là nhận ra JWT, Base64, hex, URL-encode và giải mã bằng một chạm'),
      n('Encode: tách URL thành từng tham số đã giải mã, sửa, thêm, xoá rồi copy lại link'),
      n('Encode: AES có Copy link giải mã, người nhận mở ra chỉ cần nhập mật khẩu'),
      i('Encode: JWT báo còn hạn hay hết hạn theo giờ máy, nhắc chữ ký chưa được kiểm tra'),
      n('Ngày & Giờ: tab Múi giờ xem một thời điểm ở nhiều nước và tìm giờ họp hợp cho mọi bên'),
      n('Trang chủ: tool mới hoặc vừa nâng cấp có nhãn Mới, Nâng cấp trong hai tuần'),
      n('Ô tìm kiếm: gõ vay 500tr 10% 5 năm là ra tiền trả mỗi tháng'),
    ],
  },
  {
    version: '1.78.0',
    date: '2026-12-30',
    title: 'Pomodoro có thống kê, Markdown có thanh công cụ',
    changes: [
      n('Pomodoro: tab Thống kê với hôm nay, tuần này, chuỗi ngày, biểu đồ 7 ngày, thời gian từng việc'),
      n('Pomodoro: âm thanh nền khi tập trung gồm tiếng mưa, nhiễu nâu, nhiễu trắng, tích tắc'),
      n('Pomodoro: mục tiêu số phiên mỗi ngày, số phiên dự tính cho từng việc, nút Bỏ qua'),
      n('Pomodoro: chuông hết phiên và hết giờ nghỉ nghe khác nhau; phím cách để chạy, dừng'),
      i('Pomodoro: giao diện tiếng Việt, đồng hồ vòng tròn lớn, thời gian còn lại hiện trên tên tab'),
      f('Pomodoro: phiên kết thúc lúc đóng trang được tính đúng vào ngày nó kết thúc'),
      n('Markdown: thanh công cụ đậm, nghiêng, tiêu đề, danh sách, checklist, code, link, bảng'),
      n('Markdown: Ctrl+B, Ctrl+I, Ctrl+K; Enter tự xuống mục kế, Tab thụt mục vào ra'),
      n('Markdown: bấm ô checklist ở bản xem trước là đánh dấu luôn trong ghi chú'),
      n('Markdown: xuất file .html, copy dạng HTML, in hoặc lưu PDF chỉ gồm nội dung ghi chú'),
      n('Markdown: mục lục theo tiêu đề, đếm từ, ký tự và thời gian đọc'),
      i('Markdown: trên điện thoại có nút chuyển Viết / Xem rõ ràng; giao diện tiếng Việt'),
    ],
  },
  {
    version: '1.77.0',
    date: '2026-12-30',
    title: 'Lãi Suất, HMAC và nén ảnh theo dung lượng',
    changes: [
      n('Công cụ mới Lãi Suất: vay trả góp mỗi tháng bao nhiêu, tổng lãi, lịch trả từng tháng'),
      n('Lãi Suất: lãi ưu đãi rồi thả nổi, gốc đều hay trả đều, và lãi phẳng thật ra đắt cỡ nào'),
      n('Lãi Suất: gửi tiết kiệm một lần hoặc góp hàng tháng, lãi cuối kỳ hay nhập gốc'),
      n('Hash có HMAC với khoá bí mật dạng chữ, hex hoặc Base64, để đối chiếu chữ ký'),
      n('Hash thêm SHA-384, CRC-32; kết quả viết dạng hex, HEX hoặc Base64'),
      i('Hash báo khi cuối nội dung còn dấu cách hay xuống dòng, thứ hay làm lệch chữ ký'),
      n('Image Tools nén ảnh xuống dưới mức dung lượng cần: 100 KB, 200 KB, 1 MB hay tự nhập'),
      n('Image Tools cắt ảnh theo tỉ lệ 1:1, 4:5, 3:4, 16:9 từ giữa ảnh, xoay trái phải'),
      n('Image Tools có nút xoá thông tin trong ảnh: vị trí chụp, máy chụp'),
    ],
  },
  {
    version: '1.76.0',
    date: '2026-12-30',
    title: 'Gõ là có câu trả lời',
    changes: [
      n('Ô tìm kiếm đổi đơn vị ngay khi gõ: 5 inch sang cm, 70 kg sang lb, 2 chỉ vàng, 100°F'),
      n('Gõ tết, rằm tháng 7, 23/12 âm, 45 ngày nữa, 20 ngày làm việc nữa là ra ngày dương, thứ mấy'),
      n('Gõ lương 30tr hoặc net 25tr 1 npt là ra Net, Gross, bảo hiểm và thuế'),
      n('Gõ tung xu, xúc xắc, random 1-100, chọn phở, bún, cơm để bốc thăm; bấm lần nữa để bốc lại'),
      n('Gõ uuid, mật khẩu 20, giờ tokyo, 0xff, sinh 1995 cũng có câu trả lời; nút ? liệt kê ví dụ'),
      n('Calculator có thêm chế độ Đổi đơn vị: gõ một số, thấy luôn mọi đơn vị cùng loại'),
      n('Color Palette làm lại: thang màu 50–950 kiểu Tailwind, thêm phối bộ bốn và bổ sung xẻ đôi'),
      n('Color Palette xuất CSS, Tailwind, SCSS, JSON; xem thử trên giao diện; lưu và gửi link bảng màu'),
      n('Mật Khẩu: kiểm tra mật khẩu đang dùng mạnh cỡ nào, bị dò mất bao lâu, yếu ở đâu'),
      i('Bấm kết quả lương hay đổi đơn vị ở ô tìm kiếm thì tool mở ra với đúng con số đó'),
    ],
  },
  {
    version: '1.75.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: hai người chơi với máy',
    changes: [
      n('Phòng 2 người có nút rủ Máy Đánh Đại, bấm một cái là máy vô bàn'),
      n('Hai người chơi với máy thì chấm điểm cười từng lá, máy hay hơn cả hai mới thắng'),
      n('MC có câu chọc riêng mỗi khi máy thắng'),
      i('Hai người chơi: hàng nút chấm điểm cười nằm luôn ở thanh dưới, khỏi kéo xuống tìm'),
      f('Khoá bài đúng lúc chủ phòng đổi câu thì được báo để coi lại'),
      f('TV chỉ đếm người thật, không tính máy là đã khoá bài hay đã vote'),
      f('Trận xong mà phòng đủ chỗ thì máy tự nhường ghế cho người mới'),
    ],
  },
  {
    version: '1.74.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: Máy Đánh Đại',
    changes: [
      n('Thêm 🤖 Máy Đánh Đại trong cài đặt phòng: mỗi ván máy bốc bừa một lá, hợp với bàn 2 người'),
      i('TV bàn 6 người: bài xếp một hàng nên lá to hơn'),
    ],
  },
  {
    version: '1.73.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: ván Râu ông nọ',
    changes: [
      n('Ván bất ngờ mới 🧔 Râu ông nọ: hình của bạn mà chữ của người khác, giơ bài lên mới biết ra cái gì'),
      f('Người ra đề rời phòng rồi vô lại thì đề không bị ghi nhầm tên hay mất nữa'),
      f('Bấm ra đề trễ thì được báo rõ, không im lặng nuốt mất câu'),
      f('Báo không còn viết “cả bàn cùng vote” khi có người vote khác'),
    ],
  },
  {
    version: '1.72.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: đứng chót thì ra đề',
    changes: [
      n('Hết mỗi ván, người đang đứng chót được viết đề cho ván sau. Cứ bóc phốt người thắng thoải mái'),
      i('TV lúc chọn bài: ai khoá xong thì một lá úp rơi xuống bàn'),
    ],
  },
  {
    version: '1.71.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: Nhật báo Khó Đỡ',
    changes: [
      n('Hết trận là có báo: tít lớn, ảnh bìa, tin bên lề viết từ đúng những gì vừa xảy ra trong bàn'),
      n('TV quay tờ báo ra giữa màn hình trước khi lên bục, đọc to cho cả bàn nghe là vừa'),
      n('Bấm 🗞️ để gửi tờ báo vô nhóm'),
    ],
  },
  {
    version: '1.70.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: đề hôm nay và cấp độ duyên',
    changes: [
      n('Mỗi ngày một đề ở trang đầu, ai cũng gặp cùng câu đó. Chế xong gửi vô nhóm so nhau'),
      n('Chơi xong mỗi trận được cộng điểm duyên, lên cấp từ "Trứng chưa nở" tới "Trùm Khó Đỡ"'),
      i('Gợi ý lướt bài không che hình nữa'),
    ],
  },
  {
    version: '1.69.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: cà khịa nhanh',
    changes: [
      n('Bấm 💬 để thả một câu cà khịa lên mọi màn hình, TV có tiếng thì đọc to luôn'),
      n('Lần đầu cầm bài có gợi ý lướt để coi'),
      i('TV: bàn 4 và 5 người thì lá bài to hơn, tên nằm sát lá'),
      i('Bấm xem kết quả luôn thì tiếng trống cũng dừng ngay'),
      f('Người vô phòng lúc trận đã xong không còn bị quay trúng hình phạt'),
      f('Đổi câu đúng lúc có người khoá bài thì lá đó không bị tính cho câu mới'),
      f('Máy nhỏ gặp câu tình huống dài: lá bài tự co lại, thanh lướt không bị che nữa'),
    ],
  },
  {
    version: '1.68.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: phòng chờ sống động',
    changes: [
      n('TV lúc chờ có meme trôi hai bên và câu chào riêng cho từng người vừa vô'),
      n('Ngồi chờ phát bài vẫn thả được biểu cảm lên TV'),
      n('Bộ tình huống "Đi học khó đỡ" 24 câu và kịch bản "Họp lớp sau 10 năm"'),
      i('Bấm vào ba lá bài ở trang đầu để coi lá khác'),
    ],
  },
  {
    version: '1.67.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: giấu mặt và tất tay',
    changes: [
      n('Ván giấu mặt: không ai biết lá nào của ai cho tới lúc kiểm phiếu (từ 3 người)'),
      n('Tất tay mỗi trận một lần: thắng ăn đôi cúp, không thắng mất 1 cúp. Cả bàn chỉ biết khi kiểm phiếu'),
      i('Thêm danh hiệu cho người tất tay thành công, và cho người trắng tay'),
    ],
  },
  {
    version: '1.66.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: lá ruột và chế meme một mình',
    changes: [
      n('Rảnh một mình cũng chơi được: bốc bài, chế chữ, lưu ảnh gửi bạn bè'),
      n('Kho meme có ô tìm theo chữ, gõ không dấu vẫn ra'),
      n('Mục "Lá ruột" giữ những lá từng giúp bạn thắng'),
      i('Các gói trong kho meme nằm gọn một hàng, lướt ngang để xem'),
      f('Chơi 2 người: chấm xong ghi đúng mức cười bạn đã chấm'),
    ],
  },
  {
    version: '1.65.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: kiểm phiếu và hình phạt',
    changes: [
      n('Kiểm phiếu từng lá một, ai vote cho ai lộ hết. Bấm vào màn hình để xem kết quả luôn'),
      n('Cuối trận chủ phòng quay hình phạt vui cho người đội sổ'),
      n('Phòng nhớ ai vô địch mấy trận, có vương miện cạnh tên'),
    ],
  },
  {
    version: '1.64.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: ảnh tổng kết và chuyện Tết',
    changes: [
      n('Cuối trận lưu được một ảnh tổng kết: nhà vô địch, bảng điểm và các lá thắng'),
      n('Bộ tình huống "Tết tới nóc rồi" và "Nghiện điện thoại", thêm 48 câu mới'),
      n('Kịch bản "Chuyến xe về quê ăn Tết" và "Ai ăn mất hộp cơm"'),
      n('Gặp câu nhạt thì chủ phòng đổi được câu khác, trước khi có người khoá bài'),
    ],
  },
  {
    version: '1.63.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: hối nhau và tiếng động',
    changes: [
      n('Bấm 🔔 cạnh tên người đang chọn chậm: máy họ rung và hiện tên bạn'),
      n('Mỗi emoji có tiếng riêng. Không có TV thì bật tiếng trên một điện thoại, ở nút ⋯'),
      n('Cuối trận ai cũng có một danh hiệu, của bạn nằm trên đầu'),
      n('Thắng liên tiếp thì cả bàn biết. Người vào trễ cũng thả emoji được'),
      i('Tổng kết trên TV gọn trong một màn hình, danh hiệu và album thay phiên nhau hiện'),
    ],
  },
  {
    version: '1.62.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: tự chế chữ cho meme',
    changes: [
      n('Nút "Chế chữ" lúc chọn bài: viết chữ mới cho lá của mình, 2 lần mỗi trận'),
      n('Bấm một cái là chèn tên người trong bàn vào câu, tiện để bóc phốt nhau'),
      i('Máy màn hình nhỏ: hàng nút lúc giơ bài không còn bị rớt chữ'),
    ],
  },
  {
    version: '1.61.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: ván bất ngờ',
    changes: [
      n('Ván chuyền bài: cả bàn đưa hết bài cho người kế bên'),
      n('Ván chớp nhoáng: 20 giây, hết giờ thì lá ở giữa tự ra bàn'),
      n('Ván trật lất: lá càng không liên quan càng tốt'),
      n('Ván cuối là chung kết, thắng được 2 cúp. Tắt được các ván này trong cài đặt trận'),
      f('Chơi 2 người thì bảng điểm giữa trận ghi đúng là điểm cười'),
    ],
  },
  {
    version: '1.60.1',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: nút ẩn chữ gọn hơn',
    changes: [
      i('Nút tắt chữ dưới hình giờ nhỏ và mờ ở góc, ai cần mới để ý. Mặc định vẫn có chữ'),
    ],
  },
  {
    version: '1.60.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: cầm bài trên tay',
    changes: [
      n('Bài xoè ra như đang cầm trên tay, vuốt qua trái qua phải để lựa'),
      n('Lá đã đánh thì mất, ván sau đánh tiếp bài còn lại. Hết bài thì cả bàn được phát tay mới'),
      n('Nút tắt chữ dưới hình lúc chọn bài. Tắt thì lúc giơ lên cũng chỉ có hình'),
    ],
  },
  {
    version: '1.59.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: xem kho meme',
    changes: [
      n('Nút "Xem kho meme" ở trang đầu: coi hết 530 lá theo từng gói, bấm vào lá để xem lớn'),
      n('Trong cài đặt trận cũng có nút này, để chủ phòng coi trước rồi mới chọn gói'),
    ],
  },
  {
    version: '1.58.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: tự chỉnh trận, thêm 223 lá bựa',
    changes: [
      n('Tạo phòng xong là chỉnh trận ngay: gõ số lá mỗi người (2–12) và số ván (1–20)'),
      n('Chủ phòng chọn gói meme: Meme Việt, Bựa, Hội mèo, Chuột và đồng bọn, Hoạt hình, Kinh điển quốc tế'),
      n('Thêm 223 lá meme, phần lớn là meme Việt và meme bựa. Cả bộ giờ có 530 lá'),
      i('Mỗi tay bài trộn đều các gói đã chọn'),
    ],
  },
  {
    version: '1.57.2',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: chạy được trên TV đời cũ',
    changes: [
      f('Màn hình khán giả hiện đúng trên trình duyệt có sẵn của smart TV đời cũ'),
      i('Bàn 5 và 7 người: bài trên TV xếp cân giữa màn hình'),
    ],
  },
  {
    version: '1.57.1',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: MC lắm lời hơn',
    changes: [
      i('MC bình luận đúng diễn biến: thắng áp đảo, hơn đúng một phiếu, hay hoà cả đám'),
      i('Ảnh trên TV và điện thoại hiện ngay khi đếm xong 3-2-1'),
    ],
  },
  {
    version: '1.57.0',
    date: '2026-12-29',
    title: 'Meme Khó Đỡ: làm lại từ đầu',
    changes: [
      n('Meme Party cũ đã bỏ, thay bằng Meme Khó Đỡ cho 2 tới 8 người, mỗi người một điện thoại'),
      n('Mỗi ván phát 6 lá meme, cả bàn cùng một tình huống, khoá bài xong thì đếm 3-2-1 rồi cùng giơ máy lên'),
      n('Cười xong thì vote, 4 tới 6 ván một trận, cuối trận có danh hiệu và album để lưu ảnh'),
      n('Hơn 300 lá meme Việt Nam và quốc tế, 5 bộ tình huống và 5 kịch bản có cốt truyện'),
      n('Tự viết tình huống của nhóm để bóc phốt nhau'),
      n('Mở thêm TV hoặc laptop làm màn hình khán giả: tình huống, bài của từng người, điểm, tiếng trống'),
    ],
  },
  {
    version: '1.56.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: chia sẻ kết quả bằng link',
    changes: [
      n('Bấm Chia sẻ trong Bảng ván, người nhận mở link là thấy xếp hạng, biểu đồ và từng ván'),
      n('Từ link chia sẻ bấm Chơi tiếp trên máy này để ghi điểm tiếp'),
    ],
  },
  {
    version: '1.55.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: kéo thả đổi chỗ',
    changes: [
      n('Bộ đếm: kéo ô của một người thả lên ô khác để hai người đổi chỗ, điểm giữ nguyên'),
    ],
  },
  {
    version: '1.54.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: nhóm đã chơi',
    changes: [
      n('Mở bàn trống thì chọn lại được nhóm đã chơi trước đó, giữ nguyên tên và màu'),
    ],
  },
  {
    version: '1.53.1',
    date: '2026-12-28',
    title: 'Ghi Điểm: nhiều người bấm cùng lúc',
    changes: [
      f('Bộ đếm: hai người bấm cùng lúc thì cả hai đều được tính điểm'),
      i('Lịch sử và hoàn tác gộp riêng từng người khi nhiều người cùng bấm'),
    ],
  },
  {
    version: '1.53.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: kiểu tính sẵn',
    changes: [
      n('Điểm theo thứ hạng có sẵn ba kiểu: Đối xứng, Phỏm (6, −1, −2, −3), Nhất ăn hết'),
      n('Ghi theo thứ hạng nhân được ×2, ×3, ×4 cho ván đặc biệt'),
    ],
  },
  {
    version: '1.52.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: hoàn tác mọi thứ',
    changes: [
      n('Hoàn tác được cả sửa ván, xóa ván, bỏ người và Trận mới; bấm Làm lại nếu lỡ tay'),
      f('Mở cùng bàn ở hai tab thì hai bên khớp nhau, không ghi đè điểm'),
    ],
  },
  {
    version: '1.51.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: thống kê và trận thắng',
    changes: [
      n('Thống kê từng người: số ván về nhất, điểm cao nhất và thấp nhất'),
      n('Đạt mốc điểm thì bấm Trận mới, app nhớ mỗi người đã thắng mấy trận'),
      n('Hẹn giờ: nhập số giây tùy ý, tự chuyển lượt, kêu ở 3 giây cuối'),
      n('Tung đồng xu ở mục Xúc xắc'),
    ],
  },
  {
    version: '1.50.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: biểu đồ và ảnh kết quả',
    changes: [
      n('Biểu đồ diễn biến điểm trong Bảng ván, kéo ngón tay để xem lại từng lúc'),
      n('Ảnh kết quả: xếp hạng và ai trả ai trong một tấm hình để gửi vào nhóm'),
    ],
  },
  {
    version: '1.49.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: ghi theo thứ hạng',
    changes: [
      n('Ghi ván theo thứ hạng: bấm người về nhất, nhì, ba, bét là điểm tự ra'),
      n('Đặt mức điểm cho từng hạng trong Cài đặt'),
      f('Màn hình ngang: điểm vừa cộng không còn đè lên số'),
    ],
  },
  {
    version: '1.48.0',
    date: '2026-12-28',
    title: 'Ghi Điểm: toàn màn hình, đổi chỗ',
    changes: [
      n('Bộ đếm có nút toàn màn hình và nút ± để đổi nhanh 1, 5, 10 điểm mỗi lần bấm'),
      n('Đổi thứ tự chỗ ngồi trong Cài đặt; hai người ngồi đối diện thì xoay được ô phía trên'),
      i('Có người thắng thì bấm Chơi lại ngay trên thông báo'),
    ],
  },
  {
    version: '1.47.0',
    date: '2026-12-28',
    title: 'Bộ đếm điểm toàn màn hình',
    changes: [
      n('Ghi Điểm có Bộ đếm: mỗi người một ô màu số to, bấm trái trừ, bấm phải cộng, giữ để chạy nhanh'),
      n('Bấm vào số để cộng, trừ, ăn mỗi người hoặc chung mỗi người một lần'),
      n('Nhiều bàn chơi, hoàn tác, lịch sử có giờ, đổi tên và màu từng người'),
      n('Xúc xắc 1 đến 6 viên, bốc thăm người đi trước, hẹn giờ theo lượt'),
      i('Bảng điểm đang chơi từ bản trước được giữ nguyên'),
    ],
  },
  {
    version: '1.46.1',
    date: '2026-12-28',
    title: 'Timeline sync an toàn hơn',
    changes: [
      f('Phím S (Sync) và X (Export) trong Timeline chạy lại được'),
      f('Ctrl+P, Ctrl+S, Ctrl+D… không còn vô tình kéo dữ liệu về hay đổi hạn của task'),
      i('Hỏi trước khi Sync hoặc Pull đè lên task mới hơn, kèm tên những task đó'),
    ],
  },
  {
    version: '1.46.0',
    date: '2026-12-28',
    title: 'Task Queue dùng tốt trên điện thoại',
    changes: [
      i('Tên task hiện đủ trên điện thoại, có nút đưa lên, đưa xuống và chèn task ngay dưới'),
      n('Hoàn tác khi xóa task, xóa task xong, Pull hoặc Import'),
      n('Báo khi trên DB có bản mới hơn, hỏi trước khi Sync ghi đè bản của người khác'),
      n('Dán danh sách nhiều dòng rồi thêm mỗi dòng thành một task'),
      f('Nút đổi tên mở được ô sửa, nút hủy không còn lưu, gõ được dấu ? trong tên task'),
      f('Dời task bằng Ctrl+↑↓ đúng chỗ, Ctrl+R và Ctrl+F trả lại cho trình duyệt'),
    ],
  },
  {
    version: '1.45.0',
    date: '2026-12-28',
    title: 'Ghi điểm chơi bài',
    changes: [
      n('Board Games có Ghi Điểm: nhập điểm từng ván, xếp hạng, quy ra tiền ai trả ai'),
      n('Chế độ tổng mỗi ván bằng 0: nhập điểm mọi người trừ một, người còn lại tự tính'),
    ],
  },
  {
    version: '1.44.1',
    date: '2026-12-28',
    title: 'Chữ dễ đọc hơn',
    changes: [
      i('Chữ phụ rõ hơn ở Emulator, Game Controller, AI Media Studio, Task Queue, Meme Party và mục Games'),
      f('Nút loại người chơi ở Game Controller và Emulator bấm được trên điện thoại'),
    ],
  },
  {
    version: '1.44.0',
    date: '2026-12-28',
    title: 'Trả lời nhanh',
    changes: [
      n('Ô tìm kiếm tính luôn kết quả: thử gõ 15% * 2tr5, 28/12, #7C3AED hoặc một timestamp'),
    ],
  },
  {
    version: '1.43.0',
    date: '2026-12-28',
    title: 'Tạo mật khẩu',
    changes: [
      n('Tool Mật Khẩu: mật khẩu mạnh, cụm từ tiếng Việt dễ nhớ, PIN và UUID, tạo ngay trên máy'),
    ],
  },
  {
    version: '1.42.0',
    date: '2026-12-28',
    title: 'Quản trò Ma Sói',
    changes: [
      n('Bộ vai gợi ý theo số người, dán cả danh sách tên một lần, đếm giờ thảo luận ban ngày'),
      n('Phù thủy được biết ai sắp chết, Bảo vệ được nhắc đêm trước đã bảo vệ ai'),
      i('Chọn mục tiêu chỉ cần bấm, không phải kéo; màn hình không tự tắt giữa ván; chữ dễ đọc hơn'),
      f('Thợ săn chết vẫn được bắn trước khi tính thắng thua'),
      f('Người yêu chết theo ngay khi bị Thợ săn bắn; người được hồi sinh không tự chết lại đêm sau'),
    ],
  },
  {
    version: '1.41.0',
    date: '2026-12-28',
    title: 'Markdown nhiều ghi chú',
    changes: [
      n('Markdown Editor lưu được nhiều ghi chú, có tìm kiếm không cần gõ dấu; bài cũ được giữ nguyên'),
      n('Mở file .md hoặc .txt có sẵn, xuất file đặt tên theo tiêu đề'),
      f('Ctrl + Z hoàn tác được cả nút đậm, nghiêng, tiêu đề'),
      f('Báo ngay khi bộ nhớ trình duyệt đầy, trước đây mất chữ mà không hay'),
    ],
  },
  {
    version: '1.40.1',
    date: '2026-12-28',
    title: 'Vá bảo mật',
    changes: [
      f('Private Chat: đoán sai PIN 10 lần thì phải đợi 5 phút, trước đây đoán bao nhiêu cũng được'),
      f('Private Chat: tin ghim chỉ thành viên xem được, tin hẹn giờ được ghim không lộ nội dung'),
      f('Trang quản trị Chat, Emulator, Ma Sói: chặn giả mạo đăng nhập và đoán mật khẩu liên tục'),
      f('Xem trước link: không còn mở địa chỉ nội bộ và trang quá nặng'),
    ],
  },
  {
    version: '1.40.0',
    date: '2026-12-28',
    title: 'Mã hoá ngay trên máy',
    changes: [
      i('Encode / Decode, AES: chữ và mật khẩu không còn gửi lên server, chạy được cả khi mất mạng'),
      i('Mã hoá mạnh hơn, báo đúng khi sai mật khẩu; đoạn mã hoá trước đây vẫn giải được'),
      i('JWT đọc ngay khi dán, không cần bấm nút'),
    ],
  },
  {
    version: '1.39.0',
    date: '2026-12-28',
    title: 'Ngày & Giờ',
    changes: [
      n('Đếm ngày giữa hai mốc, kèm số ngày làm việc đã trừ cuối tuần, lễ Tết và nghỉ bù'),
      n('Cộng trừ ngày, tuần, tháng hoặc ngày làm việc từ một ngày'),
      n('Đổi Unix timestamp sang ngày giờ và ngược lại, xem giờ ở 7 nơi'),
      i('Lịch Âm: thêm Ngày Văn hóa Việt Nam 24/11, đánh dấu 27/7 là ngày nghỉ lễ từ 2027'),
      f('Image Tools: ảnh hỏng không còn làm dòng trạng thái kẹt ở "Đang xử lý…"'),
    ],
  },
  {
    version: '1.38.0',
    date: '2026-12-28',
    title: 'Calculator làm lại',
    changes: [
      n('Thấy cả phép tính và kết quả ngay khi đang bấm, có ngoặc và phím 000'),
      n('Lịch sử 30 phép tính gần nhất, chạm để dùng lại kết quả'),
      n('Dán được số tiền hoặc cả phép tính, ví dụ (1.000.000 + 500.000) : 3'),
      i('100 + 10% ra 110; số lớn có khoảng cách hàng nghìn và giữ đủ từng đồng'),
      f('Nhân chia trước, cộng trừ sau: 2 + 3 × 4 giờ ra 14, trước đây ra 20'),
    ],
  },
  {
    version: '1.37.0',
    date: '2026-12-28',
    title: 'Color Picker làm lại',
    changes: [
      n('Lấy màu từ ảnh hoặc ảnh chụp màn hình, kèm 6 màu chính; trên máy tính hút được màu bất kỳ'),
      n('Kiểm tra chữ có dễ đọc trên nền không, và gợi ý màu gần nhất đạt chuẩn'),
      i('Nhận HEX, RGB, HSL; thêm OKLCH; nhớ màu gần đây; chuyển thẳng sang Color Palette'),
      f('Gõ mã 3 chữ số như #ABC không còn bị nhảy về màu đen'),
    ],
  },
  {
    version: '1.36.1',
    date: '2026-12-28',
    title: 'Lần đầu mở app nhẹ hơn',
    changes: [
      i('Lần đầu mở app chỉ tải ngầm khoảng 3 MB, trước đây là 20 MB'),
      f('Game Controller: mã QR nền trắng, điện thoại nào cũng quét được'),
      f('Lịch Âm: ngày của tháng trước và tháng sau dễ đọc hơn'),
    ],
  },
  {
    version: '1.36.0',
    date: '2026-12-28',
    title: 'Công cụ mới: So Sánh Văn Bản',
    changes: [
      n('So hai đoạn văn, code hoặc file; tô rõ từng từ khác nhau, copy được dạng patch'),
      i('JSON Tools: phần Diff có số dòng, tô từng từ và thu gọn đoạn giống nhau'),
      f('JSON Tools: so hai file dài không còn làm treo trang'),
    ],
  },
  {
    version: '1.35.0',
    date: '2026-12-28',
    title: 'Công cụ mới: Tính Lương',
    changes: [
      n('Đổi Gross ↔ Net theo biểu thuế 5 bậc, giảm trừ 15,5 triệu và lương tối thiểu vùng 2027'),
      n('Xem thưởng Tết còn bao nhiêu sau thuế, và tổng chi phí công ty phải trả'),
    ],
  },
  {
    version: '1.34.0',
    date: '2026-12-28',
    title: 'Công cụ mới: Mã QR',
    changes: [
      n('Tạo mã QR cho link, Wi-Fi, chuyển khoản VietQR, danh bạ; lưu PNG hoặc SVG để in'),
      n('Quét mã bằng camera, từ ảnh, hoặc dán ảnh chụp màn hình; xem được link và tài khoản trước khi mở'),
    ],
  },
  {
    version: '1.33.1',
    date: '2026-12-28',
    title: 'Timeline: xoá task trên điện thoại',
    changes: [f('Timeline: thêm nút xoá trong form sửa task, trước đây chỉ xoá được bằng chuột')],
  },
  {
    version: '1.33.0',
    date: '2026-12-28',
    title: 'Sao lưu & khôi phục',
    changes: [
      n('Cài đặt: lưu dữ liệu Lịch Âm, Chia Tiền, Timeline… thành một file để chuyển sang máy khác'),
      n('Khôi phục từ file; mật khẩu và token không bao giờ nằm trong file'),
    ],
  },
  {
    version: '1.32.0',
    date: '2026-12-28',
    title: 'Timeline dùng được trên điện thoại',
    changes: [
      i('Biểu đồ Gantt hiện ngay cạnh danh sách việc; kéo vạch giữa bằng ngón tay để chỉnh độ rộng'),
      i('Các sprint có hàng riêng, nút trên thanh công cụ to hơn'),
      f('Task mới vào đúng sprint đang xem, không còn biến mất sau khi lưu'),
      f('Phím tắt E, A, D chạy cả khi chuột nằm trên thanh công việc'),
      f('AI Media Studio: rớt mạng giây lát không còn mất video; khoá API không còn nằm trong địa chỉ'),
      f('Ô ngày trong form không còn bị cắt chữ; nút đóng không còn bị thanh tiêu đề che'),
    ],
  },
  {
    version: '1.31.0',
    date: '2026-12-28',
    title: 'Pomodoro chạy tiếp khi đóng trang',
    changes: [
      n('Pomodoro: rời trang hay tải lại, đồng hồ vẫn chạy; nhớ thời lượng và số phiên trong ngày'),
      n('Pomodoro: tuỳ chọn tự chạy phiên kế tiếp'),
      f('Pomodoro: có chuông báo hết giờ trên iPhone; gõ số phút không còn bị nhảy số'),
      f('Timeline: trước 7 giờ sáng không còn bị tính là hôm qua'),
      f('Timeline, Task Queue: nút sửa và xoá đã hiện trên điện thoại'),
    ],
  },
  {
    version: '1.30.1',
    date: '2026-12-28',
    title: 'Sửa trang offline và Xì Dách',
    changes: [
      f('Trang offline: bấm vào tool không còn bị kéo ngược lại trang cũ'),
      f('Xì Dách: gõ được số có hai chữ số trong phần Luật bàn'),
    ],
  },
  {
    version: '1.30.0',
    date: '2026-12-28',
    title: 'Dùng được khi mất mạng',
    changes: [
      n('14 tool chạy trên máy mở được cả khi mất mạng, kể cả tool chưa từng mở'),
      n('Trang chủ: hôm nay âm / dương lịch, ngày cần nhớ sắp tới hoặc đếm ngược Tết'),
      i('Trang cần mạng báo rõ đang offline, gợi ý tool còn dùng được và tự tải lại khi có mạng'),
    ],
  },
  {
    version: '1.29.0',
    date: '2026-12-28',
    title: 'Lucky Wheel và Regex Tester',
    changes: [
      n('Lucky Wheel: nhớ danh sách và lịch sử khi mở lại, chạm vào bánh xe để quay'),
      n('Regex Tester: thử thay thế (replace), mẫu có sẵn, cờ u cho chữ tiếng Việt'),
      i('Lucky Wheel: tên dài hiện đủ hơn, chữ nét trên điện thoại, nút Quay nằm ngay dưới bánh xe'),
      i('Các trang phòng chơi và trang quản lý: link nhỏ dễ bấm hơn, ô nhập có nhãn cho trình đọc màn hình'),
      f('Lucky Wheel: kim không còn dừng đúng vạch giữa hai ô'),
      f('Lucky Wheel: sửa danh sách lúc đang quay không còn làm sai kết quả'),
      f('Lucky Wheel: dán danh sách không còn âm thầm bỏ tên dài hơn 30 ký tự'),
      f('Regex Tester: pattern quá nặng không còn làm treo trang'),
    ],
  },
  {
    version: '1.28.0',
    date: '2026-12-28',
    title: 'Lịch Âm',
    changes: [
      n('Tool mới Lịch Âm: xem âm dương, ngày lễ, can chi, tiết khí, giờ hoàng đạo; đếm ngược Tết'),
      n('Đổi ngày âm ↔ dương từ 1900 đến 2050, có tháng nhuận'),
      n('Lưu ngày giỗ, sinh nhật và xuất 10 năm sang app Lịch để điện thoại nhắc'),
    ],
  },
  {
    version: '1.27.0',
    date: '2026-12-28',
    title: 'Làm lại Image Tools, sửa các tool văn bản',
    changes: [
      n('Image Tools: xử lý nhiều ảnh cùng lúc, dán ảnh từ clipboard, tải về ZIP'),
      n('JSON: nút Minify. Base64 / URL: kết quả hiện ngay khi gõ, đảo chiều một chạm'),
      n('JWT: hiện giờ phát hành và hết hạn'),
      f('JSON: số dài như ID 19 chữ số không còn bị làm tròn'),
      f('JWT: tiếng Việt không còn bị vỡ dấu'),
      f('Markdown: xem trước có tiêu đề, danh sách, bảng; toolbar chèn đúng chỗ con trỏ'),
      f('Image Tools: resize giữ định dạng gốc, PNG trong suốt không còn bị nền đen'),
      f('Color Palette và Task Queue: hết chồng chữ, tràn khung trên điện thoại'),
    ],
  },
  {
    version: '1.26.0',
    date: '2026-12-28',
    title: 'Chia Tiền',
    changes: [
      n('Tool mới: ghi khoản chi, tự gom nợ còn ít lượt chuyển nhất'),
      n('Mã VietQR điền sẵn số tiền cho 36 ngân hàng, lưu được thành ảnh'),
      n('Gửi link cho cả nhóm xem, không cần tài khoản'),
    ],
  },
  {
    version: '1.25.0',
    date: '2026-12-28',
    title: 'Tìm nhanh hơn, dễ đọc hơn',
    changes: [
      n('Ghim tool lên đầu trang chủ'),
      n('Tìm không cần gõ dấu, tìm được cả từng game; mở bằng nút kính lúp, / hoặc Ctrl K'),
      n('Hash: tính cả 4 loại ngay trên máy, hỗ trợ file và đối chiếu checksum'),
      n('Calculator: gõ bằng bàn phím'),
      n('Báo khi có bản mới, trang 404 và trang lỗi riêng'),
      i('Trang chủ gọn hơn trên điện thoại, chữ rõ hơn ở giao diện sáng'),
      f('Pomodoro: nút Start không chạy trên iPhone, đếm sai khi chuyển tab'),
      f('Calculator: 0.1 + 0.2 ra đúng 0.3'),
    ],
  },
  {
    version: '1.24.0',
    date: '2026-12-28',
    title: 'Thông tin phiên bản',
    changes: [
      n('Số phiên bản trên đầu trang chủ và trong Cài đặt'),
      n('Block “Có gì mới” cuối trang chủ, xem lại mọi bản cũ theo trang'),
    ],
  },
  {
    version: '1.23.0',
    date: '2026-12-24',
    title: 'Doodle Duel: đồ hoạ mới & chơi nhóm',
    changes: [
      n('Chơi nhóm 2–6 người, tự do hoặc chia 2 đội'),
      n('Đồ hoạ 3D mới: đấu trường, thời tiết, đối thủ và vũ khí'),
      i('Nhận diện bàn tay chạy riêng, camera không còn kéo tụt FPS'),
      f('iPhone nhận ra bàn tay trước camera'),
    ],
  },
  {
    version: '1.22.0',
    date: '2026-12-19',
    title: 'Doodle Duel 3D',
    changes: [n('Game đấu phép: vẽ bùa bằng tay thật trước camera, đấu máy hoặc đấu online')],
  },
  {
    version: '1.21.0',
    date: '2026-12-14',
    title: 'Task Queue: quản lý cụm',
    changes: [
      n('Trang quản lý cụm có mã PIN, tìm kiếm và phân trang'),
      n('Đổi tên cụm'),
      f('Tên cụm hiển thị sai khi vào bằng ID'),
    ],
  },
  {
    version: '1.20.1',
    date: '2026-11-08',
    title: 'Sửa lỗi điều hướng & Emulator',
    changes: [
      f('Nút Back không còn văng khỏi app khi mở từ link chia sẻ'),
      f('Emulator: game arcade cần BIOS chạy lại được'),
    ],
  },
  {
    version: '1.20.0',
    date: '2026-10-25',
    title: 'Board Games & Meme Party',
    changes: [
      n('Meme Party: chọn meme, bình chọn ẩn danh, chơi từ 2 người'),
      n('Trang Board Games gom Ma Sói, Xì Dách và Meme Party'),
    ],
  },
  {
    version: '1.19.0',
    date: '2026-10-19',
    title: 'Xì Dách',
    changes: [
      n('Tính xác suất quắc và gợi ý rút hay dằn, có luật đền làng'),
      n('Timeline: nút kéo dự án từ cloud'),
    ],
  },
  {
    version: '1.18.0',
    date: '2026-09-26',
    title: 'Task Queue',
    changes: [
      n('Hàng đợi công việc: kéo thả, bấm giờ, phím tắt 1–9, tìm nhanh bằng F'),
      n('Cụm task đồng bộ cloud'),
      n('Timeline: đồng bộ cloud, mở link là tự kéo dự án'),
    ],
  },
  {
    version: '1.17.0',
    date: '2026-09-23',
    title: 'Timeline: đồng bộ Jira hai chiều',
    changes: [
      n('Đẩy estimate và ngày lên Jira, kéo worklog về'),
      n('App Jira Proxy cho Windows, Mac và Linux, tự cập nhật'),
    ],
  },
  {
    version: '1.16.0',
    date: '2026-08-31',
    title: 'Timeline',
    changes: [
      n('Biểu đồ Gantt theo sprint, kéo thả, nhóm theo task cha'),
      n('Nhập task từ Jira Cloud, Server và Data Center'),
    ],
  },
  {
    version: '1.15.0',
    date: '2026-08-04',
    title: 'Emulator arcade & Ma Sói online',
    changes: [
      n('Emulator: nút arcade 8 phím có combo, lưu và tải trạng thái game'),
      n('Ma Sói: phát thẻ vai trò online qua QR hoặc mã phòng'),
    ],
  },
  {
    version: '1.14.0',
    date: '2026-07-26',
    title: 'AI Media Studio',
    changes: [
      n('Tạo ảnh và video bằng AI, nhiều model, dùng được ảnh tham chiếu'),
      i('Emulator: tay cầm SNES bố trí lại để bấm không cần nhìn'),
    ],
  },
  {
    version: '1.13.0',
    date: '2026-07-25',
    title: 'Thư viện ROM',
    changes: [
      n('Emulator: thư viện ROM có tìm kiếm và trang quản lý'),
      i('Trang chủ đưa tool vừa dùng lên đầu'),
      n('Giao diện tự theo hệ thống'),
    ],
  },
  {
    version: '1.12.0',
    date: '2026-07-19',
    title: 'Games: Gỡ Rối Rương Xoay',
    changes: [n('Game 3D đầu tiên: xoay điện thoại để gỡ dây xoắn treo rương')],
  },
  {
    version: '1.11.0',
    date: '2026-07-18',
    title: 'Quản trò Ma Sói',
    changes: [
      n('Chia vai, điều hành đêm, undo, xem lại diễn biến, lưu nhóm chơi'),
      n('Cài đặt: xoá cache từng tool'),
    ],
  },
  {
    version: '1.10.0',
    date: '2026-07-16',
    title: 'Private Chat: thỏ Tsuki',
    changes: [n('Theme “Tổ ấm trong hốc cây” cùng thỏ Tsuki đi dạo trong khung chat')],
  },
  {
    version: '1.9.0',
    date: '2026-07-14',
    title: 'Private Chat: theme & sticker',
    changes: [
      n('Hình nền, bộ màu, bộ icon và sticker riêng từng phòng'),
      n('Tìm tin nhắn, thư viện ảnh, xem trước link'),
    ],
  },
  {
    version: '1.8.0',
    date: '2026-07-12',
    title: 'Giao diện sáng / tối',
    changes: [
      n('Giao diện sáng và tối cho toàn app, trang Cài đặt riêng'),
      n('Mở app là vào lại tool dùng gần nhất'),
      n('Private Chat: gửi video và file, vuốt để trả lời'),
    ],
  },
  {
    version: '1.7.0',
    date: '2026-07-09',
    title: 'Trang chủ mới',
    changes: [i('Làm mới giao diện trang chủ, Calculator và Private Chat')],
  },
  {
    version: '1.6.0',
    date: '2026-07-05',
    title: 'Private Chat: cảm xúc',
    changes: [n('Thả cảm xúc, trả lời, ghim, đã xem, tâm trạng, ngày kỷ niệm')],
  },
  {
    version: '1.5.0',
    date: '2026-07-04',
    title: 'Private Chat',
    changes: [
      n('Phòng chat riêng bằng mã PIN, gửi ảnh, có thông báo đẩy'),
      n('Emulator: máy arcade, chơi 4 người'),
    ],
  },
  {
    version: '1.4.0',
    date: '2026-07-03',
    title: 'Emulator',
    changes: [n('Chơi NES, SNES, GBA, N64 trên web, điện thoại làm tay cầm')],
  },
  {
    version: '1.3.0',
    date: '2026-07-02',
    title: 'Lucky Wheel',
    changes: [
      n('Vòng quay may mắn: 5 tốc độ, nhập hàng loạt, lịch sử kết quả'),
      i('Giao diện mới, khung làm việc kéo giãn được'),
    ],
  },
  {
    version: '1.2.0',
    date: '2026-06-28',
    title: '7 tool mới',
    changes: [
      n('Markdown, JSON, Color Palette, Regex, Encode / Decode, Pomodoro, Image Tools'),
      n('Tìm kiếm và lọc tool ngay trên trang chủ'),
    ],
  },
  {
    version: '1.1.0',
    date: '2026-06-28',
    title: 'Game Controller',
    changes: [
      n('Biến điện thoại thành tay cầm không dây, tối đa 4 người'),
      n('Cài được như app trên điện thoại'),
    ],
  },
  {
    version: '1.0.0',
    date: '2026-06-28',
    title: 'WebVibe ra mắt',
    changes: [n('Calculator, Color Picker, Hash, mã hoá AES và bảng tìm nhanh phím /')],
  },
]

export const APP_VERSION = RELEASES[0].version

/** localStorage key: newest version whose notes this browser has shown. */
export const SEEN_VERSION_KEY = 'wv-app-seen-version'

/** Negative when a < b, 0 when equal, positive when a > b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let k = 0; k < 3; k++) {
    const diff = (pa[k] || 0) - (pb[k] || 0)
    if (diff !== 0) return diff
  }
  return 0
}

/** One page of releases; `page` is 0-based and clamped to what exists. */
export function releasePage(page: number, perPage: number): { items: Release[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(RELEASES.length / perPage))
  const p = Math.min(Math.max(0, page), pages - 1)
  return { items: RELEASES.slice(p * perPage, (p + 1) * perPage), page: p, pages }
}

/** "2026-12-28" → "28/12/2026" (no Date object, so no timezone surprises). */
export function formatReleaseDate(iso: string): string {
  return iso.split('-').reverse().join('/')
}
