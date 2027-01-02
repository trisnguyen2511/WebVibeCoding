// Real Action — the games of the section and how long each size of them is.
import { BEAST_LIMIT_MS } from './beast'
import { readSumo } from './sumo'

export type GameId = 'quan-giay' | 'dem-chim' | 'den-do' | 'dap-nieu' | 'cau-ca' | 'rot-tra' | 'keo-co' | 'hung-qua' | 'bung-pho' | 'mochi-bao' | 'nhay-day' | 'di-day' | 'bom-bong' | 'chuyen-bom' | 'go-trong' | 'nho-dieu' | 'nem-vong' | 'huc-vang' | 'cheo-thuyen' | 'ru-ngu' | 'tang-bong' | 'danh-quai' | 'xep-banh' | 'thuyen-rong' | 'keo-cua' | 'nghieng-mam' | 'phi-thuyen' | 'dien-xem' | 'bong-chuyen' | 'me-cung' | 'bat-ma' | 'ban-nhac' | 'but-chung' | 'hop-y' | 'da-bong'
export type Size = 0 | 1 | 2

/** What a game asks of people, to find one in a long list. */
export const KINDS = [{ id: 'manh', name: 'Mạnh tay' }, { id: 'kheo', name: 'Khéo tay' }, { id: 'nhanh', name: 'Nhanh mắt' }] as const
export type Kind = (typeof KINDS)[number]['id']
/** The latest ones, marked in the list. */
export const NEWEST: readonly GameId[] = ['huc-vang', 'cheo-thuyen', 'ru-ngu', 'thuyen-rong', 'xep-banh', 'danh-quai', 'tang-bong', 'nghieng-mam', 'keo-cua', 'phi-thuyen', 'dien-xem', 'bong-chuyen', 'me-cung', 'bat-ma', 'ban-nhac', 'but-chung', 'hop-y', 'da-bong']
/** Played with each other: one result for all, nobody comes first. Not in a cup. */
export const TOGETHER: readonly GameId[] = ['cheo-thuyen', 'xep-banh', 'danh-quai', 'tang-bong', 'nghieng-mam', 'keo-cua', 'phi-thuyen', 'dien-xem', 'me-cung', 'bat-ma', 'ban-nhac', 'but-chung', 'hop-y']
/** And those in which two sides play against each other. */
export const SIDED: readonly GameId[] = ['keo-co', 'thuyen-rong', 'bong-chuyen', 'da-bong']
/** Bóng Chuyền. */
export const TEAM_NAMES = ['Đội Cam', 'Đội Xanh'] as const
/** The two boats. */
export const SIDE_NAMES = ['Thuyền Cam', 'Thuyền Xanh'] as const
/** What is called out at the end of a game for everybody. */
export const crewTitle = (id: GameId, cost: number) => (id === 'hop-y' ? 'Cả đội một ý!' : id === 'but-chung' ? 'Cả đội mở phòng tranh!' : id === 'ban-nhac' ? 'Cả đội hoà nhạc!' : id === 'bat-ma' ? 'Cả đội đi bắt ma!' : id === 'me-cung' ? 'Cả đội ra khỏi mê cung!' : id === 'dien-xem' ? 'Cả đội lên sân khấu!' : id === 'phi-thuyen' ? 'Cả đội phi hành!' : id === 'keo-cua' ? 'Cả đội xẻ gỗ!' : id === 'nghieng-mam' ? 'Cả đội bưng mâm!' : id === 'tang-bong' ? 'Cả đội giữ bóng!' : id === 'danh-quai' ? (cost < BEAST_LIMIT_MS ? 'Cả đội hạ quái!' : 'Quái chạy thoát!') : id === 'xep-banh' ? 'Cả đội xây tháp!' : 'Cả đội cập bến!')
/** Hành trình đồng đội: so many games, and three stars in every game at most. What the crew is called after it. */
export const TRIP_GAMES = 4
export const LONG_TRIP_GAMES = 8
export const TRIP_TITLES = ['Đội vui vẻ', 'Đội ăn ý', 'Đội huyền thoại'] as const
export const tripTitle = (stars: number, games: number) => TRIP_TITLES[stars >= games * 2.7 ? 2 : stars >= games * 1.9 ? 1 : 0]
export const isCrew = (id: GameId) => TOGETHER.includes(id) || SIDED.includes(id)

