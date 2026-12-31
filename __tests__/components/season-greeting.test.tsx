import { act, render, screen } from '@testing-library/react'
import { SeasonGreeting } from '@/components/season-greeting'
import { PREFS_EVENT, SEASON_FX_KEY, SEASON_SEEN_KEY, readSeasonFx, readSeasonSeen, writeSeasonFx, writeSeasonSeen } from '@/lib/app-prefs'

const motion = (reduce: boolean) => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }) })
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  // jsdom has no canvas; the card is what these tests look at.
  motion(true)
})
afterEach(() => jest.useRealTimers())

const at = (date: Date) => jest.useFakeTimers().setSystemTime(date)
const show = () => render(<SeasonGreeting><span>usual badge</span></SeasonGreeting>)

describe('the holiday-effects preference', () => {
  it('is on until someone turns it off, whatever storage holds', () => {
    expect(readSeasonFx()).toBe(true)
    for (const junk of ['', 'on', 'OFF', '0', 'false', '{"off":true}']) {
      localStorage.setItem(SEASON_FX_KEY, junk)
      expect([junk, readSeasonFx()]).toEqual([junk, true])
    }
    writeSeasonFx(false)
    expect(readSeasonFx()).toBe(false)
    writeSeasonFx(true)
    expect(readSeasonFx()).toBe(true)
    expect(localStorage.getItem(SEASON_FX_KEY)).toBeNull()
  })

  it('tells the page when it changes', () => {
    const heard: unknown[] = []
    const listen = (e: Event) => heard.push((e as CustomEvent).detail)
    window.addEventListener(PREFS_EVENT, listen)
    writeSeasonFx(false)
    writeSeasonFx(true)
    window.removeEventListener(PREFS_EVENT, listen)
    expect(heard).toEqual([{ seasonFx: false }, { seasonFx: true }])
  })

  it('remembers the last celebration seen', () => {
    expect(readSeasonSeen()).toBe('')
    writeSeasonSeen('ny-2027')
    expect(readSeasonSeen()).toBe('ny-2027')
  })
})

describe('SeasonGreeting', () => {
  it('leaves an ordinary day exactly as it was', () => {
    at(new Date(2027, 5, 15, 10))
    const { container } = show()
    expect(screen.getByText('usual badge')).toBeInTheDocument()
    expect(container.querySelector('[data-season]')).toBeNull()
    expect(container.querySelector('canvas')).toBeNull()
    expect(localStorage.getItem(SEASON_SEEN_KEY)).toBeNull()
  })

  it('greets on 1/1 in place of the badge and remembers it', () => {
    at(new Date(2027, 0, 1, 7, 30))
    const { container } = show()
    expect(screen.getByText('Chúc mừng năm mới 2027')).toBeInTheDocument()
    expect(screen.queryByText('usual badge')).toBeNull()
    expect(readSeasonSeen()).toBe('ny-2027')
    // Reduced motion: the card only.
    expect(container.querySelector('canvas')).toBeNull()
  })

  it('starts the fireworks once, then only when asked', () => {
    motion(false)
    at(new Date(2027, 1, 6, 9))
    const first = show()
    expect(screen.getByText('Chúc mừng năm mới Đinh Mùi 🐐')).toBeInTheDocument()
    expect(readSeasonSeen()).toBe('tet-2027')
    expect(screen.getByRole('button', { name: 'Bắn pháo hoa lần nữa' })).toBeInTheDocument()
    first.unmount()
    // Mùng 2, same celebration: no second show by itself.
    at(new Date(2027, 1, 7, 9))
    const second = show()
    expect(screen.getByText('Mùng 2 Tết')).toBeInTheDocument()
    expect(second.container.querySelector('canvas')).toBeNull()
  })

  it('counts down on the eve and turns into the greeting at midnight', () => {
    at(new Date(2026, 11, 31, 23, 59, 57))
    const { container } = show()
    expect(container.querySelector('[data-season]')).toHaveAttribute('data-season', 'ny-eve')
    expect(container).toHaveTextContent('00:00:03')
    expect(readSeasonSeen()).toBe('')
    act(() => { jest.advanceTimersByTime(1100) })
    expect(container).toHaveTextContent('00:00:02')
    act(() => { jest.advanceTimersByTime(2100) })
    expect(container.querySelector('[data-season]')).toHaveAttribute('data-season', 'ny')
    expect(screen.getByText('Chúc mừng năm mới 2027')).toBeInTheDocument()
    expect(readSeasonSeen()).toBe('ny-2027')
  })

  it('appears at 18:00 on the eve without a reload', () => {
    at(new Date(2027, 1, 5, 17, 59, 58))
    const { container } = show()
    expect(container.querySelector('[data-season]')).toBeNull()
    act(() => { jest.advanceTimersByTime(2500) })
    expect(container.querySelector('[data-season]')).toHaveAttribute('data-season', 'tet-eve')
    expect(container).toHaveTextContent('nữa là Tết Đinh Mùi')
  })

  it('stays away when switched off, and follows the switch', () => {
    at(new Date(2027, 0, 1, 7, 30))
    writeSeasonFx(false)
    const { container } = show()
    expect(screen.getByText('usual badge')).toBeInTheDocument()
    expect(container.querySelector('[data-season]')).toBeNull()
    expect(readSeasonSeen()).toBe('')
    act(() => writeSeasonFx(true))
    expect(screen.getByText('Chúc mừng năm mới 2027')).toBeInTheDocument()
    act(() => writeSeasonFx(false))
    expect(screen.getByText('usual badge')).toBeInTheDocument()
  })

  it('previews an occasion from the link, without touching what was seen', () => {
    at(new Date(2027, 5, 15, 10))
    window.history.replaceState(null, '', '/?le=tet')
    show()
    expect(screen.getByText('Chúc mừng năm mới Mậu Thân 🐵')).toBeInTheDocument()
    expect(readSeasonSeen()).toBe('')
  })

  it('ignores a link it does not know', () => {
    at(new Date(2027, 5, 15, 10))
    window.history.replaceState(null, '', '/?le=halloween')
    const { container } = show()
    expect(container.querySelector('[data-season]')).toBeNull()
    expect(screen.getByText('usual badge')).toBeInTheDocument()
  })
})
