'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 'ok'      a Vietnamese voice is installed
 * 'no-vi'   the device speaks, but not Vietnamese
 * 'unsure'  the device lists no voice at all: it may still speak (some phones), or stay silent
 * 'none'    this browser cannot speak
 * 'unknown' still finding out
 */
export type VoiceState = 'unknown' | 'ok' | 'no-vi' | 'unsure' | 'none'

function synthesis(): SpeechSynthesis | null {
  try {
    const synth: SpeechSynthesis | undefined = window.speechSynthesis
    return synth && typeof window.SpeechSynthesisUtterance === 'function' ? synth : null
  } catch { return null }
}

/** Reads the caller's lines out loud in Vietnamese. Speech is a bonus: every failure is silent. */
export function useVoice() {
  const [state, setState] = useState<VoiceState>('unknown')
  const voice = useRef<SpeechSynthesisVoice | null>(null)
  // Other voices exist but none is Vietnamese: stay quiet rather than read Vietnamese with an English voice.
  const foreignOnly = useRef(false)

  useEffect(() => {
    const synth = synthesis()
    if (!synth) { setState('none'); return }
    const load = () => {
      try {
        const voices = synth.getVoices()
        const vi = voices.filter((v) => /^vi([-_]|$)/i.test(v.lang))
        voice.current = vi.filter((v) => v.localService)[0] ?? vi[0] ?? null
        foreignOnly.current = voices.length > 0 && !voice.current
        if (voice.current) setState('ok')
        else if (voices.length > 0) setState('no-vi')
      } catch { setState('none') }
    }
    load()
    // Some phones fill the list a moment later; some never list anything.
    const late = setTimeout(() => { load(); setState((s) => (s === 'unknown' ? 'unsure' : s)) }, 2000)
    try { synth.addEventListener('voiceschanged', load) } catch { /* old Safari */ }
    return () => {
      clearTimeout(late)
      try { synth.removeEventListener('voiceschanged', load) } catch { /* old Safari */ }
      try { synth.cancel() } catch { /* nothing to stop */ }
    }
  }, [])

  const say = useCallback((text: string) => {
    const synth = synthesis()
    if (!synth || foreignOnly.current) return
    try {
      if (synth.speaking || synth.pending) synth.cancel()
      const line = new window.SpeechSynthesisUtterance(text)
      line.lang = 'vi-VN'
      if (voice.current) line.voice = voice.current
      line.rate = 0.95
      synth.speak(line)
    } catch { /* speech is optional */ }
  }, [])

  const hush = useCallback(() => {
    try { synthesis()?.cancel() } catch { /* nothing to stop */ }
  }, [])

  return { state, say, hush }
}