export interface GameInfo {
  id: GameId
  kind: Kind
  name: string
  icon: string
  /** For whoever was best at it in a cup. */
  title: string
  /** One line, for the person choosing. */
  text: string
  /** What the TV shouts when it starts. */
  go: string
  sizes: readonly [string, string, string]
}

export const GAMES: readonly GameInfo[] = [
  { id: 'quan-giay', kind: 'manh', title: 'Vua quấn giấy', name: 'Quấn Giấy', icon: '🧻', text: 'Cầm chắc máy, xoay tròn tay thật nhanh để quấn hết cuộn giấy', go: 'XOAY!', sizes: ['Cuộn nhỏ', 'Cuộn vừa', 'Cuộn khổng lồ'] },
  { id: 'dem-chim', kind: 'nhanh', title: 'Mắt đại bàng', name: 'Đếm Chim', icon: '🐦', text: 'Có bao nhiêu con chim? Mỗi con bấm một lần. Sai thì tính như đếm chậm, cộng thêm 6 giây', go: 'ĐẾM!', sizes: ['Dễ', 'Vừa', 'Khó'] },
  { id: 'den-do', kind: 'manh', title: 'Đôi chân thần tốc', name: 'Đèn Xanh Đèn Đỏ', icon: '🚦', text: 'Đèn xanh thì chạy tại chỗ thật nhanh, đèn đỏ phải đứng im. Nhúc nhích là bị lùi lại', go: 'CHẠY!', sizes: ['Sân ngắn', 'Sân vừa', 'Sân dài'] },
  { id: 'dap-nieu', kind: 'nhanh', title: 'Tay đập niêu', name: 'Đập Niêu', icon: '🏺', text: 'Niêu đất hiện ra thì vung tay đập thật nhanh. Gặp tổ ong thì phải nhịn, đập nhầm là bị phạt', go: 'CHỜ NIÊU…', sizes: ['Chỉ có niêu', 'Ít tổ ong', 'Nhiều tổ ong'] },
  { id: 'cau-ca', kind: 'nhanh', title: 'Cần thủ số một', name: 'Câu Cá', icon: '🎣', text: 'Cá cắn thì máy rung: giật cần thật nhanh, rồi xoay tay quay dây kéo cá lên. Đủ cá trước thì thắng', go: 'THẢ CÂU!', sizes: ['3 con', '4 con', '5 con'] },
  { id: 'rot-tra', kind: 'kheo', title: 'Nghệ nhân trà', name: 'Rót Trà', icon: '🍵', text: 'Điện thoại là bình trà: nghiêng máy để rót, tới vạch thì dựng thẳng lại. Ai rót lệch ít nhất thì thắng', go: 'RÓT!', sizes: ['3 ly', '4 ly', '5 ly, che mắt'] },
  { id: 'keo-co', kind: 'manh', title: 'Lực sĩ kéo co', name: 'Kéo Co', icon: '🪢', text: 'Chia hai đội kéo dây. Nghe "hò… dô!" thì giật tay đúng chữ "dô", lệch nhịp là dây không nhúc nhích', go: 'KÉO!', sizes: ['Nhịp chậm', 'Nhịp vừa', 'Nhịp nhanh'] },
  { id: 'hung-qua', kind: 'kheo', title: 'Chiếc rổ vàng', name: 'Hứng Quả', icon: '🧺', text: 'Nghiêng máy sang trái, sang phải để chạy theo quả rơi. Rớt ít nhất thì thắng, hứng nhầm sâu tính như rớt 3 quả', go: 'HỨNG!', sizes: ['Thong thả', 'Nhanh tay', 'Mưa quả'] },
  { id: 'bung-pho', kind: 'kheo', title: 'Bồi bàn siêu sao', name: 'Bưng Phở', icon: '🍜', text: 'Đặt máy nằm phẳng như khay, bước tại chỗ thật nhanh mà đừng nghiêng. Đổ là phải đứng lại chờ tô khác', go: 'BƯNG!', sizes: ['Tô vơi', 'Tô vừa', 'Tô đầy ắp'] },
  { id: 'mochi-bao', kind: 'nhanh', title: 'Phản xạ vàng', name: 'Mochi Bảo', icon: '👑', text: 'TV ra lệnh nghiêng, vung tay hay nằm phẳng thì làm theo thật nhanh. Lệnh không có chữ "Mochi bảo" là bẫy, phải đứng yên', go: 'NGHE ĐÂY!', sizes: ['Từ từ', 'Nhanh', 'Lắm bẫy'] },
  { id: 'nhay-day', kind: 'manh', title: 'Lò xo tí hon', name: 'Nhảy Dây', icon: '🪢', text: 'Cầm chắc máy rồi nhảy thật mỗi khi dây quét sát đất. Dây quay nhanh dần, có lúc chậm lại để lừa', go: 'NHẢY!', sizes: ['24 vòng', '30 vòng', '36 vòng'] },
  { id: 'di-day', kind: 'kheo', title: 'Nghệ sĩ đi dây', name: 'Đi Dây', icon: '🤹', text: 'Nhân vật tự đi trên dây, bạn giữ thăng bằng: đổ sang trái thì nghiêng máy sang phải. Càng thẳng người đi càng nhanh', go: 'ĐI!', sizes: ['Gió nhẹ', 'Gió vừa', 'Gió to'] },
  { id: 'bom-bong', kind: 'manh', title: 'Phổi thép', name: 'Bơm Bóng', icon: '🎈', text: 'Lắc máy lên xuống để bơm bóng thật to rồi dừng tay trước khi nổ. Bóng run là sắp nổ. To sát ngưỡng nhất thì thắng', go: 'BƠM!', sizes: ['3 quả', '4 quả', '5 quả mỏng'] },
  { id: 'chuyen-bom', kind: 'manh', title: 'Tay không dính bom', name: 'Chuyền Bom', icon: '💣', text: 'Bom rơi trúng ai thì người đó lắc máy thật nhanh cho bom văng sang người khác. Nổ trên tay ai thì người đó thua', go: 'COI CHỪNG!', sizes: ['4 quả', '5 quả', '6 quả, dính chặt'] },
  { id: 'go-trong', kind: 'nhanh', title: 'Tay trống làng', name: 'Gõ Trống', icon: '🥁', text: 'Bánh lăn theo điệu nhạc: chạm vòng tròn thì vung tay gõ một cái. Gặp ổ bánh mì dài thì lắc liên tục. Vung bừa là bị trừ điểm', go: 'NGHE NHẠC!', sizes: ['Chậm rãi', 'Rộn ràng', 'Dồn dập'] },
  { id: 'nho-dieu', kind: 'nhanh', title: 'Trí nhớ siêu phàm', name: 'Nhớ Điệu', icon: '🧠', text: 'Mochi múa mẫu vài động tác, bạn nhớ rồi làm lại đúng thứ tự. Mỗi lượt dài thêm một động tác, sai thì cộng 2,5 giây', go: 'NHÌN KỸ!', sizes: ['3 lượt', '4 lượt', '4 lượt, múa nhanh'] },
  { id: 'nem-vong', kind: 'kheo', title: 'Vua hội chợ', name: 'Ném Vòng', icon: '🦆', text: 'Vịt bơi ngang hồ. Nghiêng máy để ngắm đón đầu, rồi vung tay ném vòng vào cổ vịt. Lọt ít vịt nhất thì thắng', go: 'NÉM!', sizes: ['Vịt thong thả', 'Vịt bơi nhanh', 'Vịt vội'] },
  { id: 'huc-vang', kind: 'kheo', title: 'Trụ vững như núi', name: 'Húc Văng', icon: '🔮', text: 'Ai cũng đứng trên quả bóng. Nghiêng máy để lăn, húc bạn khác văng khỏi sân. Văng ít lần nhất thì thắng', go: 'HÚC!', sizes: ['Sân rộng', 'Sân co lại', 'Sân tí hon'] },
  { id: 'cheo-thuyen', kind: 'kheo', title: 'Thuyền trưởng nhí', name: 'Chèo Thuyền', icon: '🛶', text: 'Cả nhà chung một đội, ngồi chung một thuyền. Cùng nghiêng máy để lái: nhặt hoa sen, né đá. Thuyền đi theo số đông', go: 'CHÈO!', sizes: ['Sông êm', 'Sông uốn lượn', 'Thác ghềnh'] },
  { id: 'ru-ngu', kind: 'kheo', title: 'Bảo mẫu mát tay', name: 'Ru Ngủ', icon: '😴', text: 'Đung đưa máy qua lại để ru bé. Giữ kim trong vùng xanh, mạnh tay quá là bé khóc. Bé của ai ngủ trước thì thắng', go: 'RU NÀO!', sizes: ['Bé dễ ngủ', 'Bé khó chiều', 'Bé thính ngủ'] },
  { id: 'dien-xem', kind: 'nhanh', title: 'Kịch câm cả nhà', name: 'Diễn Đi, Đoán Nào', icon: '🎭', text: 'Một người xem từ bí mật trên điện thoại rồi diễn bằng động tác, không được nói. Cả nhà đoán trên máy của mình', go: 'DIỄN THÔI!', sizes: ['Dễ đoán', 'Hơi giống nhau', 'Giống y nhau'] },
  { id: 'phi-thuyen', kind: 'nhanh', title: 'Phi hành đoàn to mồm', name: 'Phi Thuyền Hô Hào', icon: '🚀', text: 'Việc của bạn lại hiện trên điện thoại người khác. Hô to cho nhau nghe để cùng lái phi thuyền tới nơi', go: 'CẤT CÁNH!', sizes: ['Lên Mặt Trăng', 'Tới Sao Hoả', 'Ra tận Sao Thổ'] },
  { id: 'keo-cua', kind: 'manh', title: 'Ông thợ nào khoẻ', name: 'Kéo Cưa Lừa Xẻ', icon: '🪚', text: 'Hai bên chung một cái cưa. Bên này kéo rồi tới bên kia, mỗi lúc một nhanh. Kéo trật nhịp là cưa kẹt', go: 'KÉO CƯA!', sizes: ['Ông thợ tập sự', 'Ông thợ nào khoẻ', 'Về ăn cơm vua'] },
  { id: 'ban-nhac', kind: 'nhanh', title: 'Nhạc công Mochi', name: 'Ban Nhạc Mochi', icon: '🎺', text: 'Mỗi người một nhạc cụ, cả nhà chơi chung một bài. Nốt của ai rơi tới vòng tròn thì người đó vung tay, ai quên là bài bị thủng một nốt', go: 'NỔI NHẠC!', sizes: ['Thong thả', 'Rộn ràng', 'Dồn dập'] },
  { id: 'hop-y', kind: 'kheo', title: 'Thầy đọc ý nghĩ', name: 'Tâm Đầu Ý Hợp', icon: '💞', text: 'TV đưa ra bốn món, mỗi người lặng lẽ nghiêng máy về món mình chọn. Không được nói gì hết! Cả nhà trùng ý thì được tim, lệch thì chọn lại lần nữa', go: 'CHỌN NÀO!', sizes: ['Dễ trúng ý', 'Lưỡng lự', 'Đoán ý nhau'] },
  { id: 'but-chung', kind: 'kheo', title: 'Hoạ sĩ tay lái', name: 'Bút Chung', icon: '🖍️', text: 'Cả nhà cầm chung một cây bút: người này chỉ lái trái phải, người kia chỉ lái lên xuống. Đồ theo hình cho hết chấm, xong một bức thì đổi vai', go: 'VẼ NÀO!', sizes: ['Hình dễ', 'Hình vừa', 'Hình cong'] },
  { id: 'bat-ma', kind: 'kheo', title: 'Thợ săn ma tí hon', name: 'Bắt Ma', icon: '👻', text: 'Gác mái tối om, mỗi người một cây đèn pin. Nghiêng máy rọi trúng ma, hai đèn chụm lại thì bắt nhanh gấp ba. Ma bự thì một đèn không ăn thua', go: 'RỌI ĐÈN!', sizes: ['Ma lững thững', 'Ma chạy nhanh', 'Có dơi ngủ'] },
  { id: 'me-cung', kind: 'kheo', title: 'Đôi chân thuộc đường', name: 'Mê Cung Tối', icon: '🔦', text: 'Trên TV tối om, chỉ có một ngọn đèn nhỏ. Bản đồ nằm trên điện thoại của đồng đội: người xem bản đồ chỉ đường, người cầm đèn nghiêng máy mà đi', go: 'ĐI THÔI!', sizes: ['Mê cung nhỏ', 'Có hố sâu', 'Mê cung lớn'] },
  { id: 'nghieng-mam', kind: 'kheo', title: 'Đôi tay bưng mâm', name: 'Nghiêng Mâm', icon: '🍡', text: 'Cả nhà bưng chung một cái mâm. Cùng nghiêng máy cho viên bi lăn tới ăn kẹo, đừng để nó lọt xuống lỗ', go: 'NGHIÊNG!', sizes: ['Mâm đứng yên', 'Lỗ biết chạy', 'Mâm không vành'] },
  { id: 'da-bong', kind: 'kheo', title: 'Vua phá lưới', name: 'Đá Bóng', icon: '⚽', text: 'Hai đội, một quả bóng. Nghiêng máy để chạy, chạy vào bóng là sút. Chạy càng nhanh sút càng mạnh, nhớ chuyền cho đồng đội', go: 'ĐÁ THÔI!', sizes: ['Khung thành to', 'Khung thành vừa', 'Khung thành nhỏ'] },
  { id: 'bong-chuyen', kind: 'nhanh', title: 'Tay đập bãi biển', name: 'Bóng Chuyền Bãi Biển', icon: '🏐', text: 'Hai đội, một cái lưới. Người này đỡ bóng, đồng đội đập qua. Vung đúng lúc thì bóng đi càng nhanh', go: 'PHÁT BÓNG!', sizes: ['Chạm 4 điểm', 'Chạm 5 điểm', 'Chạm 6 điểm'] },
  { id: 'thuyen-rong', kind: 'manh', title: 'Tay chèo thuyền rồng', name: 'Đua Thuyền Rồng', icon: '🐉', text: 'Hai đội đua thuyền. Vung tay là chèo một nhịp, nhưng phải đều tay với đồng đội thì thuyền mới lướt. Lắc loạn là thuyền đứng im', go: 'CHÈO!', sizes: ['Khúc sông ngắn', 'Khúc sông vừa', 'Khúc sông dài'] },
  { id: 'xep-banh', kind: 'kheo', title: 'Thợ xếp bánh', name: 'Xếp Bánh', icon: '🍰', text: 'Cả nhà xây chung một tháp bánh, mỗi người thả một tầng. Bánh đung đưa tới ngay giữa tháp thì vung tay thả. Lệch là bị cắt bớt', go: 'XẾP!', sizes: ['Đung đưa chậm', 'Đung đưa vừa', 'Đung đưa nhanh'] },
  { id: 'danh-quai', kind: 'nhanh', title: 'Dũng sĩ diệt quái', name: 'Đánh Quái', icon: '👾', text: 'Cả nhà chung sức đánh quái kẹo dẻo. Vòng tròn khép lại thì cùng vung tay một lúc, đánh đồng loạt đau gấp đôi. Quái quét tay thì nghiêng né', go: 'XUNG PHONG!', sizes: ['Quái con', 'Quái bự', 'Quái khổng lồ'] },
  { id: 'tang-bong', kind: 'nhanh', title: 'Người giữ bóng', name: 'Tâng Bóng', icon: '🎈', text: 'Cả nhà cùng giữ bóng bay không chạm đất. Bóng rơi xuống đầu ai thì người đó vung tay tâng lên cho bạn khác', go: 'TÂNG!', sizes: ['Một bóng', 'Bóng nhanh', 'Hai bóng'] },
]

