import { aim, BLOCKS, cellOf, HALF, HEIGHT, inside, keyOf, kind, load, MAX_BLOCKS, pack, roofless, save, unpack, type Cell } from '@/lib/games/ar/world'

const worldOf = (...cells: Cell[]) => new Map(cells.map((c) => [keyOf(c), 0]))

describe('ngắm khối', () => {
  it('nhìn xuống sàn trống thì đặt ngay ô dưới chân tia nhìn', () => {
    expect(aim(new Map(), [0.2, 5, 0.3], [0, -1, 0], 20)).toEqual({ hit: null, place: [0, 0, 0] })
    expect(aim(new Map(), [0, 3, 0], [1, -1, 0], 20)).toEqual({ hit: null, place: [3, 0, 0] })
    expect(aim(new Map(), [-2.4, 1, 1.6], [0, -1, 0], 20)).toEqual({ hit: null, place: [-2, 0, 2] })
  })
  it('nhìn từ trên xuống khối thì chồng lên trên', () => {
    expect(aim(worldOf([0, 0, 0]), [0, 5, 0], [0.01, -1, 0.01], 20)).toEqual({ hit: [0, 0, 0], place: [0, 1, 0] })
  })
  it('đứng trong nhà ngước lên mép tường thì xây nóc ra từ tường', () => {
    const got = aim(worldOf([3, 3, 0]), [0, 1.5, 0], [3, 2.1, 0], 20)
    expect(got).toEqual({ hit: [3, 3, 0], place: [2, 3, 0] })
  })
  it('nhìn từ dưới lên mặt đáy khối thì đặt phía dưới nó', () => {
    expect(aim(worldOf([0, 4, 0]), [0, 1.5, 0], [0, 1, 0], 20)).toEqual({ hit: [0, 4, 0], place: [0, 3, 0] })
  })
  it('nhìn lên trời trống, hoặc quá tầm, thì không có gì', () => {
    expect(aim(new Map(), [0, 1.5, 0], [0.3, 1, 0], 30)).toBeNull()
    expect(aim(new Map(), [0, 1.5, 0], [1, -0.01, 0], 30)).toBeNull()
  })
  it('ở trong lòng khối thì ngắm xuyên qua nó; phía sau trống thì phá chính khối đó', () => {
    expect(aim(worldOf([0, 1, 0], [0, 1, -1], [0, 1, -4]), [0, 1.5, 0], [0, 0, -1], 30)).toEqual({ hit: [0, 1, -4], place: [0, 1, -3] })
    expect(aim(worldOf([0, 1, 0]), [0, 1.5, 0], [0, -1, -0.8], 30)).toEqual({ hit: null, place: [0, 0, -1] })
    expect(aim(worldOf([0, 0, 0]), [0, 0.5, 0], [0, -1, 0], 30)).toEqual({ hit: [0, 0, 0], place: null })
    expect(aim(worldOf([0, 1, 0]), [0, 1.5, 0], [0, 0, -1], 30)).toEqual({ hit: [0, 1, 0], place: null })
  })
  it('hết đất xây thì không cho đặt', () => {
    expect(aim(new Map(), [HALF + 3, 1, 0], [0, -1, 0], 30)?.place ?? null).toBeNull()
    expect(aim(worldOf([0, HEIGHT - 1, 0]), [0, HEIGHT + 2, 0], [0, -1, 0], 30)).toEqual({ hit: [0, HEIGHT - 1, 0], place: null })
  })
})

describe('lưu công trình', () => {
  it('khoá ô đi về không đổi', () => {
    for (const c of [[0, 0, 0], [-HALF, 0, -HALF], [HALF - 1, HEIGHT - 1, HALF - 1], [5, 7, -9]] as Cell[]) {
      expect(inside(c)).toBe(true)
      expect(cellOf(keyOf(c))).toEqual(c)
    }
  })
  it('nhà mẫu: có cửa, chưa có nóc, không che tờ giấy', () => {
    const house = roofless()
    expect(house.has(keyOf([0, 0, 3]))).toBe(false)
    expect(house.has(keyOf([0, 2, 3]))).toBe(true)
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = 0; y < 5; y++) expect(house.has(keyOf([x, y, z]))).toBe(false)
    expect(Array.from(house.values())).toContain(kind('glass'))
  })
  it('lưu rồi mở lại y nguyên; dữ liệu hỏng thì bỏ qua chỗ hỏng', () => {
    const blocks = roofless()
    save({ size: 0.25, blocks })
    expect(load()).toEqual({ size: 0.25, blocks })
    localStorage.setItem('wv-ar-xay-nha', '{"size":9,"blocks":[1,2,"x",3,-4,1,5,999,7,1]}')
    expect(load()).toEqual({ size: 0.5, blocks: new Map([[1, 2], [7, 1]]) })
    localStorage.setItem('wv-ar-xay-nha', '{{')
    expect(load().blocks.size).toBe(0)
    expect(unpack(pack(new Map(Array.from({ length: MAX_BLOCKS + 50 }, (_, i) => [i, i % BLOCKS.length])))).size).toBe(MAX_BLOCKS)
  })
})
