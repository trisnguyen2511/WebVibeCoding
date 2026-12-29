// The front page of tomorrow's paper, written from what really happened in the match.
// Every screen writes the same one: anything picked at random comes from the match itself.
import { cardById, cardImage } from './cards'
import { canvasFont, loadImage, toJpeg, wrap } from './picture'
import { hasPlayed } from './score'
import { BOT_ID, type EntryView, type RoomView } from './types'

export interface Story {
  title: string
  text: string
}
export interface FrontPage {
  issue: number
  headline: string
  lead: string
  photo: EntryView | null
  credit: string
  stories: Story[]
  weather: string
  ad: string
}

const WEATHER = [
  'Trời nắng đẹp, riêng chỗ người đứng chót có mưa rào.',
  'Gió nhẹ, đủ thổi bay liêm sỉ của ba người trong bàn.',
  'Nóng dần về cuối trận, nhất là ở mặt người thua.',
  'Có mây. Ai đang quê thì đứng dưới mây cho mát.',
  'Khô ráo cả ngày, trừ mấy người cười chảy nước mắt.',
  'Sương mù dày ở khu vực tính điểm, đừng hỏi thêm.',
]
const ADS = [
  'Cần thuê người cười hộ. Lương trả bằng meme.',
  'Bán gấp một bộ mặt tỉnh bơ, mới xài một trận.',
  'Ai lượm được cái duyên của tui xin cho lại, hậu tạ ly trà đá.',
  'Dạy cách giữ mặt lạnh khi giơ bài. Học thử miễn phí, cười là rớt.',
  'Cho thuê vương miện theo giờ, đặt cọc bằng nhân phẩm.',
  'Nhận phục thù thuê. Không đảm bảo kết quả, đảm bảo ồn ào.',
]

const quoteOf = (e?: EntryView) => (e ? e.text ?? (e.plain ? '' : cardById(e.card)?.text ?? '') : '')