/** After a cup everybody gets a title: from the game they were best at, and no two the same. Only for games they played. `ranks`: of each player, by game. */
export function titlesOf(games: readonly GameId[], ranks: readonly Partial<Record<GameId, number>>[]): string[] {
  const all = ranks.flatMap((r, who) => games.flatMap((id) => { const rank = r[id]; return rank ? [{ who, id, rank }] : [] })).sort((a, b) => a.rank - b.rank)
  const titles = ranks.map(() => ''), given: GameId[] = []
  for (const { who, id } of all) if (!titles[who] && !given.includes(id)) { titles[who] = gameInfo(id).title; given.push(id) }
  return titles
}

/** "Chọn đại": not the same again, and rather something that has not been played this evening. `at`: 0…1, by lot. */
export function anyGame(from: readonly GameId[], played: readonly GameId[], at: number): GameId {
  const last = played[played.length - 1], others = from.filter((id) => id !== last), unplayed = others.filter((id) => !played.includes(id))
  const pool = unplayed.length ? unplayed : others.length ? others : from
  return pool[Math.min(pool.length - 1, Math.floor(at * pool.length))]
}

/** As the list on the phone shows them: what is new first, the latest on top. */
export const LISTED: readonly GameInfo[] = [...GAMES.filter((g) => NEWEST.includes(g.id)).reverse(), ...GAMES.filter((g) => !NEWEST.includes(g.id))]
export const isGame = (id: unknown): id is GameId => GAMES.some((g) => g.id === id)
export const gameInfo = (id: GameId) => GAMES.find((g) => g.id === id) ?? GAMES[0]

