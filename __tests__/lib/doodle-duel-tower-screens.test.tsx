import { fireEvent, render, screen } from '@testing-library/react'
import { PerkPick, TowerEnd } from '@/components/games/doodle-duel/tower-screens'
import { PERK_BY_ID, PerkId, TOWER_BEST_KEY, TOWER_FLOORS, applyPerk, clearFloor, newRun, perkChoices } from '@/lib/games/doodle-duel/tower'
import { TOWER_RECORD_KEY } from '@/lib/games/doodle-duel/tower-ux'

beforeEach(() => localStorage.clear())

describe('Leo Tháp screens', () => {
  it('selects a perk card, then climbs with the confirm button', () => {
    const run = applyPerk(clearFloor(newRun(5), 60), 'sharp')
    const choices = perkChoices(run)
    const picked: PerkId[] = []
    render(<PerkPick run={run} choices={choices} onPick={(p) => picked.push(p)} onQuit={() => undefined} />)
    expect(screen.getByText('Qua tầng 1!')).toBeTruthy()
    fireEvent.click(screen.getByText(PERK_BY_ID[choices[1]].name))
    expect(picked).toEqual([])
    expect(screen.getAllByRole('radio')[1].getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Leo tầng ${run.floor + 1}`) }))
    expect(picked).toEqual([choices[1]])
  })

  it('picks with keys 1/2/3 and Enter', () => {
    const run = clearFloor(newRun(5), 60)
    const choices: PerkId[] = ['sharp', 'tough', 'rest']
    const picked: PerkId[] = []
    render(<PerkPick run={run} choices={choices} onPick={(p) => picked.push(p)} onQuit={() => undefined} />)
    fireEvent.keyDown(window, { key: '3' })
    expect(screen.getAllByRole('radio')[2].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(picked).toEqual(['rest'])
  })

  it('shows the stacking total and the health change on the cards', () => {
    const run = applyPerk(applyPerk(clearFloor(newRun(5), 20), 'sharp'), 'sharp')
    render(<PerkPick run={run} choices={['sharp', 'tough', 'rest']} onPick={() => undefined} onQuit={() => undefined} />)
    expect(screen.getByText('Tổng sát thương: +32% → +52%')).toBeTruthy()
    expect(screen.getByText('Cộng dồn · lần 3')).toBeTruthy()
    expect(screen.getByText('×2')).toBeTruthy()
  })

  it('asks before abandoning the climb', () => {
    let quit = 0
    render(<PerkPick run={clearFloor(newRun(5), 60)} choices={['sharp', 'tough', 'rest']} onPick={() => undefined} onQuit={() => quit++} />)
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ cuộc' }))
    expect(quit).toBe(0)
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Leo tiếp' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ cuộc' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Bỏ cuộc' })[1])
    expect(quit).toBe(1)
  })

  it('shows the end of a climb with the record', () => {
    let run = newRun(1)
    for (let i = 0; i < TOWER_FLOORS.length; i++) run = clearFloor(run, 80)
    render(<TowerEnd run={run} won best={TOWER_FLOORS.length} onAgain={() => undefined} onLobby={() => undefined} />)
    expect(screen.getByText('CHINH PHỤC THÁP!')).toBeTruthy()
  })

  it('celebrates a new record only when the climb beat the old one', () => {
    localStorage.setItem(TOWER_BEST_KEY, '3')
    localStorage.setItem(TOWER_RECORD_KEY, JSON.stringify({ seed: 99, startBest: 2, lastSeen: 2 }))
    let run = newRun(42)
    for (let i = 0; i < 3; i++) run = clearFloor(run, 50)
    // First screen of this climb: started from a best of 2.
    const { unmount } = render(<PerkPick run={run} choices={['sharp']} onPick={() => undefined} onQuit={() => undefined} />)
    unmount()
    let again = 0
    render(<TowerEnd run={run} won={false} best={3} onAgain={() => again++} onLobby={() => undefined} />)
    expect(screen.getByText(/KỶ LỤC MỚI!/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Leo lại/ }))
    expect(again).toBe(1)
  })

  it('no record badge when the climb stays below the best', () => {
    localStorage.setItem(TOWER_RECORD_KEY, JSON.stringify({ seed: 99, startBest: 5, lastSeen: 5 }))
    const run = clearFloor(newRun(43), 50)
    render(<TowerEnd run={run} won={false} best={5} onAgain={() => undefined} onLobby={() => undefined} />)
    expect(screen.queryByText(/KỶ LỤC MỚI!/)).toBeNull()
    expect(screen.getByText(/bằng kỷ lục/)).toBeTruthy()
  })
})
