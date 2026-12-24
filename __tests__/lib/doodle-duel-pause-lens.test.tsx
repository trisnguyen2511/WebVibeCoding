/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { PauseSettings } from '@/components/games/doodle-duel/pause-settings'
import { QuickSettings } from '@/lib/games/doodle-duel/quick-settings'

const quick: QuickSettings = { sound: true, music: true, sfxVolume: 1, haptics: true, sensitivity: 'mid', leftHanded: false, handScale: 0.8, inkLive: true, graphics: 'new', showFps: false, hints: true }

function renderPause(lens: Parameters<typeof PauseSettings>[0]['lens'], cameraMode = true) {
  return render(
    <PauseSettings
      value={quick}
      onChange={() => {}}
      cameraMode={cameraMode}
      canVibrate
      onPreview={() => {}}
      fullscreen={{ supported: false, active: false, toggle: () => {} }}
      lens={lens}
    />
  )
}

describe('⏸ menu: camera lens 1x / 0.5x', () => {
  it('shows both lenses with the current one pressed, and switches on tap', () => {
    const change = jest.fn()
    renderPause({ value: 'normal', busy: false, change })
    const normal = screen.getByRole('button', { name: /Thường 1x/ })
    const wide = screen.getByRole('button', { name: /Góc rộng 0.5x/ })
    expect(normal.getAttribute('aria-pressed')).toBe('true')
    expect(wide.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(wide)
    expect(change).toHaveBeenCalledWith('ultra')
  })

  it('locks the buttons while the camera reopens', () => {
    const change = jest.fn()
    renderPause({ value: 'ultra', busy: true, change })
    expect(screen.getByText(/Đang đổi camera/)).toBeTruthy()
    const normal = screen.getByRole('button', { name: /Thường 1x/ }) as HTMLButtonElement
    expect(normal.disabled).toBe(true)
  })

  it('is hidden in touch mode or when the lens can’t be switched', () => {
    renderPause({ value: 'normal', busy: false, change: () => {} }, false)
    expect(screen.queryByRole('button', { name: /Góc rộng 0.5x/ })).toBeNull()
    renderPause(null, true)
    expect(screen.queryAllByRole('button', { name: /Góc rộng 0.5x/ })).toHaveLength(0)
  })
})

it('explains when the wide lens could not be opened', () => {
  render(
    <PauseSettings
      value={quick}
      onChange={() => {}}
      cameraMode
      canVibrate
      onPreview={() => {}}
      fullscreen={{ supported: false, active: false, toggle: () => {} }}
      lens={{ value: 'normal', busy: false, note: 'Máy không mở được ống góc rộng — đang dùng ống thường 1x.', change: () => {} }}
    />
  )
  expect(screen.getByText(/không mở được ống góc rộng/)).toBeTruthy()
})
