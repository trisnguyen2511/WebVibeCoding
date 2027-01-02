// Real Action — the handwriting of the whole section. Numbers keep the app's mono font.
import { Mali, Playpen_Sans } from 'next/font/google'

/** Titles and big buttons. */
export const title = Playpen_Sans({ subsets: ['latin', 'vietnamese'], weight: '800', display: 'swap', preload: false })
/** Everything else. */
export const hand = Mali({ subsets: ['latin', 'vietnamese'], weight: ['500', '700'], display: 'swap', preload: false })

/** A canvas does not wait for a font, and asks only for the letters it has: fetch them, then draw again. */
export function fetchFonts(ready: () => void) {
  const letters = 'Aă ếơưđĐạịữẢ1'
  void Promise.all([`800 40px ${title.style.fontFamily}`, `700 40px ${hand.style.fontFamily}`].map((f) => document.fonts?.load(f, letters))).then(ready, ready)
}