export function frontPage(view: RoomView): FrontPage {
  const { history } = view
  const entries = history.flatMap((h) => h.entries.map((e) => ({ ...e, round: h.index + 1, duel: h.duel, table: h.entries.length, whole: h.entries.every((o) => o.playerId === e.playerId || o.voters.every((v) => v === e.name)) })))
  const seed = entries.reduce((n, e) => n + e.votes * e.round, Number(view.code) + view.match)
  const pick = <T,>(list: readonly T[]) => list[seed % list.length]
  const scores = view.scores.filter((s) => hasPlayed(history, s.id))
  const champs = scores.filter((s) => s.rank === 1)
  const rest = scores.filter((s) => s.rank !== 1)
  const [top] = champs
  const unit = history.every((h) => h.duel) ? 'điểm cười' : 'phiếu'
  const best = entries.filter((e) => e.winner).sort((a, b) => b.votes - a.votes || a.round - b.round)[0] ?? null
  const said = quoteOf(entries.filter((e) => e.playerId === top?.id && !e.words).sort((a, b) => b.votes - a.votes).find(quoteOf))

  const gap = top ? top.wins - (rest[0]?.wins ?? 0) : 0
  const headline = !top || top.wins === 0 ? 'Cả trận không ai có cúp, ban tổ chức lặng lẽ ra về'
    : champs.length > 2 ? `Cả ${champs.length} người cùng lên ngôi, vương miện không đủ chia`
    : champs.length === 2 ? `${champs[0].name} và ${champs[1].name} chia đôi vương miện, chưa ai chịu nhường`
    : top.id === BOT_ID ? 'Máy bốc đại vô địch, loài người họp khẩn'
    : gap > 2 ? pick([`${top.name} càn quét bàn meme, cả nhóm xin tha`, `${top.name} thắng đậm, đối thủ đòi khám điện thoại`, `Hết thuốc chữa: không ai cản nổi ${top.name}`])
    : gap < 2 ? pick([`${top.name} thắng sát nút, cả bàn đòi đếm lại phiếu`, `Nghẹt thở phút cuối, ${top.name} giật vương miện`, `${top.name} vô địch giữa tiếng xì xào`])
    : pick([`${top.name} chính thức là người khó đỡ nhất`, `${top.name} lên ngôi, hàng xóm xin nhỏ tiếng`, `Cười xỉu: ${top.name} ẵm trọn vinh quang`])
  const lead = !top ? '' : champs.length > 1
    ? `Sau ${history.length} ván, điểm số vẫn bằng nhau chằn chặn. Các bên hẹn gặp lại ở trận sau, giọng không được thân thiện lắm.`
    : `Sau ${history.length} ván, ${top.name} ẵm ${top.wins} cúp và ${top.votes} ${unit}.${said ? ` Hỏi bí quyết, nhà vô địch chỉ nói: “${said}”` : ' Hỏi bí quyết, nhà vô địch chỉ cười.'}`

  const stories: Story[] = []
  const used = new Set<string>()
  const tell = (id: string, title: string, text: string) => {
    if (used.has(id)) return
    used.add(id)
    stories.push({ title, text })
  }
  const luck = entries.filter((e) => e.playerId === BOT_ID && e.winner)
  if (luck.length) tell(BOT_ID, `Máy bốc bừa vẫn thắng ván ${luck[0].round}`, 'Máy không hiểu đề, không hiểu hình, cũng không biết mình vừa thắng. Con người xin phép về suy nghĩ lại.')
  for (const e of entries.filter((x) => x.bet)) {
    if (e.winner) tell(e.playerId, `Cú tất tay để đời của ${e.name}`, `Ván ${e.round}, một lá bài, cúp nhân đôi. Cả bàn im lặng đúng ba giây.`)
    else tell(e.playerId, `${e.name} tất tay ván ${e.round}, rồi thôi`, `Nhân chứng kể lúc bấm nút ${e.name} rất tự tin. Giờ thì đang ngồi nhìn xa xăm.`)
  }
  const here = rest.filter((s) => s.id !== BOT_ID && view.members.some((m) => m.id === s.id))
  const last = here.filter((s) => s.rank === here[here.length - 1].rank)
  if (last.length === 1) {
    const words = quoteOf(entries.filter((e) => e.playerId === last[0].id && !e.words).reverse().find(quoteOf))
    tell(last[0].id, `${last[0].name} đứng chót, nói vui là chính`, words ? `Phóng viên hỏi thật lòng thì sao, ${last[0].name} đáp gọn: “${words}”` : 'Phóng viên hỏi thật lòng thì sao, đương sự xin phép không trả lời.')
  }
  for (const e of entries) if (!e.duel && e.votes > 2 && e.whole) tell(e.playerId, `Ván ${e.round}: cả bàn cùng vote ${e.name}`, 'Lần đầu tiên nhóm này đồng ý với nhau về một chuyện. Chuyên gia gọi đây là kỳ tích.')
  for (const e of entries) if (e.winner && e.words) tell(e.playerId, `${e.name} thắng nhờ miệng của ${e.words}`, `Ván ${e.round} hình một nơi, chữ một nẻo. Hai bên đang cãi nhau tiền bản quyền.`)
  for (const e of entries) if (e.winner && e.text && !e.words) tell(e.playerId, `${e.name} tự chế chữ, ẵm luôn cúp`, `Câu “${e.text}” đang được đề nghị đưa vào sách giáo khoa.`)
  for (const h of history) {
    const tied = h.entries.filter((e) => e.winner)
    if (tied.length > 1) tell('tie', `Ván ${h.index + 1} bất phân thắng bại`, `${tied.length} người bằng ${h.duel ? 'điểm' : 'phiếu'} nhau. Trọng tài xin nghỉ phép vô thời hạn.`)
  }
  const lost = entries.find((e) => !e.duel && e.table > 2 && !e.votes && quoteOf(e) && !used.has(e.playerId))
  if (lost) tell(lost.playerId, 'Tìm người thấy hay', `Lá “${quoteOf(lost)}” của ${lost.name} ở ván ${lost.round} chưa ai vote. Ai thấy hay xin liên hệ gấp.`)
  for (const h of history) tell(`q${h.index}`, `Chuyện ván ${h.index + 1} vẫn gây tranh cãi`, `“${h.situation.text}” Cả nhóm đã trả lời bằng meme, chưa ai trả lời bằng lời.`)

  return {
    issue: Math.max(1, view.match), headline, lead, photo: best,
    credit: best ? `${best.name}, ván ${best.round}, ${best.votes} ${best.duel ? 'điểm cười' : 'phiếu'}` : '',
    stories: stories.slice(0, 4), weather: pick(WEATHER), ad: ADS[(seed + 3) % ADS.length],
  }
}

const INK = '#08080E'
const PAPER = '#FAFAFA'