// ── Quấn Giấy ─────────────────────────────────────────────────
/** Turns of the arm on each roll. */
export const PAPER_TURNS: readonly [number, number, number] = [15, 32, 65]
export const PAPER_LIMIT_MS = 60000
/** A full roll, as the TV measures it. */
export const FULL_MM = 30

/** One decimal, and only a finished roll reads as full. */
export function thickness(turns: number, goal: number): number {
  if (turns >= goal) return FULL_MM
  return Math.min(FULL_MM - 0.1, Math.floor((Math.max(0, turns) / goal) * FULL_MM * 10) / 10)
}

// ── Đếm Chim ──────────────────────────────────────────────────
export const WRONG_MS = 6000

/** Under which the TV keeps a record. */
/** Sổ sao đồng đội: the most stars ever, for every game for everybody in every size, by `bestKey`. */
export type StarBook = Readonly<Record<string, number>>
export const MOST_STARS = TOGETHER.length * 9
export const starsOf = (book: StarBook, games: readonly GameId[] = TOGETHER) => games.reduce((a, id) => a + ([0, 1, 2] as Size[]).reduce<number>((b, size) => b + (book[bestKey(id, size)] ?? 0), 0), 0)
export const bestKey = (game: GameId, size: Size) => `${game}-${size}`
/** So many games make a cup: about six minutes. */
export const CUP_GAMES = 4
/** And so many a long one. */
export const LONG_CUP_GAMES = 7
/** What a cup is made of: by lot, and what has been played least comes first. Arms need a rest: no two games for strong
 * arms in a row while there is another. `played`: how often each, this evening. */
