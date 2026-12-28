import type { GameEvent, Player, PlayerSetup, RoleDef } from './types'

function initialPlayers(setupPlayers: PlayerSetup[], roles: RoleDef[]): Player[] {
  const roleById = new Map(roles.map((r) => [r.id, r]))
  return setupPlayers.map((sp) => {
    const extraLives = sp.roleIds.reduce((sum, rid) => sum + (roleById.get(rid)?.extraLives ?? 0), 0)
    return {
      id: sp.id,
      name: sp.name,
      roleIds: sp.roleIds,
      isAlive: true,
      linkedWith: [],
      deathNight: null,
      deathDay: null,
      deathCause: null,
      livesLeft: 1 + extraLives,
    }
  })
}

/**
 * Mạng phụ (VD Già làng) chỉ đỡ được 1 lần bị vote treo cổ ban ngày — bị Sói
 * cắn, thuốc độc, bắn dây chuyền hay chết theo cặp đôi thì vẫn chết ngay,
 * bỏ qua mạng phụ hoàn toàn.
 */
function killPlayer(players: Map<string, Player>, playerId: string, cause: string, night: number | null, day: number | null) {
  const player = players.get(playerId)
  if (!player || !player.isAlive) return
  if (cause === 'vote') {
    player.livesLeft -= 1
    if (player.livesLeft > 0) return
  }
  player.isAlive = false
  player.deathNight = night
  player.deathDay = day
  player.deathCause = cause
}

/**
 * Người yêu của ai VỪA chết thì chết theo. Chỉ xét người vừa chết trong event
 * này, để người được MC hồi sinh không tự chết lại ở đêm sau.
 */
function applyLinkChains(players: Map<string, Player>, aliveBefore: Set<string>, night: number | null, day: number | null) {
  const fallen = Array.from(players.values()).filter((p) => !p.isAlive && aliveBefore.has(p.id))
  for (let next = fallen.pop(); next; next = fallen.pop()) {
    for (const partnerId of next.linkedWith) {
      const partner = players.get(partnerId)
      if (!partner?.isAlive) continue
      killPlayer(players, partnerId, 'link', night, day)
      fallen.push(partner)
    }
  }
}

/** Replay toàn bộ event log thành trạng thái người chơi hiện tại. Undo = xoá event khỏi mảng trước khi gọi hàm này. */
export function derivePlayers(setupPlayers: PlayerSetup[], roles: RoleDef[], events: GameEvent[]): Player[] {
  const players = new Map(initialPlayers(setupPlayers, roles).map((p) => [p.id, p]))

  for (const event of events) {
    const aliveBefore = new Set(Array.from(players.values()).filter((p) => p.isAlive).map((p) => p.id))
    if (event.type === 'night_resolved') {
      const { night, deaths, linked, conversions } = event.payload
      for (const [a, b] of linked) {
        const pa = players.get(a)
        const pb = players.get(b)
        if (pa && !pa.linkedWith.includes(b)) pa.linkedWith.push(b)
        if (pb && !pb.linkedWith.includes(a)) pb.linkedWith.push(a)
      }
      for (const playerId of deaths) {
        killPlayer(players, playerId, 'night', night, null)
      }
      applyLinkChains(players, aliveBefore, night, null)
      for (const { playerId, addRoleId } of conversions) {
        const player = players.get(playerId)
        if (player && !player.roleIds.includes(addRoleId)) player.roleIds.push(addRoleId)
      }
    } else if (event.type === 'day_resolved') {
      const { day, eliminatedPlayerId, foolWinnerId } = event.payload
      if (eliminatedPlayerId && eliminatedPlayerId !== foolWinnerId) {
        killPlayer(players, eliminatedPlayerId, 'vote', null, day)
        applyLinkChains(players, aliveBefore, null, day)
      }
    } else if (event.type === 'death_trigger_resolved') {
      for (const targetId of event.payload.targetPlayerIds) {
        killPlayer(players, targetId, event.payload.roleId, null, null)
      }
      applyLinkChains(players, aliveBefore, null, null)
    } else if (event.type === 'manual_override') {
      const player = players.get(event.payload.playerId)
      if (player) {
        player.isAlive = event.payload.isAlive
        player.deathCause = event.payload.isAlive ? null : 'mc_override'
        player.deathNight = event.payload.isAlive ? null : player.deathNight
        player.deathDay = event.payload.isAlive ? null : player.deathDay
      }
      applyLinkChains(players, aliveBefore, null, null)
    }
  }

  return Array.from(players.values())
}
