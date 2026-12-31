import { act, render, screen } from '@testing-library/react'
import ErrorPage from '@/app/error'
import { AppChangelog, FooterVersion, VersionBadge } from '@/components/app-changelog'
import { APP_VERSION } from '@/lib/app-changelog'
import { PREFS_EVENT, SHOW_VERSION_KEY, readShowVersion, writeShowVersion } from '@/lib/app-prefs'

beforeEach(() => localStorage.clear())

describe('the show-version preference', () => {
  it('is off until someone turns it on, whatever storage holds', () => {
    expect(readShowVersion()).toBe(false)
    for (const junk of ['', 'true', '1', 'ON', '{"on":true}', 'null']) {
      localStorage.setItem(SHOW_VERSION_KEY, junk)
      expect([junk, readShowVersion()]).toEqual([junk, false])
    }
    writeShowVersion(true)
    expect(readShowVersion()).toBe(true)
    writeShowVersion(false)
    expect(readShowVersion()).toBe(false)
    expect(localStorage.getItem(SHOW_VERSION_KEY)).toBeNull()
  })

  it('tells the page when it changes', () => {
    const heard: unknown[] = []
    const listen = (e: Event) => heard.push((e as CustomEvent).detail)
    window.addEventListener(PREFS_EVENT, listen)
    writeShowVersion(true)
    writeShowVersion(false)
    window.removeEventListener(PREFS_EVENT, listen)
    expect(heard).toEqual([{ showVersion: true }, { showVersion: false }])
  })
})

describe('version details on the home page', () => {
  const Home = () => (
    <>
      <VersionBadge />
      <p data-testid="footer"><FooterVersion />Made by Tris</p>
      <AppChangelog />
    </>
  )

  it('are hidden by default', () => {
    render(<Home />)
    expect(screen.queryByText(`v${APP_VERSION}`)).toBeNull()
    expect(screen.queryByText('Có gì mới')).toBeNull()
    expect(screen.getByTestId('footer').textContent).toBe('Made by Tris')
  })

  it('show when the preference is already on', () => {
    writeShowVersion(true)
    render(<Home />)
    expect(screen.getByRole('link', { name: new RegExp(`^v${APP_VERSION.replace(/\./g, '\\.')}`) })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Có gì mới' })).toBeTruthy()
    expect(screen.getByTestId('footer').textContent).toBe(`v${APP_VERSION} · Made by Tris`)
  })

  it('appear and disappear at once when it is switched in Settings', () => {
    render(<Home />)
    act(() => writeShowVersion(true))
    expect(screen.getByRole('heading', { name: 'Có gì mới' })).toBeTruthy()
    act(() => writeShowVersion(false))
    expect(screen.queryByRole('heading', { name: 'Có gì mới' })).toBeNull()
    expect(screen.getByTestId('footer').textContent).toBe('Made by Tris')
  })

  it('follow a change made in another tab', () => {
    render(<Home />)
    localStorage.setItem(SHOW_VERSION_KEY, 'on')
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: SHOW_VERSION_KEY })) })
    expect(screen.getByRole('heading', { name: 'Có gì mới' })).toBeTruthy()
  })
})

describe('the error page', () => {
  const boom = Object.assign(new Error('Không đọc được dữ liệu'), { digest: undefined })
  let quiet: jest.SpyInstance
  beforeEach(() => { quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined) })
  afterEach(() => quiet.mockRestore())

  it('says what went wrong without a version number by default', () => {
    render(<ErrorPage error={boom} reset={() => undefined} />)
    expect(screen.getByText('Không đọc được dữ liệu')).toBeTruthy()
    expect(document.body.textContent).not.toContain(`v${APP_VERSION}`)
  })

  it('adds the version when the preference is on', () => {
    writeShowVersion(true)
    render(<ErrorPage error={boom} reset={() => undefined} />)
    expect(document.body.textContent).toContain(`Không đọc được dữ liệu · v${APP_VERSION}`)
  })
})

describe('a link to "Có gì mới"', () => {
  const scrolled = jest.fn()
  beforeEach(() => { scrolled.mockClear(); Element.prototype.scrollIntoView = scrolled })
  afterEach(() => { window.location.hash = '' })

  it('scrolls to the block once it exists, because it is not there on first paint', () => {
    window.location.hash = '#co-gi-moi'
    writeShowVersion(true)
    render(<AppChangelog />)
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it('does nothing when versions are hidden, or when the address points elsewhere', () => {
    window.location.hash = '#co-gi-moi'
    render(<AppChangelog />).unmount()
    expect(scrolled).not.toHaveBeenCalled()
    window.location.hash = ''
    writeShowVersion(true)
    render(<AppChangelog />)
    expect(scrolled).not.toHaveBeenCalled()
  })
})
