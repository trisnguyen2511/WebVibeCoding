import { normalizeText } from '@/lib/tool-search'
import { CARDS, type MemeCard } from './cards'

const wordsOf = (s: string) => s.split(/[\s.,!?…:;"'()“”*-]+/).filter(Boolean)

/** Cards whose line has every word typed in. Typed with accents: accents count. Whole words come before parts of words. */
export function findCards(query: string): MemeCard[] {
  const typed = query.toLowerCase().normalize('NFC')
  const plain = normalizeText(typed)
  const read = plain === typed.trim() ? normalizeText : (s: string) => s.toLowerCase().normalize('NFC')
  const words = wordsOf(read(typed))
  if (!words.length) return []
  const hits = CARDS.map((card) => ({ card, text: read(card.text) })).filter((h) => words.every((w) => h.text.includes(w)))
  const whole = (h: { text: string }) => { const has = wordsOf(h.text); return words.every((w) => has.includes(w)) ? 0 : 1 }
  return hits.sort((a, b) => whole(a) - whole(b)).map((h) => h.card)
}
