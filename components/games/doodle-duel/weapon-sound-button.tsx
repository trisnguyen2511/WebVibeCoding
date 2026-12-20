'use client'
import { useEffect, useRef, useState } from 'react'
import { playWeapon, sfx } from '@/lib/games/doodle-duel/sfx'
import { weaponFx } from '@/lib/games/doodle-duel/weapon-fx'
import { previewDuration, previewSchedule } from '@/lib/games/doodle-duel/sound-preview'
import { FOCUS } from './ui'

/** Only one codex preview plays at a time — starting another stops the previous one. */
let stopActive: (() => void) | null = null

/** "🔊 Nghe": plays a weapon's cast → launch → impact sounds in the codex. */
export function WeaponSoundButton({ weaponId, name, enabled }: { weaponId: string; name: string; enabled: boolean }) {
  const [playing, setPlaying] = useState(false)
  const timers = useRef<number[]>([])

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
  }

  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current = []
    },
    [],
  )

  const play = () => {
    if (!enabled) return
    sfx.unlock()
    stopActive?.()
    clear()
    const fx = weaponFx(weaponId)
    for (const step of previewSchedule(fx)) {
      timers.current.push(window.setTimeout(() => playWeapon(weaponId, step.part, { jitter: false }), step.at))
    }
    setPlaying(true)
    timers.current.push(window.setTimeout(() => setPlaying(false), previewDuration(fx)))
    const stop = () => {
      clear()
      setPlaying(false)
    }
    stopActive = stop
  }

  return (
    <button
      data-sfx="none"
      type="button"
      onClick={play}
      disabled={!enabled}
      aria-label={enabled ? `Nghe âm thanh ${name}` : `Âm thanh đang tắt — bật trong cài đặt để nghe ${name}`}
      aria-pressed={enabled ? playing : undefined}
      title={enabled ? 'Nghe tiếng niệm → phóng → trúng đích' : 'Bật 🔊 Âm thanh trong cài đặt để nghe'}
      className={`mt-1 inline-flex min-h-[44px] items-center gap-1 rounded-lg border px-3 py-1 text-[11px] font-semibold transition ${FOCUS} ${
        !enabled
          ? 'cursor-not-allowed border-dashed border-border text-fg/50'
          : playing
            ? 'border-accent bg-accent/20 text-fg'
            : 'border-border text-accent-soft hover:border-accent/40'
      }`}
    >
      {!enabled ? '🔇 Tắt tiếng' : playing ? '🎶 Đang phát' : '🔊 Nghe'}
    </button>
  )
}
