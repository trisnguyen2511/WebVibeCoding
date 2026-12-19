import { fireEvent, render, screen } from '@testing-library/react'
import { RankCard, RankResultLine } from '@/components/games/doodle-duel/rank-card'
import { applyRanked, emptyRank } from '@/lib/games/doodle-duel/rank'

describe('rank lobby card & result line', () => {
  it('shows tier, points to next tier and what the picked bot pays', () => {
    render(<RankCard rank={{ ...emptyRank(), points: 175, played: 10, won: 7 }} mode="hard" onPickSuggested={() => undefined} />)
    expect(screen.getByText('Hạng Bạc')).toBeTruthy()
    expect(screen.getByText(/còn 75 điểm lên/)).toBeTruthy()
    expect(screen.getByText('thắng +24')).toBeTruthy()
  })

  it('offers the opponent that fits your tier', () => {
    const picked: string[] = []
    render(<RankCard rank={emptyRank()} mode="easy" onPickSuggested={(d) => picked.push(d)} />)
    fireEvent.click(screen.getByText(/Hợp hạng/))
    expect(picked).toEqual(['normal'])
  })

  it('says when the picked mode is unranked', () => {
    render(<RankCard rank={emptyRank()} mode={null} onPickSuggested={() => undefined} />)
    expect(screen.getByText('Chế độ này không tính điểm hạng')).toBeTruthy()
  })

  it('celebrates a promotion after the match', () => {
    const r = applyRanked({ ...emptyRank(), points: 95 }, { mode: 'normal', won: true, hpLeft: 50, maxHp: 100 })
    render(<RankResultLine r={r} />)
    expect(screen.getByText(/Lên hạng/)).toBeTruthy()
    expect(screen.getByText(`+${r.delta} điểm`)).toBeTruthy()
  })

  it('shows tier protection on a loss at the floor', () => {
    const r = applyRanked({ ...emptyRank(), points: 100 }, { mode: 'easy', won: false, hpLeft: 0, maxHp: 100 })
    render(<RankResultLine r={r} />)
    expect(screen.getByText('±0 điểm')).toBeTruthy()
    expect(screen.getByText(/được bảo vệ hạng/)).toBeTruthy()
  })
})