export function drawCup(many: number, played: Readonly<Partial<Record<GameId, number>>>, rnd: () => number): GameId[] {
  const drawn = GAMES.filter((g) => !TOGETHER.includes(g.id)).map((g) => ({ ...g, at: (played[g.id] ?? 0) + rnd() })).sort((a, b) => a.at - b.at).slice(0, many), out: GameId[] = []
  for (let tired = false; drawn.length;) {
    // Whoever has to fit more strong ones than others between them begins with a strong one.
    const strong = drawn.filter((g) => g.kind === 'manh').length, want = tired ? false : strong > drawn.length - strong ? true : null
    const i = Math.max(0, want === null ? 0 : drawn.findIndex((g) => (g.kind === 'manh') === want)), [g] = drawn.splice(i, 1)
    out.push(g.id)
    tired = g.kind === 'manh'
  }
  return out
}

/** Two against two: who belongs to whom, by a mark before the name. */
export const TEAMS = [{ mark: '🔴', name: 'Đội Đỏ' }, { mark: '🔵', name: 'Đội Xanh' }] as const
export type Team = 0 | 1
/** Two and two, as even as can be: children apart, bots apart, the rest by lot. `at`: of each player, by lot. */
export function teamsOf(four: readonly { kid: boolean; bot: boolean; at: number }[]): Team[] {
  const strong = (i: number) => (four[i].kid ? 0 : four[i].bot ? 1 : 2), order = four.map((_, i) => i).sort((a, b) => strong(b) - strong(a) || four[a].at - four[b].at)
  return four.map((_, i) => { const n = order.indexOf(i) % 4; return n === 0 || n === 3 ? 0 : 1 })
}

