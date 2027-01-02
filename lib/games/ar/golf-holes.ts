// Gôn Quanh Phòng — twenty-four holes on four courses. Every one of them is played through by the tests.
import type { Hole } from './golf'

export const HOLES: readonly Hole[] = [
  // ── Sân Vườn ──
  { id: 'v1', name: 'Khởi động', text: 'Kéo ngón tay ra sau rồi thả để đánh', par: 2, rows: [
    '#####', '#a.b#', '#.H.#', '#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '#.T.#', '#c.d#', '#####'] },
  { id: 'v2', name: 'Góc cua', text: 'Đánh vào góc chéo thì bóng rẽ luôn', par: 2, rows: [
    '##########', '#a.......#', '#......H.#', '#.......d#', '#...######', '#...#t', '#...#', '#...#', '#.T.#', '#c.d#', '#####'] },
  { id: 'v3', name: 'Bãi cát', text: 'Cát giữ bóng lại. Đi vòng, hoặc đánh thật mạnh', par: 3, rows: [
    '#######', '#a...b#', '#..H..#', '#.....#', '#ssss.#', '#sssss#', '#.ssss#', '#.....#', '#.....#', '#..T..#', '#c...d#', '#######'] },
  { id: 'v4', name: 'Hồ nhỏ', text: 'Rơi xuống nước thì tính thêm một gậy', par: 3, rows: [
    '########', '#a....b#', '#...H..#', '#......#', '#.wwww.#', '#.wwww.#', '#.wwww.#', '#......#', '#...T..#', '#c....d#', '########'] },
  { id: 'v5', name: 'Hàng cọc', text: 'Cọc cao su đẩy bóng bật ra xa', par: 3, rows: [
    '########', '#a....b#', '#...H..#', '#......#', '#.o..o.#', '#...o..#', '#.o..o.#', '#......#', '#......#', '#..T...#', '#c....d#', '########'] },
  { id: 'v6', name: 'Cối xay', text: 'Chờ cánh quạt quay qua rồi hãy đánh', par: 3, rows: [
    '#######', '#a...b#', '#..H..#', '#.....#', '##...##', 't#...#t', ' #...# ', 't#...#t', '##...##', '#.....#', '#..T..#', '#c...d#', '#######'], movers: [{ kind: 'bar', at: [3.5, 6.5], long: 1.25, every: 4.2 }] },

  // ── Sân Phiêu Lưu ──
  { id: 'p1', name: 'Lên dốc', text: 'Đánh nhẹ quá thì bóng lăn ngược về', par: 3, rows: [
    '#######', '#a...b#', '#..H..#', '#.....#', '#vvvvv#', '#vvvvv#', '#vvvvv#', '#.....#', '#.....#', '#..T..#', '#c...d#', '#######'] },
  { id: 'p2', name: 'Cổng trượt', text: 'Khối gỗ chạy qua chạy lại. Canh lúc nó sang bên', par: 3, rows: [
    '#######', '#a...b#', '#..H..#', '#.....#', '###.###', ' t#.#t ', '###.###', '#.....#', '#.....#', '#..T..#', '#c...d#', '#######'], movers: [{ kind: 'box', from: [1.9, 7.6], to: [5.1, 7.6], size: [0.85, 0.3], every: 4 }] },
  { id: 'p3', name: 'Sân băng', text: 'Trên băng bóng gần như không dừng. Đánh thật nhẹ', par: 3, rows: [
    '##########', '#a......b#', '#iiiiiiii#', '#iiiiiiii#', '#ii####ii#', '#ii#tt#ii#', '#ii#tt#ii#', '#..#tt#.H#', '#.T#  #c.#', '#c.#  ####', '####'] },
  { id: 'p4', name: 'Đường hầm', text: 'Chui vào ống này thì ra ở ống kia', par: 2, rows: [
    '#######  ', '#a...b#  ', '#..H..#  ', '#.....#  ', '#..2..#  ', '#######  ', ' t   t   ', '#######  ', '#..1..#  ', '#.....#  ', '#.....#  ', '#..T..#  ', '#c...d#  ', '#######  '] },
  { id: 'p5', name: 'Cây cầu', text: 'Cầu hẹp giữa hồ. Ngắm cho thẳng', par: 3, rows: [
    '#########', '#a.....b#', '#...H...#', '#.......#', '#www.www#', '#www.www#', '#www.www#', '#www.www#', '#.......#', '#...T...#', '#c.....d#', '#########'] },
  { id: 'p6', name: 'Ziczac', text: 'Bật tường để rẽ cho nhanh', par: 4, rows: [
    '########', '#a...H.#', '#......#', '#...####', '#....b#t', '####..# ', '#a....# ', '#...### ', '#....b# ', '#c....# ', '####..# ', '#a....# ', '#.T.d## ', '#c.##t  ', '####    '] },

  // ── Sân Hiểm Trở ──
  { id: 'h1', name: 'Sườn đồi', text: 'Dốc đẩy bóng về phía nước. Ngắm lệch lên trên', par: 3, rows: [
    '##########', '#a......b#', '#.T...H..#', '#........#', '#..vvvv..#', '#..vvvv..#', '#c.wwww.d#', '##########'] },
  { id: 'h2', name: 'Hai cối xay', text: 'Hai cánh quạt quay ngược chiều nhau', par: 4, rows: [
    '#######', '#a...b#', '#..H..#', '#.....#', '##...##', 't#...#t', '##...##', '#.....#', '##...##', 't#...#t', '##...##', '#.....#', '#..T..#', '#c...d#', '#######'], movers: [{ kind: 'bar', at: [3.5, 5.5], long: 1.2, every: 3.8 }, { kind: 'bar', at: [3.5, 9.5], long: 1.2, every: -4.6 }] },
  { id: 'h3', name: 'Đảo giữa hồ', text: 'Chỉ một lối lên đảo, và nó dốc ngược', par: 4, rows: [
    '###########', '#a.......b#', '#.wwwwwww.#', '#.ww...ww.#', '#.ww.H.ww.#', '#.ww...ww.#', '#.wwwvwww.#', '#.wwwvwww.#', '#.........#', '#....T....#', '#c.......d#', '###########'] },
  { id: 'h4', name: 'Băng mỏng', text: 'Băng trơn sát mép nước', par: 4, rows: [
    '##########', '#a..iiiii#', '#.H.iiiii#', '#...iiiii#', '####wwiii#', '#wwwwwiii#', '#wwwwwiii#', '#iiiiiiii#', '#iiiiiiii#', '#.T.iiiid#', '#c..######', '#####'] },
  { id: 'h5', name: 'Ống và cổng', text: 'Qua khối trượt, chui ống, rồi né khối thứ hai', par: 4, rows: [
    '########', '#a....b#', '#...H..#', '#......#', '#......#', '#.2....#', '########', 't t  t t', '########', '#....1.#', '#......#', '#......#', '#......#', '#..T...#', '#c....d#', '########'], movers: [{ kind: 'box', from: [2, 11], to: [6, 11], size: [0.9, 0.28], every: 3.6 }, { kind: 'box', from: [6, 3.8], to: [2.4, 3.8], size: [0.8, 0.28], every: 3 }] },
  { id: 'h6', name: 'Lâu đài', text: 'Lỗ cuối: có đủ mọi thứ', par: 5, rows: [
    '###########', '#a...H...b#', '#.........#', '#t#.....#t#', '#w#vvvvv#w#', '#w#vvvvv#w#', '#w##...##w#', '#www...www#', '#www...www#', '##ss...ss##', '#a.o...o.b#', '#.........#', '#....T....#', '#c.......d#', '###########'], movers: [{ kind: 'bar', at: [5.5, 7.6], long: 1.2, every: 4 }, { kind: 'box', from: [3.9, 2.4], to: [7.1, 2.4], size: [0.8, 0.25], every: 3.4 }] },

  // ── Sân Nhà Máy: everything moves ──
  { id: 'm1', name: 'Băng chuyền', text: 'Ba băng chuyền đẩy bóng sang hai bên. Ngắm bù lại', par: 3, rows: [
    '#######', '#a...b#', '#..H..#', '#.....#', '#>>>>>#', '#>>>>>#', '#.....#', '#<<<<<#', '#<<<<<#', '#.....#', '#>>>>>#', '#.....#', '#..T..#', '#c...d#', '#######'] },
  { id: 'm2', name: 'Kim đồng hồ', text: 'Cây kim dài quét khắp phòng. Đi theo chiều quay thì nó đẩy giúp', par: 3, rows: [
    '#########', '#a..H..b#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#c.....d#', '###...###', ' t#.T.#t ', '  #c.d#  ', '  #####  '], movers: [{ kind: 'bar', at: [4.5, 5.5], long: 3, every: 9 }] },
  { id: 'm3', name: 'Thang máy', text: 'Hai thang chạy lên xuống ngược nhau. Chọn bên đang trống', par: 3, rows: [
    '#########', '#a.....b#', '#...H...#', '#.......#', '#...#...#', '#...#...#', '#...#...#', '#...#...#', '#...#...#', '#.......#', '#...T...#', '#c.....d#', '#########'], movers: [{ kind: 'box', from: [2, 4.6], to: [2, 8.4], size: [0.62, 0.35], every: 5 }, { kind: 'box', from: [7, 8.4], to: [7, 4.6], size: [0.62, 0.35], every: 5 }] },
  { id: 'm4', name: 'Hai bánh răng', text: 'Hai bánh răng cuốn vào nhau, nhả bóng ra phía trên', par: 4, rows: [
    '#########', '#a..H..b#', '#.......#', '##.....##', 't#.....#t', '#.......#', '#.......#', '#.......#', '##.....##', 't#.....#t', '##.....##', '#...T...#', '#c.....d#', '#########'], movers: [{ kind: 'bar', at: [3, 6.5], long: 1.25, every: 4 }, { kind: 'bar', at: [6, 6.5], long: 1.25, every: -4 }] },
  { id: 'm5', name: 'Ba cánh cổng', text: 'Ba cổng lệch nhịp. Qua từng cổng một, hoặc đợi lúc cả ba cùng mở', par: 4, rows: [
    '#######', '#a...b#', '#..H..#', '#.....#', '#.....#', '##...##', '#.....#', '#.....#', '##...##', '#.....#', '#.....#', '##...##', '#.....#', '#..T..#', '#c...d#', '#######'], movers: [{ kind: 'box', from: [2.2, 11.5], to: [4.8, 11.5], size: [0.8, 0.25], every: 3.8 }, { kind: 'box', from: [4.8, 8.5], to: [2.2, 8.5], size: [0.8, 0.25], every: 4.4 }, { kind: 'box', from: [2.2, 5.5], to: [4.8, 5.5], size: [0.8, 0.25], every: 5 }] },
  { id: 'm6', name: 'Dây chuyền', text: 'Chui ống, lên băng chuyền, né búa rồi mới tới lỗ', par: 5, rows: [
    '###########', '#a...#...b#', '#.H..<..2.#', '#....<....#', '#....#...d#', '#c...######', '####### t  ', ' t   t     ', '###########', '#a.......b#', '#.1..<<<..#', '#....<<<..#', '######.####', ' t  #...#t ', '    #.T.#  ', '    #c.d#  ', '    #####  '], movers: [{ kind: 'box', from: [4.3, 10.9], to: [4.3, 9.6], size: [0.3, 0.55], every: 3 }, { kind: 'bar', at: [3.6, 3], long: 1.05, every: 3.6 }] },
]

export interface Course { id: string; name: string; icon: string; holes: readonly Hole[] }
export const COURSES: readonly Course[] = [
  { id: 'vuon', name: 'Sân Vườn', icon: '🌳', holes: HOLES.slice(0, 6) },
  { id: 'phieu-luu', name: 'Sân Phiêu Lưu', icon: '🧭', holes: HOLES.slice(6, 12) },
  { id: 'hiem-tro', name: 'Sân Hiểm Trở', icon: '🌋', holes: HOLES.slice(12, 18) },
  { id: 'nha-may', name: 'Sân Nhà Máy', icon: '⚙️', holes: HOLES.slice(18) },
]
