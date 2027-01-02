// AR games — how far one has come in each of them, for the page that lists them.
import { DAY_STARS, today } from './daily'
import { loadFell, loadStars as loadDominoes } from './domino-keep'
import { LEVELS } from './domino-levels'
import { LIVES } from './duel'
import { loadCount } from './fireworks'
import { loadRecord, loadStars as loadNights, NIGHTS } from './ghost-nights'
import { LADDER, loadRungs, nextRung } from './duel-ladder'
import { HOLES } from './golf-holes'
import { loadBest, starsOf } from './golf-round'
import { dayOf, loadStars, MISSIONS } from './war-campaign'
import { loadNights as loadFires } from './watch'
import { load } from './world'

/** `of`: a bar can be drawn. `next`: what waits there. */
export interface Progress { have: number; of?: number; text: string; next?: string }

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)

/** Of every AR game together, and of the daily jobs; they open hats for the paper animals. */
export const allStars = (): number => sum(['chien-tranh', 'dau-giay', 'gon', 'san-ma', 'domino'].map((slug) => progressOf(slug)?.have ?? 0)) + today().days * DAY_STARS

export function progressOf(slug: string, now = new Date()): Progress | null {
  if (slug === 'xay-nha') {
    const { size } = load().blocks
    const nights = loadFires()
    return size ? { have: size, text: `Nhà của bạn: ${size} khối`, next: nights ? `Đêm kế phải canh: đêm ${nights + 1}` : 'Chưa canh đêm nào' } : null
  }
  if (slug === 'chien-tranh') {
    const stars = loadStars()
    const have = sum(MISSIONS.map((m) => stars[m.id] ?? 0))
    const today = stars[`ngay-${dayOf(now)}`]
    const open = MISSIONS.find((m) => !stars[m.id])
    if (!Object.keys(stars).length) return null
    return { have, of: MISSIONS.length * 3, text: `Chiến dịch ${have}/${MISSIONS.length * 3} sao`, next: today ? open && `Màn kế: ${open.name}` : 'Câu đố hôm nay chưa giải' }
  }
  if (slug === 'dau-giay') {
    const stars = loadRungs()
    const have = sum(Object.values(stars))
    const all = LADDER.length * LIVES
    return have ? { have, of: all, text: `Leo thang ${have}/${all} sao`, next: LADDER.every((r) => stars[r.id]) ? undefined : `Trận kế: ${nextRung(stars).name}` } : null
  }
  if (slug === 'gon') {
    const best = loadBest()
    const have = sum(HOLES.map((h) => starsOf(h, best)))
    const open = HOLES.find((h) => !best[h.id])
    return Object.keys(best).length ? { have, of: HOLES.length * 3, text: `${have}/${HOLES.length * 3} sao`, next: open && `Lỗ kế: ${open.name}` } : null
  }
  if (slug === 'san-ma') {
    const stars = loadNights()
    const have = sum(Object.values(stars))
    const all = NIGHTS.length * 3
    const open = NIGHTS.find((n) => !stars[n.id])
    const record = loadRecord()
    return have ? { have, of: all, text: `${have}/${all} sao`, next: open ? `Đêm kế: ${open.name}` : record ? `Kỷ lục ${record} điểm` : 'Đêm không ngủ đang chờ' } : null
  }
  if (slug === 'phao-hoa') {
    const have = loadCount()
    return have ? { have, text: `Đã bắn ${have} quả` } : null
  }
  if (slug === 'domino') {
    const stars = loadDominoes()
    const have = sum(Object.values(stars))
    const all = LEVELS.length * 3
    const open = LEVELS.find((l) => !stars[l.id])
    const fell = loadFell()
    return have || fell ? { have, of: all, text: `${have}/${all} sao`, next: open ? `Thử thách kế: ${open.name}` : `Nhiều nhất ${fell} quân một lần đẩy` } : null
  }
  return null
}