/** Tall for a phone and the group chat, wide for the TV. */
export async function frontPicture(view: RoomView, wide: boolean): Promise<File> {
  const page = frontPage(view)
  const [img, font] = await Promise.all([page.photo ? loadImage(cardImage(page.photo.card)).catch(() => null) : null, canvasFont()])
  const W = wide ? 1720 : 1080
  const pad = wide ? 56 : 52
  const inner = W - pad * 2
  // Drawn on more paper than needed, then cut where the text ends.
  const sheet = document.createElement('canvas')
  sheet.width = W
  sheet.height = 3200
  const g = sheet.getContext('2d')
  if (!g) throw new Error('canvas')
  g.fillStyle = PAPER
  g.fillRect(0, 0, W, sheet.height)
  g.textBaseline = 'top'
  const put = (t: string, x: number, y: number, width: number, px: number, o: { light?: boolean; center?: boolean; max?: number; even?: boolean } = {}) => {
    g.font = font(px, o.light ? 500 : 700)
    g.fillStyle = INK
    g.textAlign = o.center ? 'center' : 'left'
    let lines = wrap(g, t, width)
    // Lines of about the same length, so no word is left alone on the last one.
    if (o.even) for (let w = width; w > width / 2 && lines.length > 1; w -= 20) {
      const next = wrap(g, t, w)
      if (next.length > lines.length) break
      lines = next
    }
    const shown = o.max && lines.length > o.max ? [...lines.slice(0, o.max - 1), `${lines[o.max - 1].replace(/[\s"]*\S*$/, '')}...`] : lines
    shown.forEach((l, i) => g.fillText(l, o.center ? x + width / 2 : x, y + i * px * 1.22))
    return y + shown.length * px * 1.22
  }
  const rule = (x: number, y: number, width: number, h: number) => { g.fillStyle = INK; g.fillRect(x, y, width, h) }

  let y = put('NHẬT BÁO KHÓ ĐỠ', pad, 40, inner, wide ? 92 : 96, { center: true }) + 6
  rule(pad, y, inner, 6)
  y = put(`Số ${page.issue}  ·  ${new Date().toLocaleDateString('vi-VN')}  ·  Giá: một tràng cười`, pad, y + 20, inner, 30, { light: true, center: true }) + 10
  rule(pad, y, inner, 2)
  y = put(page.headline, pad, y + 26, inner, wide ? 72 : 82, { center: wide, max: wide ? 2 : 4, even: true }) + 20

  const photo = (x: number, top: number, width: number, most: number) => {
    if (!img || !page.photo) return top
    const k = Math.min(width / img.width, most / img.height)
    const h = img.height * k
    g.fillStyle = 'rgba(8,8,14,0.09)'
    g.fillRect(x, top, width, h)
    g.drawImage(img, x + (width - img.width * k) / 2, top, img.width * k, h)
    const words = quoteOf(page.photo)
    const next = words ? put(`“${words}”`, x, top + h + 16, width, 38, { max: 2 }) : top + h + 10
    return put(`Ảnh: ${page.credit}`, x, next + 4, width, 30, { light: true, max: 1 })
  }
  const story = (s: Story, x: number, top: number, width: number, max: number) => put(s.text, x, put(s.title, x, top, width, 42, { max: 3 }) + 8, width, 34, { light: true, max })
  const gutter = 44
  const col = (inner - gutter) / 2

  if (wide) {
    const right = pad + col + gutter
    const left = photo(pad, y, col, 440)
    let r = put(page.lead, right, y - 4, col, 36, { light: true, max: 5 }) + 18
    for (const s of page.stories.slice(0, 2)) {
      rule(right, r, col, 2)
      r = story(s, right, r + 16, col, 3) + 16
    }
    y = Math.max(left, r) + 20
  } else {
    y = put(page.lead, pad, y, inner, 38, { light: true, max: 6 }) + 26
    y = photo(pad, y, inner, 640) + 30
    for (let i = 0; i < page.stories.length; i += 2) {
      rule(pad, y, inner, 2)
      const pair = page.stories.slice(i, i + 2)
      const ends = pair.map((s, n) => story(s, pad + n * (col + gutter), y + 22, pair.length > 1 ? col : inner, 6))
      const end = Math.max(...ends)
      if (pair.length > 1) rule(pad + col + gutter / 2, y + 22, 2, end - y - 22)
      y = end + 24
    }
  }
  rule(pad, y, inner, 6)
  const small = [['Thời tiết', page.weather], ['Rao vặt', page.ad]].map(([title, text], n) => put(text, pad + n * (col + gutter), put(title, pad + n * (col + gutter), y + 24, col, 32) + 2, col, 30, { light: true }))
  y = Math.max(...small) + 40

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = Math.round(y)
  canvas.getContext('2d')?.drawImage(sheet, 0, 0)
  return toJpeg(canvas, 'nhat-bao-kho-do.jpg')
}

/** The same page for people who cannot see the picture. */
export const readOut = (p: FrontPage) => [`Nhật báo Khó Đỡ số ${p.issue}. ${p.headline}. ${p.lead}`, ...p.stories.map((s) => `${s.title}. ${s.text}`), `Thời tiết: ${p.weather}`, `Rao vặt: ${p.ad}`].join(' ')
