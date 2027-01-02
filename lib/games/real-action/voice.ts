// Real Action — reads aloud, where the TV has a Vietnamese voice. Without one it stays silent: another language would only
// make noise of our words.
import { SPOKEN, type Order } from './orders'

/** What is heard for an order: a trap is only missing its first words. */
export const aloud = ({ move, trap }: Pick<Order, 'move' | 'trap'>) => (trap ? `${SPOKEN[move]}!` : `Mochi bảo: ${SPOKEN[move].toLowerCase()}!`)

/** A voice in the machine itself answers sooner than one from the net. */
export const pickVoice = <V extends { lang: string; localService: boolean }>(all: readonly V[]): V | null => {
  const ours = all.filter((v) => /^vi\b/i.test(v.lang.replace('_', '-')))
  return ours.find((v) => v.localService) ?? ours[0] ?? null
}

export function say(words: string) {
  try {
    const talk = typeof window === 'undefined' ? undefined : window.speechSynthesis, voice = talk && pickVoice(talk.getVoices())
    if (!talk || !voice) return
    // Never two at once: the newest counts.
    talk.cancel()
    const u = new SpeechSynthesisUtterance(words)
    u.voice = voice
    u.lang = voice.lang
    u.rate = 1.25
    talk.speak(u)
  } catch { /* then one has to read */ }
}
export function hush() { try { window.speechSynthesis?.cancel() } catch { /* silent already */ } }
