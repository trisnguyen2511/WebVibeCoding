import { act, render, screen } from '@testing-library/react'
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
