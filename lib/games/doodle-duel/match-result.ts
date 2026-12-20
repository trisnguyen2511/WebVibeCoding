// The end-of-match outcome from your side and the result card's headline copy.
// Pure — the battle screen renders it. A draw is its own state, never a loss.

export type MatchOutcome = 'win' | 'lose' | 'draw'

/** `winnerTeam === null` at game over means nobody won (time ran out level, or both fell together). */
export function matchOutcome(winnerTeam: number | null, myTeam: number): MatchOutcome {
  if (winnerTeam === null) return 'draw'
  return winnerTeam === myTeam ? 'win' : 'lose'
}

export interface ResultHeadline {
  icon: string
  title: string
  line: string
}

export function resultHeadline(o: MatchOutcome, ctx: { oppName: string; online: boolean; practice: boolean }): ResultHeadline {
  if (o === 'win') {
    return { icon: '🏆', title: 'CHIẾN THẮNG!', line: ctx.practice && !ctx.online ? 'Bù nhìn đã gục ngã 🎃' : `Bạn đã hạ ${ctx.oppName}` }
  }
  if (o === 'draw') {
    return {
      icon: '🤝',
      title: 'HÒA!',
      line: ctx.online ? `Bất phân thắng bại với ${ctx.oppName} — đấu lại phân định nhé?` : `Ngang tài ngang sức với ${ctx.oppName} — thêm ván nữa?`,
    }
  }
  return {
    icon: '💀',
    title: 'THUA RỒI…',
    line: ctx.online ? `${ctx.oppName} thắng ván này — phục thù không?` : `${ctx.oppName} quá mạnh — thử lại nhé!`,
  }
}
