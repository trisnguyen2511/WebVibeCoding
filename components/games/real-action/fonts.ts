// Real Action — the handwriting of the whole section. Numbers keep the app's mono font.
// The files lie here (Playpen Sans and Mali, Open Font License, Latin and Vietnamese letters), so a build never waits for Google.
import localFont from 'next/font/local'

/** Titles and big buttons. */
export const title = localFont({ src: './lettering/playpen-800.woff2', weight: '800', display: 'swap', preload: false })
/** Everything else. */
export const hand = localFont({ src: [{ path: './lettering/mali-500.woff2', weight: '500' }, { path: './lettering/mali-700.woff2', weight: '700' }], display: 'swap', preload: false })

/** A canvas does not wait for a font, and asks only for the letters it has: fetch them, then draw again. */
export function fetchFonts(ready: () => void) {
  const letters = 'Aă ếơưđĐạịữẢ1'
  void Promise.all([`800 40px ${title.style.fontFamily}`, `700 40px ${hand.style.fontFamily}`].map((f) => document.fonts?.load(f, letters))).then(ready, ready)
}
