'use client'
import { useEffect, useRef } from 'react'
import { hush, reactionSound, sounds, speak } from '@/lib/meme-party/sound'
import { RUSH_MS } from '@/lib/meme-party/twists'
import { DRUM_MS } from './play-phases'
import type { Room } from './use-room'

/** The noise of the table, on whichever screen has its sound on: the TV, or a phone when there is no TV. */
export function useSounds({ view, phaseStart, reactions }: Room, on: boolean) {
  // One sound per moment. A screen that opens or reloads in the middle stays quiet until the next one.
  const moment = view ? `${view.phase}:${view.round?.index ?? 0}` : ''
  const before = useRef('')
  const winner = view?.round?.entries.some((e) => e.winner) ?? false
  const situation = view?.round?.situation?.text ?? ''
  const twist = view?.round?.twist ?? null
  const phase = view?.phase
  useEffect(() => {
    if (!moment || moment === before.current) return
    const first = !before.current
    before.current = moment
    if (first || !on) return
    hush()
    if (phase === 'DEAL') (twist ? sounds.twist : sounds.deal)()
    else if (phase === 'PICK') { sounds.question(); setTimeout(() => speak(situation), 900) }
    else if (phase === 'SHOW') sounds.countdown()
    else if (phase === 'RESULT') { sounds.drumroll(); setTimeout(() => (winner ? sounds.win() : sounds.sad()), DRUM_MS) }
    else if (phase === 'FINAL') sounds.win()
  }, [moment, on, phase, situation, twist, winner])
  useEffect(() => () => hush(), [])

  const locked = phase === 'PICK' ? view?.members.filter((m) => m.playing && m.done).length ?? 0 : 0
  const lockedBefore = useRef(0)
  useEffect(() => {
    if (on && locked > lockedBefore.current) sounds.locked()
    lockedBefore.current = locked
  }, [locked, on])

  // The last seconds of a rush round.
  const rushing = on && phase === 'PICK' && twist === 'rush'
  useEffect(() => {
    if (!rushing) return
    const timers = [5, 4, 3, 2, 1].map((s) => phaseStart + RUSH_MS - s * 1000 - Date.now()).filter((ms) => ms > 0).map((ms) => setTimeout(sounds.tick, ms))
    return () => timers.forEach(clearTimeout)
  }, [phaseStart, rushing])

  const newest = reactions[reactions.length - 1]
  const heard = useRef(0)
  const heardAt = useRef(0)
  useEffect(() => {
    if (!newest || newest.id === heard.current) return
    heard.current = newest.id
    // Ten people tapping at once should sound like a crowd, not like static.
    if (!on || Date.now() - heardAt.current < 150) return
    heardAt.current = Date.now()
    reactionSound(newest.emoji)
  }, [newest, on])
}
