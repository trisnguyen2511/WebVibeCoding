import { fireEvent, render, screen } from '@testing-library/react'
import { CameraFailureCard, HandTrackHint, LoadingScreen, TutorialChips } from '@/components/games/doodle-duel/onboarding-ui'
import { LOAD_SLOW_MS, cameraFailureInfo, loadingChecklist, tutorialChips } from '@/lib/games/doodle-duel/onboarding'

const loading = (over: Partial<Parameters<typeof LoadingScreen>[0]> = {}) => (
  <LoadingScreen
    progress={0.42}
    items={loadingChecklist({ codeReady: true, sceneReady: false, hand: 'loading' })}
    elapsedMs={1000}
    tip="Mẹo thử"
    onNextTip={() => undefined}
    me={{ name: 'Bạn', avatar: '🫵' }}
    opp={{ name: 'Rô-bốt', avatar: '🤖' }}
    kicker="Đang vào trận"
    leaving={false}
    onExit={() => undefined}
    {...over}
  />
)

describe('duel onboarding overlays', () => {
  it('loading screen: matchup, percentage, checklist and a tip you can cycle', () => {
    const next = jest.fn()
    render(loading({ onNextTip: next }))
    expect(screen.getByText('Rô-bốt')).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('42')
    expect(screen.getByText('Khởi động AI nhận diện tay')).toBeTruthy()
    fireEvent.click(screen.getByText('Mẹo khác'))
    expect(next).toHaveBeenCalled()
    expect(screen.queryByText('Về sảnh')).toBeNull()
  })

  it('a slow load offers a way back to the lobby', () => {
    const exit = jest.fn()
    render(loading({ elapsedMs: LOAD_SLOW_MS + 1, onExit: exit }))
    fireEvent.click(screen.getByText('Về sảnh'))
    expect(exit).toHaveBeenCalled()
  })

  it('camera failure card: explains, lists steps, one tap to touch', () => {
    const touch = jest.fn()
    render(<CameraFailureCard info={cameraFailureInfo('denied')} onTouch={touch} onExit={() => undefined} />)
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(screen.getByText('Camera đang bị chặn')).toBeTruthy()
    expect(screen.getByText(/Cho phép/)).toBeTruthy()
    fireEvent.click(screen.getByText('Chơi bằng cảm ứng'))
    expect(touch).toHaveBeenCalled()
  })

  it('hand hint wording differs for "not yet seen" and "lost"', () => {
    const { rerender } = render(<HandTrackHint state="searching" top="0px" />)
    expect(screen.getByText(/Giơ tay ra trước camera/)).toBeTruthy()
    rerender(<HandTrackHint state="lost" top="0px" />)
    expect(screen.getByText(/Mất dấu tay/)).toBeTruthy()
  })

  it('tutorial chips mark the current step', () => {
    render(<TutorialChips chips={tutorialChips('throw')} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[1].getAttribute('aria-current')).toBe('step')
    expect(items[0].textContent).toContain('✓')
  })
})
