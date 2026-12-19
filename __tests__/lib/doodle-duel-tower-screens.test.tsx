import { fireEvent, render, screen } from '@testing-library/react'
import { PerkPick, TowerEnd } from '@/components/games/doodle-duel/tower-screens'
import { PERK_BY_ID, TOWER_FLOORS, applyPerk, clearFloor, newRun, perkChoices } from '@/lib/games/doodle-duel/tower'

describe('Leo Tháp screens', () => {
  it('shows the offered perks and picks one', () => {
    const run = applyPerk(clearFloor(newRun(5), 60), 'sharp')
    const choices = perkChoices(run)
    const picked: string[] = []
    render(<PerkPick run={run} choices={choices} onPick={(p) => picked.push(p)} onQuit={() => undefined} />)
    expect(screen.getByText('Qua tầng 1!')).toBeTruthy()
    fireEvent.click(screen.getByText(PERK_BY_ID[choices[1]].name))
    expect(picked).toEqual([choices[1]])
  })

  it('shows the end of a climb with the record', () => {
    let run = newRun(1)
    for (let i = 0; i < TOWER_FLOORS.length; i++) run = clearFloor(run, 80)
    render(<TowerEnd run={run} won best={TOWER_FLOORS.length} onAgain={() => undefined} onLobby={() => undefined} />)
    expect(screen.getByText('CHINH PHỤC THÁP!')).toBeTruthy()
  })
})
