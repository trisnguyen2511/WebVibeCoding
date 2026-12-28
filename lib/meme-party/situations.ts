// What gets read out each round: 5 packs of single situations and 5 stories told chapter by chapter.
// A situation stops right before the punchline — the card a player picks IS the punchline.

export interface Pack {
  id: string
  name: string
  icon: string
  lines: string[]
}

export interface Story {
  id: string
  name: string
  icon: string
  intro: string
  /** Six chapters. A shorter match plays the first ones and always ends on the last. */
  chapters: string[]
}

export const PACKS: Pack[] = [
  {
    id: 'cong-so',
    name: 'Công sở khó đỡ',
    icon: '🏢',
    lines: [
      'Bạn nói xấu sếp 5 phút liền, quay lại thì sếp đang đứng rót nước ngay sau lưng.',
      '17h59 thứ Sáu, túi đã đeo lên vai. Sếp nhắn: "Em ơi, có tí việc này gấp".',
      'Họp online 2 tiếng, đến cuối mới biết mic của bạn mở từ đầu.',
      'Bạn gửi nhầm ảnh "em chán công ty này lắm rồi" vào nhóm chung toàn công ty.',
      'Sếp: "Công ty mình như một gia đình". Rồi sếp mở bảng lương tháng này ra.',
      'Khách hàng duyệt bản thứ 27, bảo: "Thôi em quay lại bản đầu tiên nhé".',
      'Bạn xin nghỉ ốm rồi đi Vũng Tàu. Vừa xuống biển thì đụng trúng chị nhân sự.',
      'Đồng nghiệp mới vào 2 tuần, lương cao hơn bạn đã làm 5 năm.',
      'Bạn ngủ gật trong cuộc họp, sếp hỏi: "Ý kiến của em thế nào?".',
      'Sếp chia sẻ màn hình để thuyết trình, tab bên cạnh là "cách sa thải nhân viên êm đẹp".',
      'Bạn thức trắng đêm làm xong báo cáo. Sáng ra máy báo: "File bị lỗi, không mở được".',
      'Tiệc tất niên, sếp say, ôm mic hát bài thứ 9 và chỉ tay về phía bạn mời song ca.',
      'Bạn khoe đã xin nghỉ việc thành công. Công ty kia gọi báo: "Bên em ngừng tuyển rồi ạ".',
      'Hộp cơm bạn để tủ lạnh công ty biến mất. Anh ngồi cạnh thì đang xỉa răng.',
      'Thưởng Tết năm nay: một cuốn lịch và một lời cảm ơn chân thành.',
      'Trong thang máy chỉ có bạn và giám đốc. Bụng bạn bắt đầu lên tiếng.',
      'Bạn trả lời "Dạ vâng ạ" cả buổi, về chỗ ngồi mới nhận ra mình vừa nhận 4 dự án.',
      'Sếp thả tim story bạn đi nhậu lúc 2 giờ sáng. 8 giờ sáng nay bạn báo ốm.',
      'Bạn nói "để em xem lại rồi báo anh" từ ba tháng trước. Hôm nay anh ấy hỏi lại.',
      'Phỏng vấn: "Điểm yếu của em là gì?". Bạn lỡ trả lời thật.',
      'Máy in kẹt giấy đúng lúc bạn đang in CV để đi xin việc chỗ khác.',
      'Cả phòng góp tiền sinh nhật sếp, bạn là người đi thu và đang thiếu đúng 200 nghìn.',
      'Bạn chat "ông này phiền ghê" và gửi thẳng cho chính ông đó. Hiện chữ "Đã xem".',
      'Ngày đầu đi làm lại sau Tết, bạn quên luôn mật khẩu máy tính.',
    ],
  },
  {
    id: 'tinh-truong',
    name: 'Tình trường lận đận',
    icon: '💔',
    lines: [
      'Crush nhắn: "Tối nay rảnh không?". Bạn tắm rửa, xịt nước hoa. Crush: "Qua sửa wifi giùm tui".',
      'Bạn lướt trúng ảnh người yêu cũ từ 4 năm trước và lỡ tay thả tim lúc 2 giờ sáng.',
      'Người yêu nói "Em không sao". Ba chữ, một dấu chấm.',
      'Buổi hẹn đầu tiên, tính tiền xong mới biết ví để ở nhà.',
      'Người ấy giới thiệu bạn với cả nhà: "Đây là anh trai kết nghĩa của em".',
      'Bạn nhắn một đoạn tâm thư 800 chữ. Người ta trả lời: "ok".',
      'Người yêu mượn điện thoại "xem giờ thôi". Đã 12 phút trôi qua.',
      'Người yêu cũ mời đám cưới, kèm theo mã QR chuyển khoản.',
      'Crush đăng story "Cuối cùng cũng tìm được đúng người". Người đó không phải bạn.',
      'Người yêu hỏi: "Anh thấy hôm nay em có gì khác không?". Bạn còn 5 giây.',
      'Bạn gọi nhầm tên người yêu cũ ngay giữa bữa tối kỷ niệm 1 năm.',
      'Bạn đi xem mắt, người ta dẫn theo mẹ, dì, cô ruột và một thầy xem tướng.',
      'Người yêu: "Em có mập không?". Bạn suy nghĩ hơi lâu một chút.',
      'Bạn ăn tối lãng mạn dưới nến. Cười duyên suốt buổi với cọng rau dính răng cửa.',
      'Ảnh trên mạng một đằng, người thật bước ra một nẻo.',
      'Nửa đêm bạn soi người yêu mới của người yêu cũ, lỡ tay bấm "Kết bạn".',
      'Valentine này bạn được tặng quà. Người tặng là ngân hàng, chúc bạn trả nợ đúng hạn.',
      'Hai đứa chia tay, khóc hết nước mắt, rồi nhận ra còn chung hợp đồng thuê nhà 8 tháng.',
      'Bạn tỏ tình. Người ta: "Bạn tốt lắm, ai lấy được bạn chắc hạnh phúc lắm".',
      'Người yêu kiểm tra lịch sử tìm kiếm của bạn: "cách nhận biết mình đang bị cắm sừng".',
      'Bạn thầm thương người ta 3 năm. Hôm nay người ta hỏi: "Ủa bạn tên gì ta?".',
      'Hai bạn đang giận nhau, và cả hai cùng phải chụp ảnh cưới lúc 5 giờ sáng.',
      'Người yêu đăng ảnh hai đứa. Người ấy xinh lung linh, bạn thì nhắm mắt, há miệng.',
      'Bạn phát hiện người yêu có nhóm chat 6 người chuyên phân tích tin nhắn của bạn.',
    ],
  },
  {
    id: 'gia-dinh',
    name: 'Nhà có giỗ',
    icon: '🍲',
    lines: [
      'Mùng 1 Tết, cô ruột hỏi: "Bao giờ lấy chồng/vợ? Lương bao nhiêu? Sao dạo này béo thế?".',
      'Mẹ gọi cả họ tên đầy đủ của bạn, có cả tên đệm.',
      'Mẹ bảo "Mẹ không giận". Rồi mẹ rửa chén, tiếng chén vang ra tận đầu ngõ.',
      'Nhà có khách, mẹ gọi bạn ra hát cho các bác nghe một bài.',
      'Bạn mặc quần đùi, tóc chưa chải, mở cửa phòng ra thì 14 người họ hàng đang ngồi nhìn.',
      'Mẹ vừa kết bạn Facebook và đang bình luận vào từng tấm ảnh cũ của bạn.',
      'Con nhà người ta vừa mua nhà. Bạn vừa mua trà sữa bằng ví trả sau.',
      'Bố tự sửa ống nước để đỡ tốn 200 nghìn. Giờ phòng khách nuôi cá được.',
      'Bạn mở hộp bánh quy, bên trong là kim chỉ.',
      'Mẹ nói "Ra chợ 5 phút thôi", rồi mẹ gặp người quen.',
      'Dì gửi vào nhóm gia đình: "Ăn thứ này buổi tối sẽ mất mạng". Bạn đang ăn đúng thứ đó.',
      'Bạn 30 tuổi, về trễ lúc 22h15. Đèn phòng khách bật sáng.',
      'Tiền lì xì: "Đưa mẹ giữ cho, sau này lớn mẹ đưa lại". Bạn đã lớn được 15 năm.',
      'Bà ngoại thấy bạn gầy. Bạn đã ăn 4 chén và bà đang xới chén thứ 5.',
      'Mẹ tìm thấy thứ bạn giấu kỹ nhất dưới đáy tủ, đặt ngay ngắn lên bàn ăn.',
      'Cháu họ 5 tuổi mượn điện thoại chơi một lát và đã đặt hàng 3 triệu tiền đồ chơi.',
      'Đi đám cưới, bạn ngồi nhầm bàn, ăn xong tới món lẩu mới biết là nhầm luôn đám.',
      'Bố đọc to tin nhắn của bạn trước cả nhà vì tưởng là tin quảng cáo.',
      'Mẹ nhờ bạn chỉ cách dùng điện thoại. Lần thứ 11. Cùng một cái nút.',
      'Bạn vừa hứa với mẹ là đã ăn cơm rồi thì shipper gọi: "Gà rán của em tới rồi".',
      'Cả nhà chụp ảnh Tết 40 phút. Tấm duy nhất mọi người mở mắt là tấm bạn hắt xì.',
      'Chú say rượu bắt đầu kể chuyện bạn hồi nhỏ, trước mặt người yêu bạn.',
      'Chó nhà bạn tha dép hàng xóm về. Đây là chiếc thứ 9 và hàng xóm đang bấm chuông.',
      'Mẹ dọn phòng giúp bạn. Mọi thứ gọn gàng và bạn không còn tìm thấy gì nữa.',
    ],
  },
  {
    id: 'ban-be',
    name: 'Hội bạn báo đời',
    icon: '🍻',
    lines: [
      'Đứa bạn bảo "Tao tới đầu ngõ rồi". Bạn nghe rõ tiếng vòi sen.',
      'Nhậu tới 2 giờ sáng, tới lúc tính tiền thì cả bàn đồng loạt đi vệ sinh.',
      'Bạn thân mượn 500 nghìn "mai tao trả". Mai đó là mùa World Cup trước.',
      'Kế hoạch đi Đà Lạt bàn từ 2023. Hôm nay nhóm chat có người nhắn: "Vậy khi nào đi?".',
      'Bạn thân có người yêu mới và đã 3 tuần không trả lời tin nhắn.',
      'Đi karaoke, có một đứa giành mic hát liền 7 bài nhạc buồn.',
      'Đứa bạn say gọi cho người yêu cũ, bật loa ngoài, và cả bàn im phăng phắc.',
      'Bạn kể bí mật cho đúng một người. Sáng nay bác bảo vệ hỏi thăm bạn về chuyện đó.',
      'Sinh nhật bạn, cả nhóm gom tiền mua tặng một cái bánh ghi sai tên.',
      'Đứa bạn lái xe theo bản đồ, hiện cả nhóm đang đứng trước một cái ao.',
      'Cả nhóm hẹn mặc đồ tông trắng. Chỉ mình bạn không đọc tin nhắn.',
      'Bạn thân đăng ảnh dìm bạn lên mạng. 312 lượt thích, có cả crush.',
      'Bạn rủ cả nhóm tập gym. Buổi đầu tiên kết thúc ở quán bò nướng cạnh phòng tập.',
      'Chơi Ma Sói, bạn là dân thường, thật thà hết mức và vẫn bị treo cổ đầu tiên.',
      'Đứa hay nói "tao không say" đang tâm sự với cái cột điện.',
      'Cả nhóm góp tiền mua vé số trúng 10 tỷ. Đứa giữ vé đã tắt máy.',
      'Đứa bạn thề không quay lại với người yêu cũ. Hôm nay nó đăng ảnh nắm tay ai đó.',
      'Bạn thân nhờ làm chứng: "Tối qua mày ngủ nhà tao đúng không?". Người yêu nó đang nghe máy.',
      'Bàn 8 người, đĩa còn đúng 1 miếng gà cuối cùng.',
      'Bạn mất 3 tiếng nấu ăn đãi cả nhóm. Ai cũng khen: "Ừm... lạ miệng".',
      'Đứa bạn ngủ ké bảo "tao ngủ im lắm". 3 giờ sáng, tiếng ngáy làm rung cửa kính.',
      'Vừa ghé quán bạn thân ủng hộ thì nó tính giá gấp đôi "vì mày là bạn tao".',
      'Cả nhóm hứa không quà cáp. Tới nơi ai cũng có quà, trừ bạn.',
      'Bạn chỉ định "ngồi 30 phút rồi về". Mặt trời đang mọc.',
    ],
  },
  {
    id: 'doi-thuong',
    name: 'Đời không như là mơ',
    icon: '🛵',
    lines: [
      'Lương vừa về tài khoản. 7 phút sau, số dư còn 43 nghìn.',
      'Shipper gọi: "Em đứng trước nhà rồi". Bạn đang ngồi trong nhà vệ sinh công ty.',
      'Bạn vẫy tay chào lại nhiệt tình, hoá ra người ta chào người đứng sau.',
      'Vừa rửa xe xong, trời bắt đầu mưa.',
      'Bạn đặt áo trên mạng cỡ L. Áo về vừa in cho con mèo.',
      'Thang máy đông người, có một mùi lạ. Tất cả quay lại nhìn bạn.',
      'Bạn quyết tâm giảm cân từ thứ Hai. Bây giờ là thứ Hai, 8 giờ sáng, trước mặt là tô bún bò.',
      'Kẹt xe 2 tiếng dưới trời 39 độ, xe bạn hết xăng ngay giữa ngã tư.',
      'Bạn hát hết mình khi tắm. Mở cửa ra thì thợ sửa điện đang đứng vỗ tay.',
      'Bạn nằm lướt điện thoại "5 phút nữa thôi rồi ngủ". Gà gáy.',
      'Mì tôm úp xong, mở gói gia vị ra thì không có gói gia vị.',
      'Chuyển khoản nhầm 5 triệu. Người nhận nhắn: "Cảm ơn bạn, chúc bạn một ngày tốt lành".',
      'Thợ cắt tóc hỏi "Ưng không em?". Bạn nhìn gương và nói "Dạ đẹp ạ".',
      'Bạn đi cắt "tỉa nhẹ thôi anh". Người bước ra khỏi tiệm là một người khác.',
      'Điện thoại rơi úp mặt xuống đất. Bạn từ từ lật nó lên.',
      'Bạn đẩy cánh cửa kính thật mạnh. Trên cửa ghi chữ KÉO.',
      'Nha sĩ hỏi chuyện đời tư của bạn trong lúc hai tay đang ở trong miệng bạn.',
      'Bạn lễ phép "Dạ con chào cô ạ". Người đó nhỏ hơn bạn 3 tuổi.',
      'Báo thức reo. Bạn tắt để "nhắm mắt thêm 1 phút". Bây giờ là 10 giờ 40.',
      'Tập yoga tại nhà theo video, giờ bạn không gỡ chân ra được và đang ở nhà một mình.',
      'Con gián đang bay. Nó bay về phía bạn.',
      'Bạn săn sale lúc 0h, tiết kiệm được 50 nghìn, tốn 2 triệu.',
      'Hoá đơn tiền điện tháng này tới. Bạn đã tắt máy lạnh đúng 2 lần.',
      'Bạn mở camera trước vô tình lúc đang nằm. Có ba cái cằm nhìn lại bạn.',
    ],
  },
]

