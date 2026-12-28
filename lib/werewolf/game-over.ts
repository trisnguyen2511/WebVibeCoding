import { checkLoversWin, checkWinCondition } from './check-win-condition'
import { findDeathTrigger } from './night-queue'
import type { GameEvent, Player, RoleDef } from './types'

export const resolvedTriggers = (events: GameEvent[]): Set<string> =>
  new Set(events.flatMap((e) => (e.type === 'death_trigger_resolved' ? [e.payload.playerId] : [])))

/** Ván chỉ kết thúc khi không còn ai được bắn: phát bắn của Thợ săn vừa chết có thể đổi phe thắng. */
export function isGameOver(players: Player[], roles: RoleDef[], events: GameEvent[]): boolean {
  if (events.some((e) => e.type === 'day_resolved' && e.payload.foolWinnerId)) return true
  if (players.every((p) => !p.isAlive)) return true
  if (findDeathTrigger(players, roles, resolvedTriggers(events))) return false
  return !!checkWinCondition(players, roles) || !!checkLoversWin(players)
}
