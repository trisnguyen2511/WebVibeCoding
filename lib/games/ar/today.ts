// AR games — everything that is new today, for the page that lists the games: what it is called, where it is, and whether it is done.
import { clockOf, modelOfDay, timeOfDay } from './blueprint'
import { dayOf } from './daily'
import { loadStars as loadDominoes } from './domino-keep'
import { dayId, nightOf, starsOfDay } from './ghost-nights'
import { dayCourse } from './golf-day'
import { loadBest } from './golf-round'
import { battleOf, dailyOf, loadStars } from './war-campaign'

export interface New { id: string; icon: string; name: string; /** The game it belongs to. */ game: string; href: string; /** What has come of it, in a word or two; null: not played yet. */ done: string | null }

/** The whole day in a few lines, to send to friends: what is not done yet is left out. */
export const boastOf = (list: readonly New[]) => ['AR hôm nay của mình:', ...list.filter((n) => n.done).map((n) => `${n.icon} ${n.name}: ${n.done}`), 'Bạn cũng gặp đúng những bài này, thử xem'].join('\n')

const starred = (n: number) => (n ? '★'.repeat(n) : null)
export function newToday(now = new Date()): New[] {
  const day = dayOf(now)
  const wars = loadStars()
  const [battle, puzzle] = [battleOf(day), dailyOf(day)]
  const best = loadBest()
  const holes = dayCourse(`ngay-${day}`)?.holes ?? []
  const played = holes.filter((h) => best[h.id])
  const strokes = played.reduce((n, h) => n + best[h.id], 0)
  const night = dayId(now)
  const model = modelOfDay(day)
  const built = timeOfDay(day)
  return [
    { id: 'tran', icon: battle.icon, name: battle.name, game: 'Chiến Tranh', href: 'chien-tranh?ngay=tran', done: starred(wars[battle.id] ?? 0) },
    { id: 'dem', icon: '👻', name: nightOf(night)?.name ?? 'Đêm hôm nay', game: 'Săn Ma', href: 'san-ma?ngay', done: starred(starsOfDay(night)) },
    { id: 'lo', icon: '⛳', name: 'Ba lỗ hôm nay', game: 'Gôn', href: 'gon?ngay', done: played.length === holes.length ? `${strokes} gậy` : played.length ? `${played.length}/${holes.length} lỗ` : null },
    { id: 'ban-ve', icon: model.icon, name: `Xây ${model.name.toLowerCase()}`, game: 'Xây Nhà', href: 'xay-nha?ngay', done: built ? clockOf(built) : null },
    { id: 'chuong', icon: '🔔', name: 'Rung chuông', game: 'Domino', href: 'domino?ngay', done: starred(loadDominoes(true)[`ngay-${day}`] ?? 0) },
    { id: 'cau-do', icon: '🧩', name: 'Câu đố xếp quân', game: 'Chiến Tranh', href: 'chien-tranh?ngay=cau-do', done: starred(wars[puzzle.id] ?? 0) },
  ]
}
