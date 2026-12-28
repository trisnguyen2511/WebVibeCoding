'use client'
import type { Faction } from '@/lib/werewolf/types'

const FACTION_LABEL: Record<Faction, string> = {
  wolf: 'Phe Sói',
  village: 'Phe Dân làng',
  neutral: 'Phe Trung lập',
}

interface WinBannerProps {
  winner: Faction | null
  /** Nếu có, ghi đè thông báo phe thắng bằng chiến thắng solo (VD Thằng Đần bị vote loại). */
  soloWinnerName?: string
  /** Nếu có, ghi đè thông báo phe thắng bằng chiến thắng riêng của cặp đôi Cupid. */
  loverNames?: [string, string]
  onPlayAgain: () => void
  onResetAll: () => void
}

export function WinBanner({ winner, soloWinnerName, loverNames, onPlayAgain, onResetAll }: WinBannerProps) {
  return (
    <div className="space-y-4 rounded-2xl border border-accent/40 bg-surface px-6 py-8 text-center">
      <p className="text-4xl">{soloWinnerName ? '🃏' : loverNames ? '💘' : winner ? '🏆' : '⚰️'}</p>
      <p className="font-display text-xl font-semibold text-fg">
        {soloWinnerName
          ? `${soloWinnerName} (Thằng Đần) thắng cả ván!`
          : loverNames
            ? `${loverNames[0]} và ${loverNames[1]} (Cặp đôi) thắng cả ván!`
            : winner
              ? `${FACTION_LABEL[winner]} chiến thắng!`
              : 'Không ai sống sót, ván hòa!'}
      </p>
      <div className="space-y-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-transform active:scale-[0.98]"
        >
          🔁 Chơi ván mới (giữ danh sách người chơi)
        </button>
        <button type="button" onClick={onResetAll} className="text-xs text-fg/60 underline underline-offset-2">
          Xóa hết, làm lại từ đầu
        </button>
      </div>
    </div>
  )
}