// ── Points of the evening ─────────────────────────────────────
/** One for everybody you beat, one more for coming first. Alone there is nobody to beat. */
export function award(rank: number, ranks: readonly number[]): number {
  const beaten = ranks.filter((r) => r > rank).length
  return beaten + (rank === 1 && beaten > 0 ? 1 : 0)
}

/** 1, 2, 2, 4 …: `better(a, b)` is negative when a is ahead of b and 0 when they are level. */
export function rankAll<T>(list: readonly T[], better: (a: T, b: T) => number): number[] {
  return list.map((a) => 1 + list.filter((b) => better(b, a) < 0).length)
}

const sumoText = (n: number) => { const { falls, knocks } = readSumo(n); return `${falls ? `văng ${falls} lần` : 'không văng lần nào'}${knocks ? `, húc văng ${knocks}` : ''}` }
export const seconds = (ms: number) => (ms / 1000).toFixed(2)
/** What somebody has done in all: time nearly everywhere, ml at the tea table, fruit in the orchard. Less is better. */
export const scoreText = (game: GameId, n: number) => (game === 'rot-tra' ? `lệch ${n} ml` : game === 'bom-bong' ? `thiếu ${n} cm` : game === 'chuyen-bom' ? (n ? `nổ ${n} lần` : 'không dính quả nào') : game === 'go-trong' ? `đúng ${Math.round((1000 - n) / 10)}%` : game === 'hung-qua' ? (n ? `rớt ${n} quả` : 'không rớt quả nào') : game === 'nem-vong' ? (n ? `lọt ${n} vịt` : 'không lọt con nào') : game === 'huc-vang' ? sumoText(n) : game === 'cheo-thuyen' ? (n ? `hụt ${n} bông` : 'không hụt bông nào')  : game === 'hop-y' ? `${Math.abs(n)} tim` : game === 'but-chung' ? `${(Math.abs(n) / 10).toFixed(Math.abs(n) % 10 ? 1 : 0)} tim` : game === 'ban-nhac' ? `đúng nhịp ${Math.abs(n)}%` : game === 'bat-ma' ? `${Math.abs(n)} điểm` : game === 'me-cung' ? `qua ${Math.abs(n)} mê cung` : game === 'dien-xem' ? `đoán đúng ${(Math.abs(n) / 10).toFixed(Math.abs(n) % 10 ? 1 : 0)} từ` : game === 'phi-thuyen' ? `bay ${Math.abs(n)} nghìn km` : game === 'nghieng-mam' ? `${Math.abs(n)} điểm` : game === 'keo-cua' ? `cưa được ${(Math.abs(n) / 10).toFixed(1)} khúc gỗ` : game === 'tang-bong' ? `${Math.abs(n)} điểm` : game === 'xep-banh' ? (n ? `cao ${Math.abs(n)} tầng` : 'chưa xếp được tầng nào') : game === 'danh-quai' ? (n < BEAST_LIMIT_MS ? `hạ quái sau ${(n / 1000).toFixed(1)} giây` : 'quái chạy thoát') : game === 'nhay-day' ? (n ? `vấp ${n} lần` : 'không vấp lần nào') : `${seconds(n)} giây`)