export const STORIES: Story[] = [
  {
    id: 'ra-mat',
    name: 'Ra mắt nhà người yêu',
    icon: '🌹',
    intro: 'Một buổi trưa Chủ nhật, một giỏ trái cây, và một chuỗi quyết định sai lầm.',
    chapters: [
      'Chương 1: Người yêu rủ về ra mắt. "Nhà em dễ tính lắm". Cổng mở ra, 23 người đang ngồi xếp hàng chờ bạn.',
      'Chương 2: Bạn lễ phép chào "Con chào bà ngoại ạ". Đó là mẹ của người yêu.',
      'Chương 3: Bố người yêu rót đầy ly, đặt cái cạch xuống bàn: "Thanh niên thì phải biết uống".',
      'Chương 4: Bạn vào nhà vệ sinh. Xả nước. Nước không xuống. Nước đang dâng lên.',
      'Chương 5: Cả nhà mở album ảnh. Con chó nhà người yêu đang tha giày của bạn, chiếc còn lại đã nằm dưới ao.',
      'Chương cuối: Ra về, bố người yêu vỗ vai bạn, cười và nói đúng một câu: "Lần sau đừng..." rồi ông đóng cổng lại.',
    ],
  },
  {
    id: 'da-lat',
    name: 'Đà Lạt định mệnh',
    icon: '🏔️',
    intro: 'Kèo đi chơi bàn 3 năm cuối cùng cũng thành. Đáng lẽ không nên thành.',
    chapters: [
      'Chương 1: 5 giờ sáng tập trung. Có mặt đúng giờ: một mình bạn và ông bán bánh mì.',
      'Chương 2: Xe chạy được 40km thì có đứa hỏi: "Ủa, ai giữ vali?".',
      'Chương 3: Homestay "view săn mây, 5 sao". Mở cửa sổ ra là bức tường nhà hàng xóm.',
      'Chương 4: Đứa phụ trách đồ ăn mang theo 2 kg ớt, một chai nước mắm và không có gì khác.',
      'Chương 5: Nửa đêm có tiếng gõ cửa ba cái. Cả nhóm đang ở trong phòng, đủ mặt.',
      'Chương cuối: Về tới nhà, đứa giữ quỹ nhắn vào nhóm: "Tổng kết chi phí nè tụi bây". Mỗi người đóng thêm 2 triệu 7.',
    ],
  },
  {
    id: 'di-lam',
    name: 'Ngày đầu đi làm',
    icon: '💼',
    intro: 'CV ghi "chịu được áp lực cao". Hôm nay là ngày kiểm chứng.',
    chapters: [
      'Chương 1: Bạn đến sớm 30 phút, ngồi ngay ngắn, làm quen hết mọi người. Bạn đang ở nhầm công ty.',
      'Chương 2: Tới đúng công ty, sếp trực tiếp của bạn là người bạn vừa cãi nhau ngoài bãi giữ xe.',
      'Chương 3: Chị hướng dẫn chỉ vào màn hình: "Dễ mà em", rồi bấm 47 nút trong 10 giây và đi nghỉ thai sản.',
      'Chương 4: Bạn thử bấm một nút màu đỏ. Cả tầng mất mạng. Mọi người đứng dậy.',
      'Chương 5: Họp toàn công ty, sếp tổng hỏi: "Ai làm sập hệ thống?". Có tiếng ghế xoay về phía bạn.',
      'Chương cuối: Hết giờ, sếp gọi bạn vào phòng, khép cửa lại: "Anh thấy em có tố chất. Mai em lên làm trưởng nhóm".',
    ],
  },
  {
    id: 'dam-cuoi-nguoi-yeu-cu',
    name: 'Đám cưới người yêu cũ',
    icon: '💒',
    intro: 'Bạn nói "tao quên người ta lâu rồi". Không ai tin, kể cả bạn.',
    chapters: [
      'Chương 1: Thiệp cưới tới tay. Người yêu cũ viết thêm: "Nhất định phải tới nha, thiếu bạn mất vui".',
      'Chương 2: Bạn mặc bộ đồ đẹp nhất đời mình. Tới nơi, bạn trùng đồ với toàn bộ đội bưng bê.',
      'Chương 3: Nhà hàng xếp bạn vào bàn số 13. Cả bàn đều là người yêu cũ của cô dâu chú rể.',
      'Chương 4: MC: "Sau đây xin mời một người bạn rất đặc biệt lên hát tặng hai họ". Đèn rọi vào bạn.',
      'Chương 5: Bó hoa cưới bay lên không trung, bay thẳng vào mặt bạn.',
      'Chương cuối: Về tới nhà, bạn mở điện thoại và nhận ra: phong bì mừng cưới bạn bỏ nhầm tờ giấy nợ.',
    ],
  },
  {
    id: 'zombie',
    name: 'Zombie vô khu trọ',
    icon: '🧟',
    intro: 'Tận thế tới lúc 11 giờ đêm. Cô chủ trọ vẫn đi thu tiền đúng ngày.',
    chapters: [
      'Chương 1: Zombie tràn vào thành phố. Bạn nhắn vào nhóm trọ cầu cứu. Có một người trả lời: "Ai lấy nước rửa chén của tui?".',
      'Chương 2: Cả xóm trọ rào cửa cố thủ. Kiểm kê lương thực: 1 gói mì, 2 quả trứng và một con mèo rất mập.',
      'Chương 3: Có tiếng đập cửa ầm ầm. Không phải zombie. Là cô chủ trọ tới thu tiền nhà.',
      'Chương 4: Anh phòng bên bị cắn rồi mà vẫn khăng khăng: "Muỗi thôi, muỗi thôi".',
      'Chương 5: Bạn phải chạy ra ngoài tìm đồ ăn. Xe máy đề không nổ. Zombie đang đi tới, có vẻ không vội.',
      'Chương cuối: Quân đội tới giải cứu, cả thành phố an toàn. Sếp nhắn: "Vậy mai em đi làm bình thường nha".',
    ],
  },
]

export const PACK_IDS = PACKS.map((p) => p.id)
export const storyById = (id: string) => STORIES.find((s) => s.id === id)

/** Chapters used by a match of `rounds` rounds: the opening ones, then always the ending. */
/** A story cannot go on after its last chapter. */
export const totalRounds = (s: { mode: 'packs' | 'story'; storyId: string; rounds: number }) =>
  s.mode === 'story' ? Math.min(s.rounds, (storyById(s.storyId) ?? STORIES[0]).chapters.length) : s.rounds

export function storyChapters(story: Story, rounds: number): string[] {
  const n = Math.max(1, Math.min(rounds, story.chapters.length))
  return [...story.chapters.slice(0, n - 1), story.chapters[story.chapters.length - 1]]
}
