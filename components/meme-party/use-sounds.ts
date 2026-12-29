'use client'
import { useEffect, useRef } from 'react'
import { finaleIn, heckle, hush, later, reactionSound, sounds, speak } from '@/lib/meme-party/sound'
import { RUSH_MS } from '@/lib/meme-party/twists'
import { ballots, ballotTimes, tallyMs } from '@/lib/meme-party/score'
import { REEL_MS } from './final-extras'
import { BOT_ID } from '@/lib/meme-party/types'
import type { Room } from './use-room'

/** The noise of the table, on whichever screen has its sound on: the TV, or a phone when there is no TV. */
export function useSounds({ view, phaseStart, reactions }: Room, on: boolean) {
  // One sound per moment. A screen that opens or reloads in the middle stays quiet until the next one.
  const moment = view ? `${view.phase}:${view.round?.index ?? 0}:${view.phase === 'PICK' ? view.round?.situation?.id : ''}` : ''
  const before = useRef('')
  const winner = view?.round?.entries.some((e) => e.winner) ?? false
  const count = view?.phase === 'RESULT' ? ballots(view.round?.entries ?? []).length : 0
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
    else if (phase === 'PICK') { sounds.question(); later(900, () => speak(situation)) }
    else if (phase === 'SHOW') sounds.countdown()
    else if (phase === 'RESULT') {
      // The picture runs by the server's clock, and the news can reach this screen a little late.
      const late = Date.now() - phaseStart
      sounds.drumroll(Math.max(0, tallyMs(count) - late))
      ballotTimes(count).forEach((ms, i) => { if (ms >= late) later(ms - late, () => sounds.ballot(i)) })
      finaleIn(tallyMs(count) - late, winner ? sounds.win : sounds.sad)
    }
    else if (phase === 'FINAL') sounds.win()
  }, [count, moment, on, phase, phaseStart, situation, twist, winner])
  useEffect(() => () => hush(), [])

  const locked = phase === 'PICK' ? view?.members.filter((m) => m.playing && m.done && m.id !== BOT_ID).length ?? 0 : 0
  const lockedBefore = useRef(0)
  useEffect(() => {
    if (on && locked > lockedBefore.current) sounds.locked()
    lockedBefore.current = locked
  }, [locked, on])

  // Somebody walked into the waiting room.
  const here = phase === 'LOBBY' ? view?.members.length ?? 0 : 0
  const hereBefore = useRef(0)
  useEffect(() => {
    if (on && hereBefore.current && here > hereBefore.current) sounds.join()
    hereBefore.current = here
  }, [here, on])

  // The last seconds of a rush round.
  const rushing = on && phase === 'PICK' && twist === 'rush'
  useEffect(() => {
    if (!rushing) return
    const timers = [5, 4, 3, 2, 1].map((s) => phaseStart + RUSH_MS - s * 1000 - Date.now()).filter((ms) => ms > 0).map((ms) => setTimeout(sounds.tick, ms))
    return () => timers.forEach(clearTimeout)
  }, [phaseStart, rushing])

  // The reel of dares stops.
  const spins = view?.dare?.n ?? 0
  const spun = useRef(spins)
  useEffect(() => {
    if (spins > spun.current && on) { sounds.drumroll(REEL_MS); later(REEL_MS, sounds.sad) }
    spun.current = spins
  }, [on, spins])

  const newest = reactions[reactions.length - 1]
  const heard = useRef(0)
  const heardAt = useRef(0)
  useEffect(() => {
    if (!newest || newest.id === heard.current) return
    heard.current = newest.id
    // Ten people tapping at once should sound like a crowd, not like static.
    if (!on || Date.now() - heardAt.current < 150) return
    heardAt.current = Date.now()
    if (newest.from) heckle(newest.emoji)
    else reactionSound(newest.emoji)
  }, [newest, on])
}
